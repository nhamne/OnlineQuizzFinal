const { TURNSTILE_ENABLED, TURNSTILE_SECRET_KEY } = require("../config/security");
const { writeAuditLog } = require("../services/auditLog.service");

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Middleware xác minh mã Cloudflare Turnstile CAPTCHA.
 * Tự động kích hoạt khi cấu hình biến môi trường TURNSTILE_SECRET_KEY.
 */
const verifyTurnstile = async (req, res, next) => {
  if (!TURNSTILE_ENABLED) {
    return next();
  }

  const rawToken = req.body?.captchaToken || req.body?.turnstileToken;
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  const actorEmail =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : null;

  if (!token) {
    writeAuditLog({
      actorEmail,
      action: "captcha_failed",
      resource: req.originalUrl?.slice(0, 60) || "auth",
      status: "blocked",
      req,
      detail: "Thiếu mã xác minh Cloudflare Turnstile (nghi vấn bot tự động)",
    });
    return res.status(400).json({
      success: false,
      code: "CAPTCHA_REQUIRED",
      message: "Vui lòng hoàn tất xác minh bảo mật (CAPTCHA) trước khi tiếp tục.",
    });
  }

  try {
    const formBody = new URLSearchParams();
    formBody.set("secret", TURNSTILE_SECRET_KEY);
    formBody.set("response", token);
    if (req.ip) {
      formBody.set("remoteip", String(req.ip).replace(/^::ffff:/, ""));
    }

    const verifyResponse = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
      signal: AbortSignal.timeout(6000),
    });

    if (!verifyResponse.ok) {
      throw new Error(`Turnstile HTTP ${verifyResponse.status}`);
    }

    const result = await verifyResponse.json();
    if (!result?.success) {
      const errorCodes = Array.isArray(result?.["error-codes"]) ? result["error-codes"] : [];
      writeAuditLog({
        actorEmail,
        action: "captcha_failed",
        resource: req.originalUrl?.slice(0, 60) || "auth",
        status: "blocked",
        req,
        detail: `Xác minh Cloudflare Turnstile thất bại (${errorCodes.join(", ") || "invalid-token"})`,
        metadata: { errorCodes },
      });
      return res.status(403).json({
        success: false,
        code: "CAPTCHA_FAILED",
        message: "Xác minh bảo mật (CAPTCHA) không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
      });
    }

    return next();
  } catch (err) {
    console.error("[Security] Lỗi kết nối Cloudflare Turnstile siteverify:", err.message);
    writeAuditLog({
      actorEmail,
      action: "captcha_failed",
      resource: req.originalUrl?.slice(0, 60) || "auth",
      status: "warning",
      req,
      detail: "Không thể xác minh Cloudflare Turnstile do lỗi kết nối máy chủ xác thực",
    });
    return res.status(503).json({
      success: false,
      code: "CAPTCHA_UNAVAILABLE",
      message: "Hệ thống xác minh bảo mật tạm thời gián đoạn. Vui lòng thử lại sau giây lát.",
    });
  }
};

module.exports = { verifyTurnstile };
