const userService = require("../services/user.service");
const authService = require("../services/auth.service");
const announcementService = require("../services/announcement.service");
const notificationService = require("../services/notification.service");
const { getObjectBufferFromCloud } = require("../services/cloudStorage.service");
const { writeAuditLog } = require("../services/auditLog.service");
const ApiError = require("../helpers/apiError");

const handleControllerError = (res, error) => {
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      success: false,
      ...(error.code ? { code: error.code } : {}),
      ...(error.meta ? error.meta : {}),
      message: error.message,
    });
  }
  console.error("Lỗi hệ thống:", error);
  return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
};

const getProfile = async (req, res) => {
  try {
    const data = await userService.getProfile(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateProfile = async (req, res) => {
  try {
    const data = await userService.updateProfile(req.user.userID, req.body);
    res.status(200).json({
      success: true,
      message: "Cập nhật thông tin cá nhân thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const sendChangePasswordOtp = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const result = await userService.sendChangePasswordOtp(
      req.user.userID,
      currentPassword,
      newPassword,
    );
    writeAuditLog({
      userId: req.user.userID,
      actorEmail: result.email,
      actorRole: req.user.role || null,
      action: "password_change_otp_sent",
      resource: "user:password",
      status: "info",
      req,
      detail: `Gửi mã OTP xác nhận đổi mật khẩu tới ${result.maskedEmail}`,
    });
    res.status(200).json({
      success: true,
      message: result.message,
      maskedEmail: result.maskedEmail,
      expiresInSeconds: result.expiresInSeconds,
      resendCooldownSeconds: result.resendCooldownSeconds,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, otp } = req.body || {};
    const result = await userService.changePassword(
      req.user.userID,
      currentPassword,
      newPassword,
      otp,
    );
    writeAuditLog({
      userId: req.user.userID,
      actorEmail: result.email || null,
      actorRole: result.role || req.user.role || null,
      action: "password_changed",
      resource: "user:password",
      status: "success",
      req,
      detail: "Người dùng tự thay đổi mật khẩu tài khoản (đã xác thực Email OTP)",
    });
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const MEDIA_EXT_TO_MIME = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
};

const serveUserMedia = async (req, res) => {
  try {
    const userFolder = String(req.params?.userFolder || "").trim();
    const fileName = String(req.params?.fileName || "").trim();
    if (
      !/^u\d{1,10}$/.test(userFolder) ||
      !/^(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif)$/i.test(fileName)
    ) {
      return res.status(404).end();
    }

    const objectKey = `clean/media/${userFolder}/${fileName}`;
    const found = await getObjectBufferFromCloud(objectKey);
    if (!found || !found.buffer) {
      return res.status(404).end();
    }

    const ext = fileName.split(".").pop()?.toLowerCase() || "webp";
    const safeMime = MEDIA_EXT_TO_MIME[ext] || "image/webp";

    res.setHeader("Content-Type", safeMime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.removeHeader("Pragma");
    res.removeHeader("Expires");
    return res.status(200).send(found.buffer);
  } catch (error) {
    console.error("[UserMedia] Lỗi trả ảnh người dùng:", error?.message || error);
    return res.status(500).end();
  }
};

const updateMedia = async (req, res) => {
  try {
    const { type, imageData } = req.body || {};
    const data = await userService.updateUserMedia(req.user.userID, type, imageData, req);
    const label = type === "cover" ? "ảnh bìa" : "ảnh đại diện";
    res.status(200).json({
      success: true,
      message: imageData ? `Cập nhật ${label} thành công!` : `Đã xóa ${label}!`,
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getMy2FAStatus = async (req, res) => {
  try {
    const data = await authService.getAdmin2FAStatus(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const setupMy2FA = async (req, res) => {
  try {
    const data = await authService.setupAdmin2FA(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const enableMy2FA = async (req, res) => {
  try {
    const data = await authService.enableAdmin2FA(req.user.userID, req.body?.code);
    writeAuditLog({
      userId: req.user.userID,
      actorEmail: data.email,
      actorRole: data.role || req.user.role,
      action: "admin_2fa_enabled",
      resource: "security:2fa",
      status: "success",
      req,
      detail: `Đã bật bảo mật 2 lớp (Google Authenticator) cho tài khoản ${data.role || req.user.role}`,
    });
    res.status(200).json({
      success: true,
      message: "Đã bật xác thực 2 lớp (2FA) thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const disableMy2FA = async (req, res) => {
  try {
    const data = await authService.disableAdmin2FA(
      req.user.userID,
      req.body?.currentPassword,
      req.body?.code,
    );
    writeAuditLog({
      userId: req.user.userID,
      actorEmail: data.email,
      actorRole: data.role || req.user.role,
      action: "admin_2fa_disabled",
      resource: "security:2fa",
      status: "warning",
      req,
      detail: `Đã tắt bảo mật 2 lớp (2FA) cho tài khoản ${data.role || req.user.role}`,
    });
    res.status(200).json({
      success: true,
      message: "Đã tắt xác thực 2 lớp (2FA).",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getMyNotices = async (req, res) => {
  try {
    const data = await announcementService.getActiveNoticesForUser(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const markMyNoticesRead = async (req, res) => {
  try {
    const data = await notificationService.markNotificationsRead(req.user.userID, {
      notificationId: req.body?.notificationId,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  sendChangePasswordOtp,
  changePassword,
  serveUserMedia,
  updateMedia,
  getMyNotices,
  markMyNoticesRead,
  getMy2FAStatus,
  setupMy2FA,
  enableMy2FA,
  disableMy2FA,
};
