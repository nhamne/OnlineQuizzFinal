// nhận http request và trả về json response
const adminService = require("../services/admin.service");
const authService = require("../services/auth.service");
const auditLogService = require("../services/auditLog.service");
const announcementService = require("../services/announcement.service");
const ApiError = require("../helpers/apiError");

const handleControllerError = (res, error) => {
  if (error instanceof ApiError) {
    return res
      .status(error.statusCode)
      .json({ success: false, message: error.message });
  }
  console.error("Lỗi hệ thống:", error);
  return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
};

const getDashboard = async (req, res) => {
  try {
    const data = await adminService.getAdminDashboard();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getUsers = async (req, res) => {
  try {
    const data = await adminService.getUsers();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getUserDetail = async (req, res) => {
  try {
    const data = await adminService.getUserDetail(req.params.id);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const toggleUserStatus = async (req, res) => {
  try {
    const data = await adminService.toggleUserStatus(
      req.params.id,
      req.user.userID,
      req.body?.is_active,
    );
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorRole: "admin",
      action: "admin_user_status_changed",
      resource: `user:${req.params.id}`,
      status: "success",
      req,
      detail: data.is_active
        ? `Mở khóa tài khoản #${req.params.id}`
        : `Khóa tài khoản #${req.params.id}`,
    });
    res.status(200).json({
      success: true,
      message: data.is_active
        ? "Đã mở khóa tài khoản thành công!"
        : "Đã khóa tài khoản thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const resetUserPassword = async (req, res) => {
  try {
    const data = await adminService.resetUserPassword(
      req.params.id,
      req.body?.newPassword,
    );
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorRole: "admin",
      action: "password_reset",
      resource: `user:${req.params.id}`,
      status: "success",
      req,
      detail: `Quản trị viên đặt lại mật khẩu cho người dùng #${req.params.id}`,
    });
    res.status(200).json({
      success: true,
      message: "Đặt lại mật khẩu thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const data = await auditLogService.getAdminAuditLogs({
      action: req.query.action,
      status: req.query.status,
      search: req.query.search,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const get2FAStatus = async (req, res) => {
  try {
    const data = await authService.getAdmin2FAStatus(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const setup2FA = async (req, res) => {
  try {
    const data = await authService.setupAdmin2FA(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const enable2FA = async (req, res) => {
  try {
    const data = await authService.enableAdmin2FA(req.user.userID, req.body?.code);
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorEmail: data.email,
      actorRole: "admin",
      action: "admin_2fa_enabled",
      resource: "security:2fa",
      status: "success",
      req,
      detail: "Đã kích hoạt bảo mật 2 lớp (Google Authenticator) cho tài khoản Admin",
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

const disable2FA = async (req, res) => {
  try {
    const data = await authService.disableAdmin2FA(
      req.user.userID,
      req.body?.currentPassword,
      req.body?.code,
    );
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorEmail: data.email,
      actorRole: "admin",
      action: "admin_2fa_disabled",
      resource: "security:2fa",
      status: "warning",
      req,
      detail: "Đã tắt bảo mật 2 lớp (2FA) cho tài khoản Admin",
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

const getAnnouncements = async (req, res) => {
  try {
    const data = await announcementService.getAdminAnnouncements();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const data = await announcementService.createAnnouncement(req.user.userID, req.body);
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorRole: "admin",
      action: "system_announcement_created",
      resource: `announcement:${data.id}`,
      status: "success",
      req,
      detail: `Phát thông báo [${data.severityLabel}] tới ${data.targetRoleLabel}: "${data.title}"`,
      metadata: {
        announcementId: data.id,
        severity: data.severity,
        targetRole: data.targetRole,
      },
    });
    res.status(201).json({
      success: true,
      message: "Đã phát thông báo hệ thống / cảnh báo bảo mật thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateAnnouncement = async (req, res) => {
  try {
    const data = await announcementService.updateAnnouncement(req.params.id, req.body);
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorRole: "admin",
      action: "system_announcement_updated",
      resource: `announcement:${data.id}`,
      status: "success",
      req,
      detail: `Cập nhật thông báo #${data.id} (${data.isActive ? "Đang hiển thị" : "Đã ẩn"}): "${data.title}"`,
    });
    res.status(200).json({
      success: true,
      message: "Cập nhật thông báo hệ thống thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    const data = await announcementService.deleteAnnouncement(req.params.id);
    auditLogService.writeAuditLog({
      userId: req.user.userID,
      actorRole: "admin",
      action: "system_announcement_deleted",
      resource: `announcement:${data.id}`,
      status: "warning",
      req,
      detail: `Xóa thông báo hệ thống #${data.id}`,
    });
    res.status(200).json({ success: true, message: data.message, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getDashboard,
  getUsers,
  getUserDetail,
  toggleUserStatus,
  resetUserPassword,
  getAuditLogs,
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  get2FAStatus,
  setup2FA,
  enable2FA,
  disable2FA,
};
