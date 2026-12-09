const mammoth = require("mammoth");
const { PDFParse } = require("pdf-parse");
const ApiError = require("../helpers/apiError");
const { verifyFileMagicBytes } = require("../helpers/fileSignature");

const VALID_LEVELS = ["Dễ", "Trung bình", "Khó", "Rất khó"];
const GEMINI_TIMEOUT_MS = 45000;
const GEMINI_MODELS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 giờ
const MAX_CHUNK_CHARS = 22000;
const MAX_CHUNKS = 4;

// Cache danh sách model thực tế mà GEMINI_API_KEY hiện tại được phép gọi
let cachedDiscoveredModels = {
  apiKeyFingerprint: "",
  fetchedAt: 0,
  models: [],
};

const EXCLUDED_MODEL_SUBSTRINGS = [
  "embedding",
  "aqa",
  "imagen",
  "veo",
  "tts",
  "audio",
  "image",
  "robotics",
  "computer-use",
  "deep-research",
  "live",
  "exp-image",
];

const scoreGeminiModelName = (shortName) => {
  const lower = String(shortName || "").toLowerCase();
  if (!lower.startsWith("gemini-")) return -1;
  if (EXCLUDED_MODEL_SUBSTRINGS.some((bad) => lower.includes(bad))) return -1;

  let score = 100;
  // Trích xuất phiên bản lớn nhất (VD: 3.5 -> 350, 3.0 -> 300, 2.5 -> 250)
  const verMatch = lower.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1]) || 0;
    const minor = Number(verMatch[2]) || 0;
    score += major * 100 + minor * 10;
  }

  if (lower === "gemini-flash-latest") score += 420;
  else if (lower === "gemini-flash-lite-latest") score += 360;

  if (lower.includes("-flash")) score += 60;
  if (lower.includes("-lite")) score -= 12;
  if (lower.includes("-pro")) score += 20;
  if (lower.includes("-preview") || lower.includes("-exp")) score -= 8;
  // Bỏ ưu tiên các bản snapshot có ngày tháng cũ (VD -001, -05-20)
  if (/-\d{3}$|-\d{2}-\d{2}$/.test(lower)) score -= 25;

  return score;
};

const discoverAvailableGeminiModels = async (apiKey) => {
  const fingerprint = apiKey.slice(0, 8) + ":" + apiKey.slice(-6);
  const now = Date.now();
  if (
    cachedDiscoveredModels.apiKeyFingerprint === fingerprint &&
    cachedDiscoveredModels.models.length > 0 &&
    now - cachedDiscoveredModels.fetchedAt < GEMINI_MODELS_CACHE_TTL_MS
  ) {
    return cachedDiscoveredModels.models;
  }

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",
      {
        method: "GET",
        headers: { "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) return [];
    const data = await res.json();
    const rawModels = Array.isArray(data?.models) ? data.models : [];

    const ranked = rawModels
      .filter(
        (m) =>
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          typeof m?.name === "string",
      )
      .map((m) => m.name.replace(/^models\//, "").trim())
      .map((name) => ({ name, score: scoreGeminiModelName(name) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.name);

    const uniqueRanked = Array.from(new Set(ranked)).slice(0, 8);
    if (uniqueRanked.length > 0) {
      cachedDiscoveredModels = {
        apiKeyFingerprint: fingerprint,
        fetchedAt: now,
        models: uniqueRanked,
      };
    }
    return uniqueRanked;
  } catch {
    return [];
  }
};

const normalizeLevel = (raw, fallback = "Dễ") => {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "easy" || trimmed === "nhận biết" || trimmed === "dễ") return "Dễ";
  if (trimmed === "medium" || trimmed === "thông hiểu" || trimmed === "trung bình") return "Trung bình";
  if (trimmed === "hard" || trimmed === "vận dụng" || trimmed === "khó") return "Khó";
  if (trimmed === "very_hard" || trimmed === "vận dụng cao" || trimmed === "rất khó") return "Rất khó";
  const found = VALID_LEVELS.find((l) => l.toLowerCase() === trimmed);
  return found || fallback;
};

const cleanExtractedText = (rawText) => {
  return String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    // Loại bỏ dấu ngắt trang của pdf-parse v2 như "-- 1 of 2 --" hoặc "Page 1 of 2"
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gim, "")
    .replace(/^\s*(?:Trang|Page)\s+\d+(?:\s*[/of]+\s*\d+)?\s*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const extractAnswerKey = (rawText) => {
  const answerKey = {};
  const keySectionMatch = rawText.match(
    /(?:^|\n)\s*(?:Bảng\s+|Phần\s+)?Đáp\s*án(?:\s+tham\s+khảo|\s+đề\s+thi)?\s*:?\s*\n?([\s\S]+)$/i,
  );
  if (!keySectionMatch || keySectionMatch.index === undefined) {
    return { bodyText: rawText, answerKey };
  }

  const keyBlock = keySectionMatch[1] || "";
  const pairRegex = /(?:Câu\s*)?(\d+)\s*[.:)\-\s]\s*([A-D])\b/gi;
  let match;
  let foundCount = 0;

  while ((match = pairRegex.exec(keyBlock)) !== null) {
    const qNum = Number(match[1]);
    const letter = (match[2] || "").toUpperCase();
    if (qNum > 0 && ["A", "B", "C", "D"].includes(letter)) {
      answerKey[qNum] = letter;
      foundCount += 1;
    }
  }

  // Tránh nhầm dòng "Đáp án: B" ngay dưới 1 câu đơn lẻ thành bảng đáp án cuối trang
  if (foundCount < 2) {
    return { bodyText: rawText, answerKey: {} };
  }

  return {
    bodyText: rawText.slice(0, keySectionMatch.index).trim(),
    answerKey,
  };
};

const splitInlineOptions = (text) =>
  text
    // Tách các phương án viết trên cùng 1 hàng: "A. foo   B. bar   C. baz   D. qux" hoặc "(A) foo (B) bar"
    .replace(/([^\n])\s+(\*?\s*(?:\([A-Da-d]\)|[A-D]\s*\*?\s*[.):]))(?=\s+\S)/g, "$1\n$2");

const OPTION_LINE_REGEX =
  /^(\*?)\s*(?:\(([A-Da-d])\)|([A-Da-d])\s*(\*?)\s*[.):])\s*(.+)$/;
const BULLET_OPTION_REGEX = /^(\*?)\s*[-•●▪◦+]\s+(.+)$/;
const INLINE_ANSWER_HINT_REGEX =
  /^(?:Đáp\s*án(?:\s*đúng)?|ĐA|Answer|Key|Chọn|=>|->)\s*[:=\-]?\s*\(?([A-Da-d])\)?\.?$/i;
const QUESTION_START_REGEX =
  /^(?:Câu(?:\s+hỏi)?|Bài|Question|Q)\s*\.?\s*(\d+)\s*[.:)\-]?\s*(.*)$/i;
const NUMERIC_START_REGEX = /^(\d{1,3})\s*[.):\-]\s+(.+)$/;

const isHeaderNoiseLine = (line) => {
  if (line.length > 140) return false;
  return /^(?:SỞ\s+GIÁO\s+DỤC|PHÒNG\s+GIÁO\s+DỤC|TRƯỜNG\s+|BỘ\s+GIÁO\s+DỤC|ĐỀ\s+(?:THI|KIỂM\s+TRA|ÔN\s+TẬP)|KIỂM\s+TRA|MÔN\s*:|THỜI\s+GIAN|HỌ\s+VÀ\s+TÊN|LỚP\s*:|MÃ\s+ĐỀ|NĂM\s+HỌC|HỌC\s+KỲ|PHẦN\s+[IVX0-9]+|I+\.\s*TRẮC\s+NGHIỆM|CHÚ\s+Ý|LƯU\s+Ý|HƯỚNG\s+DẪN)/i.test(
    line,
  );
};

const isOptionLikeLine = (line) =>
  OPTION_LINE_REGEX.test(line) || BULLET_OPTION_REGEX.test(line);

const parseQuestionsFromText = (rawText, defaultLevel = "Dễ") => {
  const trimmed = cleanExtractedText(rawText);
  if (!trimmed) {
    return { questions: [], warnings: [] };
  }

  const { bodyText, answerKey } = extractAnswerKey(trimmed);
  const normalizedText = splitInlineOptions(bodyText);
  const lines = normalizedText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const blocks = [];
  let currentBlock = null;
  let autoQuestionNum = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Bỏ qua tiêu đề trường/lớp/đề thi trước câu hỏi đầu tiên
    if (!currentBlock && isHeaderNoiseLine(line)) {
      continue;
    }

    const qMatch = line.match(QUESTION_START_REGEX);
    const nMatch = !qMatch && !OPTION_LINE_REGEX.test(line) ? line.match(NUMERIC_START_REGEX) : null;

    if (qMatch) {
      if (currentBlock) blocks.push(currentBlock);
      const qNum = Number(qMatch[1]) || ++autoQuestionNum;
      autoQuestionNum = Math.max(autoQuestionNum, qNum);
      currentBlock = {
        number: qNum,
        lines: qMatch[2] ? [qMatch[2].trim()] : [],
      };
      continue;
    }

    if (nMatch) {
      if (currentBlock) blocks.push(currentBlock);
      const qNum = Number(nMatch[1]) || ++autoQuestionNum;
      autoQuestionNum = Math.max(autoQuestionNum, qNum);
      currentBlock = {
        number: qNum,
        lines: [nMatch[2]?.trim() || ""],
      };
      continue;
    }

    // Hỗ trợ câu hỏi KHÔNG đánh số nhưng kết thúc bằng "?" hoặc ":" và dòng kế tiếp là phương án
    const nextLine = lines[i + 1] || "";
    const looksLikeUnnumberedQuestion =
      !isOptionLikeLine(line) &&
      !INLINE_ANSWER_HINT_REGEX.test(line) &&
      (/[?:]\s*$/.test(line) || line.length >= 12) &&
      isOptionLikeLine(nextLine);

    if (looksLikeUnnumberedQuestion) {
      const currentAlreadyHasOptions =
        currentBlock && currentBlock.lines.some((l) => isOptionLikeLine(l));
      if (!currentBlock || currentAlreadyHasOptions) {
        if (currentBlock) blocks.push(currentBlock);
        autoQuestionNum += 1;
        currentBlock = {
          number: autoQuestionNum,
          lines: [line],
        };
        continue;
      }
    }

    if (currentBlock) {
      currentBlock.lines.push(line);
    }
  }

  if (currentBlock) blocks.push(currentBlock);

  const questions = [];
  const warnings = [];
  const now = Date.now();
  const letters = ["A", "B", "C", "D"];

  blocks.forEach((block, idx) => {
    const qNumber = block.number || idx + 1;
    const contentLines = [];
    const optionsMap = {};
    const bulletOptions = [];
    let lastOptionLetter = null;
    let inlineAnswerLetter = null;

    for (const line of block.lines) {
      const hintMatch = line.match(INLINE_ANSWER_HINT_REGEX);
      if (hintMatch) {
        inlineAnswerLetter = (hintMatch[1] || "").toUpperCase();
        continue;
      }

      const optMatch = line.match(OPTION_LINE_REGEX);
      if (optMatch) {
        const starBefore = Boolean(optMatch[1]);
        const letter = (optMatch[2] || optMatch[3] || "").toUpperCase();
        const starAfter = Boolean(optMatch[4]);
        let optText = (optMatch[5] || "").trim();

        let markedCorrect = starBefore || starAfter || /^\*+/.test(optText) || /\*+$/.test(optText);
        optText = optText.replace(/^\*+\s*/, "").replace(/\s*\*+$/, "").trim();

        if (/\((?:đúng|correct|x)\)|\[(?:đúng|correct|x)\]/i.test(optText)) {
          markedCorrect = true;
          optText = optText.replace(/\((?:đúng|correct|x)\)|\[(?:đúng|correct|x)\]/gi, "").trim();
        }

        optionsMap[letter] = { text: optText, isCorrect: markedCorrect };
        lastOptionLetter = letter;
        continue;
      }

      const bulletMatch =
        Object.keys(optionsMap).length === 0 ? line.match(BULLET_OPTION_REGEX) : null;
      if (bulletMatch) {
        const starBefore = Boolean(bulletMatch[1]);
        let optText = (bulletMatch[2] || "").trim();
        let markedCorrect = starBefore || /^\*+/.test(optText) || /\*+$/.test(optText);
        optText = optText.replace(/^\*+\s*/, "").replace(/\s*\*+$/, "").trim();
        if (/\((?:đúng|correct|x)\)|\[(?:đúng|correct|x)\]/i.test(optText)) {
          markedCorrect = true;
          optText = optText.replace(/\((?:đúng|correct|x)\)|\[(?:đúng|correct|x)\]/gi, "").trim();
        }
        if (optText) {
          bulletOptions.push({ text: optText, isCorrect: markedCorrect });
        }
        continue;
      }

      if (lastOptionLetter && optionsMap[lastOptionLetter]) {
        optionsMap[lastOptionLetter].text += ` ${line}`;
      } else if (bulletOptions.length > 0) {
        bulletOptions[bulletOptions.length - 1].text += ` ${line}`;
      } else {
        contentLines.push(line);
      }
    }

    if (Object.keys(optionsMap).length === 0 && bulletOptions.length >= 2) {
      bulletOptions.slice(0, 4).forEach((opt, bIdx) => {
        optionsMap[letters[bIdx]] = opt;
      });
    }

    let content = contentLines.join(" ").trim();
    let level = defaultLevel;
    const leadingLevelMatch = content.match(/^\[(Dễ|Trung bình|Khó|Rất khó)\]\s*/i);
    if (leadingLevelMatch) {
      level = normalizeLevel(leadingLevelMatch[1], defaultLevel);
      content = content.slice(leadingLevelMatch[0].length).trim();
    } else {
      const trailingLevelMatch = content.match(/\s*\[(Dễ|Trung bình|Khó|Rất khó)\]$/i);
      if (trailingLevelMatch) {
        level = normalizeLevel(trailingLevelMatch[1], defaultLevel);
        content = content.slice(0, trailingLevelMatch.index).trim();
      }
    }

    const presentLetters = letters.filter((l) => optionsMap[l] && optionsMap[l].text.trim());
    if (!content) {
      warnings.push(`Câu ${qNumber}: Thiếu nội dung câu hỏi`);
      return;
    }
    if (presentLetters.length < 2) {
      warnings.push(`Câu ${qNumber}: Chưa nhận diện đủ phương án trả lời (tối thiểu 2 phương án)`);
      return;
    }

    const resolvedKeyLetter = inlineAnswerLetter || answerKey[qNumber];
    if (resolvedKeyLetter && optionsMap[resolvedKeyLetter]) {
      presentLetters.forEach((l) => {
        if (optionsMap[l]) optionsMap[l].isCorrect = l === resolvedKeyLetter;
      });
    }

    const hasExplicitCorrect = presentLetters.some((l) => optionsMap[l]?.isCorrect);
    const answers = presentLetters.map((l, aIdx) => ({
      id: String(aIdx + 1),
      text: optionsMap[l]?.text.trim() || "",
      isCorrect: hasExplicitCorrect ? Boolean(optionsMap[l]?.isCorrect) : aIdx === 0,
    }));

    questions.push({
      localId: `parsed-${qNumber}-${idx}-${now}`,
      number: qNumber,
      level,
      content,
      answers,
      hasExplicitCorrect,
    });
  });

  return { questions, warnings };
};

const normalizeAiQuestions = (rawQuestions) => {
  if (!Array.isArray(rawQuestions)) return [];
  const now = Date.now();
  const normalized = [];

  rawQuestions.forEach((item, idx) => {
    const content = typeof item?.content === "string" ? item.content.trim() : "";
    const rawAnswers = Array.isArray(item?.answers) ? item.answers : [];
    const cleanedAnswers = rawAnswers
      .slice(0, 4)
      .map((a, aIdx) => {
        const rawText = typeof a?.text === "string" ? a.text : String(a?.content || "");
        const strippedText = rawText
          .trim()
          .replace(/^\*?\s*(?:\([A-Da-d]\)|[A-Da-d]\s*\*?\s*[.):])\s*/, "")
          .trim();
        return {
          id: String(aIdx + 1),
          text: strippedText,
          isCorrect: Boolean(a?.isCorrect),
        };
      })
      .filter((a) => a.text.length > 0);

    if (!content || cleanedAnswers.length < 2) return;

    // Đảm bảo chỉ có đúng 1 đáp án đúng (hệ thống hiện là trắc nghiệm 1 lựa chọn)
    let firstTrueIdx = cleanedAnswers.findIndex((a) => a.isCorrect);
    const hadCorrectFlag = firstTrueIdx !== -1;
    if (!hadCorrectFlag) {
      firstTrueIdx = 0;
    }
    cleanedAnswers.forEach((a, aIdx) => {
      a.id = String(aIdx + 1);
      a.isCorrect = aIdx === firstTrueIdx;
    });

    const answerInferred = Boolean(item?.answerInferred) || !hadCorrectFlag;

    normalized.push({
      localId: `ai-${idx + 1}-${now}`,
      number: Number(item?.number) || idx + 1,
      level: normalizeLevel(item?.level, "Dễ"),
      content,
      answers: cleanedAnswers,
      hasExplicitCorrect: !answerInferred,
    });
  });

  return normalized;
};

const extractJsonFromGeminiText = (candidateText) => {
  const cleaned = String(candidateText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Phản hồi AI không phải JSON hợp lệ");
  }
};

const buildGeminiPrompt = () => `Bạn là AI chuyên gia bóc tách và hiểu ngữ nghĩa đề thi trắc nghiệm (tiếng Việt và tiếng Anh) từ MỌI định dạng tài liệu — KỂ CẢ tài liệu KHÔNG theo khuôn mẫu chuẩn.

Hãy đọc kỹ tài liệu đầu vào và trích xuất TOÀN BỘ câu hỏi trắc nghiệm thành JSON thuần hợp lệ theo cấu trúc:
{
  "questions": [
    {
      "number": 1,
      "level": "Dễ" | "Trung bình" | "Khó" | "Rất khó",
      "content": "Nội dung câu hỏi sạch đẹp (bỏ tiền tố Câu 1:, 1., [Khó])",
      "answerInferred": false,
      "answers": [
        { "text": "Nội dung phương án A (bỏ tiền tố A., a), (A), *A.)", "isCorrect": false },
        { "text": "Nội dung phương án B", "isCorrect": true },
        { "text": "Nội dung phương án C", "isCorrect": false },
        { "text": "Nội dung phương án D", "isCorrect": false }
      ]
    }
  ]
}

QUY TẮC QUAN TRỌNG (xử lý đề tự do / không đúng mẫu):
1. Tài liệu có thể viết hoàn toàn tự do: không có chữ "Câu 1:", đánh số bằng 1., 1), I., gạch đầu dòng, câu hỏi dính liền đáp án trên cùng dòng, bảng biểu, 2 cột, chữ thường a) b) c) d), lỗi ngắt dòng OCR hoặc thiếu dấu chấm câu. Hãy dùng khả năng hiểu ngôn ngữ để phân tách chính xác đâu là CÂU HỎI và đâu là CÁC PHƯƠNG ÁN TRẢ LỜI.
2. Tự động BỎ QUA phần không phải câu hỏi: tiêu đề trường/lớp/sở giáo dục, tên đề thi, thời gian làm bài, mã đề, hướng dẫn làm bài, họ tên học sinh, số trang, lời chúc.
3. Giữ nguyên chính xác công thức, ký hiệu toán học/lập trình (như O(log n), x², H2O, delete[]) và dấu tiếng Việt.
4. Giữ đúng số phương án thực có của câu hỏi (thường là 4 phương án, hoặc 2–3 phương án với câu Đúng/Sai; tối đa 4 phương án), KHÔNG tự bịa thêm phương án rác.
5. Xác định đáp án đúng (đúng 1 phương án isCorrect=true):
   - Ưu tiên nhận diện mọi dấu hiệu có trong tài liệu: dấu *, thẻ in đậm (<b>/<strong>), gạch chân (<u>), chữ màu đỏ/highlight (nếu là ảnh/PDF), dòng "Đáp án: ..." ngay dưới câu, hoặc bảng đáp án cuối tài liệu -> đặt "answerInferred": false.
   - Nếu tài liệu KHÔNG đánh dấu đáp án đúng cho câu đó: hãy dùng kiến thức chuyên môn của bạn để chọn đáp án chính xác nhất làm isCorrect=true và đặt "answerInferred": true để giáo viên biết và kiểm tra lại.
6. Độ khó: nếu đề có nhãn [Dễ], [Trung bình], [Khó], [Rất khó] thì dùng đúng nhãn đó; nếu không ghi thì tự đánh giá theo thang Bloom.
7. Chỉ trả về JSON thuần đúng cấu trúc trên, tuyệt đối không giải thích thêm, không bọc markdown.`;

const splitTextIntoChunks = (text, maxChunkChars = MAX_CHUNK_CHARS) => {
  const input = String(text || "").trim();
  if (input.length <= maxChunkChars) return [input];

  const paragraphs = input.split(/\n{2,}/);
  const chunks = [];
  let current = "";

  for (const para of paragraphs) {
    if (current && current.length + para.length + 2 > maxChunkChars) {
      chunks.push(current.trim());
      current = para;
      if (chunks.length >= MAX_CHUNKS - 1) {
        // Gộp phần còn lại vào chunk cuối (giới hạn dung lượng an toàn)
        break;
      }
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) {
    chunks.push(current.trim().slice(0, maxChunkChars + 4000));
  }
  return chunks.slice(0, MAX_CHUNKS);
};

const callGeminiSingleRequest = async ({ apiKey, model, parts }) => {
  const cleanModel = String(model || "").replace(/^models\//, "").trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const err = new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 180)}`);
    err.status = response.status;
    throw err;
  }

  const payload = await response.json();
  const candidateText =
    payload?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("\n")
      .trim() || "";

  if (!candidateText) {
    throw new Error("Gemini không trả về nội dung nhận dạng");
  }

  const parsed = extractJsonFromGeminiText(candidateText);
  return normalizeAiQuestions(parsed?.questions || parsed);
};

const callGeminiExtractor = async ({ mimeType, base64Data, rawText, richMarkup }) => {
  const apiKey = process.env.GEMINI_API_KEY ? String(process.env.GEMINI_API_KEY).trim() : "";
  if (!apiKey) {
    return null;
  }

  const envModel = process.env.GEMINI_MODEL
    ? String(process.env.GEMINI_MODEL).replace(/^models\//, "").trim()
    : "";
  // Tự động dò danh sách model khả dụng cho API Key hiện tại (tránh lỗi 404 khi Google ngừng hỗ trợ model cũ)
  const discoveredModels = await discoverAvailableGeminiModels(apiKey);
  const staticFallbacks = [
    "gemini-flash-latest",
    "gemini-3.5-flash",
    "gemini-3-flash",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
  ];
  const candidateModels = Array.from(
    new Set([
      ...(envModel ? [envModel] : []),
      ...discoveredModels,
      ...staticFallbacks,
    ]),
  ).slice(0, 6);

  const prompt = buildGeminiPrompt();

  const runWithModelFallback = async (parts) => {
    let lastError = null;
    for (const model of candidateModels) {
      try {
        const questions = await callGeminiSingleRequest({ apiKey, model, parts });
        return { questions, model };
      } catch (err) {
        lastError = err;
        // Chỉ thử model kế tiếp khi gặp lỗi model không tồn tại/ngừng hỗ trợ (404), hết quota hoặc quá tải (429/500/503)
        if (![400, 404, 429, 500, 503].includes(err?.status)) {
          throw err;
        }
      }
    }
    throw lastError || new Error("Không thể kết nối Gemini AI");
  };

  // 1. Chế độ đa phương thức (PDF / Ảnh)
  if (base64Data && mimeType && !rawText && !richMarkup) {
    const parts = [
      { text: prompt },
      {
        inline_data: {
          mime_type: mimeType,
          data: base64Data,
        },
      },
    ];
    return await runWithModelFallback(parts);
  }

  // 2. Chế độ văn bản / Word HTML (hỗ trợ tự động chia đoạn cho đề dài)
  const sourceText = richMarkup || rawText || "";
  if (!sourceText.trim()) return null;

  const chunks = splitTextIntoChunks(sourceText);
  const allQuestions = [];
  let usedModel = candidateModels[0] || "gemini-flash-latest";

  for (let i = 0; i < chunks.length; i++) {
    const chunkLabel =
      chunks.length > 1
        ? `\n--- NỘI DUNG TÀI LIỆU (Phần ${i + 1}/${chunks.length}) ---\n`
        : "\n--- NỘI DUNG TÀI LIỆU ---\n";
    const parts = [{ text: prompt }, { text: `${chunkLabel}${chunks[i]}` }];
    const chunkRes = await runWithModelFallback(parts);
    usedModel = chunkRes.model;
    allQuestions.push(...chunkRes.questions);
  }

  // Đánh số lại tuần tự sạch đẹp khi ghép nhiều đoạn
  const renumbered = allQuestions.map((q, idx) => ({
    ...q,
    number: idx + 1,
    localId: `ai-${idx + 1}-${Date.now()}`,
  }));

  return {
    questions: renumbered,
    model: usedModel,
  };
};

const decodeHtmlEntities = (str) =>
  String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

/**
 * Trích xuất file Word (.docx) thành cả 2 dạng:
 * - richMarkup: giữ lại thẻ ngữ nghĩa (<b>, <u>, <li>, <table>) để Gemini AI hiểu đáp án được in đậm/gạch chân dù đề viết tự do.
 * - rawText: văn bản phẳng đã đánh dấu * cho phương án in đậm/gạch chân để bộ dự phòng Regex đọc được.
 */
const extractDocxContent = async (buffer) => {
  const htmlRes = await mammoth.convertToHtml({ buffer });
  const rawHtml = String(htmlRes?.value || "");

  // Dạng gọn giữ nguyên in đậm/gạch chân cho Gemini AI
  const richMarkup = cleanExtractedText(
    decodeHtmlEntities(
      rawHtml
        .replace(/<strong\b[^>]*>/gi, "<b>")
        .replace(/<\/strong>/gi, "</b>")
        .replace(/<b\b[^>]*>/gi, "<b>")
        .replace(/<u\b[^>]*>/gi, "<u>")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
        .replace(/<\/(?:td|th)>/gi, " | ")
        .replace(/<(?!\/?(?:b|u)\b)[^>]+>/gi, "")
        .replace(/<b>\s*<\/b>/gi, "")
        .replace(/<u>\s*<\/u>/gi, ""),
    ),
  );

  // Đánh dấu * cho phương án có chữ cái hoặc nội dung được in đậm/gạch chân trong chế độ dự phòng Regex
  let markedHtml = rawHtml
    // <strong>A.</strong> hoặc <u>B)</u>
    .replace(
      /<(strong|b|u)\b[^>]*>\s*(\*?\s*(?:\([A-Da-d]\)|[A-Da-d]\s*[.):]))\s*<\/\1>/gi,
      (_, _tag, optPrefix) => (optPrefix.includes("*") ? optPrefix : `*${optPrefix.trim()}`),
    )
    // <strong>A. Hà Nội</strong> hoặc <u>B. TP.HCM</u>
    .replace(
      /<(strong|b|u)\b[^>]*>\s*(\*?\s*(?:\([A-Da-d]\)|[A-Da-d]\s*[.):])\s+[^<]{1,200})<\/\1>/gi,
      (_, _tag, fullOpt) => (fullOpt.trim().startsWith("*") ? fullOpt : `*${fullOpt.trim()}`),
    );

  const plainText = markedHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "   ")
    .replace(/<[^>]+>/g, "");

  return {
    richMarkup,
    rawText: cleanExtractedText(decodeHtmlEntities(plainText)),
  };
};

const extractPdfText = async (buffer) => {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return cleanExtractedText(result?.text || "");
  } finally {
    await parser.destroy().catch(() => {});
  }
};

const extractImageTextWithOcr = async (buffer) => {
  const Tesseract = require("tesseract.js");
  const result = await Tesseract.recognize(buffer, "vie+eng");
  return cleanExtractedText(result?.data?.text || "");
};

const parseUploadedExamFile = async ({ fileName, mimeType, base64Data, preferAi = true }) => {
  const safeName = typeof fileName === "string" ? fileName.trim() : "";
  const ext = safeName.split(".").pop()?.toLowerCase() || "";
  const allowedExts = ["pdf", "docx", "txt", "png", "jpg", "jpeg"];

  if (!ext || !allowedExts.includes(ext)) {
    throw new ApiError(400, "Định dạng file chưa hỗ trợ. Hỗ trợ: PDF, DOCX, TXT, PNG, JPG.");
  }

  if (!base64Data || typeof base64Data !== "string") {
    throw new ApiError(400, "Thiếu dữ liệu tệp tin tải lên");
  }

  const cleanBase64 = base64Data.includes(",") ? base64Data.split(",").pop() : base64Data;
  const buffer = Buffer.from(cleanBase64, "base64");
  if (!buffer.length) {
    throw new ApiError(400, "Tệp tin rỗng hoặc bị lỗi");
  }
  if (buffer.length > 15 * 1024 * 1024) {
    throw new ApiError(400, "Kích thước tệp vượt quá giới hạn 15MB");
  }

  // Xác thực chữ ký nhị phân (magic bytes) thật của tệp để chống giả mạo phần mở rộng
  if (!verifyFileMagicBytes(buffer, ext)) {
    throw new ApiError(
      400,
      `Nội dung tệp không khớp với định dạng .${ext.toUpperCase()} hợp lệ. Vui lòng kiểm tra lại tệp tin.`,
    );
  }

  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  const normalizedMime =
    mimeType ||
    (ext === "pdf"
      ? "application/pdf"
      : ext === "png"
        ? "image/png"
        : ext === "jpg" || ext === "jpeg"
          ? "image/jpeg"
          : ext === "docx"
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "text/plain");

  const warnings = [];

  // 1. ƯU TIÊN GEMINI AI CHO MỌI LOẠI FILE (PDF, Ảnh, DOCX, TXT) khi đã cấu hình GEMINI_API_KEY
  // Giúp nhận diện chính xác cả các đề viết tự do không theo khuôn mẫu cố định!
  let docxExtracted = null;
  let txtExtracted = "";

  if (hasGeminiKey && preferAi) {
    try {
      let aiResult = null;
      if (["pdf", "png", "jpg", "jpeg"].includes(ext)) {
        aiResult = await callGeminiExtractor({
          mimeType: normalizedMime,
          base64Data: cleanBase64,
        });
      } else if (ext === "docx") {
        docxExtracted = await extractDocxContent(buffer);
        if (docxExtracted.richMarkup.length > 10) {
          aiResult = await callGeminiExtractor({
            richMarkup: docxExtracted.richMarkup,
          });
        }
      } else if (ext === "txt") {
        txtExtracted = cleanExtractedText(buffer.toString("utf-8"));
        if (txtExtracted.length > 10) {
          aiResult = await callGeminiExtractor({
            rawText: txtExtracted,
          });
        }
      }

      if (aiResult && aiResult.questions.length > 0) {
        const inferredCount = aiResult.questions.filter((q) => !q.hasExplicitCorrect).length;
        if (inferredCount > 0) {
          warnings.push(
            `Có ${inferredCount} câu hỏi không đánh dấu đáp án trong tệp — AI đã tự gợi ý đáp án đúng, thầy/cô vui lòng rà soát lại.`,
          );
        }
        return {
          engine: "gemini-ai",
          engineLabel: `Gemini AI nhận dạng tự do (${aiResult.model})`,
          aiConfigured: true,
          questions: aiResult.questions,
          warnings,
        };
      }
    } catch (err) {
      warnings.push(
        `Gemini AI tạm gián đoạn (${err.message}), hệ thống đã tự chuyển sang bộ bóc tách nội bộ.`,
      );
    }
  }

  // 2. Bộ bóc tách nội bộ dự phòng (hoạt động không cần API key)
  let rawText = "";
  let engine = "local-txt";
  let engineLabel = "Bóc tách nội bộ (chưa bật Gemini AI)";

  if (ext === "txt") {
    rawText = txtExtracted || cleanExtractedText(buffer.toString("utf-8"));
    engine = "local-txt";
    engineLabel = hasGeminiKey ? "Bóc tách TXT dự phòng" : "Bóc tách TXT nội bộ (chưa gắn Gemini AI)";
  } else if (ext === "docx") {
    docxExtracted = docxExtracted || (await extractDocxContent(buffer));
    rawText = docxExtracted.rawText;
    engine = "local-docx";
    engineLabel = hasGeminiKey ? "Bóc tách Word dự phòng" : "Bóc tách Word nội bộ (chưa gắn Gemini AI)";
  } else if (ext === "pdf") {
    rawText = await extractPdfText(buffer);
    engine = "local-pdf";
    engineLabel = hasGeminiKey ? "Bóc tách PDF dự phòng" : "Bóc tách PDF nội bộ (chưa gắn Gemini AI)";
  } else if (["png", "jpg", "jpeg"].includes(ext)) {
    try {
      rawText = await extractImageTextWithOcr(buffer);
      engine = "local-ocr";
      engineLabel = hasGeminiKey
        ? "OCR Tiếng Việt dự phòng (Tesseract)"
        : "OCR Tiếng Việt nội bộ (chưa gắn Gemini AI)";
    } catch (ocrErr) {
      throw new ApiError(
        400,
        hasGeminiKey
          ? `Không thể đọc ảnh: ${ocrErr.message}`
          : "Không thể chạy OCR trên ảnh này. Hãy cấu hình GEMINI_API_KEY trên máy chủ để bật AI Vision nhận dạng ảnh chính xác.",
      );
    }
  }

  // 3. Nếu PDF scan không có lớp text
  if (ext === "pdf" && rawText.length < 15) {
    throw new ApiError(
      400,
      hasGeminiKey
        ? "File PDF này là bản scan ảnh và AI chưa đọc được nội dung rõ ràng. Vui lòng kiểm tra chất lượng ảnh hoặc dùng file Word/PDF có chữ."
        : "File PDF này là bản scan dạng ảnh (không có lớp chữ). Hãy thêm GEMINI_API_KEY vào biến môi trường máy chủ để bật AI Vision đọc ảnh/scan tự do.",
    );
  }

  // 4. Phân tích câu hỏi bằng bộ bóc tách nội bộ (đã mở rộng hỗ trợ nhiều dạng đề tự do hơn)
  const localResult = parseQuestionsFromText(rawText, "Dễ");

  if (!hasGeminiKey) {
    warnings.unshift(
      "Máy chủ chưa cấu hình GEMINI_API_KEY nên đang chạy bộ bóc tách nội bộ. Để AI đọc hiểu tự do mọi định dạng đề thi, hãy thêm GEMINI_API_KEY vào Backend.",
    );
  }

  return {
    engine,
    engineLabel,
    aiConfigured: hasGeminiKey,
    questions: localResult.questions,
    warnings: [...warnings, ...localResult.warnings],
  };
};

module.exports = {
  parseUploadedExamFile,
  parseQuestionsFromText,
};
