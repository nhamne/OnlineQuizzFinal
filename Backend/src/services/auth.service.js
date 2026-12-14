// Controller chỉ lo giao tiếp HTTP, Service chỉ lo xử lý dữ liệu.

const prisma = require("../config/db");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { generateSecret, generateURI, verifySync } = require("otplib");
const QRCode = require("qrcode");
const ApiError = require("../helpers/apiError");
const {
  getPasswordPolicyIssues,
  validateStrongAdminPassword,
  validatePasswordByRole,
} = require("../helpers/passwordPolicy");
const {
  normalizeAndValidateEmail,
  validateFullName,
} = require("../helpers/inputValidation");
const { assertDeliverableEmail } = require("../helpers/emailValidator");
const { normalizeUserMediaUrl } = require("./cloudStorage.service");
const emailOtpService = require("./emailOtp.service");
const {
  setPasswordCompliance,
  buildUserSecurityMeta,
  assertPasswordNotReused,
  recordPasswordHistoryTx,
} = require("../helpers/passwordHistory");
const accountLockout = require("./accountLockout.service");
const {
  hashRefreshToken,
  verifyStoredRefreshToken,
  encryptTwoFactorSecret,
  decryptTwoFactorSecret,
} = require("../helpers/sensitiveCrypto");

const { JWT_SECRET, JWT_REFRESH_SECRET, REQUIRE_ADMIN_2FA } = require("../config/security");

const jwt_secret = JWT_SECRET;
const jwt_refresh_secret = JWT_REFRESH_SECRET;

const formatUserFullName = (user) =>
  [user?.last_name, user?.first_name].filter(Boolean).join(" ").trim() || user?.email || "bạn";

const generateAccessToken = (user) => {
  return jwt.sign({ userID: user.id, role: user.role }, jwt_secret, {
    expiresIn: "15m",
  });
};

const generateRefreshToken = (user, rememberMe = false) => {
  return jwt.sign({ userID: user.id, role: user.role }, jwt_refresh_secret, {
    expiresIn: rememberMe ? "30d" : "1d",
  });
};

const sendRegisterOtp = async (userData) => {
  const password = typeof userData?.password === "string" ? userData.password : "";
  const role = userData?.role === "teacher" ? "teacher" : "student";

  if (userData?.acceptedPolicy !== true) {
    throw new ApiError(
      400,
      "Vui lòng đọc và tích chọn đồng ý tuân thủ Điều khoản & Chính sách bảo mật trước khi đăng ký",
    );
  }
  const fullName = validateFullName(userData?.fullName);
  const email = await assertDeliverableEmail(userData?.email, "Email");
  if (!password) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ họ tên, email và mật khẩu");
  }
  validatePasswordByRole(password, role);

  const existingUser = await prisma.users.findUnique({ where: { email } });
  if (existingUser) throw new ApiError(400, "Email đã được sử dụng");

  const otpInfo = await emailOtpService.issueEmailOtp({
    purpose: "register",
    email,
    recipientName: fullName,
  });

  const otpToken = jwt.sign(
    {
      purpose: "register_email_otp",
      email,
      fullName,
    },
    jwt_secret,
    { expiresIn: "10m" },
  );

  return {
    message: `Đã gửi mã xác thực OTP 6 chữ số tới ${otpInfo.maskedEmail} (hiệu lực 5 phút).`,
    otpToken,
    ...otpInfo,
  };
};

const resendRegisterOtp = async (otpToken) => {
  if (!otpToken) {
    throw new ApiError(400, "Phiên xác thực đăng ký không hợp lệ, vui lòng bấm Tạo tài khoản lại");
  }
  let decoded;
  try {
    decoded = jwt.verify(otpToken, jwt_secret);
  } catch {
    throw new ApiError(401, "Phiên xác thực đăng ký đã hết hạn, vui lòng bấm Tạo tài khoản lại");
  }
  if (decoded?.purpose !== "register_email_otp" || !decoded?.email) {
    throw new ApiError(403, "Token xác thực đăng ký không hợp lệ");
  }

  const existingUser = await prisma.users.findUnique({ where: { email: decoded.email } });
  if (existingUser) throw new ApiError(400, "Email đã được sử dụng");

  const otpInfo = await emailOtpService.issueEmailOtp({
    purpose: "register",
    email: decoded.email,
    recipientName: decoded.fullName || decoded.email,
  });

  return {
    message: `Đã gửi lại mã OTP mới tới ${otpInfo.maskedEmail}.`,
    ...otpInfo,
  };
};

const register = async (userData) => {
  const password = typeof userData?.password === "string" ? userData.password : "";
  const role = userData?.role === "teacher" ? "teacher" : "student";
  const otp = typeof userData?.otp === "string" ? userData.otp.trim() : "";

  if (userData?.acceptedPolicy !== true) {
    throw new ApiError(
      400,
      "Vui lòng đọc và tích chọn đồng ý tuân thủ Điều khoản & Chính sách bảo mật trước khi đăng ký",
    );
  }
  const fullName = validateFullName(userData?.fullName);
  const email = await assertDeliverableEmail(userData?.email, "Email");
  if (!password) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ họ tên, email và mật khẩu");
  }
  validatePasswordByRole(password, role);

  const existingUser = await prisma.users.findUnique({ where: { email } });
  if (existingUser) throw new ApiError(400, "Email đã được sử dụng");

  await emailOtpService.verifyEmailOtp({
    purpose: "register",
    email,
    otp,
    consume: true,
  });

  const namePart = fullName.split(/\s+/);
  const first_name = namePart.pop() || "";
  const last_name = namePart.join(" ") || "";

  const hashedPassword = await bcrypt.hash(password, 10);

  return await prisma.users.create({
    data: {
      email,
      password: hashedPassword,
      first_name: first_name.slice(0, 50),
      last_name: last_name.slice(0, 50),
      role,
      is_active: true,
    },
  });
};

const login = async (email, password, rememberMe = false, clientIp = null) => {
  const normalizedEmail = normalizeAndValidateEmail(email, "Email");
  if (!password) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ email và mật khẩu");
  }

  const lockState = accountLockout.checkLockout(normalizedEmail);
  if (lockState.locked) {
    throw new ApiError(
      429,
      `Tài khoản tạm thời bị khóa đăng nhập do nhập sai mật khẩu quá ${accountLockout.ACCOUNT_LOCKOUT_MAX_ATTEMPTS} lần. Vui lòng thử lại sau ${lockState.formattedRemaining}.`,
      "ACCOUNT_TEMP_LOCKED",
      { retryAfterSeconds: lockState.remainingSeconds },
    );
  }

  const user = await prisma.users.findUnique({ where: { email: normalizedEmail } });
  if (!user) throw new ApiError(400, "Tài khoản không tồn tại");
  if (user.is_active === false) {
    throw new ApiError(
      403,
      "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.",
      "ACCOUNT_LOCKED",
    );
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    const attemptInfo = accountLockout.recordFailedAttempt(normalizedEmail, clientIp);
    if (attemptInfo.justLocked) {
      throw new ApiError(
        429,
        `Tài khoản tạm thời bị khóa đăng nhập do nhập sai mật khẩu quá ${attemptInfo.attempts} lần. Vui lòng thử lại sau ${attemptInfo.formattedRemaining}.`,
        "ACCOUNT_TEMP_LOCKED",
        { retryAfterSeconds: attemptInfo.remainingSeconds },
      );
    }
    if (attemptInfo.remainingAttempts <= 2) {
      throw new ApiError(
        400,
        `Sai mật khẩu (còn ${attemptInfo.remainingAttempts} lần thử trước khi tạm khóa đăng nhập ${accountLockout.ACCOUNT_LOCKOUT_DURATION_MINUTES} phút)`,
      );
    }
    throw new ApiError(400, "Sai mật khẩu");
  }

  accountLockout.clearLockout(normalizedEmail);

  const weakIssues = getPasswordPolicyIssues(password, user.role);
  const passwordCompliance = {
    weak: weakIssues.length > 0,
    issues: weakIssues,
  };
  setPasswordCompliance(user.id, passwordCompliance.weak, passwordCompliance.issues);

  // Nếu là Admin hoặc Giáo viên đã bật Google Authenticator (2FA) -> dùng mã TOTP 6 số
  if (
    (user.role === "admin" || user.role === "teacher") &&
    user.two_factor_enabled &&
    user.two_factor_secret
  ) {
    const tempToken = jwt.sign(
      {
        userID: user.id,
        role: user.role,
        purpose: "login_2fa",
        rememberMe: Boolean(rememberMe),
        weakPasswordWarning: passwordCompliance.weak,
        weakPasswordIssues: passwordCompliance.issues,
      },
      jwt_secret,
      { expiresIn: "5m" },
    );
    return {
      requires2FA: true,
      requiresEmailOtp: false,
      tempToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  }

  // Các tài khoản chưa bật Google Authenticator (Học sinh, Giáo viên, Admin chưa bật 2FA) -> gửi mã OTP qua Email
  const existingCooldown = emailOtpService.getActiveOtpCooldown("login", user.email);
  let otpInfo;
  if (existingCooldown && existingCooldown.remainingCooldownSeconds > 0) {
    otpInfo = {
      email: existingCooldown.email,
      maskedEmail: existingCooldown.maskedEmail,
      expiresInSeconds: existingCooldown.remainingExpiresSeconds,
      resendCooldownSeconds: existingCooldown.remainingCooldownSeconds,
      reusedExisting: true,
    };
  } else {
    otpInfo = await emailOtpService.issueEmailOtp({
      purpose: "login",
      email: user.email,
      recipientName: formatUserFullName(user),
    });
  }

  const tempToken = jwt.sign(
    {
      userID: user.id,
      role: user.role,
      purpose: "login_email_otp",
      rememberMe: Boolean(rememberMe),
      weakPasswordWarning: passwordCompliance.weak,
      weakPasswordIssues: passwordCompliance.issues,
    },
    jwt_secret,
    { expiresIn: "10m" },
  );

  return {
    requires2FA: false,
    requiresEmailOtp: true,
    tempToken,
    maskedEmail: otpInfo.maskedEmail,
    expiresInSeconds: otpInfo.expiresInSeconds,
    resendCooldownSeconds: otpInfo.resendCooldownSeconds,
    reusedExisting: Boolean(otpInfo.reusedExisting),
    ...(otpInfo.devOtp ? { devOtp: otpInfo.devOtp } : {}),
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
  };
};

const verifyLoginEmailOtp = async (tempToken, otp) => {
  if (!tempToken) {
    throw new ApiError(400, "Phiên xác thực OTP không hợp lệ, vui lòng đăng nhập lại");
  }

  let decoded;
  try {
    decoded = jwt.verify(tempToken, jwt_secret);
  } catch {
    throw new ApiError(401, "Phiên xác thực OTP đã hết hạn, vui lòng đăng nhập lại");
  }

  if (decoded?.purpose !== "login_email_otp") {
    throw new ApiError(403, "Token xác thực OTP đăng nhập không hợp lệ");
  }

  const user = await prisma.users.findUnique({ where: { id: decoded.userID } });
  if (!user) {
    throw new ApiError(404, "Tài khoản không tồn tại");
  }
  if (user.is_active === false) {
    throw new ApiError(403, "Tài khoản đã bị khóa", "ACCOUNT_LOCKED");
  }

  await emailOtpService.verifyEmailOtp({
    purpose: "login",
    email: user.email,
    otp,
    consume: true,
  });

  const rememberMe = Boolean(decoded.rememberMe);
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user, rememberMe);

  await prisma.users.update({
    where: { id: user.id },
    data: { refresh_token: hashRefreshToken(refreshToken) },
  });

  const complianceOverride =
    typeof decoded.weakPasswordWarning === "boolean"
      ? {
          weak: decoded.weakPasswordWarning,
          issues: Array.isArray(decoded.weakPasswordIssues) ? decoded.weakPasswordIssues : [],
        }
      : null;
  if (complianceOverride) {
    setPasswordCompliance(user.id, complianceOverride.weak, complianceOverride.issues);
  }

  return {
    accessToken,
    refreshToken,
    rememberMe,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      avatar_url: normalizeUserMediaUrl(user.avatar_url),
      cover_url: normalizeUserMediaUrl(user.cover_url),
      ...buildUserSecurityMeta(user, complianceOverride),
    },
  };
};

const resendLoginEmailOtp = async (tempToken) => {
  if (!tempToken) {
    throw new ApiError(400, "Phiên xác thực OTP không hợp lệ, vui lòng đăng nhập lại");
  }

  let decoded;
  try {
    decoded = jwt.verify(tempToken, jwt_secret);
  } catch {
    throw new ApiError(401, "Phiên xác thực OTP đã hết hạn, vui lòng đăng nhập lại");
  }

  if (decoded?.purpose !== "login_email_otp") {
    throw new ApiError(403, "Token xác thực OTP không hợp lệ");
  }

  const user = await prisma.users.findUnique({ where: { id: decoded.userID } });
  if (!user) throw new ApiError(404, "Tài khoản không tồn tại");
  if (user.is_active === false) {
    throw new ApiError(403, "Tài khoản đã bị khóa", "ACCOUNT_LOCKED");
  }

  const otpInfo = await emailOtpService.issueEmailOtp({
    purpose: "login",
    email: user.email,
    recipientName: formatUserFullName(user),
  });

  return {
    message: `Đã gửi lại mã OTP mới tới ${otpInfo.maskedEmail}.`,
    ...otpInfo,
  };
};

const verifyAdminLogin2FA = async (tempToken, code) => {
  const cleanCode = String(code || "").replace(/\s+/g, "");
  if (!tempToken || !/^\d{6}$/.test(cleanCode)) {
    throw new ApiError(400, "Vui lòng nhập đủ mã xác thực 6 chữ số");
  }

  let decoded;
  try {
    decoded = jwt.verify(tempToken, jwt_secret);
  } catch {
    throw new ApiError(401, "Phiên xác thực 2FA đã hết hạn, vui lòng đăng nhập lại");
  }

  if (
    (decoded?.purpose !== "login_2fa" && decoded?.purpose !== "admin_2fa") ||
    (decoded?.role !== "admin" && decoded?.role !== "teacher")
  ) {
    throw new ApiError(403, "Token xác thực 2FA không hợp lệ");
  }

  const user = await prisma.users.findUnique({ where: { id: decoded.userID } });
  if (
    !user ||
    (user.role !== "admin" && user.role !== "teacher") ||
    !user.two_factor_enabled ||
    !user.two_factor_secret
  ) {
    throw new ApiError(403, "Tài khoản chưa kích hoạt 2FA");
  }
  if (user.is_active === false) {
    throw new ApiError(403, "Tài khoản đã bị khóa", "ACCOUNT_LOCKED");
  }

  let totpSecret;
  let needsSecretMigration = false;
  try {
    const decrypted = decryptTwoFactorSecret(user.two_factor_secret);
    totpSecret = decrypted.plaintext;
    needsSecretMigration = decrypted.needsMigration;
  } catch {
    throw new ApiError(500, "Không thể giải mã khóa bảo mật 2FA. Vui lòng liên hệ quản trị viên.");
  }

  const verification = verifySync({
    token: cleanCode,
    secret: totpSecret,
  });
  if (!verification?.valid) {
    throw new ApiError(400, "Mã xác thực 2FA không chính xác hoặc đã hết hạn");
  }

  const rememberMe = Boolean(decoded.rememberMe);
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user, rememberMe);

  await prisma.users.update({
    where: { id: user.id },
    data: {
      refresh_token: hashRefreshToken(refreshToken),
      ...(needsSecretMigration
        ? { two_factor_secret: encryptTwoFactorSecret(totpSecret) }
        : {}),
    },
  });

  const complianceOverride =
    typeof decoded.weakPasswordWarning === "boolean"
      ? {
          weak: decoded.weakPasswordWarning,
          issues: Array.isArray(decoded.weakPasswordIssues) ? decoded.weakPasswordIssues : [],
        }
      : null;
  if (complianceOverride) {
    setPasswordCompliance(user.id, complianceOverride.weak, complianceOverride.issues);
  }

  return {
    accessToken,
    refreshToken,
    rememberMe,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      avatar_url: user.avatar_url || null,
      cover_url: user.cover_url || null,
      ...buildUserSecurityMeta(user, complianceOverride),
    },
  };
};

const assert2FAEligible = (user) => {
  if (!user || (user.role !== "admin" && user.role !== "teacher")) {
    throw new ApiError(403, "Tính năng 2FA chỉ hỗ trợ cho tài khoản Quản trị viên và Giáo viên");
  }
};

const getAdmin2FAStatus = async (userId) => {
  const user = await prisma.users.findUnique({
    where: { id: Number(userId) },
    select: { id: true, email: true, role: true, two_factor_enabled: true },
  });
  assert2FAEligible(user);
  return {
    enabled: Boolean(user.two_factor_enabled),
    email: user.email,
    role: user.role,
  };
};

const setupAdmin2FA = async (userId) => {
  const user = await prisma.users.findUnique({ where: { id: Number(userId) } });
  assert2FAEligible(user);

  const secret = generateSecret();
  const issuer = user.role === "admin" ? "OnlineQuizz Admin" : "OnlineQuizz";
  const otpauthUri = generateURI({
    issuer,
    label: user.email,
    secret,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });

  await prisma.users.update({
    where: { id: user.id },
    data: { two_factor_secret: encryptTwoFactorSecret(secret) },
  });

  return {
    secret,
    qrCodeDataUrl,
    enabled: Boolean(user.two_factor_enabled),
  };
};

const enableAdmin2FA = async (userId, code) => {
  const cleanCode = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new ApiError(400, "Vui lòng nhập mã xác thực 6 chữ số từ ứng dụng Authenticator");
  }

  const user = await prisma.users.findUnique({ where: { id: Number(userId) } });
  assert2FAEligible(user);
  if (!user.two_factor_secret) {
    throw new ApiError(400, "Vui lòng tạo mã QR thiết lập 2FA trước");
  }

  let totpSecret;
  let needsSecretMigration = false;
  try {
    const decrypted = decryptTwoFactorSecret(user.two_factor_secret);
    totpSecret = decrypted.plaintext;
    needsSecretMigration = decrypted.needsMigration;
  } catch {
    throw new ApiError(500, "Khóa thiết lập 2FA không hợp lệ. Vui lòng tạo lại mã QR 2FA mới.");
  }

  const verification = verifySync({ token: cleanCode, secret: totpSecret });
  if (!verification?.valid) {
    throw new ApiError(400, "Mã 6 chữ số không chính xác. Vui lòng kiểm tra lại Google Authenticator.");
  }

  await prisma.users.update({
    where: { id: user.id },
    data: {
      two_factor_enabled: true,
      ...(needsSecretMigration
        ? { two_factor_secret: encryptTwoFactorSecret(totpSecret) }
        : {}),
    },
  });

  return { enabled: true, email: user.email, role: user.role };
};

const disableAdmin2FA = async (userId, currentPassword, code) => {
  const user = await prisma.users.findUnique({ where: { id: Number(userId) } });
  assert2FAEligible(user);
  if (REQUIRE_ADMIN_2FA && user.role === "admin") {
    throw new ApiError(
      403,
      "Chính sách bảo mật đang bắt buộc bật 2FA cho tài khoản Quản trị viên.",
    );
  }
  if (!currentPassword) {
    throw new ApiError(400, "Vui lòng nhập mật khẩu hiện tại để xác nhận tắt 2FA");
  }
  const passOk = await bcrypt.compare(String(currentPassword), user.password);
  if (!passOk) {
    throw new ApiError(400, "Mật khẩu hiện tại không chính xác");
  }
  if (user.two_factor_enabled && user.two_factor_secret) {
    const cleanCode = String(code || "").replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new ApiError(400, "Vui lòng nhập mã 6 chữ số từ Authenticator để tắt 2FA");
    }
    let totpSecret;
    try {
      totpSecret = decryptTwoFactorSecret(user.two_factor_secret).plaintext;
    } catch {
      throw new ApiError(500, "Không thể giải mã khóa bảo mật 2FA.");
    }
    const verification = verifySync({ token: cleanCode, secret: totpSecret });
    if (!verification?.valid) {
      throw new ApiError(400, "Mã xác thực 2FA không chính xác");
    }
  }

  await prisma.users.update({
    where: { id: user.id },
    data: { two_factor_enabled: false, two_factor_secret: null },
  });

  return { enabled: false, email: user.email, role: user.role };
};

const refresh = async (refreshToken) => {
  if (!refreshToken) {
    throw new ApiError(401, "Thiếu refresh token");
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, jwt_refresh_secret);
  } catch {
    throw new ApiError(403, "Refresh token không hợp lệ hoặc đã hết hạn");
  }

  const user = await prisma.users.findUnique({ where: { id: decoded.userID } });
  if (user && user.is_active === false) {
    throw new ApiError(
      403,
      "Tài khoản của bạn đã bị quản trị viên khóa. Vui lòng liên hệ quản trị viên.",
      "ACCOUNT_LOCKED",
    );
  }
  const tokenCheck = verifyStoredRefreshToken(user?.refresh_token, refreshToken);
  if (!user || !tokenCheck.valid) {
    throw new ApiError(403, "Refresh token đã bị thu hồi hoặc không còn hiệu lực");
  }
  if (tokenCheck.needsMigration) {
    await prisma.users.update({
      where: { id: user.id },
      data: { refresh_token: hashRefreshToken(refreshToken) },
    });
  }

  const accessToken = generateAccessToken(user);
  return {
    accessToken,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      avatar_url: user.avatar_url || null,
      cover_url: user.cover_url || null,
      ...buildUserSecurityMeta(user),
    },
  };
};

const logout = async (refreshToken, onlyUserId = null) => {
  if (!refreshToken) return { shouldClearCookie: true };

  if (onlyUserId !== null && onlyUserId !== undefined) {
    const targetId = Number(onlyUserId);
    if (Number.isInteger(targetId) && targetId > 0) {
      try {
        const decoded = jwt.verify(refreshToken, jwt_refresh_secret);
        if (decoded?.userID && Number(decoded.userID) !== targetId) {
          return { shouldClearCookie: false };
        }
      } catch {
        const decoded = jwt.decode(refreshToken);
        if (decoded?.userID && Number(decoded.userID) !== targetId) {
          return { shouldClearCookie: false };
        }
      }
    }
  }

  const candidates = Array.from(
    new Set([hashRefreshToken(refreshToken), refreshToken].filter(Boolean)),
  );
  await prisma.users.updateMany({
    where: { refresh_token: { in: candidates } },
    data: { refresh_token: null },
  });
  return { shouldClearCookie: true };
};

const googleLogin = async ({ accessToken, idToken, role, rememberMe = true }) => {
  const requestedRole = role === "teacher" ? "teacher" : "student";
  let profile = null;

  if (accessToken) {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new ApiError(401, "Token Google không hợp lệ hoặc đã hết hạn");
    }
    profile = await res.json();
  } else if (idToken) {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!res.ok) {
      throw new ApiError(401, "Google ID Token không hợp lệ hoặc đã hết hạn");
    }
    profile = await res.json();
    if (
      process.env.GOOGLE_CLIENT_ID &&
      profile.aud !== process.env.GOOGLE_CLIENT_ID
    ) {
      throw new ApiError(401, "Google Client ID không khớp");
    }
  } else {
    throw new ApiError(400, "Thiếu thông tin xác thực từ Google");
  }

  const email =
    typeof profile?.email === "string" ? profile.email.trim().toLowerCase() : "";
  if (!email) {
    throw new ApiError(400, "Không lấy được email từ tài khoản Google");
  }
  if (profile.email_verified === false || profile.email_verified === "false") {
    throw new ApiError(400, "Email Google chưa được xác minh");
  }

  const rawGooglePicture =
    typeof profile?.picture === "string" && profile.picture.trim()
      ? profile.picture.trim()
      : null;
  const googlePicture = rawGooglePicture
    ? rawGooglePicture.replace(/=s\d+-c$/, "=s400-c")
    : null;

  let user = await prisma.users.findUnique({ where: { email } });

  if (user) {
    if (user.is_active === false) {
      throw new ApiError(
        403,
        "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.",
        "ACCOUNT_LOCKED",
      );
    }
    if (user.role !== requestedRole) {
      const roleName =
        user.role === "teacher"
          ? "Giáo viên"
          : user.role === "admin"
            ? "Quản trị viên"
            : "Học sinh";
      throw new ApiError(
        400,
        `Tài khoản này là của ${roleName}. Vui lòng chuyển đúng tab đăng nhập.`,
      );
    }
    // Tự động đồng bộ ảnh đại diện Google nếu tài khoản đã tồn tại nhưng chưa có ảnh đại diện
    if (!user.avatar_url && googlePicture) {
      user = await prisma.users.update({
        where: { id: user.id },
        data: { avatar_url: googlePicture },
      });
    }
  } else {
    const fullName =
      typeof profile.name === "string" && profile.name.trim()
        ? profile.name.trim()
        : email.split("@")[0];
    const parts = fullName.split(/\s+/);
    const first_name = (profile.given_name || parts.pop() || "").slice(0, 50);
    const last_name = (profile.family_name || parts.join(" ") || "").slice(0, 50);
    const randomPass = crypto.randomBytes(24).toString("hex");
    const hashedPassword = await bcrypt.hash(randomPass, 10);

    user = await prisma.users.create({
      data: {
        email,
        password: hashedPassword,
        first_name,
        last_name,
        role: requestedRole,
        is_active: true,
        avatar_url: googlePicture,
      },
    });
  }

  // Nếu là Admin hoặc Giáo viên đã bật 2FA -> yêu cầu bước xác thực mã TOTP 6 số giống đăng nhập thường
  if (
    (user.role === "admin" || user.role === "teacher") &&
    user.two_factor_enabled &&
    user.two_factor_secret
  ) {
    const tempToken = jwt.sign(
      {
        userID: user.id,
        role: user.role,
        purpose: "login_2fa",
        rememberMe: Boolean(rememberMe),
      },
      jwt_secret,
      { expiresIn: "5m" },
    );
    return {
      requires2FA: true,
      tempToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  }

  const jwtAccessToken = generateAccessToken(user);
  const jwtRefreshToken = generateRefreshToken(user, Boolean(rememberMe));

  await prisma.users.update({
    where: { id: user.id },
    data: { refresh_token: hashRefreshToken(jwtRefreshToken) },
  });

  return {
    requires2FA: false,
    accessToken: jwtAccessToken,
    refreshToken: jwtRefreshToken,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      avatar_url: user.avatar_url || null,
      cover_url: user.cover_url || null,
      ...buildUserSecurityMeta(user),
    },
  };
};

const forgotPassword = async (emailInput) => {
  const email = normalizeAndValidateEmail(emailInput, "Email");

  const user = await prisma.users.findUnique({ where: { email } });
  if (!user) {
    throw new ApiError(404, "Không tìm thấy tài khoản nào với email này");
  }
  if (user.is_active === false) {
    throw new ApiError(403, "Tài khoản này hiện đang bị khóa");
  }

  const otpInfo = await emailOtpService.issueEmailOtp({
    purpose: "forgot_password",
    email,
    recipientName: formatUserFullName(user),
  });

  return {
    message: `Mã xác nhận OTP đã được gửi tới ${otpInfo.maskedEmail} (hiệu lực 5 phút).`,
    ...otpInfo,
  };
};

const resetPassword = async (emailInput, otpInput, newPassword) => {
  const email = normalizeAndValidateEmail(emailInput, "Email");
  const otp = typeof otpInput === "string" ? otpInput.trim() : "";
  const password = typeof newPassword === "string" ? newPassword : "";

  if (!otp || !password) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ email, mã OTP và mật khẩu mới");
  }

  await emailOtpService.verifyEmailOtp({
    purpose: "forgot_password",
    email,
    otp,
    consume: false,
  });

  const user = await prisma.users.findUnique({ where: { email } });
  if (!user) {
    emailOtpService.clearEmailOtp("forgot_password", email);
    throw new ApiError(404, "Tài khoản không tồn tại");
  }

  validatePasswordByRole(password, user.role);
  await assertPasswordNotReused(user, password);

  const hashedPassword = await bcrypt.hash(password, 10);
  await prisma.$transaction(async (tx) => {
    await recordPasswordHistoryTx(tx, user.id, user.password);
    await tx.users.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        password_changed_at: new Date(),
        refresh_token: null,
      },
    });
  });

  emailOtpService.clearEmailOtp("forgot_password", email);
  accountLockout.clearLockout(email);
  setPasswordCompliance(user.id, false, []);
  return { message: "Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại." };
};

module.exports = {
  sendRegisterOtp,
  resendRegisterOtp,
  register,
  login,
  verifyLoginEmailOtp,
  resendLoginEmailOtp,
  verifyAdminLogin2FA,
  getAdmin2FAStatus,
  setupAdmin2FA,
  enableAdmin2FA,
  disableAdmin2FA,
  googleLogin,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
};
