const zlib = require("zlib");
const ApiError = require("./apiError");
const { detectImageMime, isValidUtf8TextBuffer } = require("./fileSignature");

let sharpLib = null;
try {
  sharpLib = require("sharp");
} catch {
  sharpLib = null;
}

const MAX_ZIP_ENTRIES = 500;
const MAX_SINGLE_ENTRY_UNCOMPRESSED_BYTES = 25 * 1024 * 1024; // 25MB
const MAX_TOTAL_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50MB
const MAX_COMPRESSION_RATIO = 100;
const MAX_XML_INSPECT_BYTES = 4 * 1024 * 1024; // 4MB per XML entry
const MAX_IMAGE_PIXELS = 40_000_000; // Chống Decompression / Pixel Bomb (40MP)

const FORBIDDEN_DOCX_ENTRY_EXTS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "ps1",
  "vbs",
  "vbe",
  "js",
  "jse",
  "wsf",
  "sh",
  "php",
  "phtml",
  "jsp",
  "asp",
  "aspx",
  "scr",
  "msi",
  "jar",
  "com",
  "hta",
  "svg",
  "html",
  "htm",
]);

const throwFileSecurityError = (code, message, statusCode = 400, meta = {}) => {
  throw new ApiError(statusCode, message, code, { securityRule: code, ...meta });
};

/**
 * Đọc ZIP End-of-Central-Directory (EOCD) từ cuối buffer.
 */
const findZipEocdOffset = (buffer) => {
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
};

/**
 * Giải nén an toàn 1 entry nhỏ trong ZIP với giới hạn dung lượng cứng (chống ZIP Bomb).
 */
const safeReadZipEntryUtf8 = (buffer, entry, maxBytes = MAX_XML_INSPECT_BYTES) => {
  const lh = entry.localHeaderOffset;
  if (lh < 0 || lh + 30 > buffer.length) {
    throwFileSecurityError(
      "DOCX_CORRUPT_LOCAL_HEADER",
      "Cấu trúc tệp DOCX bị hỏng hoặc bị chỉnh sửa bất thường.",
    );
  }
  if (buffer.readUInt32LE(lh) !== 0x04034b50) {
    throwFileSecurityError(
      "DOCX_INVALID_LOCAL_HEADER",
      "Tệp giả mạo chữ ký DOCX/ZIP: header nội bộ không hợp lệ.",
    );
  }

  const nameLen = buffer.readUInt16LE(lh + 26);
  const extraLen = buffer.readUInt16LE(lh + 28);
  const dataStart = lh + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataStart > buffer.length || dataEnd > buffer.length) {
    throwFileSecurityError(
      "DOCX_TRUNCATED_ENTRY",
      "Dữ liệu nén bên trong tệp DOCX không toàn vẹn.",
    );
  }

  const rawSlice = buffer.subarray(dataStart, dataEnd);
  if (entry.compressionMethod === 0) {
    if (rawSlice.length > maxBytes) {
      throwFileSecurityError(
        "DOCX_XML_OVERSIZED",
        "Tệp XML bên trong DOCX vượt quá kích thước an toàn cho phép.",
      );
    }
    return rawSlice.toString("utf-8");
  }

  if (entry.compressionMethod === 8) {
    try {
      const inflated = zlib.inflateRawSync(rawSlice, { maxOutputLength: maxBytes });
      return inflated.toString("utf-8");
    } catch {
      throwFileSecurityError(
        "DOCX_ZIP_BOMB_OR_CORRUPT",
        "Phát hiện tệp DOCX có dấu hiệu nén bất thường (ZIP Bomb) hoặc dữ liệu hỏng.",
      );
    }
  }

  throwFileSecurityError(
    "DOCX_UNSUPPORTED_COMPRESSION",
    "Tệp DOCX sử dụng thuật toán nén không được hỗ trợ an toàn.",
  );
};

/**
 * Kiểm tra sâu tệp DOCX (chống giả mạo 4 byte đầu PK.., chống ZIP Bomb, Macro VBA, XXE, Remote Template Injection, Polyglot).
 */
const inspectDocxBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 30) {
    throwFileSecurityError("DOCX_TOO_SMALL", "Tệp DOCX rỗng hoặc không hợp lệ.");
  }

  if (
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    throwFileSecurityError(
      "DOCX_INVALID_SIGNATURE",
      "Chữ ký nhị phân tệp không khớp định dạng .DOCX hợp lệ.",
    );
  }

  const eocdOffset = findZipEocdOffset(buffer);
  if (eocdOffset === -1) {
    throwFileSecurityError(
      "DOCX_FAKE_HEADER",
      "Phát hiện tệp giả mạo định dạng .DOCX (chỉ giống byte đầu nhưng không có cấu trúc nén OpenXML hợp lệ).",
    );
  }

  const commentLen = buffer.readUInt16LE(eocdOffset + 20);
  const expectedZipEnd = eocdOffset + 22 + commentLen;
  if (buffer.length - expectedZipEnd > 256) {
    throwFileSecurityError(
      "DOCX_POLYGLOT_TRAILING_DATA",
      "Phát hiện dữ liệu lạ nối sau cấu trúc tệp DOCX (nghi vấn tệp Polyglot chứa mã ẩn).",
    );
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0 || totalEntries > MAX_ZIP_ENTRIES) {
    throwFileSecurityError(
      "DOCX_ZIP_ENTRY_LIMIT",
      `Tệp DOCX có số lượng thành phần nén bất thường (${totalEntries} mục, giới hạn tối đa ${MAX_ZIP_ENTRIES}).`,
    );
  }

  if (cdOffset + cdSize > eocdOffset) {
    throwFileSecurityError(
      "DOCX_CORRUPT_CENTRAL_DIR",
      "Cấu trúc mục lục nén của tệp DOCX bị hỏng hoặc cố tình giả mạo.",
    );
  }

  const entries = [];
  const entryMap = new Map();
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > cdOffset + cdSize || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throwFileSecurityError(
        "DOCX_INVALID_CENTRAL_DIR_ENTRY",
        "Cấu trúc thành phần bên trong tệp DOCX không hợp lệ.",
      );
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const entryCommentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > cdOffset + cdSize) {
      throwFileSecurityError("DOCX_CORRUPT_ENTRY_NAME", "Tên thành phần trong DOCX bị lỗi.");
    }

    const fileName = buffer.subarray(nameStart, nameEnd).toString("utf-8");
    const lowerName = fileName.toLowerCase();

    // Chống ZIP Slip / Path Traversal
    if (
      fileName.includes("\0") ||
      fileName.includes("..") ||
      fileName.startsWith("/") ||
      fileName.startsWith("\\") ||
      /^[a-zA-Z]:/.test(fileName)
    ) {
      throwFileSecurityError(
        "DOCX_ZIP_SLIP",
        "Phát hiện đường dẫn nguy hiểm (Path Traversal / ZIP Slip) bên trong tệp DOCX.",
      );
    }

    // Chống ZIP Bomb
    if (uncompressedSize > MAX_SINGLE_ENTRY_UNCOMPRESSED_BYTES) {
      throwFileSecurityError(
        "DOCX_ZIP_BOMB_ENTRY",
        "Thành phần bên trong tệp DOCX vượt quá giới hạn dung lượng an toàn (nghi vấn ZIP Bomb).",
      );
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throwFileSecurityError(
        "DOCX_ZIP_BOMB_TOTAL",
        "Tổng dung lượng giải nén của tệp DOCX vượt quá 50MB (nghi vấn tấn công ZIP Bomb).",
      );
    }
    if (
      compressedSize > 0 &&
      uncompressedSize > 100 * 1024 &&
      uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO
    ) {
      throwFileSecurityError(
        "DOCX_ZIP_BOMB_RATIO",
        "Tỷ lệ nén của tệp DOCX cao bất thường (nghi vấn tấn công ZIP Bomb).",
      );
    }

    // Chặn Macro VBA, ActiveX, đối tượng nhúng & file thực thi bên trong DOCX
    if (
      lowerName.includes("vbaproject") ||
      lowerName.includes("vbadata") ||
      lowerName.includes("activex/") ||
      lowerName.includes("word/embeddings/") ||
      lowerName.endsWith(".bin")
    ) {
      throwFileSecurityError(
        "DOCX_MACRO_OR_EMBEDDED_BLOCKED",
        "Tệp DOCX chứa Macro VBA / ActiveX hoặc đối tượng nhúng nguy hiểm nên đã bị hệ thống chặn.",
      );
    }

    const ext = lowerName.includes(".") ? lowerName.split(".").pop() : "";
    if (ext && FORBIDDEN_DOCX_ENTRY_EXTS.has(ext)) {
      throwFileSecurityError(
        "DOCX_FORBIDDEN_INNER_FILE",
        `Tệp DOCX chứa thành phần thực thi/script bị cấm (.${ext}).`,
      );
    }

    const entry = {
      fileName,
      lowerName,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    };
    entries.push(entry);
    entryMap.set(lowerName, entry);

    cursor = nameEnd + extraLen + entryCommentLen;
  }

  // Bắt buộc phải có đủ 3 tệp cấu trúc chuẩn của Microsoft Word OpenXML
  const requiredEntries = ["[content_types].xml", "_rels/.rels", "word/document.xml"];
  for (const reqName of requiredEntries) {
    if (!entryMap.has(reqName)) {
      throwFileSecurityError(
        "DOCX_MISSING_OPENXML_CORE",
        "Tệp nén không đúng cấu trúc tài liệu Word (.docx) chuẩn (thiếu thành phần OpenXML bắt buộc).",
      );
    }
  }

  // Kiểm tra nội dung XML cốt lõi: chống XXE, chống chèn mã thực thi, chống Remote Template Injection
  const xmlEntriesToCheck = entries.filter(
    (e) =>
      e.lowerName === "[content_types].xml" ||
      e.lowerName === "_rels/.rels" ||
      e.lowerName === "word/document.xml" ||
      e.lowerName.endsWith(".rels"),
  );

  for (const xmlEntry of xmlEntriesToCheck) {
    const xmlText = safeReadZipEntryUtf8(buffer, xmlEntry);

    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xmlText)) {
      throwFileSecurityError(
        "DOCX_XXE_BLOCKED",
        "Phát hiện khai báo XML nguy hiểm (XXE / XML Entity Injection) bên trong tệp DOCX.",
      );
    }

    if (xmlEntry.lowerName === "word/document.xml") {
      if (!/<(?:w:)?document\b/i.test(xmlText)) {
        throwFileSecurityError(
          "DOCX_INVALID_DOCUMENT_XML",
          "Nội dung word/document.xml không đúng chuẩn tài liệu Word hợp lệ.",
        );
      }
    }

    if (xmlEntry.lowerName.endsWith(".rels")) {
      // Chặn Remote Template Injection / OLE External Exploit (Follina / CVE-2017-0199)
      if (
        /TargetMode\s*=\s*["']External["']/i.test(xmlText) &&
        /(?:attachedTemplate|oleObject|mhtml|ms-msdt:|file:|smb:|javascript:|\\\\)/i.test(
          xmlText,
        )
      ) {
        throwFileSecurityError(
          "DOCX_EXTERNAL_TEMPLATE_BLOCKED",
          "Phát hiện liên kết tải mã/template từ xa nguy hiểm bên trong tệp DOCX.",
        );
      }
    }
  }

  return {
    verified: true,
    format: "docx",
    entryCount: entries.length,
    totalUncompressedBytes: totalUncompressed,
  };
};

/**
 * Kiểm tra sâu tệp PDF: header đầu tệp, cấu trúc đối tượng, footer %%EOF (chống Polyglot) và chặn active JS/Launch/XFA.
 */
const inspectPdfBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 32) {
    throwFileSecurityError("PDF_TOO_SMALL", "Tệp PDF rỗng hoặc không hợp lệ.");
  }

  const headText = buffer.subarray(0, 32).toString("latin1");
  if (!/^\s*%PDF-[12]\.\d/.test(headText)) {
    throwFileSecurityError(
      "PDF_INVALID_HEADER",
      "Chữ ký đầu tệp không đúng chuẩn PDF hợp lệ.",
    );
  }

  const fullLatin1 = buffer.toString("latin1");
  const lastEofIdx = fullLatin1.lastIndexOf("%%EOF");
  if (lastEofIdx === -1) {
    throwFileSecurityError(
      "PDF_MISSING_EOF",
      "Tệp PDF thiếu cấu trúc kết thúc chuẩn (%%EOF) — nghi vấn tệp giả mạo hoặc hỏng.",
    );
  }

  const trailingAfterEof = fullLatin1.slice(lastEofIdx + 5).trim();
  if (trailingAfterEof.length > 1024) {
    throwFileSecurityError(
      "PDF_POLYGLOT_TRAILING_DATA",
      "Phát hiện dữ liệu lạ nối sau phần kết thúc của tệp PDF (nghi vấn tệp Polyglot).",
    );
  }

  if (!/\bendobj\b/.test(fullLatin1) || !/(?:startxref|\/XRef\b)/.test(fullLatin1)) {
    throwFileSecurityError(
      "PDF_INVALID_STRUCTURE",
      "Cấu trúc đối tượng bên trong tệp PDF không hợp lệ (có thể chỉ giả mạo chuỗi %PDF- ở đầu tệp).",
    );
  }

  const dangerousPdfRules = [
    { code: "PDF_JAVASCRIPT_BLOCKED", regex: /\/JavaScript\b/i, label: "JavaScript nhúng" },
    {
      code: "PDF_JS_ACTION_BLOCKED",
      regex: /\/JS\s*(?:\(|<|\d+\s+\d+\s+R)/i,
      label: "mã kịch bản JS",
    },
    { code: "PDF_LAUNCH_BLOCKED", regex: /\/Launch\b/i, label: "lệnh thực thi Launch" },
    { code: "PDF_EMBEDDED_FILE_BLOCKED", regex: /\/EmbeddedFile\b/i, label: "tệp đính kèm ẩn" },
    { code: "PDF_RICHMEDIA_BLOCKED", regex: /\/RichMedia\b/i, label: "đối tượng RichMedia" },
    { code: "PDF_XFA_BLOCKED", regex: /\/XFA\b/i, label: "biểu mẫu XFA động" },
    { code: "PDF_SUBMITFORM_BLOCKED", regex: /\/SubmitForm\b/i, label: "lệnh gửi dữ liệu ra ngoài" },
    { code: "PDF_IMPORTDATA_BLOCKED", regex: /\/ImportData\b/i, label: "lệnh nạp dữ liệu ngoài" },
  ];

  for (const rule of dangerousPdfRules) {
    if (rule.regex.test(fullLatin1)) {
      throwFileSecurityError(
        rule.code,
        `Tệp PDF chứa thành phần động nguy hiểm (${rule.label}) nên đã bị hệ thống chặn.`,
      );
    }
  }

  return { verified: true, format: "pdf" };
};

/**
 * Kiểm tra cấu trúc ảnh (đầu + cuối chống Polyglot) và tái mã hóa sạch (CDR) bằng sharp.
 */
const inspectAndSanitizeImageBuffer = async (
  buffer,
  expectedMime,
  {
    maxWidth = 2400,
    maxHeight = 2400,
    outputFormat = null,
    quality = 86,
  } = {},
) => {
  const detectedMime = detectImageMime(buffer);
  const normalizedExpected = expectedMime === "image/jpg" ? "image/jpeg" : expectedMime;
  if (!detectedMime || (normalizedExpected && detectedMime !== normalizedExpected)) {
    throwFileSecurityError(
      "IMAGE_INVALID_SIGNATURE",
      "Chữ ký nhị phân ảnh không khớp định dạng khai báo (chỉ hỗ trợ JPG, PNG, WebP, GIF).",
    );
  }

  // Kiểm tra cấu trúc kết thúc tệp ảnh (chống ảnh Polyglot nối đuôi mã độc sau EOF)
  if (detectedMime === "image/png") {
    const iendMarker = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
    const iendIdx = buffer.indexOf(iendMarker);
    if (iendIdx === -1) {
      throwFileSecurityError(
        "PNG_MISSING_IEND",
        "Tệp PNG không có cấu trúc kết thúc chuẩn (IEND) — nghi vấn tệp giả mạo.",
      );
    }
    if (buffer.length - (iendIdx + iendMarker.length) > 128) {
      throwFileSecurityError(
        "PNG_POLYGLOT_TRAILING_DATA",
        "Phát hiện dữ liệu lạ nối sau phần kết thúc của ảnh PNG (nghi vấn tệp Polyglot).",
      );
    }
  } else if (detectedMime === "image/jpeg") {
    const eoiIdx = buffer.lastIndexOf(Buffer.from([0xff, 0xd9]));
    if (eoiIdx === -1) {
      throwFileSecurityError(
        "JPEG_MISSING_EOI",
        "Tệp JPEG không có cấu trúc kết thúc chuẩn (EOI) — nghi vấn tệp giả mạo.",
      );
    }
    if (buffer.length - (eoiIdx + 2) > 256) {
      throwFileSecurityError(
        "JPEG_POLYGLOT_TRAILING_DATA",
        "Phát hiện dữ liệu lạ nối sau phần kết thúc của ảnh JPEG (nghi vấn tệp Polyglot).",
      );
    }
  } else if (detectedMime === "image/webp") {
    const riffSize = buffer.readUInt32LE(4) + 8;
    if (Math.abs(buffer.length - riffSize) > 128) {
      throwFileSecurityError(
        "WEBP_INVALID_RIFF_SIZE",
        "Kích thước cấu trúc RIFF của ảnh WebP không khớp — nghi vấn tệp bị chèn mã lạ.",
      );
    }
  }

  if (!sharpLib) {
    return {
      buffer,
      mimeType: detectedMime,
      sanitizedWithCdr: false,
    };
  }

  // Kỹ thuật CDR (Content Disarm & Reconstruction): giải mã hoàn toàn pixel & tái mã hóa thành ảnh sạch mới
  try {
    let pipeline = sharpLib(buffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      failOn: "error",
    }).rotate();

    const meta = await pipeline.metadata();
    if (!meta?.width || !meta?.height) {
      throwFileSecurityError(
        "IMAGE_UNREADABLE_PIXELS",
        "Không thể giải mã cấu trúc điểm ảnh hợp lệ từ tệp tải lên.",
      );
    }

    if (meta.width > maxWidth || meta.height > maxHeight) {
      pipeline = pipeline.resize({
        width: maxWidth,
        height: maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    const targetFmt =
      outputFormat ||
      (detectedMime === "image/png"
        ? "png"
        : detectedMime === "image/webp"
          ? "webp"
          : "jpeg");

    let cleanBuffer;
    let outMime;
    if (targetFmt === "webp") {
      cleanBuffer = await pipeline.webp({ quality }).toBuffer();
      outMime = "image/webp";
    } else if (targetFmt === "png") {
      cleanBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
      outMime = "image/png";
    } else {
      cleanBuffer = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
      outMime = "image/jpeg";
    }

    return {
      buffer: cleanBuffer,
      mimeType: outMime,
      width: meta.width,
      height: meta.height,
      sanitizedWithCdr: true,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throwFileSecurityError(
      "IMAGE_CDR_DECODE_FAILED",
      "Tệp ảnh bị lỗi cấu trúc hoặc chứa dữ liệu không hợp lệ (không thể tái mã hóa an toàn).",
    );
  }
};

/**
 * Kiểm tra sâu tệp văn bản .TXT (UTF-8 hợp lệ, không null-byte, không phải mã nguồn/script thực thi giả danh).
 */
const inspectTxtBuffer = (buffer) => {
  if (!isValidUtf8TextBuffer(buffer)) {
    throwFileSecurityError(
      "TXT_INVALID_UTF8",
      "Nội dung tệp không phải văn bản UTF-8 hợp lệ (phát hiện dữ liệu nhị phân giả mạo .TXT).",
    );
  }

  const text = buffer.toString("utf-8");
  const trimmedStart = text.trimStart().slice(0, 512);
  if (/^(?:<\?php|#!\/|<!doctype\s+html|<html\b|<script\b|<svg\b)/i.test(trimmedStart)) {
    throwFileSecurityError(
      "TXT_DISGUISED_SCRIPT_OR_HTML",
      "Tệp .TXT chứa mã nguồn thực thi hoặc tài liệu HTML/SVG không hợp lệ cho đề thi.",
    );
  }

  // Đếm ký tự điều khiển nhị phân bất thường (ngoại trừ \t, \n, \r)
  let controlCount = 0;
  const sampleLen = Math.min(text.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    const code = text.charCodeAt(i);
    if ((code >= 1 && code <= 8) || (code >= 14 && code <= 31)) {
      controlCount++;
    }
  }
  if (sampleLen > 0 && controlCount / sampleLen > 0.02) {
    throwFileSecurityError(
      "TXT_BINARY_CONTROL_CHARS",
      "Tệp .TXT chứa quá nhiều ký tự điều khiển nhị phân bất thường.",
    );
  }

  return { verified: true, format: "txt" };
};

module.exports = {
  inspectDocxBuffer,
  inspectPdfBuffer,
  inspectAndSanitizeImageBuffer,
  inspectTxtBuffer,
};
