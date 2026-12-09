const ApiError = require("./apiError");

const validateStrongAdminPassword = (password) => {
  const pwd = String(password || "");
  const errors = [];
  if (pwd.length < 12) errors.push("ít nhất 12 ký tự");
  if (!/[A-Z]/.test(pwd)) errors.push("chữ in hoa");
  if (!/[a-z]/.test(pwd)) errors.push("chữ thường");
  if (!/\d/.test(pwd)) errors.push("chữ số");
  if (!/[^A-Za-z0-9]/.test(pwd)) errors.push("ký tự đặc biệt");

  if (errors.length > 0) {
    throw new ApiError(
      400,
      `Mật khẩu tài khoản quản trị phải chứa: ${errors.join(", ")}.`,
    );
  }
};

const validateUserPassword = (password) => {
  const pwd = String(password || "");
  const errors = [];
  if (pwd.length < 8) errors.push("ít nhất 8 ký tự");
  if (!/[A-Za-z]/.test(pwd)) errors.push("chữ cái");
  if (!/\d/.test(pwd)) errors.push("chữ số");

  if (errors.length > 0) {
    throw new ApiError(
      400,
      `Mật khẩu phải chứa: ${errors.join(", ")}.`,
    );
  }
};

const validatePasswordByRole = (password, role = "student") => {
  if (role === "admin") {
    return validateStrongAdminPassword(password);
  }
  return validateUserPassword(password);
};

module.exports = {
  validateStrongAdminPassword,
  validateUserPassword,
  validatePasswordByRole,
};
