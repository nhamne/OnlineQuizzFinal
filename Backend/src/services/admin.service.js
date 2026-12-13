const prisma = require("../config/db");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const ApiError = require("../helpers/apiError");
const { validatePasswordByRole } = require("../helpers/passwordPolicy");
const {
  setPasswordCompliance,
  recordPasswordHistoryTx,
} = require("../helpers/passwordHistory");
const { formatDateVN } = require("../helpers/dateFormat");
const sessionEvents = require("./sessionEvents.service");
const cloudStorage = require("./cloudStorage.service");

const formatAdminUser = (u) => ({
  id: u.id,
  first_name: u.first_name || "",
  last_name: u.last_name || "",
  name: [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.email,
  email: u.email,
  phone: u.phone || "",
  role: u.role || "student",
  gender: u.gender || "",
  birthday: u.birthday ? u.birthday.toISOString().slice(0, 10) : null,
  is_active: u.is_active !== false,
  status: u.is_active === false ? "offline" : "online",
  datejoin: formatDateVN(u.created_at),
  createdAt: u.created_at ? u.created_at.toISOString() : null,
  stats: {
    classesCount:
      u.role === "teacher"
        ? (u._count?.classes ?? 0)
        : (u._count?.class_student ?? 0),
    examsCount: u._count?.exams ?? 0,
    sessionsCount:
      u.role === "teacher"
        ? (u._count?.exam_sessions ?? 0)
        : (u._count?.exam_participants ?? 0),
  },
});

const getAdminDashboard = async () => {
  const now = new Date();
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const dbQuotaMb = Math.max(
    1,
    Number.parseInt(String(process.env.DB_STORAGE_QUOTA_MB || "512"), 10) || 512,
  );
  const dbQuotaBytes = dbQuotaMb * 1024 * 1024;
  const serverRamQuotaMb = Math.max(
    64,
    Number.parseInt(String(process.env.SERVER_RAM_QUOTA_MB || "512"), 10) || 512,
  );
  const serverRamQuotaBytes = serverRamQuotaMb * 1024 * 1024;

  const [
    allUsers,
    recent24hAuditLogs,
    pendingReportsCount,
    dbSizeRows,
    cloudUsage,
    activeAnnouncementsCount,
  ] = await Promise.all([
    prisma.users.findMany({
      where: { role: { in: ["teacher", "student"] } },
      select: { id: true, role: true, is_active: true, created_at: true },
    }),
    prisma.audit_logs.findMany({
      where: { created_at: { gte: since24h } },
      select: { action: true, status: true, ip_address: true },
    }),
    prisma.reports.count({
      where: { target_role: "admin", status: "pending" },
    }),
    prisma
      .$queryRaw`SELECT pg_database_size(current_database())::bigint AS size_bytes`
      .catch(() => [{ size_bytes: 0 }]),
    cloudStorage.getCloudStorageUsage(),
    prisma.system_announcements
      .count({
        where: {
          is_active: true,
          OR: [{ expires_at: null }, { expires_at: { gt: now } }],
        },
      })
      .catch(() => 0),
  ]);

  const totalUsers = allUsers.length;
  const teacherCount = allUsers.filter((u) => u.role === "teacher").length;
  const studentCount = allUsers.filter((u) => u.role === "student").length;
  const lockedUsers = allUsers.filter((u) => u.is_active === false).length;

  const thisMonthUsers = allUsers.filter(
    (u) => u.created_at && u.created_at >= startOfThisMonth,
  ).length;
  const lastMonthUsers = allUsers.filter(
    (u) =>
      u.created_at &&
      u.created_at >= startOfLastMonth &&
      u.created_at < startOfThisMonth,
  ).length;
  const growthPercent =
    lastMonthUsers > 0
      ? Math.round(((thisMonthUsers - lastMonthUsers) / lastMonthUsers) * 100)
      : thisMonthUsers > 0
        ? 100
        : 0;

  let blockedEvents24h = 0;
  let failedLogins24h = 0;
  const uniqueIps24h = new Set();
  for (const row of recent24hAuditLogs) {
    if (row.ip_address) uniqueIps24h.add(row.ip_address);
    if (row.action === "login_failed" || row.action === "admin_2fa_failed") {
      failedLogins24h += 1;
    }
    if (
      row.status === "blocked" ||
      row.action === "waf_blocked" ||
      row.action === "rate_limit_exceeded"
    ) {
      blockedEvents24h += 1;
    }
  }

  const dbUsedBytes = Number(dbSizeRows?.[0]?.size_bytes || 0);
  const dbRemainingBytes = Math.max(0, dbQuotaBytes - dbUsedBytes);
  const dbUsedPercent = Number(Math.min(100, (dbUsedBytes / dbQuotaBytes) * 100).toFixed(2));

  const memUsage = process.memoryUsage();
  const ramUsedBytes = Number(memUsage.rss || 0);
  const ramRemainingBytes = Math.max(0, serverRamQuotaBytes - ramUsedBytes);
  const ramUsedPercent = Number(
    Math.min(100, (ramUsedBytes / serverRamQuotaBytes) * 100).toFixed(1),
  );

  // Build last 6 months user growth chart
  const monthLabels = [];
  const teacherSeries = [];
  const studentSeries = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const nextD = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1);
    monthLabels.push(`Thg ${d.getMonth() + 1}`);
    teacherSeries.push(
      allUsers.filter(
        (u) =>
          u.role === "teacher" &&
          u.created_at &&
          u.created_at >= d &&
          u.created_at < nextD,
      ).length,
    );
    studentSeries.push(
      allUsers.filter(
        (u) =>
          u.role === "student" &&
          u.created_at &&
          u.created_at >= d &&
          u.created_at < nextD,
      ).length,
    );
  }

  return {
    stats: {
      totalUsers,
      teacherCount,
      studentCount,
      lockedUsers,
      growthPercent,
      blockedEvents24h,
      failedLogins24h,
      uniqueIps24h: uniqueIps24h.size,
      pendingReportsCount,
      activeAnnouncementsCount,
    },
    storage: {
      database: {
        provider: "PostgreSQL (Neon)",
        usedBytes: dbUsedBytes,
        quotaBytes: dbQuotaBytes,
        remainingBytes: dbRemainingBytes,
        usedPercent: dbUsedPercent,
      },
      cloud: cloudUsage,
      serverMemory: {
        provider: "Render Runtime RAM",
        usedBytes: ramUsedBytes,
        quotaBytes: serverRamQuotaBytes,
        remainingBytes: ramRemainingBytes,
        usedPercent: ramUsedPercent,
        uptimeSeconds: Math.floor(process.uptime()),
      },
    },
    growthChart: {
      categories: monthLabels,
      teachers: teacherSeries,
      students: studentSeries,
    },
  };
};

const getUsers = async () => {
  const users = await prisma.users.findMany({
    where: { role: { in: ["teacher", "student"] } },
    orderBy: { id: "desc" },
    include: {
      _count: {
        select: {
          classes: true,
          class_student: true,
          exams: true,
          exam_sessions: true,
          exam_participants: true,
        },
      },
    },
  });

  return users.map(formatAdminUser);
};

const getUserDetail = async (userId) => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Mã người dùng không hợp lệ");
  }

  const user = await prisma.users.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          classes: true,
          class_student: true,
          exams: true,
          exam_sessions: true,
          exam_participants: true,
        },
      },
    },
  });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");
  return formatAdminUser(user);
};

const toggleUserStatus = async (userId, adminId, isActive) => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Mã người dùng không hợp lệ");
  }
  if (id === Number(adminId)) {
    throw new ApiError(400, "Không thể tự khóa tài khoản quản trị viên của chính bạn");
  }

  const user = await prisma.users.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");
  if (user.role === "admin") {
    throw new ApiError(403, "Không thể khóa tài khoản quản trị viên");
  }

  const nextActive = typeof isActive === "boolean" ? isActive : user.is_active === false;
  const updated = await prisma.users.update({
    where: { id },
    data: {
      is_active: nextActive,
      ...(nextActive ? {} : { refresh_token: null }),
    },
    include: {
      _count: {
        select: {
          classes: true,
          class_student: true,
          exams: true,
          exam_sessions: true,
          exam_participants: true,
        },
      },
    },
  });

  if (nextActive) {
    sessionEvents.setUserActiveState(id, true);
  } else {
    sessionEvents.notifyAccountLocked(
      id,
      "Tài khoản của bạn đã bị quản trị viên khóa. Bạn không thể tiếp tục sử dụng hệ thống và phiên đăng nhập sẽ tự động đăng xuất.",
    );
  }

  return formatAdminUser(updated);
};

const resetUserPassword = async (userId, newPassword) => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Mã người dùng không hợp lệ");
  }
  const user = await prisma.users.findUnique({ where: { id } });
  if (!user) throw new ApiError(404, "Không tìm thấy người dùng");
  if (user.role === "admin") {
    throw new ApiError(403, "Không thể đặt lại mật khẩu quản trị viên tại đây");
  }

  let finalPassword = "";
  if (typeof newPassword === "string" && newPassword.trim()) {
    finalPassword = newPassword.trim();
    validatePasswordByRole(finalPassword, user.role);
  } else {
    finalPassword = `Qz@${crypto.randomBytes(5).toString("hex")}9`;
  }

  const hashedPassword = await bcrypt.hash(finalPassword, 10);
  await prisma.$transaction(async (tx) => {
    await recordPasswordHistoryTx(tx, id, user.password);
    await tx.users.update({
      where: { id },
      data: {
        password: hashedPassword,
        password_changed_at: new Date(),
        refresh_token: null,
      },
    });
  });

  setPasswordCompliance(id, false, []);

  return {
    userId: id,
    email: user.email,
    newPassword: finalPassword,
  };
};

module.exports = {
  getAdminDashboard,
  getUsers,
  getUserDetail,
  toggleUserStatus,
  resetUserPassword,
};
