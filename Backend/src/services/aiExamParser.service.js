const crypto = require("crypto");
const mammoth = require("mammoth");
const ApiError = require("../helpers/apiError");
const { verifyFileMagicBytes } = require("../helpers/fileSignature");

/**
 * Nhận dạng đề thi từ file CHỈ bằng Gemini AI (tuyệt đối không dùng bộ tách chuỗi dự phòng).
 * - Tối ưu tốc độ: ưu tiên dòng Flash-Lite / Flash tốc độ cao, tắt thinking (thinkingBudget: 0)
 *   và đặt timeout riêng cho từng model để không bị treo 1 model làm đứt kết nối Cloudflare/Render.
 * - Hỗ trợ Hybrid Sync + Async Job Polling: nếu AI xong trong 12 giây thì trả kết quả ngay;
 *   nếu đề dài/file ảnh nặng cần thêm thời gian thì trả jobId (HTTP 202) để Frontend hỏi thăm mỗi 2 giây,
 *   triệt tiêu hoàn toàn lỗi "Failed to fetch" do proxy Cloudflare/Render cắt kết nối dài.
 */

const VALID_LEVELS = ["Dễ", "Trung bình", "Khó", "Rất khó"];

const GEMINI_TOTAL_BUDGET_MS = 110000;
const GEMINI_PER_CALL_TEXT_TIMEOUT_MS = 28000;
const GEMINI_PER_CALL_BINARY_TIMEOUT_MS = 45000;
const INITIAL_SYNC_WAIT_MS = 12000;
const PARSE_JOB_TTL_MS = 10 * 60 * 1000; // lưu kết quả job tối đa 10 phút
const MAX_ACTIVE_JOBS = 200;

const GEMINI_MODELS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 giờ
const GEMINI_MAX_OUTPUT_TOKENS = 8192;
const MAX_CHUNK_CHARS = 12000;
const MAX_CHUNKS = 8;
const MAX_BINARY_FILE_BYTES = 14 * 1024 * 1024;
const GEMINI_CONCURRENCY = 3;

const STATIC_MODEL_FALLBACKS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
  "gemini-3-flash",
  "gemini-flash-latest",
];

// Loại các model chuyên dụng và dòng Pro (chậm, dễ timeout)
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
  "-pro",
  "gemma",
];

let cachedDiscoveredModels = { fingerprint: "", fetchedAt: 0, models: [] };
// model -> "budget0" | "minimal" | "off"
const modelThinkingMode = new Map();

// jobId -> { teacherId, status: 'processing'|'completed'|'failed', result, error, createdAt }
const parseJobs = new Map();

const pruneParseJobs = () => {
  const now = Date.now();
  for (const [id, job] of parseJobs.entries()) {
    if (now - job.createdAt > PARSE_JOB_TTL_MS) {
      parseJobs.delete(id);
    }
  }
  while (parseJobs.size > MAX_ACTIVE_JOBS) {
    const oldestKey = parseJobs.keys().next().value;
    if (!oldestKey) break;
    parseJobs.delete(oldestKey);
  }
};

// ---------------------------------------------------------------------------
// Tiện ích chuẩn hóa dữ liệu
// ---------------------------------------------------------------------------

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

const cleanExtractedText = (rawText) =>
  String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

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

const normalizeAiQuestions = (rawQuestions) => {
  if (!Array.isArray(rawQuestions)) return [];
  const now = Date.now();
  const normalized = [];

  rawQuestions.forEach((item, idx) => {
    const content = typeof item?.content === "string" ? item.content.trim() : "";
    const rawAnswers = Array.isArray(item?.answers) ? item.answers : [];

    const cleanedAnswers = rawAnswers
      .slice(0, 4)
      .map((a) => {
        const rawText = typeof a?.text === "string" ? a.text : String(a?.content || "");
        const strippedText = rawText
          .trim()
          .replace(/^\*?\s*(?:\([A-Da-d]\)|[A-Da-d]\s*\*?\s*[.):])\s*/, "")
          .trim();
        return { text: strippedText, isCorrect: Boolean(a?.isCorrect) };
      })
      .filter((a) => a.text.length > 0);

    if (!content || cleanedAnswers.length < 2) return;

    let correctIdx = cleanedAnswers.findIndex((a) => a.isCorrect);
    const aiMarkedCorrect = correctIdx !== -1;
    if (!aiMarkedCorrect) correctIdx = 0;

    const answers = cleanedAnswers.map((a, aIdx) => ({
      id: String(aIdx + 1),
      text: a.text,
      isCorrect: aIdx === correctIdx,
    }));

    const inferred = Boolean(item?.answerInferred) || !aiMarkedCorrect;

    normalized.push({
      localId: `ai-${idx + 1}-${now}`,
      number: Number(item?.number) || idx + 1,
      level: normalizeLevel(item?.level, "Dễ"),
      content,
      answers,
      hasExplicitCorrect: !inferred,
    });
  });

  return normalized;
};

// ---------------------------------------------------------------------------
// Đọc JSON từ phản hồi Gemini (có cứu dữ liệu khi bị cắt cụt do giới hạn token)
// ---------------------------------------------------------------------------

const extractJsonFromGeminiText = (candidateText) => {
  const cleaned = String(candidateText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return { data: JSON.parse(cleaned), truncated: false };
  } catch {
    // tiếp tục thử cứu dữ liệu
  }

  const firstBrace = cleaned.indexOf("{");
  if (firstBrace === -1) {
    throw new Error("Phản hồi AI không phải JSON hợp lệ");
  }
  const body = cleaned.slice(firstBrace);

  try {
    const lastBrace = body.lastIndexOf("}");
    if (lastBrace > 0) {
      return { data: JSON.parse(body.slice(0, lastBrace + 1)), truncated: false };
    }
  } catch {
    // tiếp tục
  }

  const closers = [...body.matchAll(/\]\s*\}/g)].slice(-200).reverse();
  for (const m of closers) {
    try {
      const candidate = `${body.slice(0, m.index + m[0].length)}]}`;
      return { data: JSON.parse(candidate), truncated: true };
    } catch {
      // thử vị trí kế trước
    }
  }
  throw new Error("Phản hồi AI không phải JSON hợp lệ");
};

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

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
1. Tài liệu có thể viết hoàn toàn tự do: không có chữ "Câu 1:", đánh số bằng 1., 1), I., gạch đầu dòng, danh sách tự động của Word (các dòng bắt đầu bằng "• " là mục danh sách và thường chính là các phương án trả lời), câu hỏi dính liền đáp án trên cùng dòng, bảng biểu (các ô cách nhau bởi " | "), 2 cột, chữ thường a) b) c) d), lỗi ngắt dòng. Hãy dùng khả năng hiểu ngôn ngữ để phân tách chính xác đâu là CÂU HỎI và đâu là CÁC PHƯƠNG ÁN TRẢ LỜI.
2. Tự động BỎ QUA phần không phải câu hỏi: tiêu đề trường/lớp/sở giáo dục, tên đề thi, thời gian làm bài, mã đề, hướng dẫn làm bài, họ tên học sinh, số trang, lời chúc.
3. Giữ nguyên chính xác công thức, ký hiệu toán học/lập trình (như O(log n), x², H2O, delete[]) và dấu tiếng Việt.
4. Giữ đúng số phương án thực có của câu hỏi (thường là 4; câu Đúng/Sai có thể chỉ 2–3; tối đa 4), KHÔNG tự bịa thêm phương án.
5. Xác định đáp án đúng (đúng 1 phương án isCorrect=true):
   - Ưu tiên mọi dấu hiệu có trong tài liệu: dấu *, thẻ in đậm <b>, gạch chân <u>, chữ màu/highlight (nếu là ảnh/PDF), dòng "Đáp án: ..." dưới câu, hoặc bảng đáp án cuối tài liệu -> đặt "answerInferred": false.
   - Nếu tài liệu KHÔNG đánh dấu đáp án đúng cho câu đó: dùng kiến thức chuyên môn chọn đáp án chính xác nhất làm isCorrect=true và đặt "answerInferred": true để giáo viên kiểm tra lại.
6. Độ khó: nếu đề có nhãn [Dễ], [Trung bình], [Khó], [Rất khó] thì dùng đúng nhãn đó; nếu không ghi thì tự đánh giá theo thang Bloom.
7. Chỉ trả về JSON thuần đúng cấu trúc trên, không giải thích thêm, không bọc markdown. Nếu tài liệu hoàn toàn không có câu hỏi trắc nghiệm thì trả {"questions": []}.`;

// ---------------------------------------------------------------------------
// Chia đề dài thành nhiều phần (cắt đúng ranh giới câu hỏi) để gọi song song
// ---------------------------------------------------------------------------

const QUESTION_START_HINT =
  /^(?:<b>)?\s*(?:Câu(?:\s+hỏi)?|Bài|Question|Q)\s*\.?\s*\d+|^(?:<b>)?\s*\d{1,3}\s*[.):]\s+\S/i;

const splitTextIntoChunks = (text) => {
  const input = String(text || "").trim();
  if (input.length <= MAX_CHUNK_CHARS) return [input];

  const lines = input.split("\n");
  const chunks = [];
  let current = [];
  let currentLen = 0;

  const flush = () => {
    if (current.length > 0) {
      chunks.push(current.join("\n").trim());
      current = [];
      currentLen = 0;
    }
  };

  for (const rawLine of lines) {
    const pieces =
      rawLine.length > MAX_CHUNK_CHARS
        ? rawLine.match(new RegExp(`.{1,${MAX_CHUNK_CHARS}}`, "gs")) || []
        : [rawLine];
    for (const line of pieces) {
      const startsQuestion = QUESTION_START_HINT.test(line.trim());
      if (
        currentLen > 0 &&
        (currentLen + line.length + 1 > MAX_CHUNK_CHARS ||
          (currentLen > MAX_CHUNK_CHARS * 0.75 && startsQuestion))
      ) {
        flush();
      }
      current.push(line);
      currentLen += line.length + 1;
    }
  }
  flush();

  return chunks.filter(Boolean);
};

// ---------------------------------------------------------------------------
// Gọi Gemini
// ---------------------------------------------------------------------------

class GeminiError extends Error {
  constructor(message, status = null) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
  }
}

const isApiKeyProblem = (err) =>
  err instanceof GeminiError &&
  (err.status === 401 ||
    err.status === 403 ||
    (err.status === 400 && /api[\s_-]?key|API_KEY_INVALID|permission/i.test(err.message)));

/**
 * Ưu tiên các model Flash-Lite và Flash thế hệ mới nhất (nhanh 2–6 giây, quota cao, không bị nghẽn thinking).
 */
const scoreGeminiModelName = (shortName) => {
  const lower = String(shortName || "").toLowerCase();
  if (!lower.startsWith("gemini-")) return -1;
  if (EXCLUDED_MODEL_SUBSTRINGS.some((bad) => lower.includes(bad))) return -1;
  if (!lower.includes("flash")) return -1;

  let score = 100;
  const verMatch = lower.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1]) || 0;
    const minor = Number(verMatch[2]) || 0;
    // Loại hẳn dòng 1.x / 2.0 đã ngừng hỗ trợ cho key mới
    if (major < 2 || (major === 2 && minor === 0)) return -1;
    score += major * 100 + minor * 10;
  }

  // Ưu tiên cao cho flash-lite (phản hồi chỉ 2–5 giây cho tác vụ bóc tách JSON)
  if (lower === "gemini-flash-lite-latest") score += 460;
  else if (lower === "gemini-flash-latest") score += 390;

  if (lower.includes("-flash-lite")) score += 45;
  if (lower.includes("-preview") || lower.includes("-exp")) score -= 10;
  if (/-\d{3}$|-\d{2}-\d{2}$/.test(lower)) score -= 25;
  return score;
};

const discoverAvailableGeminiModels = async (apiKey) => {
  const fingerprint = `${apiKey.slice(0, 8)}:${apiKey.slice(-6)}`;
  const now = Date.now();
  if (
    cachedDiscoveredModels.fingerprint === fingerprint &&
    cachedDiscoveredModels.models.length > 0 &&
    now - cachedDiscoveredModels.fetchedAt < GEMINI_MODELS_CACHE_TTL_MS
  ) {
    return cachedDiscoveredModels.models;
  }

  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(7000),
    });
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

    const unique = Array.from(new Set(ranked)).slice(0, 5);
    if (unique.length > 0) {
      cachedDiscoveredModels = { fingerprint, fetchedAt: now, models: unique };
    }
    return unique;
  } catch {
    return [];
  }
};

const buildThinkingConfig = (mode) => {
  if (mode === "budget0") return { thinkingConfig: { thinkingBudget: 0 } };
  if (mode === "minimal") return { thinkingConfig: { thinkingLevel: "MINIMAL" } };
  return {};
};

const postGemini = async ({ apiKey, model, parts, deadlineAt, perCallTimeoutMs, thinkingMode }) => {
  const remainingBudget = deadlineAt - Date.now();
  if (remainingBudget < 3000) {
    const timeoutErr = new Error("Hết thời gian chờ Gemini AI");
    timeoutErr.name = "TimeoutError";
    throw timeoutErr;
  }

  const callTimeout = Math.max(3000, Math.min(remainingBudget, perCallTimeoutMs));
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
        responseMimeType: "application/json",
        ...buildThinkingConfig(thinkingMode),
      },
    }),
    signal: AbortSignal.timeout(callTimeout),
  });

  if (!response.ok) {
    let apiMessage = "";
    try {
      const body = await response.json();
      apiMessage = body?.error?.message || "";
    } catch {
      apiMessage = await response.text().catch(() => "");
    }
    throw new GeminiError(
      String(apiMessage).slice(0, 220) || `HTTP ${response.status}`,
      response.status,
    );
  }

  const payload = await response.json();
  if (payload?.promptFeedback?.blockReason) {
    throw new GeminiError(
      `Nội dung bị Gemini từ chối xử lý (${payload.promptFeedback.blockReason})`,
      422,
    );
  }
  const candidateText =
    payload?.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("\n")
      .trim() || "";
  if (!candidateText) {
    throw new GeminiError("Gemini không trả về nội dung nhận dạng", 502);
  }

  const { data, truncated } = extractJsonFromGeminiText(candidateText);
  return { questions: normalizeAiQuestions(data?.questions || data), truncated };
};

const callGeminiSingleRequest = async (args) => {
  const cachedMode = modelThinkingMode.get(args.model);
  const modesToTry = cachedMode ? [cachedMode] : ["budget0", "minimal", "off"];

  let lastErr = null;
  for (const mode of modesToTry) {
    try {
      const result = await postGemini({ ...args, thinkingMode: mode });
      modelThinkingMode.set(args.model, mode);
      return result;
    } catch (err) {
      lastErr = err;
      const isThinkingConfigRejected =
        mode !== "off" &&
        err instanceof GeminiError &&
        err.status === 400 &&
        /thinking|generation_config|unknown name|invalid/i.test(err.message) &&
        !isApiKeyProblem(err);

      if (isThinkingConfigRejected) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new GeminiError("Không thể gọi Gemini AI", 502);
};

const runWithModelFallback = async ({
  apiKey,
  candidateModels,
  parts,
  deadlineAt,
  perCallTimeoutMs,
}) => {
  let lastError = null;
  for (const model of candidateModels) {
    if (deadlineAt - Date.now() < 3000) break;
    try {
      const result = await callGeminiSingleRequest({
        apiKey,
        model,
        parts,
        deadlineAt,
        perCallTimeoutMs,
      });
      return { ...result, model };
    } catch (err) {
      lastError = err;
      if (isApiKeyProblem(err)) throw err;

      // Nếu 1 model bị timeout riêng lẻ hoặc 404/429/5xx -> tự chuyển sang model kế tiếp nếu còn thời gian
      const isPerModelTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      const switchableHttp =
        err instanceof GeminiError && [400, 404, 429, 500, 502, 503].includes(err.status);

      if (!isPerModelTimeout && !switchableHttp) {
        throw err;
      }
    }
  }
  throw lastError || new GeminiError("Không thể kết nối Gemini AI", 502);
};

const mapWithConcurrency = async (items, limit, worker) => {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
};

const callGeminiExtractor = async ({ mimeType, base64Data, text }) => {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const deadlineAt = Date.now() + GEMINI_TOTAL_BUDGET_MS;

  const envModel = String(process.env.GEMINI_MODEL || "").replace(/^models\//, "").trim();
  const discovered = await discoverAvailableGeminiModels(apiKey);
  const candidateModels = Array.from(
    new Set([...(envModel ? [envModel] : []), ...discovered, ...STATIC_MODEL_FALLBACKS]),
  ).slice(0, 4);

  const prompt = buildGeminiPrompt();

  // Chế độ đa phương thức (PDF / Ảnh)
  if (base64Data && mimeType) {
    const res = await runWithModelFallback({
      apiKey,
      candidateModels,
      deadlineAt,
      perCallTimeoutMs: GEMINI_PER_CALL_BINARY_TIMEOUT_MS,
      parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64Data } }],
    });
    return { questions: res.questions, model: res.model, truncated: res.truncated };
  }

  // Chế độ văn bản (Word / TXT)
  const chunks = splitTextIntoChunks(text);
  if (chunks.length > MAX_CHUNKS) {
    throw new ApiError(
      400,
      `Đề thi quá dài (${chunks.length} phần). Vui lòng chia nhỏ tệp thành nhiều đề rồi tải lên lần lượt.`,
    );
  }

  const chunkResults = await mapWithConcurrency(chunks, GEMINI_CONCURRENCY, (chunk, idx) =>
    runWithModelFallback({
      apiKey,
      candidateModels,
      deadlineAt,
      perCallTimeoutMs: GEMINI_PER_CALL_TEXT_TIMEOUT_MS,
      parts: [
        { text: prompt },
        {
          text:
            chunks.length > 1
              ? `\n--- NỘI DUNG TÀI LIỆU (Phần ${idx + 1}/${chunks.length}) ---\n${chunk}`
              : `\n--- NỘI DUNG TÀI LIỆU ---\n${chunk}`,
        },
      ],
    }),
  );

  const now = Date.now();
  const questions = chunkResults
    .flatMap((r) => r.questions)
    .map((q, idx) => ({ ...q, number: idx + 1, localId: `ai-${idx + 1}-${now}` }));

  return {
    questions,
    model: chunkResults[0]?.model || candidateModels[0],
    truncated: chunkResults.some((r) => r.truncated),
  };
};

// ---------------------------------------------------------------------------
// Trích văn bản từ Word
// ---------------------------------------------------------------------------

const extractDocxText = async (buffer) => {
  const htmlRes = await mammoth.convertToHtml(
    { buffer },
    {
      styleMap: ["u => u", "strike => s"],
      convertImage: mammoth.images.imgElement(() => ({ src: "" })),
    },
  );
  const html = String(htmlRes?.value || "");

  const text = html
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/<strong\b[^>]*>/gi, "<b>")
    .replace(/<\/strong>/gi, "</b>")
    .replace(/<b\b[^>]*>/gi, "<b>")
    .replace(/<u\b[^>]*>/gi, "<u>")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|ol|ul|table)>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, " | ")
    .replace(/<(?!\/?(?:b|u)\b)[^>]+>/gi, "")
    .replace(/<b>\s*<\/b>/gi, "")
    .replace(/<u>\s*<\/u>/gi, "");

  return cleanExtractedText(decodeHtmlEntities(text));
};

// ---------------------------------------------------------------------------
// Chuyển lỗi kỹ thuật -> thông báo dễ hiểu cho người dùng
// ---------------------------------------------------------------------------

const toApiError = (err) => {
  if (err instanceof ApiError) return err;

  if (err?.name === "TimeoutError" || err?.name === "AbortError") {
    return new ApiError(
      504,
      "Gemini AI phản hồi quá lâu nên chưa nhận dạng kịp. Vui lòng thử lại, hoặc chia nhỏ đề / dùng tệp nhẹ hơn.",
    );
  }
  if (isApiKeyProblem(err)) {
    return new ApiError(
      502,
      "GEMINI_API_KEY trên máy chủ không hợp lệ hoặc chưa được cấp quyền. Vui lòng kiểm tra lại key trong Google AI Studio và biến môi trường.",
    );
  }
  if (err instanceof GeminiError) {
    if (err.status === 429) {
      return new ApiError(
        429,
        "Gemini AI đang hết hạn mức sử dụng (quota) tạm thời. Vui lòng đợi khoảng 1 phút rồi thử lại.",
      );
    }
    if (err.status === 404) {
      return new ApiError(
        502,
        "Không tìm thấy model Gemini khả dụng cho API key này. Hãy để trống biến GEMINI_MODEL để hệ thống tự chọn model mới nhất.",
      );
    }
    return new ApiError(502, `Gemini AI chưa nhận dạng được tệp: ${err.message}`);
  }
  if (
    err instanceof TypeError ||
    /fetch failed|ENOTFOUND|ECONN|network/i.test(String(err?.message))
  ) {
    return new ApiError(
      502,
      "Máy chủ không kết nối được tới Gemini AI. Vui lòng thử lại sau ít phút.",
    );
  }
  if (err instanceof SyntaxError || /JSON/i.test(String(err?.message))) {
    return new ApiError(502, "Gemini AI trả về dữ liệu không đọc được. Vui lòng thử lại.");
  }
  console.error("Lỗi nhận dạng đề thi:", err);
  return new ApiError(500, "Không thể nhận dạng tệp đề thi. Vui lòng thử lại.");
};

// ---------------------------------------------------------------------------
// Kiểm tra đầu vào & thực thi nhận dạng
// ---------------------------------------------------------------------------

const prepareExamInput = ({ fileName, mimeType, base64Data }) => {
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

  if (!verifyFileMagicBytes(buffer, ext)) {
    throw new ApiError(
      400,
      `Nội dung tệp không khớp với định dạng .${ext.toUpperCase()} hợp lệ. Vui lòng kiểm tra lại tệp tin.`,
    );
  }

  if (!String(process.env.GEMINI_API_KEY || "").trim()) {
    throw new ApiError(
      503,
      "Chức năng tạo đề từ file bắt buộc dùng Gemini AI nhưng máy chủ chưa cấu hình GEMINI_API_KEY. Vui lòng liên hệ quản trị viên.",
    );
  }

  const isBinaryForAi = ["pdf", "png", "jpg", "jpeg"].includes(ext);
  if (isBinaryForAi && buffer.length > MAX_BINARY_FILE_BYTES) {
    throw new ApiError(
      400,
      "Tệp PDF/ảnh vượt quá 14MB nên AI không xử lý được. Vui lòng nén hoặc chia nhỏ tệp.",
    );
  }

  const normalizedMime =
    ext === "pdf"
      ? "application/pdf"
      : ext === "png"
        ? "image/png"
        : ext === "jpg" || ext === "jpeg"
          ? "image/jpeg"
          : mimeType || "";

  return { ext, cleanBase64, buffer, isBinaryForAi, normalizedMime };
};

const runExtractionFromPrepared = async ({
  ext,
  cleanBase64,
  buffer,
  isBinaryForAi,
  normalizedMime,
}) => {
  try {
    let aiResult;
    if (isBinaryForAi) {
      aiResult = await callGeminiExtractor({ mimeType: normalizedMime, base64Data: cleanBase64 });
    } else {
      const text =
        ext === "docx"
          ? await extractDocxText(buffer)
          : cleanExtractedText(buffer.toString("utf-8"));
      if (text.replace(/<\/?[bu]>/g, "").trim().length < 10) {
        throw new ApiError(
          400,
          "Không đọc được chữ trong tệp này (có thể toàn bộ nội dung là hình ảnh). Hãy xuất tệp thành PDF hoặc chụp ảnh rồi tải lên.",
        );
      }
      aiResult = await callGeminiExtractor({ text });
    }

    const warnings = [];
    const inferredCount = aiResult.questions.filter((q) => !q.hasExplicitCorrect).length;
    if (inferredCount > 0) {
      warnings.push(
        `Có ${inferredCount} câu hỏi không đánh dấu đáp án trong tệp — AI đã tự gợi ý đáp án đúng, thầy/cô vui lòng rà soát lại.`,
      );
    }
    if (aiResult.truncated) {
      warnings.push(
        "Đề dài nên AI chỉ trả về được một phần câu hỏi. Vui lòng tải lên lại phần đề còn thiếu (chia nhỏ tệp).",
      );
    }

    return {
      status: "completed",
      engine: "gemini-ai",
      engineLabel: `Gemini AI nhận dạng tự do (${aiResult.model})`,
      aiConfigured: true,
      questions: aiResult.questions,
      warnings,
    };
  } catch (err) {
    throw toApiError(err);
  }
};

/**
 * Chế độ đồng bộ đầy đủ (dùng nội bộ hoặc test trực tiếp).
 */
const parseUploadedExamFile = async (input) => {
  const prepared = prepareExamInput(input);
  return await runExtractionFromPrepared(prepared);
};

/**
 * Chế độ Hybrid cho HTTP API qua Cloudflare/Render:
 * - Chờ tối đa INITIAL_SYNC_WAIT_MS (12 giây): nếu Gemini xong kịp thì trả kết quả ngay (status="completed").
 * - Nếu quá 12 giây vẫn đang xử lý thì trả sớm HTTP 202 kèm { status: "processing", jobId } để tránh
 *   proxy cắt kết nối gây lỗi "Failed to fetch" trên trình duyệt.
 */
const startOrCompleteParseExamJob = async (
  input,
  teacherId,
  syncWaitMs = INITIAL_SYNC_WAIT_MS,
) => {
  const prepared = prepareExamInput(input);
  pruneParseJobs();

  const jobId = crypto.randomUUID();
  const job = {
    teacherId: Number(teacherId),
    status: "processing",
    result: null,
    error: null,
    createdAt: Date.now(),
  };
  parseJobs.set(jobId, job);

  const taskPromise = runExtractionFromPrepared(prepared)
    .then((result) => {
      job.status = "completed";
      job.result = result;
      return { done: true, result };
    })
    .catch((apiErr) => {
      job.status = "failed";
      job.error = apiErr instanceof ApiError ? apiErr : toApiError(apiErr);
      return { done: true, error: job.error };
    });

  let waitTimer = null;
  const timeoutPromise = new Promise((resolve) => {
    waitTimer = setTimeout(() => resolve({ done: false }), syncWaitMs);
  });

  const outcome = await Promise.race([taskPromise, timeoutPromise]);
  if (waitTimer) clearTimeout(waitTimer);

  if (outcome.done) {
    parseJobs.delete(jobId);
    if (outcome.error) {
      throw outcome.error;
    }
    return { completed: true, data: outcome.result };
  }

  return {
    completed: false,
    data: {
      status: "processing",
      jobId,
    },
  };
};

const getParseExamJob = (jobId, teacherId) => {
  pruneParseJobs();
  const id = typeof jobId === "string" ? jobId.trim() : "";
  const job = parseJobs.get(id);
  if (!job || job.teacherId !== Number(teacherId)) {
    throw new ApiError(404, "Phiên nhận dạng đề thi không tồn tại hoặc đã hết hạn. Vui lòng tải lại tệp.");
  }

  if (job.status === "processing") {
    return { status: "processing", jobId: id };
  }

  // Xóa ngay sau khi client lấy kết quả cuối để giải phóng RAM
  parseJobs.delete(id);

  if (job.status === "failed") {
    throw job.error || new ApiError(502, "Gemini AI chưa nhận dạng được tệp. Vui lòng thử lại.");
  }

  return job.result;
};

module.exports = {
  parseUploadedExamFile,
  startOrCompleteParseExamJob,
  getParseExamJob,
  splitTextIntoChunks,
  scoreGeminiModelName,
  extractJsonFromGeminiText,
};
