const bcrypt = require("bcrypt");
const crypto = require("crypto");
const ApiError = require("../helpers/apiError");
const { maskEmail } = require("../helpers/emailValidator");
const emailService = require("./email.service");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút
const RESEND_COOLDOWN_MS = 45 * 1000; // 45 giây giữa 2 lần gửi OTP liên tiếp
const MAX_OTP_ATTEMPTS = 5;

// In-memory OTP store: `${purpose}:${email}` -> { otpHash, expiresAt, lastSentAt, attempts, meta }
const otpStore = new Map();

const buildKey = (purpose, email) =>
  `${String(purpose || "").trim().toLowerCase()}:${String(email || "").trim().toLowerCase()}`;

const pruneExpiredOtps = () => {
  const now = Date.now();
  for (const [key, entry] of otpStore.entries()) {
    if (!entry || entry.expiresAt <= now) {
      otpStore.delete(key);
    }
  }
};

/**
 * Tạo và gửi mã OTP 6 chữ số qua email (Resend / Brevo / SMTP).
 */
const issueEmailOtp = async ({
  purpose,
  email,
  recipientName = "",
  meta = null,
  skipCooldown = false,
}) => {
  pruneExpiredOtps();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const key = buildKey(purpose, normalizedEmail);
  const now = Date.now();

  const existing = otpStore.get(key);
  if (!skipCooldown && existing && existing.lastSentAt && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSeconds = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000));
    throw new ApiError(
      429,
      `Vui lòng đợi ${waitSeconds} giây trước khi gửi lại mã OTP mới.`,
      "OTP_RESEND_COOLDOWN",
      { retryAfterSeconds: waitSeconds },
    );
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresMinutes = Math.round(OTP_TTL_MS / 60000);
  const provider = emailService.getConfiguredEmailProvider();

  if (provider) {
    try {
      await emailService.sendOtpEmail({
        to: normalizedEmail,
        recipientName,
        otp,
        purpose,
        expiresMinutes,
      });
    } catch (err) {
      console.error(`[EmailOTP:${purpose}] Gửi email tới ${normalizedEmail} thất bại:`, err?.message || err);
      throw new ApiError(
        502,
        "Không thể gửi mã OTP tới địa chỉ email này. Vui lòng kiểm tra lại email thật và thử lại sau.",
        "OTP_EMAIL_SEND_FAILED",
      );
    }
  } else {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(
        503,
        "Dịch vụ gửi email OTP chưa được cấu hình trên máy chủ. Vui lòng liên hệ quản trị viên.",
        "EMAIL_PROVIDER_NOT_CONFIGURED",
      );
    }
    console.log(
      `[OnlineQuizz][EmailOTP:${purpose}] Email: ${normalizedEmail} | OTP: ${otp} (hiệu lực ${expiresMinutes} phút)`,
    );
  }

  otpStore.set(key, {
    otpHash,
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    attempts: 0,
    meta,
  });

  return {
    email: normalizedEmail,
    maskedEmail: maskEmail(normalizedEmail),
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
    provider: provider || "console-dev",
    ...(process.env.NODE_ENV !== "production" && !provider ? { devOtp: otp } : {}),
  };
};

/**
 * Xác thực mã OTP 6 chữ số theo purpose & email.
 */
const verifyEmailOtp = async ({ purpose, email, otp, consume = true }) => {
  pruneExpiredOtps();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const cleanOtp = String(otp || "").replace(/\s+/g, "");

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ mã xác thực OTP gồm 6 chữ số", "OTP_INVALID_FORMAT");
  }

  const key = buildKey(purpose, normalizedEmail);
  const record = otpStore.get(key);
  if (!record) {
    throw new ApiError(
      400,
      "Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng bấm gửi lại mã mới.",
      "OTP_EXPIRED",
    );
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(key);
    throw new ApiError(400, "Mã OTP đã hết hạn (quá 5 phút). Vui lòng yêu cầu mã mới.", "OTP_EXPIRED");
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    otpStore.delete(key);
    throw new ApiError(
      429,
      "Bạn đã nhập sai mã OTP quá 5 lần. Vui lòng yêu cầu gửi mã OTP mới.",
      "OTP_MAX_ATTEMPTS",
    );
  }

  const isMatch = await bcrypt.compare(cleanOtp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - record.attempts);
    if (remaining === 0) {
      otpStore.delete(key);
      throw new ApiError(
        429,
        "Bạn đã nhập sai mã OTP quá 5 lần. Vui lòng yêu cầu gửi mã OTP mới.",
        "OTP_MAX_ATTEMPTS",
      );
    }
    throw new ApiError(
      400,
      `Mã OTP không chính xác (còn ${remaining} lần thử).`,
      "OTP_INCORRECT",
    );
  }

  const meta = record.meta || null;
  if (consume) {
    otpStore.delete(key);
  }

  return { verified: true, meta };
};

const clearEmailOtp = (purpose, email) => {
  otpStore.delete(buildKey(purpose, email));
};

const getActiveOtpCooldown = (purpose, email) => {
  pruneExpiredOtps();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const record = otpStore.get(buildKey(purpose, normalizedEmail));
  if (!record || record.expiresAt <= Date.now()) return null;
  const elapsed = Date.now() - (record.lastSentAt || 0);
  const remainingCooldownSeconds = Math.max(0, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));
  const remainingExpiresSeconds = Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000));
  return {
    email: normalizedEmail,
    maskedEmail: maskEmail(normalizedEmail),
    remainingCooldownSeconds,
    remainingExpiresSeconds,
  };
};

module.exports = {
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_OTP_ATTEMPTS,
  issueEmailOtp,
  verifyEmailOtp,
  clearEmailOtp,
  getActiveOtpCooldown,
};
