const crypto = require("crypto");
const ApiError = require("../helpers/apiError");

let S3Client = null;
let PutObjectCommand = null;
let DeleteObjectCommand = null;
let GetObjectCommand = null;
let getSignedUrl = null;

try {
  const s3Pkg = require("@aws-sdk/client-s3");
  S3Client = s3Pkg.S3Client;
  PutObjectCommand = s3Pkg.PutObjectCommand;
  DeleteObjectCommand = s3Pkg.DeleteObjectCommand;
  GetObjectCommand = s3Pkg.GetObjectCommand;
  const presigner = require("@aws-sdk/s3-request-presigner");
  getSignedUrl = presigner.getSignedUrl;
} catch {
  S3Client = null;
}

const getStorageConfig = () => {
  const endpoint = String(process.env.CLOUD_STORAGE_ENDPOINT || "")
    .trim()
    .replace(/\/+$/, "");
  const region = String(process.env.CLOUD_STORAGE_REGION || "auto").trim();
  const accessKeyId = String(
    process.env.CLOUD_STORAGE_ACCESS_KEY_ID || "",
  ).trim();
  const secretAccessKey = String(
    process.env.CLOUD_STORAGE_SECRET_ACCESS_KEY || "",
  ).trim();
  const bucket = String(process.env.CLOUD_STORAGE_BUCKET || "").trim();
  const publicUrl = String(process.env.CLOUD_STORAGE_PUBLIC_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const required =
    String(process.env.CLOUD_STORAGE_REQUIRED || "")
      .trim()
      .toLowerCase() === "true";

  const configured = Boolean(
    S3Client && endpoint && accessKeyId && secretAccessKey && bucket,
  );

  return {
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl,
    required,
    configured,
  };
};

let cachedClient = null;
let cachedClientKey = "";

const getS3Client = () => {
  const cfg = getStorageConfig();
  if (!cfg.configured) return null;

  const key = `${cfg.endpoint}|${cfg.region}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (cachedClient && cachedClientKey === key) {
    return { client: cachedClient, cfg };
  }

  cachedClient = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle:
      cfg.endpoint.includes("localhost") || cfg.endpoint.includes("127.0.0.1"),
  });
  cachedClientKey = key;
  return { client: cachedClient, cfg };
};

const isCloudStorageConfigured = () => getStorageConfig().configured;

const buildDatePrefix = () => {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}/${m}`;
};

const sanitizeExt = (ext) =>
  String(ext || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10) || "bin";

/**
 * Tạo object key ngẫu nhiên theo chuẩn UUID (tuyệt đối không dùng tên file gốc của người dùng -> chống Path Traversal).
 */
const buildExamObjectKey = (zone, ext) => {
  const safeZone = zone === "clean" ? "clean" : "quarantine";
  return `${safeZone}/exams/${buildDatePrefix()}/${crypto.randomUUID()}.${sanitizeExt(ext)}`;
};

const buildUserMediaObjectKey = (userId, type, ext) => {
  const safeType = type === "cover" ? "cover" : "avatar";
  return `clean/media/u${Number(userId)}/${safeType}-${crypto.randomUUID()}.${sanitizeExt(ext)}`;
};

/**
 * Tải buffer lên Cloud Object Storage (Cloudflare R2 / AWS S3 tương thích).
 * - Tệp đề thi luôn gắn ContentDisposition: attachment (cấm trình duyệt mở thực thi inline).
 * - Kèm metadata sha256 và zone để phục vụ Audit Trail.
 */
const uploadBufferToCloud = async ({
  key,
  buffer,
  contentType = "application/octet-stream",
  isInlineMedia = false,
  metadata = {},
}) => {
  const handle = getS3Client();
  if (!handle) {
    const cfg = getStorageConfig();
    if (cfg.required) {
      throw new ApiError(
        503,
        "Cloud Object Storage (Cloudflare R2 / S3) chưa được cấu hình trên máy chủ.",
      );
    }
    return {
      stored: false,
      provider: "not-configured",
      key: null,
      publicUrl: null,
    };
  }

  const { client, cfg } = handle;
  const safeMetadata = {};
  for (const [k, v] of Object.entries(metadata || {})) {
    if (v !== undefined && v !== null) {
      safeMetadata[
        String(k)
          .toLowerCase()
          .replace(/[^a-z0-9-_]/g, "")
      ] = String(v).slice(0, 200);
    }
  }

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      ContentDisposition: isInlineMedia ? "inline" : "attachment",
      CacheControl: isInlineMedia
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
      Metadata: safeMetadata,
    }),
  );

  const publicUrl =
    isInlineMedia && cfg.publicUrl ? `${cfg.publicUrl}/${key}` : null;

  return {
    stored: true,
    provider: cfg.endpoint.includes("r2.cloudflarestorage.com")
      ? "cloudflare-r2"
      : "s3-compatible",
    bucket: cfg.bucket,
    key,
    publicUrl,
  };
};

/**
 * Xóa object khỏi Cloud Object Storage (dùng khi dọn tệp bẩn ở vùng quarantine hoặc xóa ảnh cũ).
 */
const deleteObjectFromCloud = async (key) => {
  if (!key) return false;
  const handle = getS3Client();
  if (!handle) return false;

  try {
    await handle.client.send(
      new DeleteObjectCommand({
        Bucket: handle.cfg.bucket,
        Key: key,
      }),
    );
    return true;
  } catch (err) {
    console.warn(
      `[CloudStorage] Không thể xóa object ${key}:`,
      err?.message || err,
    );
    return false;
  }
};

/**
 * Trích xuất object key từ URL công khai của Cloud Storage (dùng để xóa ảnh đại diện/bìa cũ).
 */
const extractCloudKeyFromPublicUrl = (url) => {
  if (!url || typeof url !== "string") return null;
  const cfg = getStorageConfig();
  if (!cfg.publicUrl || !url.startsWith(`${cfg.publicUrl}/`)) return null;
  return url.slice(cfg.publicUrl.length + 1) || null;
};

/**
 * Tạo Signed URL thời hạn ngắn (mặc định 5 phút) cho tệp Private trên Cloud Storage.
 */
const createSignedDownloadUrl = async (key, expiresInSeconds = 300) => {
  const handle = getS3Client();
  if (!handle || !getSignedUrl || !key) return null;
  return await getSignedUrl(
    handle.client,
    new GetObjectCommand({
      Bucket: handle.cfg.bucket,
      Key: key,
      ResponseContentDisposition: "attachment",
    }),
    { expiresIn: expiresInSeconds },
  );
};

module.exports = {
  getStorageConfig,
  isCloudStorageConfigured,
  buildExamObjectKey,
  buildUserMediaObjectKey,
  uploadBufferToCloud,
  deleteObjectFromCloud,
  extractCloudKeyFromPublicUrl,
  createSignedDownloadUrl,
};
