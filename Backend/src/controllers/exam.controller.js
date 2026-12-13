const examService = require("../services/exam.service");
const aiExamParserService = require("../services/aiExamParser.service");
const ApiError = require("../helpers/apiError");

const handleControllerError = (res, error) => {
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      success: false,
      ...(error.code ? { code: error.code } : {}),
      message: error.message,
    });
  }
  console.error("Lỗi hệ thống:", error);
  return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
};

const getExams = async (req, res) => {
  try {
    const data = await examService.getExamsByTeacher(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getBankMatrix = async (req, res) => {
  try {
    const data = await examService.getExamBankMatrix(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getExamDetail = async (req, res) => {
  try {
    const data = await examService.getExamDetail(req.params.id, req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createExam = async (req, res) => {
  try {
    const exam = await examService.createManualOrFileExam(
      req.body,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: exam.isPublic ? "Xuất bản đề thi thành công!" : "Đã lưu bản nháp đề thi!",
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createExamFromBank = async (req, res) => {
  try {
    const exam = await examService.createExamFromBank(
      req.body,
      req.user.userID,
    );
    const variantSuffix =
      exam.variantCount > 1 ? ` gồm ${exam.variantCount} mã đề` : "";
    res.status(201).json({
      success: true,
      message: exam.isPublic
        ? `Tạo và xuất bản bộ đề${variantSuffix} từ ngân hàng thành công!`
        : `Đã lưu bản nháp đề thi${variantSuffix} từ ngân hàng!`,
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateExam = async (req, res) => {
  try {
    const exam = await examService.updateExam(
      req.params.id,
      req.body,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Cập nhật đề thi thành công!",
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const generateExamVariants = async (req, res) => {
  try {
    const exam = await examService.generateVariantsForExam(
      req.params.id,
      req.body,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: `Đã sinh thành công ${exam.variants?.length || exam.variantCount} mã đề!`,
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteExam = async (req, res) => {
  try {
    const result = await examService.deleteExam(req.params.id, req.user.userID);
    res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const bulkDeleteExams = async (req, res) => {
  try {
    const result = await examService.bulkDeleteExams(
      req.body.ids,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: result.message || `Đã xử lý ${result.deletedCount + result.archivedCount} đề thi`,
      data: result,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const restoreExam = async (req, res) => {
  try {
    const exam = await examService.restoreExam(req.params.id, req.user.userID);
    res.status(200).json({
      success: true,
      message: `Đã khôi phục đề thi "${exam.nameExam}" về danh sách hoạt động!`,
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const duplicateExam = async (req, res) => {
  try {
    const exam = await examService.duplicateExam(
      req.params.id,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: "Sao chép đề thi thành công!",
      data: exam,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const parseExamFile = async (req, res) => {
  try {
    const outcome = await aiExamParserService.startOrCompleteParseExamJob(
      {
        fileName: req.body?.fileName,
        mimeType: req.body?.mimeType,
        base64Data: req.body?.base64Data,
      },
      req.user.userID,
      undefined,
      req,
    );
    res.status(outcome.completed ? 200 : 202).json({
      success: true,
      data: outcome.data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const getParseExamJobStatus = async (req, res) => {
  try {
    const data = aiExamParserService.getParseExamJob(req.params.jobId, req.user.userID);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getExams,
  getBankMatrix,
  getExamDetail,
  createExam,
  createExamFromBank,
  parseExamFile,
  getParseExamJobStatus,
  updateExam,
  generateExamVariants,
  deleteExam,
  bulkDeleteExams,
  restoreExam,
  duplicateExam,
};
