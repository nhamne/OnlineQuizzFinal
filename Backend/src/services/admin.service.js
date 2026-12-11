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
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [
    allUsers,
    sessionsToday,
    runningSessions,
    totalExams,
    totalSubmissions,
    violationAgg,
    categories,
  ] = await Promise.all([
    prisma.users.findMany({
      where: { role: { in: ["teacher", "student"] } },
      select: { id: true, role: true, is_active: true, created_at: true },
    }),
    prisma.exam_sessions.count({
      where: {
        start_time: { lt: endOfToday },
        end_time: { gte: startOfToday },
      },
    }),
    prisma.exam_sessions.count({
      where: {
        start_time: { lte: now },
        end_time: { gte: now },
      },
    }),
    prisma.exams.count(),
    prisma.exam_participants.count({
      where: { status: "submitted" },
    }),
    prisma.exam_participants.aggregate({
      _sum: { violation_count: true },
    }),
    prisma.categories.findMany({
      include: {
        _count: { select: { questions: true } },
      },
    }),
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

  // Build last 6 months growth chart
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

  // Group questions by subject name (merging same-name categories across teachers)
  const subjectTotals = new Map();
  for (const cat of categories) {
    const count = cat._count?.questions ?? 0;
    if (count <= 0) continue;
    const key = cat.name.trim();
    subjectTotals.set(key, (subjectTotals.get(key) || 0) + count);
  }
  const sortedSubjects = Array.from(subjectTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return {
    stats: {
      totalUsers,
      teacherCount,
      studentCount,
      lockedUsers,
      growthPercent,
      sessionsToday,
      runningSessions,
      totalViolations: violationAgg._sum?.violation_count ?? 0,
      totalExams,
      totalSubmissions,
    },
    growthChart: {
      categories: monthLabels,
      teachers: teacherSeries,
      students: studentSeries,
    },
    questionsBySubject: {
      labels: sortedSubjects.map(([name]) => name),
      series: sortedSubjects.map(([, count]) => count),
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
