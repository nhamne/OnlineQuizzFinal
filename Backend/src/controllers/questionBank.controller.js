const questionBankService = require("../services/questionBank.service");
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

const getQuestionBank = async (req, res) => {
  try {
    const data = await questionBankService.getQuestionBankData(req.user.userID);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createSubject = async (req, res) => {
  try {
    const subject = await questionBankService.createSubject(
      req.body.name,
      req.user.userID,
      req.body.isShared,
    );
    res.status(201).json({
      success: true,
      message: "Tạo môn học thành công!",
      data: subject,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateSubject = async (req, res) => {
  try {
    const subject = await questionBankService.updateSubject(
      req.params.id,
      req.body.name,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Đổi tên môn học thành công!",
      data: subject,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteSubject = async (req, res) => {
  try {
    const result = await questionBankService.deleteSubject(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createChapter = async (req, res) => {
  try {
    const chapter = await questionBankService.createChapter(
      req.body.subjectId,
      req.body.name,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: "Tạo chương thành công!",
      data: chapter,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateChapter = async (req, res) => {
  try {
    const chapter = await questionBankService.updateChapter(
      req.params.id,
      req.body.name,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Đổi tên chương thành công!",
      data: chapter,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteChapter = async (req, res) => {
  try {
    const result = await questionBankService.deleteChapter(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createQuestion = async (req, res) => {
  try {
    const question = await questionBankService.createQuestion(
      req.body,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: "Thêm câu hỏi thành công!",
      data: question,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createBulkQuestions = async (req, res) => {
  try {
    const questions = await questionBankService.createBulkQuestions(
      req.body,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: `Đã thêm ${questions.length} câu hỏi thành công!`,
      data: questions,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateQuestion = async (req, res) => {
  try {
    const question = await questionBankService.updateQuestion(
      req.params.id,
      req.body,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Cập nhật câu hỏi thành công!",
      data: question,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteQuestion = async (req, res) => {
  try {
    const result = await questionBankService.deleteQuestion(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const toggleShareSubject = async (req, res) => {
  try {
    const result = await questionBankService.toggleShareSubject(
      req.params.id,
      req.body?.isShared,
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

const toggleShareQuestion = async (req, res) => {
  try {
    const result = await questionBankService.toggleShareQuestion(
      req.params.id,
      req.body?.isShared,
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

const cloneSharedQuestions = async (req, res) => {
  try {
    const result = await questionBankService.cloneSharedQuestions(
      req.body,
      req.user.userID,
    );
    res.status(201).json({
      success: true,
      message: `Đã lưu ${result.clonedCount} câu hỏi về "${result.targetSubjectName}"!`,
      data: result,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getQuestionBank,
  createSubject,
  updateSubject,
  deleteSubject,
  createChapter,
  updateChapter,
  deleteChapter,
  createQuestion,
  createBulkQuestions,
  updateQuestion,
  deleteQuestion,
  toggleShareSubject,
  toggleShareQuestion,
  cloneSharedQuestions,
};
