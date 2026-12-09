const detectImageMime = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a hoặc GIF89a
  if (buffer.length >= 6) {
    const header6 = buffer.subarray(0, 6).toString("ascii");
    if (header6 === "GIF87a" || header6 === "GIF89a") {
      return "image/gif";
    }
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
};

const isValidPdfBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) return false;
  return buffer.subarray(0, 16).toString("ascii").includes("%PDF-");
};

const isValidDocxBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  // DOCX là gói ZIP (OpenXML): PK\x03\x04 / PK\x05\x06 / PK\x07\x08
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06) ||
      (buffer[2] === 0x07 && buffer[3] === 0x08))
  );
};

const isValidUtf8TextBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;
  // Chặn file nhị phân giả mạo đuôi .txt (chứa byte NULL 0x00)
  if (buffer.includes(0x00)) return false;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    decoder.decode(buffer);
    return true;
  } catch {
    return false;
  }
};

const verifyFileMagicBytes = (buffer, ext) => {
  const normalizedExt = String(ext || "").toLowerCase();
  if (normalizedExt === "jpg" || normalizedExt === "jpeg") {
    return detectImageMime(buffer) === "image/jpeg";
  }
  if (normalizedExt === "png") {
    return detectImageMime(buffer) === "image/png";
  }
  if (normalizedExt === "webp") {
    return detectImageMime(buffer) === "image/webp";
  }
  if (normalizedExt === "gif") {
    return detectImageMime(buffer) === "image/gif";
  }
  if (normalizedExt === "pdf") {
    return isValidPdfBuffer(buffer);
  }
  if (normalizedExt === "docx") {
    return isValidDocxBuffer(buffer);
  }
  if (normalizedExt === "txt") {
    return isValidUtf8TextBuffer(buffer);
  }
  return false;
};

module.exports = {
  detectImageMime,
  isValidPdfBuffer,
  isValidDocxBuffer,
  isValidUtf8TextBuffer,
  verifyFileMagicBytes,
};
