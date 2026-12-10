const ApiError = require("./apiError");

// Email chuẩn an toàn: chỉ cho phép ký tự hợp lệ (chặn khoảng trắng, dấu =, ', ", ;, <, >, ..)
const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9._+-]{0,62}[a-zA-Z0-9])?@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,24}$/;

// Số điện thoại di động Việt Nam hợp lệ: 10 chữ số bắt đầu bằng 03, 05, 07, 08, 09 (hỗ trợ tiền tố +84)
const VN_PHONE_REGEX = /^(?:0|\+84)(?:3|5|7|8|9)\d{8}$/;

// Họ tên hợp lệ: chữ cái Unicode (có dấu tiếng Việt), chữ số, khoảng trắng, dấu chấm/gạch ngang; chặn ký tự đặc biệt/SQL/HTML
const SAFE_NAME_REGEX = /^[\p{L}\p{N}\s.-]+$/u;
const HAS_LETTER_REGEX = /\p{L}/u;

const isValidEmail = (email) => {
  if (typeof email !== "string") return false;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254 || trimmed.includes("..")) return false;
  return STRICT_EMAIL_REGEX.test(trimmed);
};

const normalizeAndValidateEmail = (emailInput, fieldLabel = "Email") => {
  const normalized = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  if (!normalized) {
    throw new ApiError(400, `${fieldLabel} không được để trống`);
  }
  if (!isValidEmail(normalized)) {
    throw new ApiError(
      400,
      `${fieldLabel} không đúng định dạng hợp lệ (ví dụ: ten@example.com)`,
    );
  }
  return normalized;
};

const normalizeAndValidateVNPhone = (phoneInput) => {
  const raw = typeof phoneInput === "string" ? phoneInput.trim() : "";
  if (!raw) return null;

  // Chỉ loại bỏ khoảng trắng thông thường nếu người dùng copy số dạng "0912 345 678"
  const compact = raw.replace(/\s+/g, "");
  if (!VN_PHONE_REGEX.test(compact)) {
    throw new ApiError(
      400,
      "Số điện thoại không đúng định dạng Việt Nam (gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09, ví dụ: 0912345678)",
    );
  }

  return compact.startsWith("+84") ? `0${compact.slice(3)}` : compact;
};

const validateFullName = (fullNameInput) => {
  const normalized =
    typeof fullNameInput === "string" ? fullNameInput.trim().replace(/\s+/g, " ") : "";
  if (!normalized) {
    throw new ApiError(400, "Vui lòng nhập họ và tên");
  }
  if (normalized.length < 2 || normalized.length > 100) {
    throw new ApiError(400, "Họ và tên phải có độ dài từ 2 đến 100 ký tự");
  }
  if (!SAFE_NAME_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    throw new ApiError(
      400,
      "Họ và tên chứa ký tự không hợp lệ (không được chứa ký tự đặc biệt như =, <, >, ', \")",
    );
  }
  return normalized;
};

const validateNamePart = (value, fieldLabel, required = false) => {
  const normalized = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!normalized) {
    if (required) {
      throw new ApiError(400, `${fieldLabel} không được để trống`);
    }
    return "";
  }
  if (normalized.length > 50) {
    throw new ApiError(400, `${fieldLabel} không được vượt quá 50 ký tự`);
  }
  if (!SAFE_NAME_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    throw new ApiError(400, `${fieldLabel} chứa ký tự không hợp lệ`);
  }
  return normalized;
};

module.exports = {
  STRICT_EMAIL_REGEX,
  VN_PHONE_REGEX,
  isValidEmail,
  normalizeAndValidateEmail,
  normalizeAndValidateVNPhone,
  validateFullName,
  validateNamePart,
};
