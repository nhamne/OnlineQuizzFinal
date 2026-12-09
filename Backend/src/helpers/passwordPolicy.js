const ApiError = require("./apiError");

const getPasswordPolicyIssues = (password, role = "student") => {
  const pwd = String(password || "");
  const minLen = role === "admin" ? 12 : 8;
  const errors = [];
  if (pwd.length < minLen) errors.push(`ít nhất ${minLen} ký tự`);
  if (!/[A-Z]/.test(pwd)) errors.push("chữ in hoa");
  if (!/[a-z]/.test(pwd)) errors.push("chữ thường");
  if (!/\d/.test(pwd)) errors.push("chữ số");
  if (!/[^A-Za-z0-9]/.test(pwd)) errors.push("ký tự đặc biệt");
  return errors;
};

const validateStrongAdminPassword = (password) => {
  const errors = getPasswordPolicyIssues(password, "admin");
  if (errors.length > 0) {
    throw new ApiError(
      400,
      `Mật khẩu tài khoản quản trị phải chứa: ${errors.join(", ")}.`,
    );
  }
};

const validateUserPassword = (password) => {
  const errors = getPasswordPolicyIssues(password, "student");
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
  getPasswordPolicyIssues,
  validateStrongAdminPassword,
  validateUserPassword,
  validatePasswordByRole,
};
