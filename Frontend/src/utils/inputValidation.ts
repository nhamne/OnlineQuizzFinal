export const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9._+-]{0,62}[a-zA-Z0-9])?@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,24}$/

export const VN_PHONE_REGEX = /^(?:0|\+84)(?:3|5|7|8|9)\d{8}$/

const SAFE_NAME_REGEX = /^[\p{L}\p{N}\s.-]+$/u
const HAS_LETTER_REGEX = /\p{L}/u

export const validateEmailFormat = (email: string): string | null => {
  const trimmed = (email || '').trim().toLowerCase()
  if (!trimmed) {
    return 'Vui lòng nhập địa chỉ email.'
  }
  if (trimmed.length > 254 || trimmed.includes('..') || !STRICT_EMAIL_REGEX.test(trimmed)) {
    return 'Email không đúng định dạng hợp lệ (ví dụ: ten@example.com).'
  }
  return null
}

export const validateVNPhoneFormat = (phone: string): string | null => {
  const trimmed = (phone || '').trim()
  if (!trimmed) return null
  const compact = trimmed.replace(/\s+/g, '')
  if (!VN_PHONE_REGEX.test(compact)) {
    return 'Số điện thoại không đúng định dạng Việt Nam (gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09, ví dụ: 0912345678).'
  }
  return null
}

export const validateFullNameFormat = (fullName: string): string | null => {
  const normalized = (fullName || '').trim().replace(/\s+/g, ' ')
  if (!normalized) {
    return 'Vui lòng nhập họ và tên.'
  }
  if (normalized.length < 2 || normalized.length > 100) {
    return 'Họ và tên phải có độ dài từ 2 đến 100 ký tự.'
  }
  if (!SAFE_NAME_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    return 'Họ và tên chứa ký tự không hợp lệ (không được chứa ký tự đặc biệt như =, <, >, \', ").'
  }
  return null
}

export const validateNamePartFormat = (
  value: string,
  fieldLabel: string,
  required = false,
): string | null => {
  const normalized = (value || '').trim().replace(/\s+/g, ' ')
  if (!normalized) {
    return required ? `${fieldLabel} không được để trống.` : null
  }
  if (normalized.length > 50) {
    return `${fieldLabel} không được vượt quá 50 ký tự.`
  }
  if (!SAFE_NAME_REGEX.test(normalized) || !HAS_LETTER_REGEX.test(normalized)) {
    return `${fieldLabel} chứa ký tự không hợp lệ.`
  }
  return null
}
