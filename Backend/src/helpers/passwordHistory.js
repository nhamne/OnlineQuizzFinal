const bcrypt = require("bcrypt");
const prisma = require("../config/db");
const ApiError = require("./apiError");
const { REQUIRE_ADMIN_2FA } = require("../config/security");

const PASSWORD_MAX_AGE_DAYS = 90;
const ADMIN_PASSWORD_MAX_AGE_DAYS = PASSWORD_MAX_AGE_DAYS;
const PASSWORD_HISTORY_LIMIT = 5;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Ghi nhớ trạng thái mật khẩu yếu của tài khoản cũ (được phát hiện tại thời điểm đăng nhập thành công)
// userId -> { weak: boolean, issues: string[] }
const passwordComplianceByUser = new Map();

const setPasswordCompliance = (userId, isWeak, issues = []) => {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return;
  passwordComplianceByUser.set(uid, {
    weak: Boolean(isWeak),
    issues: Array.isArray(issues) ? issues.slice(0, 6) : [],
  });
};

const getPasswordCompliance = (userId) => {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return null;
  return passwordComplianceByUser.get(uid) || null;
};

const buildUserSecurityMeta = (user, complianceOverride = null) => {
  const changedAtRaw = user?.password_changed_at || user?.created_at || new Date();
  const changedAtDate =
    changedAtRaw instanceof Date ? changedAtRaw : new Date(changedAtRaw);
  const validChangedAt = Number.isNaN(changedAtDate.getTime()) ? new Date() : changedAtDate;
  const daysSincePasswordChange = Math.max(
    0,
    Math.floor((Date.now() - validChangedAt.getTime()) / MS_PER_DAY),
  );

  const isAdmin = user?.role === "admin";
  const twoFactorEnabled = Boolean(user?.two_factor_enabled);
  // Chính sách 90 ngày áp dụng đồng nhất cho tất cả vai trò: Admin, Giáo viên và Học sinh
  const passwordExpiredWarning = daysSincePasswordChange >= PASSWORD_MAX_AGE_DAYS;
  const daysUntilPasswordExpiry = Math.max(0, PASSWORD_MAX_AGE_DAYS - daysSincePasswordChange);
  const require2FASetup = isAdmin && REQUIRE_ADMIN_2FA && !twoFactorEnabled;

  const compliance = complianceOverride || getPasswordCompliance(user?.id);

  return {
    two_factor_enabled: twoFactorEnabled,
    password_changed_at: validChangedAt.toISOString(),
    daysSincePasswordChange,
    daysUntilPasswordExpiry,
    passwordMaxAgeDays: PASSWORD_MAX_AGE_DAYS,
    passwordExpiredWarning,
    require2FASetup,
    ...(compliance
      ? {
          weakPasswordWarning: Boolean(compliance.weak),
          weakPasswordIssues: compliance.weak ? compliance.issues : [],
        }
      : {}),
  };
};

const assertPasswordNotReused = async (user, plainNewPassword) => {
  const candidate = String(plainNewPassword || "");

  if (user?.password) {
    const sameAsCurrent = await bcrypt.compare(candidate, user.password);
    if (sameAsCurrent) {
      throw new ApiError(400, "Mật khẩu mới không được trùng với mật khẩu hiện tại");
    }
  }

  const recentHistories = await prisma.password_histories.findMany({
    where: { user_id: Number(user.id) },
    orderBy: { created_at: "desc" },
    take: PASSWORD_HISTORY_LIMIT,
    select: { password_hash: true },
  });

  for (const entry of recentHistories) {
    const matched = await bcrypt.compare(candidate, entry.password_hash);
    if (matched) {
      throw new ApiError(
        400,
        `Mật khẩu mới không được trùng với ${PASSWORD_HISTORY_LIMIT} mật khẩu gần nhất đã sử dụng`,
      );
    }
  }
};

const recordPasswordHistoryTx = async (tx, userId, previousPasswordHash) => {
  const uid = Number(userId);
  if (!uid || !previousPasswordHash) return;

  await tx.password_histories.create({
    data: {
      user_id: uid,
      password_hash: previousPasswordHash,
    },
  });

  // Giữ tối đa PASSWORD_HISTORY_LIMIT bản ghi mới nhất cho mỗi tài khoản
  const overflowRows = await tx.password_histories.findMany({
    where: { user_id: uid },
    orderBy: { created_at: "desc" },
    skip: PASSWORD_HISTORY_LIMIT,
    select: { id: true },
  });

  if (overflowRows.length > 0) {
    await tx.password_histories.deleteMany({
      where: { id: { in: overflowRows.map((r) => r.id) } },
    });
  }
};

module.exports = {
  PASSWORD_MAX_AGE_DAYS,
  ADMIN_PASSWORD_MAX_AGE_DAYS,
  PASSWORD_HISTORY_LIMIT,
  setPasswordCompliance,
  getPasswordCompliance,
  buildUserSecurityMeta,
  assertPasswordNotReused,
  recordPasswordHistoryTx,
};
