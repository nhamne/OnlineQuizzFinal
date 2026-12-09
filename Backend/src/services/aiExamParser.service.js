const mammoth = require("mammoth");
const { PDFParse } = require("pdf-parse");
const ApiError = require("../helpers/apiError");
const { verifyFileMagicBytes } = require("../helpers/fileSignature");

const VALID_LEVELS = ["Dễ", "Trung bình", "Khó", "Rất khó"];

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
  const keySectionMatch = rawText.match(/(?:^|\n)\s*(?:Bảng\s+)?Đáp\s*án\s*:?\s*([\s\S]+)$/i);
  if (!keySectionMatch || keySectionMatch.index === undefined) {
    return { bodyText: rawText, answerKey };
  }

  const keyBlock = keySectionMatch[1] || "";
  const pairRegex = /(?:Câu\s*)?(\d+)\s*[.:)\-]?\s*([A-D])\b/gi;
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

  if (foundCount === 0) {
    return { bodyText: rawText, answerKey };
  }

  return {
    bodyText: rawText.slice(0, keySectionMatch.index).trim(),
    answerKey,
  };
};

const splitInlineOptions = (text) =>
  text.replace(/([^\n])\s+(\*?\s*[A-D]\s*[.):])/g, "$1\n$2");

const parseQuestionsFromText = (rawText, defaultLevel = "Dễ") => {
  const trimmed = cleanExtractedText(rawText);
  if (!trimmed) {
    return { questions: [], warnings: [] };
  }

  const { bodyText, answerKey } = extractAnswerKey(trimmed);
  const normalizedText = splitInlineOptions(bodyText);
  const lines = normalizedText.split("\n");

  const questionStartRegex = /^(?:Câu|Bài|Question)\s*(\d+)\s*[.:)\-]?\s*(.*)$/i;
  const numericStartRegex = /^(\d+)\s*[.)]\s+(.+)$/;
  const optionLineRegex = /^(\*?)\s*([A-D])\s*(\*?)\s*[.):]\s*(.+)$/i;

  const blocks = [];
  let currentBlock = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const qMatch = line.match(questionStartRegex);
    const nMatch = !qMatch ? line.match(numericStartRegex) : null;

    if (qMatch) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        number: Number(qMatch[1]),
        lines: qMatch[2] ? [qMatch[2].trim()] : [],
      };
      continue;
    }

    if (nMatch && !optionLineRegex.test(line)) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        number: Number(nMatch[1]),
        lines: [nMatch[2]?.trim() || ""],
      };
      continue;
    }

    if (currentBlock) {
      currentBlock.lines.push(line);
    } else {
      currentBlock = { number: 1, lines: [line] };
    }
  }

  if (currentBlock) blocks.push(currentBlock);

  const questions = [];
  const warnings = [];
  const now = Date.now();

  blocks.forEach((block, idx) => {
    const qNumber = block.number || idx + 1;
    const contentLines = [];
    const optionsMap = {};
    let lastOptionLetter = null;

    for (const line of block.lines) {
      const optMatch = line.match(optionLineRegex);
      if (optMatch) {
        const starBefore = Boolean(optMatch[1]);
        const letter = (optMatch[2] || "").toUpperCase();
        const starAfter = Boolean(optMatch[3]);
        let optText = (optMatch[4] || "").trim();

        let markedCorrect = starBefore || starAfter;
        if (/\((?:đúng|correct)\)|\[(?:đúng|correct)\]/i.test(optText)) {
          markedCorrect = true;
          optText = optText.replace(/\((?:đúng|correct)\)|\[(?:đúng|correct)\]/gi, "").trim();
        }

        optionsMap[letter] = { text: optText, isCorrect: markedCorrect };
        lastOptionLetter = letter;
      } else if (lastOptionLetter && optionsMap[lastOptionLetter]) {
        optionsMap[lastOptionLetter].text += ` ${line}`;
      } else {
        contentLines.push(line);
      }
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

    const letters = ["A", "B", "C", "D"];
    const missingLetters = letters.filter((l) => !optionsMap[l] || !optionsMap[l].text.trim());
    if (!content) {
      warnings.push(`Câu ${qNumber}: Thiếu nội dung câu hỏi`);
      return;
    }
    if (missingLetters.length > 0) {
      warnings.push(`Câu ${qNumber}: Thiếu đáp án ${missingLetters.join(", ")}`);
      return;
    }

    const keyLetter = answerKey[qNumber];
    if (keyLetter && optionsMap[keyLetter]) {
      letters.forEach((l) => {
        if (optionsMap[l]) optionsMap[l].isCorrect = l === keyLetter;
      });
    }

    const hasExplicitCorrect = letters.some((l) => optionsMap[l]?.isCorrect);
    const answers = letters.map((l, aIdx) => ({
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
    if (!content || rawAnswers.length < 2) return;

    const paddedAnswers = rawAnswers.slice(0, 4).map((a, aIdx) => ({
      id: String(aIdx + 1),
      text: typeof a?.text === "string" ? a.text.trim() : String(a?.content || "").trim(),
      isCorrect: Boolean(a?.isCorrect),
    }));

    while (paddedAnswers.length < 4) {
      paddedAnswers.push({
        id: String(paddedAnswers.length + 1),
        text: `Phương án ${String.fromCharCode(65 + paddedAnswers.length)}`,
        isCorrect: false,
      });
    }

    const hasExplicitCorrect = paddedAnswers.some((a) => a.isCorrect);
    if (!hasExplicitCorrect) {
      paddedAnswers[0].isCorrect = true;
    }

    normalized.push({
      localId: `ai-${idx + 1}-${now}`,
      number: Number(item?.number) || idx + 1,
      level: normalizeLevel(item?.level, "Dễ"),
      content,
      answers: paddedAnswers,
      hasExplicitCorrect,
    });
  });

  return normalized;
};

const callGeminiExtractor = async ({ mimeType, base64Data, rawText }) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !String(apiKey).trim()) {
    return null;
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const prompt = `Bạn là AI chuyên bóc tách đề thi trắc nghiệm tiếng Việt và tiếng Anh.
Hãy trích xuất TOÀN BỘ các câu hỏi trắc nghiệm từ tài liệu được cung cấp thành JSON hợp lệ theo đúng cấu trúc sau:
{
  "questions": [
    {
      "number": 1,
      "level": "Dễ" | "Trung bình" | "Khó" | "Rất khó",
      "content": "Nội dung câu hỏi đầy đủ, không lặp lại chữ Câu 1: hoặc nhãn [Dễ]",
      "answers": [
        { "text": "Nội dung phương án A (bỏ tiền tố A., *A.)", "isCorrect": false },
        { "text": "Nội dung phương án B", "isCorrect": true },
        { "text": "Nội dung phương án C", "isCorrect": false },
        { "text": "Nội dung phương án D", "isCorrect": false }
      ]
    }
  ]
}

Quy tắc bắt buộc:
- Giữ nguyên công thức, ký hiệu toán học/lập trình (như O(log n), O(n²), delete[]) và dấu tiếng Việt chính xác.
- Nếu đề có dấu *, gạch chân, in đậm, bôi màu hoặc bảng đáp án cuối trang thì đánh dấu đúng 1 phương án isCorrect=true.
- Nếu đề có nhãn [Dễ], [Trung bình], [Khó], [Rất khó] thì dùng đúng nhãn đó; nếu không ghi thì tự ước lượng độ khó theo mức độ Bloom.
- Chỉ trả về JSON thuần, không bọc markdown.`;

  const parts = [{ text: prompt }];
  if (rawText) {
    parts.push({ text: `\n--- NỘI DUNG TÀI LIỆU ---\n${rawText}` });
  } else if (base64Data && mimeType) {
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64Data,
      },
    });
  } else {
    return null;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 180)}`);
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

  const cleanedJson = candidateText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleanedJson);
  const questions = normalizeAiQuestions(parsed?.questions || parsed);
  return {
    questions,
    model,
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

const extractDocxText = async (buffer) => {
  // Dùng convertToHtml thay vì extractRawText để GIỮ NGUYÊN soft line breaks (<w:br/> / Shift+Enter)
  // và phát hiện cả đáp án được in đậm/gạch chân (<strong>A.</strong> / <u>B.</u>)
  const htmlRes = await mammoth.convertToHtml({ buffer });
  let html = String(htmlRes?.value || "");

  // Nếu file Word gạch chân hoặc in đậm chữ cái phương án (VD: <u>A.</u> hoặc <strong>B.</strong>) mà không có dấu *, đánh dấu *
  html = html.replace(
    /<(strong|b|u)\b[^>]*>\s*(\*?\s*[A-D]\s*[.):])\s*<\/\1>/gi,
    (_, _tag, optPrefix) => (optPrefix.includes("*") ? optPrefix : `*${optPrefix.trim()}`),
  );

  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "   ")
    .replace(/<[^>]+>/g, "");

  return cleanExtractedText(decodeHtmlEntities(text));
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

  // 1. Nếu có GEMINI_API_KEY và là PDF / Ảnh -> ưu tiên Gemini Vision AI (nhận dạng cả scan, in đậm, gạch chân, bảng)
  if (hasGeminiKey && preferAi && ["pdf", "png", "jpg", "jpeg"].includes(ext)) {
    try {
      const aiResult = await callGeminiExtractor({
        mimeType: normalizedMime,
        base64Data: cleanBase64,
      });
      if (aiResult && aiResult.questions.length > 0) {
        return {
          engine: "gemini-ai",
          engineLabel: `AI nhận dạng (${aiResult.model})`,
          aiConfigured: true,
          questions: aiResult.questions,
          warnings,
        };
      }
    } catch (err) {
      warnings.push(`Gemini AI tạm gián đoạn (${err.message}), đã chuyển sang bộ trích xuất dự phòng.`);
    }
  }

  // 2. Bộ trích xuất nội bộ (hoạt động ngay lập tức không cần API key)
  let rawText = "";
  let engine = "local-txt";
  let engineLabel = "Nhận dạng văn bản thông minh";

  if (ext === "txt") {
    rawText = cleanExtractedText(buffer.toString("utf-8"));
    engine = "local-txt";
    engineLabel = "Nhận dạng tệp TXT";
  } else if (ext === "docx") {
    rawText = await extractDocxText(buffer);
    engine = "local-docx";
    engineLabel = "AI trích xuất Word (DOCX)";
  } else if (ext === "pdf") {
    rawText = await extractPdfText(buffer);
    engine = "local-pdf";
    engineLabel = "Nhận dạng tệp PDF";
  } else if (["png", "jpg", "jpeg"].includes(ext)) {
    try {
      rawText = await extractImageTextWithOcr(buffer);
      engine = "local-ocr";
      engineLabel = "AI OCR Tiếng Việt (Tesseract)";
    } catch (ocrErr) {
      throw new ApiError(
        400,
        hasGeminiKey
          ? `Không thể đọc ảnh: ${ocrErr.message}`
          : "Không thể chạy OCR trên ảnh này. Bạn có thể cấu hình GEMINI_API_KEY trong Backend/.env để dùng AI Vision nhận dạng ảnh chính xác hơn.",
      );
    }
  }

  // 3. Nếu PDF scan không có lớp text
  if (ext === "pdf" && rawText.length < 15) {
    throw new ApiError(
      400,
      hasGeminiKey
        ? "File PDF này là bản scan ảnh và AI chưa đọc được nội dung rõ ràng. Vui lòng kiểm tra chất lượng ảnh hoặc dùng file Word/PDF có chữ."
        : "File PDF này là bản scan dạng ảnh (không có lớp chữ). Hãy thêm GEMINI_API_KEY vào Backend/.env để bật AI Vision OCR, hoặc tải lên bản PDF xuất trực tiếp từ Word/Google Docs.",
    );
  }

  // 4. Phân tích câu hỏi bằng bộ bóc tách cấu trúc thông minh
  let localResult = parseQuestionsFromText(rawText, "Dễ");

  // 5. Nếu có GEMINI_API_KEY và bộ bóc tách thường chưa bắt được (hoặc user muốn AI bóc lại file bố cục phức tạp)
  if (hasGeminiKey && preferAi && localResult.questions.length === 0 && rawText.length > 20) {
    try {
      const aiTextRes = await callGeminiExtractor({ rawText });
      if (aiTextRes && aiTextRes.questions.length > 0) {
        return {
          engine: "gemini-ai",
          engineLabel: `AI nhận dạng (${aiTextRes.model})`,
          aiConfigured: true,
          questions: aiTextRes.questions,
          warnings,
        };
      }
    } catch (err) {
      warnings.push(`Gemini AI không bóc tách được thêm: ${err.message}`);
    }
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
