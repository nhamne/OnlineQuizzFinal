const jwt = require("jsonwebtoken");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { writeAuditLog } = require("../services/auditLog.service");
const { GEO_BLOCK_MODE, GEO_ALLOWED_COUNTRIES, JWT_SECRET } = require("../config/security");

/**
 * Tạo khóa Rate Limit thông minh (chống chặn nhầm 429 khi 100 học sinh thi chung 1 IP Wi-Fi/NAT trường học):
 * - Nếu request có Access Token JWT hợp lệ (đã xác thực chữ ký bằng JWT_SECRET) -> giới hạn riêng theo `user:<id>`.
 * - Nếu khách chưa đăng nhập / token giả / hết hạn / bot -> giới hạn chặt theo IP (`ip:<normalizedIp>`).
 */
const rateLimitKeyByUserOrIp = (req) => {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const uid = Number(decoded?.userID);
        if (Number.isInteger(uid) && uid > 0) {
          return `user:${uid}`;
        }
      } catch {
        // Token không hợp lệ/hết hạn -> rơi về đếm theo IP để chống spam/DDoS
      }
    }
  }
  return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
};

const allowedCorsOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

/**
 * Đảm bảo mọi phản hồi lỗi 429 đều giữ đầy đủ CORS header (Access-Control-Allow-Origin,
 * Access-Control-Allow-Credentials, Access-Control-Expose-Headers: Retry-After) cho Origin hợp lệ.
 */
const ensureCorsHeadersOnRateLimit = (req, res, retryAfterSeconds = 60) => {
  const rawOrigin = typeof req.headers?.origin === "string" ? req.headers.origin.trim() : "";
  const normalizedOrigin = rawOrigin.replace(/\/+$/, "");
  if (normalizedOrigin && allowedCorsOrigins.includes(normalizedOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", rawOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Expose-Headers", "Retry-After");
    res.vary?.("Origin");
  }
  res.setHeader("Retry-After", String(retryAfterSeconds));
};

const globalApiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 phút
  max: 240,
  keyGenerator: rateLimitKeyByUserOrIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // Kênh SSE /api/auth/session-events dùng bộ giới hạn riêng (sseStreamLimiter) để tránh bị ảnh hưởng bởi burst API thường
  skip: (req) => req.path === "/auth/session-events",
  handler: (req, res) => {
    ensureCorsHeadersOnRateLimit(req, res, 60);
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

const sseStreamLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 phút
  max: 60,
  keyGenerator: rateLimitKeyByUserOrIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => {
    ensureCorsHeadersOnRateLimit(req, res, 60);
    writeAuditLog({
      action: "rate_limit_exceeded",
      resource: "auth:session-events",
      status: "blocked",
      req,
      detail: "Vượt ngưỡng 60 lượt kết nối SSE/phút tại GET /api/auth/session-events",
    });
    res.status(429).json({
      success: false,
      message: "Kết nối đồng bộ phiên quá nhiều lần. Vui lòng thử lại sau 1 phút.",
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
    ensureCorsHeadersOnRateLimit(req, res, 15 * 60);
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
    ensureCorsHeadersOnRateLimit(req, res, 60 * 60);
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

/**
 * Middleware kiểm soát vùng địa lý (Geo-blocking) dựa trên header CF-IPCountry do Cloudflare gắn.
 * - Khi chạy local (không có header cf-ipcountry) hoặc GEO_BLOCK_MODE="off" -> cho qua bình thường.
 * - GEO_BLOCK_MODE="all" (mặc định): chặn cứng toàn bộ /api/* (Admin, Giáo viên, Học sinh) từ IP nước ngoài / VPN / Tor (trừ /api/health đứng trước).
 * - GEO_BLOCK_MODE="admin_only": chỉ chặn riêng /api/admin/*.
 * Mọi lượt chặn đều ghi vào bảng audit_logs để hiển thị trực tiếp trên trang Giám sát của Admin.
 */
const geoGuard = (req, res, next) => {
  if (GEO_BLOCK_MODE === "off") return next();

  const rawCountry = req.headers?.["cf-ipcountry"];
  if (!rawCountry || typeof rawCountry !== "string") {
    return next();
  }

  const country = rawCountry.trim().toUpperCase();
  // XX = Cloudflare không xác định được quốc gia (mạng nội bộ); bỏ qua để tránh chặn nhầm
  if (!country || country === "XX") {
    return next();
  }

  const isAdminApi = req.path === "/admin" || req.path.startsWith("/admin/");
  if (GEO_BLOCK_MODE === "admin_only" && !isAdminApi) {
    return next();
  }

  // T1 = mạng ẩn danh Tor -> luôn chặn khi geoGuard áp dụng cho route này
  if (country === "T1" || !GEO_ALLOWED_COUNTRIES.has(country)) {
    writeAuditLog({
      userId: req.user?.userID || null,
      actorRole: req.user?.role || null,
      action: "geo_ip_blocked",
      resource: req.originalUrl?.slice(0, 60) || "api",
      status: "blocked",
      req,
      detail: `Chặn truy cập từ vùng địa lý không được phép (Quốc gia: ${country === "T1" ? "Tor/Ẩn danh" : country}) tại ${req.method} ${req.originalUrl}`,
      metadata: { country, mode: GEO_BLOCK_MODE },
    });
    return res.status(403).json({
      success: false,
      code: "GEO_IP_BLOCKED",
      message:
        "Truy cập từ IP nước ngoài / VPN không được phép theo chính sách bảo mật hệ thống. Vui lòng tắt VPN và truy cập từ Việt Nam.",
    });
  }

  return next();
};

module.exports = {
  rateLimitKeyByUserOrIp,
  globalApiLimiter,
  sseStreamLimiter,
  authBruteForceLimiter,
  registerLimiter,
  geoGuard,
  wafGuard,
};
