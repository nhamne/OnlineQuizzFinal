const crypto = require("crypto");
const ApiError = require("../helpers/apiError");

let S3Client = null;
let PutObjectCommand = null;
let DeleteObjectCommand = null;
let GetObjectCommand = null;
let ListObjectsV2Command = null;
let getSignedUrl = null;

try {
  const s3Pkg = require("@aws-sdk/client-s3");
  S3Client = s3Pkg.S3Client;
  PutObjectCommand = s3Pkg.PutObjectCommand;
  DeleteObjectCommand = s3Pkg.DeleteObjectCommand;
  GetObjectCommand = s3Pkg.GetObjectCommand;
  ListObjectsV2Command = s3Pkg.ListObjectsV2Command;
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
      cfg.endpoint.includes("localhost") ||
      cfg.endpoint.includes("127.0.0.1") ||
      cfg.endpoint.includes("supabase.co") ||
      cfg.endpoint.includes("backblazeb2.com"),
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

const buildMediaProxyPath = (key) => {
  const m = String(key || "").match(/^clean\/media\/(u\d+\/(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif))$/i);
  return m ? `/api/users/media/${m[1]}` : null;
};

const normalizeUserMediaUrl = (url) => {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  // Chuyển mọi URL cũ trỏ trực tiếp vào bucket Supabase private sang đường dẫn proxy an toàn /api/users/media/...
  const cleanMediaMatch = trimmed.match(
    /\/clean\/media\/(u\d+\/(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif))(?:[?#].*)?$/i,
  );
  if (cleanMediaMatch && trimmed.includes("supabase.co")) {
    return `/api/users/media/${cleanMediaMatch[1]}`;
  }
  return trimmed;
};

/**
 * Đọc nhị phân object từ Cloud Object Storage (dùng để proxy ảnh đại diện/bìa sạch từ bucket private).
 */
const getObjectBufferFromCloud = async (key) => {
  if (!key) return null;
  const handle = getS3Client();
  if (!handle || !GetObjectCommand) return null;

  try {
    const resp = await handle.client.send(
      new GetObjectCommand({
        Bucket: handle.cfg.bucket,
        Key: key,
      }),
    );
    if (!resp?.Body) return null;
    if (typeof resp.Body.transformToByteArray === "function") {
      const bytes = await resp.Body.transformToByteArray();
      return {
        buffer: Buffer.from(bytes),
        contentType: resp.ContentType || "image/webp",
      };
    }
    const chunks = [];
    for await (const chunk of resp.Body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return {
      buffer: Buffer.concat(chunks),
      contentType: resp.ContentType || "image/webp",
    };
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === "NoSuchKey") {
      return null;
    }
    console.warn(`[CloudStorage] Không thể đọc object ${key}:`, err?.message || err);
    return null;
  }
};

/**
 * Trích xuất object key từ URL công khai hoặc proxy path của Cloud Storage (dùng để xóa ảnh đại diện/bìa cũ).
 */
const extractCloudKeyFromPublicUrl = (url) => {
  if (!url || typeof url !== "string") return null;
  const proxyMatch = url.match(
    /\/api\/users\/media\/(u\d+\/(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif))(?:[?#].*)?$/i,
  );
  if (proxyMatch) {
    return `clean/media/${proxyMatch[1]}`;
  }
  const cleanMatch = url.match(
    /\/(clean\/media\/u\d+\/(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif))(?:[?#].*)?$/i,
  );
  if (cleanMatch) {
    return cleanMatch[1];
  }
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

let cachedUsage = null;
let cachedUsageAt = 0;
const USAGE_CACHE_TTL_MS = 60 * 1000;

/**
 * Thống kê dung lượng thực tế đang sử dụng và còn lại trên Cloud Object Storage (Supabase Storage / Cloudflare R2).
 */
const getCloudStorageUsage = async () => {
  const quotaMb = Math.max(
    1,
    Number.parseInt(String(process.env.CLOUD_STORAGE_QUOTA_MB || "1024"), 10) || 1024,
  );
  const quotaBytes = quotaMb * 1024 * 1024;
  const handle = getS3Client();

  if (!handle || !ListObjectsV2Command) {
    return {
      configured: false,
      provider: "not-configured",
      bucket: null,
      usedBytes: 0,
      quotaBytes,
      remainingBytes: quotaBytes,
      usedPercent: 0,
      objectCount: 0,
    };
  }

  if (cachedUsage && Date.now() - cachedUsageAt < USAGE_CACHE_TTL_MS) {
    return cachedUsage;
  }

  const { client, cfg } = handle;
  const provider = cfg.endpoint.includes("r2.cloudflarestorage.com")
    ? "Cloudflare R2"
    : cfg.endpoint.includes("supabase.co")
      ? "Supabase Storage"
      : "S3 Cloud Storage";

  let usedBytes = 0;
  let objectCount = 0;
  let continuationToken;
  let pages = 0;

  try {
    do {
      const resp = await client.send(
        new ListObjectsV2Command({
          Bucket: cfg.bucket,
          MaxKeys: 1000,
          ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
        }),
      );
      const contents = Array.isArray(resp.Contents) ? resp.Contents : [];
      for (const obj of contents) {
        usedBytes += Number(obj.Size || 0);
        objectCount += 1;
      }
      continuationToken = resp.IsTruncated ? resp.NextContinuationToken : undefined;
      pages += 1;
    } while (continuationToken && pages < 10);

    const remainingBytes = Math.max(0, quotaBytes - usedBytes);
    const usedPercent = Number(Math.min(100, (usedBytes / quotaBytes) * 100).toFixed(2));
    cachedUsage = {
      configured: true,
      provider,
      bucket: cfg.bucket,
      usedBytes,
      quotaBytes,
      remainingBytes,
      usedPercent,
      objectCount,
    };
    cachedUsageAt = Date.now();
    return cachedUsage;
  } catch (err) {
    console.warn("[CloudStorage] Không thể đọc dung lượng bucket:", err?.message || err);
    return {
      configured: true,
      provider,
      bucket: cfg.bucket,
      usedBytes: 0,
      quotaBytes,
      remainingBytes: quotaBytes,
      usedPercent: 0,
      objectCount: 0,
      error: true,
    };
  }
};

module.exports = {
  getStorageConfig,
  isCloudStorageConfigured,
  buildExamObjectKey,
  buildUserMediaObjectKey,
  buildMediaProxyPath,
  normalizeUserMediaUrl,
  uploadBufferToCloud,
  getObjectBufferFromCloud,
  deleteObjectFromCloud,
  extractCloudKeyFromPublicUrl,
  createSignedDownloadUrl,
  getCloudStorageUsage,
};
