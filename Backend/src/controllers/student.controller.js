const studentService = require("../services/student.service");
const knowledgeMapService = require("../services/knowledgeMap.service");
const leaderboardService = require("../services/leaderboard.service");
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

const getDashboard = async (req, res) => {
  try {
    const data = await studentService.getStudentDashboard(
      req.user.userID,
      req.query.classId,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getClasses = async (req, res) => {
  try {
    const data = await studentService.getStudentClasses(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const joinClass = async (req, res) => {
  try {
    const data = await studentService.joinClassByCode(
      req.user.userID,
      req.body.joinCode,
    );
    res.status(201).json({
      success: true,
      message: `Tham gia lớp "${data.nameClass}" thành công!`,
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getClassDetail = async (req, res) => {
  try {
    const data = await studentService.getStudentClassDetail(
      req.user.userID,
      req.params.id,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getSessions = async (req, res) => {
  try {
    const data = await studentService.getStudentSessions(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getSessionDetail = async (req, res) => {
  try {
    const data = await studentService.getStudentSessionDetail(
      req.user.userID,
      req.params.id,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const startSession = async (req, res) => {
  try {
    const data = await studentService.startOrResumeSession(
      req.user.userID,
      req.params.id,
      req.body?.password,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const saveAnswer = async (req, res) => {
  try {
    const data = await studentService.saveParticipantAnswer(
      req.user.userID,
      req.params.id,
      req.body.questionId,
      req.body.answerId,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const syncAnswers = async (req, res) => {
  try {
    const data = await studentService.syncParticipantAnswers(
      req.user.userID,
      req.params.id,
      req.body?.answers,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const recordViolation = async (req, res) => {
  try {
    const data = await studentService.recordViolation(
      req.user.userID,
      req.params.id,
      {
        reason: req.body?.reason,
        eventType: req.body?.eventType,
      },
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const logIntegrityEvents = async (req, res) => {
  try {
    const data = await integrityTimelineService.logStudentClientEvents(
      req.user.userID,
      req.params.id,
      req.body?.events,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const submitExam = async (req, res) => {
  try {
    const data = await studentService.submitParticipantExam(
      req.user.userID,
      req.params.id,
      req.body?.answers,
      req.body?.submitReason || "manual",
    );
    res.status(200).json({
      success: true,
      message: "Nộp bài thi thành công!",
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getResults = async (req, res) => {
  try {
    const data = await studentService.getStudentResults(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getResultDetail = async (req, res) => {
  try {
    const data = await studentService.getStudentResultDetail(
      req.user.userID,
      req.params.id,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getKnowledgeMap = async (req, res) => {
  try {
    const data = await knowledgeMapService.getKnowledgeMapData(req.user.userID, {
      subjectId: req.query.subjectId,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getLeaderboard = async (req, res) => {
  try {
    const data = await leaderboardService.getStudentLeaderboard(req.user.userID, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getDashboard,
  getClasses,
  joinClass,
  getClassDetail,
  getSessions,
  getSessionDetail,
  startSession,
  saveAnswer,
  syncAnswers,
  recordViolation,
  logIntegrityEvents,
  submitExam,
  getResults,
  getResultDetail,
  getKnowledgeMap,
  getLeaderboard,
};
