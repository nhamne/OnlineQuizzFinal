const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

const dateTimePartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const datePartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const toValidDate = (input) => {
  if (!input) return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Định dạng ngày giờ chuẩn múi giờ Việt Nam (UTC+7): "DD/MM/YYYY HH:mm"
 * Đồng bộ tuyệt đối giữa màn Giáo viên, Học sinh và Quản trị viên kể cả khi server chạy UTC+0 (Render).
 */
const formatDateTimeVN = (input) => {
  const d = toValidDate(input);
  if (!d) return "";
  const parts = {};
  for (const part of dateTimePartsFormatter.formatToParts(d)) {
    parts[part.type] = part.value;
  }
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.day}/${parts.month}/${parts.year} ${hour}:${parts.minute}`;
};

/**
 * Định dạng ngày chuẩn múi giờ Việt Nam (UTC+7): "DD/MM/YYYY"
 */
const formatDateVN = (input) => {
  const d = toValidDate(input);
  if (!d) return "";
  const parts = {};
  for (const part of datePartsFormatter.formatToParts(d)) {
    parts[part.type] = part.value;
  }
  return `${parts.day}/${parts.month}/${parts.year}`;
};

module.exports = {
  VN_TIMEZONE,
  formatDateTimeVN,
  formatDateVN,
};
