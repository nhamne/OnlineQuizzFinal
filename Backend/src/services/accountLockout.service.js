const {
  ACCOUNT_LOCKOUT_MAX_ATTEMPTS,
  ACCOUNT_LOCKOUT_WINDOW_MINUTES,
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
} = require("../config/security");

const WINDOW_MS = ACCOUNT_LOCKOUT_WINDOW_MINUTES * 60 * 1000;
const LOCKOUT_MS = ACCOUNT_LOCKOUT_DURATION_MINUTES * 60 * 1000;
const MAX_TRACKED_EMAILS = 10000;

// email (lowercase) -> { attempts: number, firstAttemptAt: number, lockedUntil: number | null, ips: Set<string> }
const failedAttemptsByEmail = new Map();

const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const formatRemainingTime = (remainingSeconds) => {
  const safeSec = Math.max(1, Math.ceil(remainingSeconds));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  if (mins > 0 && secs > 0) return `${mins} phút ${secs} giây`;
  if (mins > 0) return `${mins} phút`;
  return `${secs} giây`;
};

const pruneStaleEntries = (now) => {
  if (failedAttemptsByEmail.size < MAX_TRACKED_EMAILS) return;
  for (const [key, entry] of failedAttemptsByEmail.entries()) {
    const expiredLock = entry.lockedUntil !== null && entry.lockedUntil <= now;
    const expiredWindow = entry.lockedUntil === null && now - entry.firstAttemptAt > WINDOW_MS;
    if (expiredLock || expiredWindow) {
      failedAttemptsByEmail.delete(key);
    }
  }
  // Nếu vẫn đầy (do bot spam email ngẫu nhiên), loại bỏ bớt mục cũ nhất
  while (failedAttemptsByEmail.size >= MAX_TRACKED_EMAILS) {
    const oldestKey = failedAttemptsByEmail.keys().next().value;
    if (!oldestKey) break;
    failedAttemptsByEmail.delete(oldestKey);
  }
};

/**
 * Kiểm tra xem email có đang bị khóa tạm đăng nhập hay không (bất kể đến từ IP nào).
 */
const checkLockout = (emailInput) => {
  const email = normalizeEmail(emailInput);
  if (!email) return { locked: false, remainingSeconds: 0, attempts: 0 };

  const entry = failedAttemptsByEmail.get(email);
  if (!entry) return { locked: false, remainingSeconds: 0, attempts: 0 };

  const now = Date.now();
  if (entry.lockedUntil !== null) {
    if (entry.lockedUntil > now) {
      const remainingSeconds = Math.ceil((entry.lockedUntil - now) / 1000);
      return {
        locked: true,
        remainingSeconds,
        formattedRemaining: formatRemainingTime(remainingSeconds),
        attempts: entry.attempts,
        distinctIps: entry.ips.size,
      };
    }
    // Hết thời gian khóa tạm -> đặt lại bộ đếm
    failedAttemptsByEmail.delete(email);
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  if (now - entry.firstAttemptAt > WINDOW_MS) {
    failedAttemptsByEmail.delete(email);
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  return { locked: false, remainingSeconds: 0, attempts: entry.attempts };
};

/**
 * Ghi nhận 1 lần nhập sai mật khẩu cho email (cộng dồn trên mọi IP để chống Distributed Brute-Force).
 */
const recordFailedAttempt = (emailInput, ipAddress = null) => {
  const email = normalizeEmail(emailInput);
  if (!email) {
    return {
      justLocked: false,
      attempts: 0,
      remainingAttempts: ACCOUNT_LOCKOUT_MAX_ATTEMPTS,
      distinctIps: 0,
      remainingSeconds: 0,
    };
  }

  const now = Date.now();
  pruneStaleEntries(now);

  let entry = failedAttemptsByEmail.get(email);
  if (!entry || now - entry.firstAttemptAt > WINDOW_MS) {
    entry = {
      attempts: 0,
      firstAttemptAt: now,
      lockedUntil: null,
      ips: new Set(),
    };
  }

  entry.attempts += 1;
  if (ipAddress && entry.ips.size < 100) {
    entry.ips.add(String(ipAddress));
  }

  let justLocked = false;
  let remainingSeconds = 0;

  if (entry.attempts >= ACCOUNT_LOCKOUT_MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
    justLocked = true;
    remainingSeconds = Math.ceil(LOCKOUT_MS / 1000);
  }

  failedAttemptsByEmail.set(email, entry);

  return {
    justLocked,
    attempts: entry.attempts,
    remainingAttempts: Math.max(0, ACCOUNT_LOCKOUT_MAX_ATTEMPTS - entry.attempts),
    distinctIps: entry.ips.size,
    remainingSeconds,
    formattedRemaining: formatRemainingTime(remainingSeconds),
  };
};

const clearLockout = (emailInput) => {
  const email = normalizeEmail(emailInput);
  if (!email) return;
  failedAttemptsByEmail.delete(email);
};

module.exports = {
  ACCOUNT_LOCKOUT_MAX_ATTEMPTS,
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
  checkLockout,
  recordFailedAttempt,
  clearLockout,
  formatRemainingTime,
};
