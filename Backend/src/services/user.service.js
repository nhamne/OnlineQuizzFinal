const fs = require("fs");
const path = require("path");
const prisma = require("../config/db");
const bcrypt = require("bcrypt");
const ApiError = require("../helpers/apiError");
const { validatePasswordByRole } = require("../helpers/passwordPolicy");
const {
  normalizeAndValidateEmail,
  normalizeAndValidateVNPhone,
  validateNamePart,
} = require("../helpers/inputValidation");
const { assertDeliverableEmail } = require("../helpers/emailValidator");
const emailOtpService = require("./emailOtp.service");
const { detectImageMime } = require("../helpers/fileSignature");
const { inspectAndSanitizeImageBuffer } = require("../helpers/deepFileValidator");
const { scanUploadedBuffer } = require("./malwareScan.service");
const {
  buildUserMediaObjectKey,
  buildMediaProxyPath,
  normalizeUserMediaUrl,
  uploadBufferToCloud,
  deleteObjectFromCloud,
  extractCloudKeyFromPublicUrl,
  getStorageConfig,
} = require("./cloudStorage.service");
const { writeAuditLog } = require("./auditLog.service");
const {
  setPasswordCompliance,
  buildUserSecurityMeta,
  assertPasswordNotReused,
  recordPasswordHistoryTx,
} = require("../helpers/passwordHistory");

const MAX_MEDIA_BYTES = 500 * 1024; // 500KB sau giải mã Base64 để lưu bền vững vào DB trên PaaS

const UPLOADS_USERS_DIR = path.join(__dirname, "../../uploads/users");
const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const safeDeleteLocalUpload = (relativeUrl) => {
  if (!relativeUrl || typeof relativeUrl !== "string") return;
  if (!relativeUrl.startsWith("/uploads/users/")) return;
  const filename = path.basename(relativeUrl);
  const fullPath = path.join(UPLOADS_USERS_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Ignore file cleanup failure
  }
};

const formatProfile = (user) => ({
  id: user.id,
  email: user.email,
  first_name: user.first_name || "",
  last_name: user.last_name || "",
  fullName: [user.last_name, user.first_name].filter(Boolean).join(" ").trim() || user.email,
  phone: user.phone || "",
  role: user.role || "student",
  birthday: user.birthday ? user.birthday.toISOString().slice(0, 10) : null,
  gender: user.gender || "male",
  avatar_url: normalizeUserMediaUrl(user.avatar_url),
  cover_url: normalizeUserMediaUrl(user.cover_url),
  is_active: user.is_active !== false,
  created_at: user.created_at ? user.created_at.toISOString() : null,
  ...buildUserSecurityMeta(user),
});

const getProfile = async (userId) => {
  const user = await prisma.users.findUnique({
    where: { id: Number(userId) },
  });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");
  return formatProfile(user);
};

const updateProfile = async (userId, payload) => {
  const id = Number(userId);
  const existing = await prisma.users.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Không tìm thấy người dùng");

  const lastName = validateNamePart(
    payload?.last_name !== undefined ? payload.last_name : existing.last_name || "",
    "Họ và tên đệm",
    false,
  );
  const firstName = validateNamePart(
    payload?.first_name !== undefined ? payload.first_name : existing.first_name || "",
    "Tên",
    !lastName,
  );
  const email = normalizeAndValidateEmail(
    payload?.email !== undefined ? payload.email : existing.email,
    "Email",
  );
  const phone = normalizeAndValidateVNPhone(
    payload?.phone !== undefined ? payload.phone : existing.phone || "",
  );
  const gender =
    typeof payload?.gender === "string" && payload.gender.trim()
      ? payload.gender.trim().slice(0, 10)
      : existing.gender || null;

  if (!firstName && !lastName) {
    throw new ApiError(400, "Vui lòng nhập họ và tên");
  }

  let birthday = existing.birthday;
  if (payload?.birthday !== undefined) {
    if (!payload.birthday) {
      birthday = null;
    } else {
      const parsed = new Date(payload.birthday);
      if (Number.isNaN(parsed.getTime())) {
        throw new ApiError(400, "Ngày sinh không hợp lệ");
      }
      birthday = parsed;
    }
  }

  if (email !== existing.email) {
    await assertDeliverableEmail(email, "Email");
    const dupEmail = await prisma.users.findUnique({ where: { email } });
    if (dupEmail && dupEmail.id !== id) {
      throw new ApiError(400, "Email này đã được sử dụng bởi tài khoản khác");
    }
  }

  if (phone && phone !== existing.phone) {
    const dupPhone = await prisma.users.findUnique({ where: { phone } });
    if (dupPhone && dupPhone.id !== id) {
      throw new ApiError(400, "Số điện thoại này đã được sử dụng bởi tài khoản khác");
    }
  }

  const updated = await prisma.users.update({
    where: { id },
    data: {
      first_name: firstName.slice(0, 50),
      last_name: lastName.slice(0, 50),
      email,
      phone,
      birthday,
      gender,
    },
  });

  return formatProfile(updated);
};

const sendChangePasswordOtp = async (userId, currentPassword, newPassword) => {
  const id = Number(userId);
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới");
  }

  const user = await prisma.users.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");

  validatePasswordByRole(newPassword, user.role);

  const isMatch = await bcrypt.compare(String(currentPassword), user.password);
  if (!isMatch) {
    throw new ApiError(400, "Mật khẩu hiện tại không chính xác");
  }

  await assertPasswordNotReused(user, newPassword);

  const recipientName =
    [user.last_name, user.first_name].filter(Boolean).join(" ").trim() || user.email;
  const otpInfo = await emailOtpService.issueEmailOtp({
    purpose: "change_password",
    email: user.email,
    recipientName,
  });

  return {
    message: `Đã gửi mã xác nhận OTP 6 chữ số tới ${otpInfo.maskedEmail} (hiệu lực 5 phút).`,
    ...otpInfo,
  };
};

const changePassword = async (userId, currentPassword, newPassword, otp) => {
  const id = Number(userId);
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới");
  }

  const user = await prisma.users.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");

  validatePasswordByRole(newPassword, user.role);

  const isMatch = await bcrypt.compare(String(currentPassword), user.password);
  if (!isMatch) {
    throw new ApiError(400, "Mật khẩu hiện tại không chính xác");
  }

  await assertPasswordNotReused(user, newPassword);

  await emailOtpService.verifyEmailOtp({
    purpose: "change_password",
    email: user.email,
    otp,
    consume: true,
  });

  const hashedPassword = await bcrypt.hash(String(newPassword), 10);
  await prisma.$transaction(async (tx) => {
    await recordPasswordHistoryTx(tx, id, user.password);
    await tx.users.update({
      where: { id },
      data: {
        password: hashedPassword,
        password_changed_at: new Date(),
        refresh_token: null,
      },
    });
  });

  setPasswordCompliance(id, false, []);
  return { message: "Xác thực OTP và đổi mật khẩu thành công!", email: user.email, role: user.role };
};

const updateUserMedia = async (userId, type, imageData, req = null) => {
  const id = Number(userId);
  if (type !== "avatar" && type !== "cover") {
    throw new ApiError(400, "Loại ảnh không hợp lệ (chỉ hỗ trợ avatar hoặc cover)");
  }

  const existing = await prisma.users.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Không tìm thấy người dùng");

  const columnName = type === "avatar" ? "avatar_url" : "cover_url";
  const oldUrl = existing[columnName];

  // Xóa ảnh về mặc định nếu imageData rỗng/null
  if (!imageData) {
    const updated = await prisma.users.update({
      where: { id },
      data: { [columnName]: null },
    });
    safeDeleteLocalUpload(oldUrl);
    const oldCloudKey = extractCloudKeyFromPublicUrl(oldUrl);
    if (oldCloudKey) {
      await deleteObjectFromCloud(oldCloudKey);
    }
    return formatProfile(updated);
  }

  if (typeof imageData !== "string") {
    throw new ApiError(400, "Dữ liệu ảnh không hợp lệ");
  }

  const match = imageData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new ApiError(400, "Định dạng ảnh không hợp lệ. Vui lòng chọn file JPG, PNG hoặc WebP.");
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    throw new ApiError(400, "Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF");
  }

  const rawBuffer = Buffer.from(match[2], "base64");
  if (rawBuffer.length === 0) {
    throw new ApiError(400, "File ảnh trống hoặc không hợp lệ");
  }
  if (rawBuffer.length > 5 * 1024 * 1024) {
    throw new ApiError(400, "Dung lượng tệp ảnh gốc vượt quá giới hạn 5MB.");
  }

  const normalizedClaimedMime = mime === "image/jpg" ? "image/jpeg" : mime;
  let cleanBuffer;
  let cleanMime;

  try {
    // 1. Quét mã độc sơ bộ trước khi giải mã ảnh
    await scanUploadedBuffer(rawBuffer, { ext, fileName: `${type}.${ext}` });

    // 2. Kiểm tra sâu cấu trúc EOF chống Polyglot + CDR tái mã hóa thành WebP sạch bằng sharp (xóa sạch EXIF/payload ẩn)
    const cdr = await inspectAndSanitizeImageBuffer(rawBuffer, normalizedClaimedMime, {
      maxWidth: type === "cover" ? 1600 : 512,
      maxHeight: type === "cover" ? 600 : 512,
      outputFormat: "webp",
      quality: 84,
    });
    cleanBuffer = cdr.buffer;
    cleanMime = cdr.mimeType;
  } catch (err) {
    if (err instanceof ApiError && (err.statusCode === 400 || err.statusCode === 403)) {
      writeAuditLog({
        userId: id,
        actorEmail: existing.email,
        actorRole: existing.role,
        action: err.code === "MALWARE_DETECTED" ? "malware_file_blocked" : "file_security_blocked",
        resource: `user:${type}`,
        status: "blocked",
        req,
        detail: `Chặn ảnh ${type} không an toàn: ${err.message}`,
        metadata: { rule: err?.meta?.rule || err?.meta?.securityRule || err.code || "MEDIA_BLOCKED" },
      });
    }
    throw err;
  }

  if (cleanBuffer.length > MAX_MEDIA_BYTES) {
    throw new ApiError(
      400,
      "Dung lượng ảnh sau xử lý vượt quá giới hạn 500KB. Vui lòng chọn ảnh nhẹ hơn hoặc cắt nhỏ hơn.",
    );
  }

  // 3. Ưu tiên lưu file ảnh sạch lên Cloud Object Storage (Supabase Storage / Cloudflare R2 / S3)
  // và phát qua proxy /api/users/media/... để bucket vẫn giữ trạng thái Private an toàn cho file đề thi.
  let storedUrl;
  const storageCfg = getStorageConfig();
  if (storageCfg.configured) {
    const outExt = cleanMime === "image/webp" ? "webp" : ext;
    const objectKey = buildUserMediaObjectKey(id, type, outExt);
    try {
      await uploadBufferToCloud({
        key: objectKey,
        buffer: cleanBuffer,
        contentType: cleanMime,
        isInlineMedia: true,
        metadata: {
          zone: "clean",
          mediaType: type,
          userId: id,
        },
      });
    } catch (uploadErr) {
      console.error("[UserMedia] Lỗi tải ảnh lên Cloud Storage:", uploadErr?.message || uploadErr);
      throw new ApiError(
        502,
        "Không thể lưu ảnh lên Cloud Storage. Vui lòng thử lại sau giây lát.",
      );
    }
    storedUrl = buildMediaProxyPath(objectKey) || `${storageCfg.publicUrl}/${objectKey}`;
  } else {
    // Fallback an toàn khi chạy local chưa gắn biến CLOUD_STORAGE_* (dữ liệu vẫn đã qua CDR tái mã hóa sạch bằng sharp)
    storedUrl = `data:${cleanMime};base64,${cleanBuffer.toString("base64")}`;
  }

  const updated = await prisma.users.update({
    where: { id },
    data: { [columnName]: storedUrl },
  });

  // Dọn file cũ (cục bộ hoặc object cũ trên Cloudflare R2)
  safeDeleteLocalUpload(oldUrl);
  const oldCloudKey = extractCloudKeyFromPublicUrl(oldUrl);
  if (oldCloudKey) {
    await deleteObjectFromCloud(oldCloudKey);
  }

  return formatProfile(updated);
};

module.exports = {
  getProfile,
  updateProfile,
  sendChangePasswordOtp,
  changePassword,
  updateUserMedia,
};
