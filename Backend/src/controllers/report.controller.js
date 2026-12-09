const reportService = require("../services/report.service");
const ApiError = require("../helpers/apiError");
const { writeAuditLog } = require("../services/auditLog.service");

const handleControllerError = (res, error) => {
  if (error instanceof ApiError) {
    return res
      .status(error.statusCode)
      .json({ success: false, message: error.message });
  }
  console.error("Lỗi hệ thống:", error);
  return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
};

const createReport = async (req, res) => {
  try {
    const data = await reportService.createReport(req.user.userID, req.body, req.user.role);
    res.status(201).json({
      success: true,
      message:
        data.targetRole === "admin"
          ? "Đã gửi báo cáo lên Quản trị viên hệ thống!"
          : "Đã gửi báo cáo tới Giáo viên để kiểm tra và review!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getMyReports = async (req, res) => {
  try {
    const data = await reportService.getMyReports(req.user.userID, req.user.role);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getTeacherInbox = async (req, res) => {
  try {
    const data = await reportService.getTeacherInboxReports(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const resolveTeacherReport = async (req, res) => {
  try {
    const result = await reportService.resolveTeacherReport(
      req.params.id,
      req.user.userID,
      req.body,
    );
    const msg =
      req.body?.action === "reject"
        ? "Đã từ chối báo cáo."
        : result.regradedCount > 0
          ? `Đã lưu sửa câu hỏi và tự động chấm lại điểm cho ${result.regradedCount} bài thi!`
          : "Đã xử lý báo cáo thành công!";
    res.status(200).json({ success: true, message: msg, data: result });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getAdminInbox = async (req, res) => {
  try {
    const data = await reportService.getAdminInboxReports();
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const resolveAdminReport = async (req, res) => {
  try {
    const data = await reportService.resolveAdminReport(req.params.id, req.body);
    const actionType = req.body?.action === "reject" ? "reject" : "resolve";
    writeAuditLog({
      userId: req.user?.userID || null,
      actorRole: req.user?.role || "admin",
      action: "admin_resolve_report",
      resource: `report:${req.params.id}`,
      status: "success",
      req,
      detail: `Quản trị viên đã ${actionType === "reject" ? "từ chối" : "xử lý"} báo cáo #${req.params.id}${req.body?.unshareQuestion ? " và gỡ chia sẻ câu hỏi" : ""}`,
      metadata: {
        reportId: Number(req.params.id),
        action: actionType,
        unshareQuestion: Boolean(req.body?.unshareQuestion),
      },
    });
    res.status(200).json({
      success: true,
      message: "Đã cập nhật trạng thái báo cáo hệ thống!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  createReport,
  getMyReports,
  getTeacherInbox,
  resolveTeacherReport,
  getAdminInbox,
  resolveAdminReport,
};
