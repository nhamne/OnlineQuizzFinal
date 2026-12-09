const jwt = require("jsonwebtoken");
const prisma = require("../config/db");
const { JWT_SECRET, REQUIRE_ADMIN_2FA } = require("../config/security");
const sessionEvents = require("../services/sessionEvents.service");

const jwt_secret = JWT_SECRET;

/**
 * Middleware xác thực Access Token từ header Authorization: Bearer <token>
 * đồng thời kiểm tra tài khoản có đang bị khóa (is_active === false) hay không.
 */
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res
      .status(401)
      .json({ success: false, message: "Chưa cung cấp Access Token" });
  }

  const token = authHeader.split(" ")[1];
  let decoded;
  try {
    decoded = jwt.verify(token, jwt_secret);
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Access Token không hợp lệ hoặc đã hết hạn" });
  }

  const userId = Number(decoded.userID);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res
      .status(401)
      .json({ success: false, message: "Access Token không hợp lệ" });
  }

  try {
    let isActive = sessionEvents.getCachedUserActiveState(userId);
    if (isActive === null) {
      const userRecord = await prisma.users.findUnique({
        where: { id: userId },
        select: { is_active: true },
      });
      isActive = Boolean(userRecord && userRecord.is_active !== false);
      sessionEvents.setUserActiveState(userId, isActive);
    }

    if (!isActive) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_LOCKED",
        message:
          "Tài khoản của bạn đã bị quản trị viên khóa. Phiên làm việc hiện tại sẽ bị đăng xuất.",
      });
    }
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Không thể xác minh trạng thái tài khoản" });
  }

  req.user = decoded;
  return next();
};

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ success: false, message: "Bạn không có quyền thực hiện thao tác này" });
    }
    return next();
  };
};

/**
 * Khi REQUIRE_ADMIN_2FA=true, chặn các API quản trị khác nếu Admin chưa kích hoạt 2FA
 * (vẫn cho phép truy cập /security/2fa/* để Admin có thể thiết lập 2FA mà không bị khóa cứng).
 */
const enforceAdmin2FAIfRequired = async (req, res, next) => {
  if (!REQUIRE_ADMIN_2FA) return next();
  if (!req.user || req.user.role !== "admin") return next();
  if (req.path.startsWith("/security/2fa")) return next();

  try {
    const adminUser = await prisma.users.findUnique({
      where: { id: Number(req.user.userID) },
      select: { two_factor_enabled: true },
    });
    if (!adminUser?.two_factor_enabled) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_2FA_REQUIRED",
        message:
          "Tài khoản Quản trị viên bắt buộc phải bật xác thực 2 lớp (2FA) trước khi sử dụng chức năng quản trị.",
      });
    }
    return next();
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Không thể xác minh trạng thái 2FA quản trị" });
  }
};

module.exports = { verifyToken, requireRole, enforceAdmin2FAIfRequired };
