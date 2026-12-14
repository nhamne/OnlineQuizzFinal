const crypto = require("crypto");
const {
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  DATA_ENCRYPTION_KEY,
} = require("../config/security");

const REFRESH_HASH_PREFIX = "hmac256:";
const ENCRYPTED_SECRET_PREFIX = "enc:v1:";
const TOTP_AAD = Buffer.from("onlinequizz:totp-secret:v1", "utf8");
const IV_LENGTH_BYTES = 12; // Chuẩn NIST khuyến nghị cho AES-256-GCM
const AUTH_TAG_LENGTH_BYTES = 16;

/**
 * Dẫn xuất khóa 32-byte tách biệt theo từng mục đích bằng HKDF-SHA256 (RFC 5869).
 * Ưu tiên biến môi trường DATA_ENCRYPTION_KEY riêng nếu quản trị viên đã cấu hình;
 * nếu chưa cấu hình thì tự dẫn xuất an toàn từ cặp khóa JWT trên máy chủ để không làm gián đoạn deploy.
 */
const deriveSubKey = (infoLabel) => {
  const masterMaterial =
    DATA_ENCRYPTION_KEY && DATA_ENCRYPTION_KEY.length >= 16
      ? DATA_ENCRYPTION_KEY
      : `${JWT_SECRET}:${JWT_REFRESH_SECRET}`;

  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(masterMaterial, "utf8"),
      Buffer.from("onlinequizz-db-field-protection-v1", "utf8"),
      Buffer.from(infoLabel, "utf8"),
      32,
    ),
  );
};

const REFRESH_TOKEN_HMAC_KEY = deriveSubKey("onlinequizz:hmac-sha256:refresh-token:v1");
const TWO_FACTOR_AES_KEY = deriveSubKey("onlinequizz:aes-256-gcm:2fa-secret:v1");

/**
 * So sánh 2 chuỗi theo thời gian hằng số (chống Timing Attack) bằng cách băm SHA-256 cố định 32 byte trước khi timingSafeEqual.
 */
const safeEqualString = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

/**
 * Băm 1 chiều Refresh Token bằng HMAC-SHA256 trước khi lưu vào cột `users.refresh_token`.
 * Nếu CSDL bị lộ, kẻ tấn công không thể dùng chuỗi hash trong DB để giả mạo phiên đăng nhập.
 */
const hashRefreshToken = (rawToken) => {
  const token = String(rawToken || "");
  if (!token) return null;
  const digest = crypto
    .createHmac("sha256", REFRESH_TOKEN_HMAC_KEY)
    .update(token, "utf8")
    .digest("hex");
  return `${REFRESH_HASH_PREFIX}${digest}`;
};

const isHashedRefreshToken = (storedValue) =>
  typeof storedValue === "string" && storedValue.startsWith(REFRESH_HASH_PREFIX);

/**
 * Đối chiếu Refresh Token người dùng gửi lên với giá trị lưu trong DB.
 * Hỗ trợ tương thích ngược: nếu DB còn lưu token thô từ phiên trước khi nâng cấp -> vẫn khớp và gắn cờ needsMigration=true để tự nâng cấp sang bản hash.
 */
const verifyStoredRefreshToken = (storedValue, incomingRawToken) => {
  if (!storedValue || !incomingRawToken) {
    return { valid: false, needsMigration: false };
  }

  if (isHashedRefreshToken(storedValue)) {
    const expectedHash = hashRefreshToken(incomingRawToken);
    return {
      valid: safeEqualString(storedValue, expectedHash),
      needsMigration: false,
    };
  }

  // Tương thích ngược với phiên đăng nhập cũ trước khi triển khai hash refresh_token
  const matchesLegacyPlaintext = safeEqualString(storedValue, String(incomingRawToken));
  return {
    valid: matchesLegacyPlaintext,
    needsMigration: matchesLegacyPlaintext,
  };
};

/**
 * Mã hóa 2 chiều khóa bí mật TOTP 2FA (`users.two_factor_secret`) bằng AES-256-GCM.
 * Định dạng gọn bằng Base64URL: `enc:v1:<iv_b64url>:<tag_b64url>:<cipher_b64url>` (~69–90 ký tự, nằm gọn trong VarChar(128)).
 */
const isEncryptedSecret = (storedValue) =>
  typeof storedValue === "string" && storedValue.startsWith(ENCRYPTED_SECRET_PREFIX);

const encryptTwoFactorSecret = (plainSecret) => {
  const secret = String(plainSecret || "").trim();
  if (!secret) return null;
  if (isEncryptedSecret(secret)) return secret;

  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", TWO_FACTOR_AES_KEY, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  cipher.setAAD(TOTP_AAD);

  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    "enc",
    "v1",
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
};

/**
 * Giải mã khóa bí mật 2FA từ cột `users.two_factor_secret`.
 * Tương thích ngược: nếu tài khoản đã bật 2FA trước khi nâng cấp (lưu Base32 thô) -> trả về plaintext + needsMigration=true để tự động mã hóa lại vào DB.
 */
const decryptTwoFactorSecret = (storedValue) => {
  if (!storedValue || typeof storedValue !== "string") {
    return { plaintext: null, needsMigration: false };
  }

  if (!isEncryptedSecret(storedValue)) {
    return { plaintext: storedValue.trim(), needsMigration: true };
  }

  const parts = storedValue.split(":");
  if (parts.length !== 5 || parts[0] !== "enc" || parts[1] !== "v1") {
    throw new Error("Định dạng khóa 2FA mã hóa không hợp lệ");
  }

  const iv = Buffer.from(parts[2], "base64url");
  const authTag = Buffer.from(parts[3], "base64url");
  const ciphertext = Buffer.from(parts[4], "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", TWO_FACTOR_AES_KEY, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAAD(TOTP_AAD);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  return { plaintext: decrypted, needsMigration: false };
};

module.exports = {
  hashRefreshToken,
  isHashedRefreshToken,
  verifyStoredRefreshToken,
  isEncryptedSecret,
  encryptTwoFactorSecret,
  decryptTwoFactorSecret,
};
