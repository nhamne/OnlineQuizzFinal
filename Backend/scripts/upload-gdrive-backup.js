#!/usr/bin/env node
/**
 * Script đẩy bản sao lưu CSDL đã mã hóa (.sql.gz.enc) lên Google Drive cá nhân qua OAuth 2.0
 * và tự động xoay vòng giữ lại N bản mới nhất (mặc định 30 bản) để không tràn dung lượng Drive.
 * Không cần cài thêm bất kỳ thư viện npm ngoài nào (dùng sẵn fetch/fs/path của Node.js >= 18).
 */

const fs = require("fs");
const path = require("path");

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";

const getAccessToken = async ({ clientId, clientSecret, refreshToken }) => {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Không lấy được Google Access Token (HTTP ${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  if (!data?.access_token) {
    throw new Error("Phản hồi OAuth Google không chứa access_token");
  }
  return data.access_token;
};

const uploadEncryptedFileToDrive = async ({ accessToken, filePath, folderId }) => {
  const fileName = path.basename(filePath);
  const fileBuffer = fs.readFileSync(filePath);
  const boundary = `----OnlineQuizzBackupBoundary${Date.now().toString(16)}`;

  const metadata = {
    name: fileName,
    mimeType: "application/octet-stream",
    ...(folderId ? { parents: [folderId] } : {}),
  };

  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/octet-stream\r\n\r\n`,
    "utf-8",
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, "utf-8");
  const multipartBody = Buffer.concat([preamble, fileBuffer, epilogue]);

  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": String(multipartBody.length),
    },
    body: multipartBody,
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Tải file lên Google Drive thất bại (HTTP ${res.status}): ${errText.slice(0, 200)}`);
  }

  return await res.json();
};

const pruneOldBackupsOnDrive = async ({ accessToken, folderId, retentionCount }) => {
  const safeRetention = Math.max(1, Number(retentionCount) || 30);
  const qParts = ["trashed = false", "name contains 'onlinequizz_'", "name contains '.sql.gz.enc'"];
  if (folderId) {
    const escapedFolderId = folderId.replace(/'/g, "\\'");
    qParts.push(`'${escapedFolderId}' in parents`);
  }

  const params = new URLSearchParams({
    q: qParts.join(" and "),
    orderBy: "createdTime desc",
    pageSize: "100",
    fields: "files(id,name,createdTime)",
  });

  const listRes = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });

  if (!listRes.ok) {
    console.warn(`[GoogleDrive] Không thể đọc danh sách bản cũ để dọn dẹp (HTTP ${listRes.status})`);
    return 0;
  }

  const data = await listRes.json();
  const files = Array.isArray(data?.files) ? data.files : [];
  const expiredFiles = files.slice(safeRetention);

  let deleted = 0;
  for (const file of expiredFiles) {
    const delRes = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(file.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (delRes.ok || delRes.status === 204) {
      deleted += 1;
    }
  }
  return deleted;
};

const main = async () => {
  const filePath = process.argv[2] || process.env.BACKUP_FILE || "";
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`Không tìm thấy file backup cần tải lên: ${filePath || "(trống)"}`);
  }

  const clientId = (process.env.GDRIVE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GDRIVE_CLIENT_SECRET || "").trim();
  const refreshToken = (process.env.GDRIVE_REFRESH_TOKEN || "").trim();
  const folderId = (process.env.GDRIVE_FOLDER_ID || "").trim();
  const retentionCount = Number.parseInt(process.env.GDRIVE_RETENTION_COUNT || "30", 10) || 30;

  if (!clientId || !clientSecret || !refreshToken) {
    console.log(
      "[GoogleDrive] Bỏ qua bước đẩy Google Drive do chưa khai báo đủ GDRIVE_CLIENT_ID / GDRIVE_CLIENT_SECRET / GDRIVE_REFRESH_TOKEN trong GitHub Secrets (bản sao lưu trên GitHub Artifacts vẫn được giữ đầy đủ).",
    );
    return;
  }

  const accessToken = await getAccessToken({ clientId, clientSecret, refreshToken });
  const uploaded = await uploadEncryptedFileToDrive({ accessToken, filePath, folderId });
  const deletedCount = await pruneOldBackupsOnDrive({ accessToken, folderId, retentionCount });

  console.log(
    `[GoogleDrive] Đã tải thành công bản sao lưu mã hóa "${uploaded.name}" (ID: ${uploaded.id}, ${uploaded.size || "?"} bytes). Đã dọn ${deletedCount} bản cũ (giữ tối đa ${retentionCount} bản mới nhất).`,
  );
};

if (require.main === module) {
  main().catch((err) => {
    console.error(`[GoogleDrive] LỖI: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  getAccessToken,
  uploadEncryptedFileToDrive,
  pruneOldBackupsOnDrive,
};
