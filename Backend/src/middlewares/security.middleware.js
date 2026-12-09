const rateLimit = require("express-rate-limit");
const { writeAuditLog } = require("../services/auditLog.service");

const globalApiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 phút
  max: 240,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    writeAuditLog({
      action: "rate_limit_exceeded",
      resource: req.originalUrl?.slice(0, 60) || "api",
      status: "blocked",
      req,
      detail: `Vượt ngưỡng 240 request/phút tại ${req.method} ${req.originalUrl}`,
    });
    res.status(429).json({
      success: false,
      message: "Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau 1 phút.",
    });
  },
});

const authBruteForceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    writeAuditLog({
      actorEmail: typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : null,
      action: "rate_limit_exceeded",
      resource: req.originalUrl?.slice(0, 60) || "auth",
      status: "blocked",
      req,
      detail: "Chặn nghi vấn tấn công Brute-force (quá 15 lần thử thất bại trong 15 phút)",
    });
    res.status(429).json({
      success: false,
      message: "Quá nhiều lần thử thất bại. Tài khoản/IP tạm thời bị giới hạn 15 phút.",
    });
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 giờ
  max: 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    writeAuditLog({
      actorEmail: typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : null,
      action: "rate_limit_exceeded",
      resource: "auth:register",
      status: "blocked",
      req,
      detail: "Chặn đăng ký tài khoản hàng loạt (quá 15 lượt/giờ từ cùng IP)",
    });
    res.status(429).json({
      success: false,
      message: "Bạn đã đăng ký quá nhiều tài khoản trong thời gian ngắn. Vui lòng thử lại sau.",
    });
  },
});

// Các trường nội dung đề thi / báo cáo / file được miễn kiểm tra chuỗi SQL/HTML để giáo viên CNTT vẫn soạn được câu hỏi về SQL/HTML
const WAF_SKIP_BODY_KEYS = new Set([
  "content",
  "text",
  "rawText",
  "base64Data",
  "questions",
  "answers",
  "note",
  "detail",
  "responseNote",
]);

const SUSPICIOUS_PATTERNS = [
  { name: "XSS_SCRIPT_TAG", regex: /<\s*script\b[^>]*>/i },
  { name: "XSS_JS_PROTOCOL", regex: /javascript\s*:/i },
  { name: "XSS_EVENT_HANDLER", regex: /\bon(?:error|load|mouseover|focus)\s*=/i },
  { name: "SQLI_UNION_SELECT", regex: /\bunion\s+(?:all\s+)?select\b/i },
  { name: "SQLI_TAUTOLOGY", regex: /(?:'|")\s*or\s*(?:'|")?\d+(?:'|")?\s*=\s*(?:'|")?\d+/i },
  { name: "SQLI_DROP_TABLE", regex: /;\s*(?:drop|truncate|alter)\s+table\b/i },
  { name: "PATH_TRAVERSAL", regex: /\.\.[/\\]\.\.[/\\]/ },
];

const inspectValueForWaf = (val, keyName = "", depth = 0) => {
  if (depth > 4 || val === null || val === undefined) return null;
  if (keyName && WAF_SKIP_BODY_KEYS.has(keyName)) return null;

  if (typeof val === "string") {
    if (val.length > 5000) return null;
    for (const rule of SUSPICIOUS_PATTERNS) {
      if (rule.regex.test(val)) {
        return { rule: rule.name, field: keyName || "param", sample: val.slice(0, 120) };
      }
    }
    return null;
  }

  if (Array.isArray(val)) {
    for (const item of val.slice(0, 30)) {
      const hit = inspectValueForWaf(item, keyName, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  if (typeof val === "object") {
    for (const [k, v] of Object.entries(val)) {
      const hit = inspectValueForWaf(v, k, depth + 1);
      if (hit) return hit;
    }
  }

  return null;
};

const wafGuard = (req, res, next) => {
  const queryHit = inspectValueForWaf(req.query, "query");
  const bodyHit = queryHit ? null : inspectValueForWaf(req.body, "");
  const hit = queryHit || bodyHit;

  if (hit) {
    writeAuditLog({
      userId: req.user?.userID || null,
      actorRole: req.user?.role || null,
      action: "waf_blocked",
      resource: req.originalUrl?.slice(0, 60) || "api",
      status: "blocked",
      req,
      detail: `Chặn mẫu tấn công ${hit.rule} tại trường "${hit.field}"`,
      metadata: { rule: hit.rule, field: hit.field },
    });
    return res.status(403).json({
      success: false,
      message: "Yêu cầu bị từ chối bởi Tường lửa ứng dụng (WAF) do chứa nội dung không hợp lệ.",
    });
  }

  return next();
};

module.exports = {
  globalApiLimiter,
  authBruteForceLimiter,
  registerLimiter,
  wafGuard,
};
