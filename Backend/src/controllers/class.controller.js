const classService = require("../services/class.service");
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

const getMyClasses = async (req, res) => {
  try {
    const classes = await classService.getClassesByTeacher(req.user.userID);
    res.status(200).json({ success: true, data: classes });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const createClass = async (req, res) => {
  try {
    const { name } = req.body;
    const newClass = await classService.createClass(name, req.user.userID);
    res.status(201).json({
      success: true,
      message: "Tạo lớp học thành công!",
      data: newClass,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const updateClass = async (req, res) => {
  try {
    const { name } = req.body;
    const updatedClass = await classService.updateClass(
      req.params.id,
      name,
      req.user.userID,
    );
    res.status(200).json({
      success: true,
      message: "Cập nhật tên lớp học thành công!",
      data: updatedClass,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const deleteClass = async (req, res) => {
  try {
    const result = await classService.deleteClass(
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

const getClassDetail = async (req, res) => {
  try {
    const data = await classService.getClassDetail(
      req.params.id,
      req.user.userID,
    );
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const removeStudent = async (req, res) => {
  try {
    const result = await classService.removeStudentFromClass(
      req.params.id,
      req.params.studentId,
      req.user.userID,
    );
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  getMyClasses,
  getClassDetail,
  createClass,
  updateClass,
  deleteClass,
  removeStudent,
};
