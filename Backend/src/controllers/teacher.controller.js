const teacherService = require("../services/teacher.service");
const knowledgeMapService = require("../services/knowledgeMap.service");
const leaderboardService = require("../services/leaderboard.service");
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
    const data = await teacherService.getTeacherDashboard(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getReports = async (req, res) => {
  try {
    const data = await teacherService.getTeacherReports(
      req.user.userID,
      req.query,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getStudentKnowledgeMap = async (req, res) => {
  try {
    const data = await knowledgeMapService.getKnowledgeMapData(req.params.id, {
      subjectId: req.query.subjectId,
      teacherScopeId: req.user.userID,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getLeaderboard = async (req, res) => {
  try {
    const data = await leaderboardService.getTeacherLeaderboard(req.user.userID, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getDashboard,
  getReports,
  getStudentKnowledgeMap,
  getLeaderboard,
};
