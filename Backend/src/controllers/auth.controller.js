// các file tỏng folder controller này để tiếp nhận các http request ( yêu cầu ) từ client ( trình duyệt, mobile app ) ,
// sau đó gọi tầng service để xử lý logic nghiệp vụ và trả về http response ( phản hồi)
// kèm theo mã trạng thái http (http status code) phù hợp

// import service auth
const ApiError = require("../helpers/apiError");
const authService = require("../services/auth.service");
const sessionEvents = require("../services/sessionEvents.service");
const { writeAuditLog } = require("../services/auditLog.service");
const { isProduction, COOKIE_SAME_SITE } = require("../config/security");

const buildRefreshCookieOptions = (rememberMe = false) => ({
  httpOnly: true,
  sameSite: COOKIE_SAME_SITE,
  secure: isProduction || COOKIE_SAME_SITE === "none",
  ...(rememberMe ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}),
});

const handleControllerError = (res, error) => {
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      success: false,
      ...(error.code ? { code: error.code } : {}),
      ...(error.meta ? error.meta : {}),
      message: error.message,
    });
  }

  console.error("Lỗi hệ thống:", error);
  return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
};

const sendRegisterOtp = async (req, res) => {
  try {
    const result = await authService.sendRegisterOtp(req.body);
    writeAuditLog({
      actorEmail: result.email,
      actorRole: req.body?.role === "teacher" ? "teacher" : "student",
      action: "register_otp_sent",
      resource: "auth",
      status: "info",
      req,
      detail: `Gửi mã OTP xác thực email đăng ký tới ${result.maskedEmail}`,
    });
    res.status(200).json({
      success: true,
      message: result.message,
      otpToken: result.otpToken,
      email: result.email,
      maskedEmail: result.maskedEmail,
      expiresInSeconds: result.expiresInSeconds,
      resendCooldownSeconds: result.resendCooldownSeconds,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const resendRegisterOtp = async (req, res) => {
  try {
    const result = await authService.resendRegisterOtp(req.body?.otpToken);
    res.status(200).json({
      success: true,
      message: result.message,
      maskedEmail: result.maskedEmail,
      expiresInSeconds: result.expiresInSeconds,
      resendCooldownSeconds: result.resendCooldownSeconds,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

//req = request (yêu cầu): đại diện cho luồng dữ liệu từ client gửi lên server
const register = async (req, res) => {
  try {
    const created = await authService.register(req.body);
    writeAuditLog({
      userId: created.id,
      actorEmail: created.email,
      actorRole: created.role,
      action: "register_success",
      resource: "auth",
      status: "success",
      req,
      detail: `Đăng ký tài khoản mới thành công sau khi xác thực OTP email (${created.role})`,
    });
    res.status(201).json({ success: true, message: "Xác thực email và đăng ký tài khoản thành công!" });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const login = async (req, res) => {
  const normalizedEmail =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : null;
  try {
    const { email, password, rememberMe = false } = req.body;
    const result = await authService.login(email, password, Boolean(rememberMe), req.ip);

    if (result.requires2FA) {
      writeAuditLog({
        userId: result.user.id,
        actorEmail: result.user.email,
        actorRole: result.user.role,
        action: "login_2fa_challenge",
        resource: "auth",
        status: "warning",
        req,
        detail: `Đăng nhập (${result.user.role}) đúng mật khẩu, đang chờ mã 2FA (Authenticator)`,
      });
      return res.status(200).json({
        success: true,
        requires2FA: true,
        tempToken: result.tempToken,
        email: result.user.email,
        role: result.user.role,
        message: "Vui lòng nhập mã xác thực 6 chữ số từ Google Authenticator",
      });
    }

    if (result.requiresEmailOtp) {
      writeAuditLog({
        userId: result.user.id,
        actorEmail: result.user.email,
        actorRole: result.user.role,
        action: "login_email_otp_challenge",
        resource: "auth",
        status: "info",
        req,
        detail: `Đăng nhập (${result.user.role}) đúng mật khẩu, đã gửi mã OTP qua email ${result.maskedEmail}`,
      });
      return res.status(200).json({
        success: true,
        requiresEmailOtp: true,
        tempToken: result.tempToken,
        email: result.user.email,
        maskedEmail: result.maskedEmail,
        role: result.user.role,
        expiresInSeconds: result.expiresInSeconds,
        resendCooldownSeconds: result.resendCooldownSeconds,
        ...(result.devOtp ? { devOtp: result.devOtp } : {}),
        message: result.reusedExisting
          ? `Mã OTP vừa được gửi tới ${result.maskedEmail} vẫn còn hiệu lực. Vui lòng kiểm tra hộp thư.`
          : `Đã gửi mã xác thực OTP 6 chữ số tới ${result.maskedEmail} (hiệu lực 5 phút).`,
      });
    }

    res.cookie("refreshToken", result.refreshToken, buildRefreshCookieOptions(Boolean(rememberMe)));

    writeAuditLog({
      userId: result.user.id,
      actorEmail: result.user.email,
      actorRole: result.user.role,
      action: "login_success",
      resource: "auth",
      status: "success",
      req,
      detail: `Đăng nhập thành công (${result.user.role})`,
    });

    res.status(200).json({
      success: true,
      message: "Đăng nhập thành công!",
      token: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    const isTempLocked = error instanceof ApiError && error.code === "ACCOUNT_TEMP_LOCKED";
    writeAuditLog({
      actorEmail: normalizedEmail,
      action: isTempLocked ? "account_login_locked" : "login_failed",
      resource: "auth",
      status: isTempLocked ? "blocked" : "failed",
      req,
      detail: error instanceof ApiError ? error.message : "Đăng nhập thất bại",
    });
    handleControllerError(res, error);
  }
};

const verifyLogin2FA = async (req, res) => {
  try {
    const { tempToken, code } = req.body || {};
    const result = await authService.verifyAdminLogin2FA(tempToken, code);

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(Boolean(result.rememberMe)),
    );

    writeAuditLog({
      userId: result.user.id,
      actorEmail: result.user.email,
      actorRole: result.user.role,
      action: "admin_2fa_success",
      resource: "auth",
      status: "success",
      req,
      detail: `Xác thực 2FA thành công (${result.user.role})`,
    });

    res.status(200).json({
      success: true,
      message: "Xác thực 2FA thành công!",
      token: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    writeAuditLog({
      actorRole: "admin",
      action: "admin_2fa_failed",
      resource: "auth",
      status: "failed",
      req,
      detail: error instanceof ApiError ? error.message : "Xác thực 2FA thất bại",
    });
    handleControllerError(res, error);
  }
};

const verifyLoginEmailOtp = async (req, res) => {
  try {
    const { tempToken, otp } = req.body || {};
    const result = await authService.verifyLoginEmailOtp(tempToken, otp);

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(Boolean(result.rememberMe)),
    );

    writeAuditLog({
      userId: result.user.id,
      actorEmail: result.user.email,
      actorRole: result.user.role,
      action: "login_success",
      resource: "auth",
      status: "success",
      req,
      detail: `Đăng nhập thành công sau khi xác thực Email OTP (${result.user.role})`,
    });

    res.status(200).json({
      success: true,
      message: "Xác thực Email OTP thành công!",
      token: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    writeAuditLog({
      action: "login_email_otp_failed",
      resource: "auth",
      status: "failed",
      req,
      detail: error instanceof ApiError ? error.message : "Xác thực Email OTP thất bại",
    });
    handleControllerError(res, error);
  }
};

const resendLoginEmailOtp = async (req, res) => {
  try {
    const { tempToken } = req.body || {};
    const result = await authService.resendLoginEmailOtp(tempToken);
    res.status(200).json({
      success: true,
      message: result.message,
      maskedEmail: result.maskedEmail,
      expiresInSeconds: result.expiresInSeconds,
      resendCooldownSeconds: result.resendCooldownSeconds,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const refresh = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    const result = await authService.refresh(refreshToken);

    res.status(200).json({
      success: true,
      token: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    if (error instanceof ApiError && (error.code === "ACCOUNT_LOCKED" || error.statusCode === 403)) {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        sameSite: COOKIE_SAME_SITE,
        secure: isProduction || COOKIE_SAME_SITE === "none",
      });
    }
    handleControllerError(res, error);
  }
};

const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    const onlyUserId = req.body?.onlyUserId ?? null;
    const { shouldClearCookie } = await authService.logout(refreshToken, onlyUserId);

    if (shouldClearCookie) {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        sameSite: COOKIE_SAME_SITE,
        secure: isProduction || COOKIE_SAME_SITE === "none",
      });
    }

    writeAuditLog({
      action: "logout",
      resource: "auth",
      status: "success",
      req,
      detail: "Người dùng đăng xuất phiên làm việc",
    });

    res.status(200).json({
      success: true,
      message: "Đăng xuất thành công!",
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const sessionEventsStream = (req, res) => {
  return sessionEvents.subscribe(req.user.userID, req, res);
};

const googleLogin = async (req, res) => {
  try {
    const { accessToken, idToken, role, rememberMe = true } = req.body;
    const result = await authService.googleLogin({
      accessToken,
      idToken,
      role,
      rememberMe: Boolean(rememberMe),
    });

    if (result.requires2FA) {
      writeAuditLog({
        userId: result.user.id,
        actorEmail: result.user.email,
        actorRole: result.user.role,
        action: "login_2fa_challenge",
        resource: "auth:google",
        status: "warning",
        req,
        detail: `Đăng nhập bằng Google (${result.user.role}) hợp lệ, đang chờ mã 2FA (Authenticator)`,
      });
      return res.status(200).json({
        success: true,
        requires2FA: true,
        tempToken: result.tempToken,
        email: result.user.email,
        role: result.user.role,
        message: "Vui lòng nhập mã xác thực 6 chữ số từ Google Authenticator",
      });
    }

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(Boolean(rememberMe)),
    );

    writeAuditLog({
      userId: result.user.id,
      actorEmail: result.user.email,
      actorRole: result.user.role,
      action: "login_success",
      resource: "auth:google",
      status: "success",
      req,
      detail: `Đăng nhập bằng Google (${result.user.role})`,
    });

    res.status(200).json({
      success: true,
      message: "Đăng nhập bằng Google thành công!",
      token: result.accessToken,
      user: result.user,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const forgotPassword = async (req, res) => {
  try {
    const result = await authService.forgotPassword(req.body?.email);
    res.status(200).json({
      success: true,
      message: result.message,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const result = await authService.resetPassword(email, otp, newPassword);
    writeAuditLog({
      actorEmail: typeof email === "string" ? email.trim().toLowerCase() : null,
      action: "password_reset",
      resource: "auth",
      status: "success",
      req,
      detail: "Đặt lại mật khẩu thành công qua mã OTP",
    });
    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    handleControllerError(res, error);
  }
};

module.exports = {
  sendRegisterOtp,
  resendRegisterOtp,
  register,
  login,
  verifyLogin2FA,
  verifyLoginEmailOtp,
  resendLoginEmailOtp,
  googleLogin,
  refresh,
  logout,
  sessionEventsStream,
  forgotPassword,
  resetPassword,
};
