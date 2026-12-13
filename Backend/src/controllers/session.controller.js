const sessionService = require("../services/session.service");
const integrityTimelineService = require("../services/integrityTimeline.service");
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

const getSessions = async (req, res) => {
  try {
    const data = await sessionService.getSessionsByTeacher(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getFormOptions = async (req, res) => {
  try {
    const data = await sessionService.getSessionFormOptions(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getSessionDetail = async (req, res) => {
  try {
    const data = await sessionService.getSessionDetail(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createSession = async (req, res) => {
  try {
    const data = await sessionService.createSession(req.body, req.user.userID);
    const summary = data?.notificationSummary;
    let message = "Tạo ca thi thành công!";
    if (summary && summary.notifiedStudentCount > 0) {
      message = summary.emailScheduled
        ? `Tạo ca thi thành công! Đã gửi thông báo trong hệ thống và lên lịch gửi Email tới ${summary.notifiedStudentCount} học sinh.`
        : `Tạo ca thi thành công! Đã gửi thông báo trong hệ thống tới ${summary.notifiedStudentCount} học sinh.`;
    }
    res.status(201).json({
      success: true,
      message,
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateSession = async (req, res) => {
  try {
    const data = await sessionService.updateSession(
      req.params.id,
      req.body,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Cập nhật ca thi thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateAnswerVisibility = async (req, res) => {
  try {
    const data = await sessionService.updateSessionAnswerVisibility(
      req.params.id,
      req.body,
      req.user.userID,
    );
    const notifiedText =
      data.notifiedStudentCount > 0
        ? ` Đã thông báo tới ${data.notifiedStudentCount} học sinh đã nộp bài.`
        : "";
    res.status(200).json({
      success: true,
      message: `Đã cập nhật chế độ xem đáp án: ${data.answerViewModeLabel}.${notifiedText}`,
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteSession = async (req, res) => {
  try {
    const result = await sessionService.deleteSession(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const participantsAction = async (req, res) => {
  try {
    const result = await sessionService.handleParticipantsAction(
      req.params.id,
      req.body,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getSessionIntegrity = async (req, res) => {
  try {
    const data = await integrityTimelineService.getSessionIntegrityOverview(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getParticipantIntegrity = async (req, res) => {
  try {
    const data = await integrityTimelineService.getParticipantIntegrityTimeline(
      req.params.id,
      req.params.participantId,
      req.user.userID,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getSessions,
  getFormOptions,
  getSessionDetail,
  createSession,
  updateSession,
  updateAnswerVisibility,
  deleteSession,
  participantsAction,
  getSessionIntegrity,
  getParticipantIntegrity,
};
