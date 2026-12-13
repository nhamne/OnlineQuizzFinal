const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { buildUserSecurityMeta, PASSWORD_MAX_AGE_DAYS } = require("../helpers/passwordHistory");
const notificationService = require("./notification.service");

const VALID_SEVERITIES = new Set(["info", "warning", "critical"]);
const VALID_TARGET_ROLES = new Set(["all", "teacher", "student"]);

const SEVERITY_PRIORITY = { critical: 0, warning: 1, info: 2 };
const SEVERITY_LABELS = {
  info: "Thông tin hệ thống",
  warning: "Cảnh báo bảo mật",
  critical: "Khẩn cấp / Sự cố",
};
const TARGET_LABELS = {
  all: "Toàn hệ thống (GV & HS)",
  teacher: "Chỉ Giáo viên",
  student: "Chỉ Học sinh",
};

let tableEnsured = false;

/**
 * Đảm bảo bảng system_announcements tồn tại trên PostgreSQL kể cả khi chưa chạy prisma db push thủ công.
 * Dùng câu lệnh DDL tĩnh qua tagged template (không chứa dữ liệu người dùng).
 */
const ensureAnnouncementsTable = async () => {
  if (tableEnsured) return;
  try {
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS public.system_announcements (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        content TEXT NOT NULL,
        severity VARCHAR(20) NOT NULL DEFAULT 'warning',
        target_role VARCHAR(20) NOT NULL DEFAULT 'all',
        is_active BOOLEAN NOT NULL DEFAULT true,
        expires_at TIMESTAMP(6) NULL,
        created_by INT NULL REFERENCES public.users(id) ON DELETE SET NULL,
        created_at TIMESTAMP(6) NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP(6) NOT NULL DEFAULT NOW()
      )
    `;
    await prisma.$executeRaw`
      CREATE INDEX IF NOT EXISTS system_announcements_active_idx
      ON public.system_announcements (is_active, target_role, created_at)
    `;
    tableEnsured = true;
  } catch (err) {
    console.warn("[Announcements] Không thể tự kiểm tra bảng system_announcements:", err?.message);
  }
};

const formatAnnouncement = (row) => {
  const authorName = row.author
    ? [row.author.last_name, row.author.first_name].filter(Boolean).join(" ").trim() ||
      row.author.email
    : "Quản trị viên hệ thống";
  const now = Date.now();
  const isExpired = Boolean(row.expires_at && row.expires_at.getTime() <= now);

  return {
    id: row.id,
    title: row.title,
    content: row.content,
    severity: row.severity || "warning",
    severityLabel: SEVERITY_LABELS[row.severity] || row.severity,
    targetRole: row.target_role || "all",
    targetRoleLabel: TARGET_LABELS[row.target_role] || row.target_role,
    isActive: Boolean(row.is_active),
    isExpired,
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    createdAt: row.created_at ? row.created_at.toISOString() : null,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : null,
    authorName,
  };
};

const getAdminAnnouncements = async () => {
  await ensureAnnouncementsTable();
  const rows = await prisma.system_announcements.findMany({
    orderBy: [{ created_at: "desc" }],
    include: {
      author: { select: { id: true, first_name: true, last_name: true, email: true } },
    },
    take: 100,
  });

  const items = rows.map(formatAnnouncement);
  return {
    summary: {
      total: items.length,
      active: items.filter((a) => a.isActive && !a.isExpired).length,
      critical: items.filter((a) => a.isActive && !a.isExpired && a.severity === "critical").length,
    },
    items,
  };
};

const createAnnouncement = async (adminId, payload) => {
  await ensureAnnouncementsTable();
  const title = typeof payload?.title === "string" ? payload.title.trim() : "";
  const content = typeof payload?.content === "string" ? payload.content.trim() : "";
  const severity = VALID_SEVERITIES.has(payload?.severity) ? payload.severity : "warning";
  const targetRole = VALID_TARGET_ROLES.has(payload?.targetRole) ? payload.targetRole : "all";

  if (title.length < 3 || title.length > 200) {
    throw new ApiError(400, "Tiêu đề thông báo phải từ 3 đến 200 ký tự");
  }
  if (content.length < 5 || content.length > 3000) {
    throw new ApiError(400, "Nội dung thông báo phải từ 5 đến 3000 ký tự");
  }

  let expiresAt = null;
  if (payload?.expiresAt) {
    const parsed = new Date(payload.expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new ApiError(400, "Thời gian hết hạn thông báo không hợp lệ");
    }
    if (parsed.getTime() <= Date.now()) {
      throw new ApiError(400, "Thời gian hết hạn phải lớn hơn thời điểm hiện tại");
    }
    expiresAt = parsed;
  }

  const created = await prisma.system_announcements.create({
    data: {
      title,
      content,
      severity,
      target_role: targetRole,
      is_active: true,
      expires_at: expiresAt,
      created_by: Number(adminId) || null,
    },
    include: {
      author: { select: { id: true, first_name: true, last_name: true, email: true } },
    },
  });

  return formatAnnouncement(created);
};

const updateAnnouncement = async (idInput, payload) => {
  await ensureAnnouncementsTable();
  const id = Number(idInput);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Mã thông báo không hợp lệ");
  }

  const existing = await prisma.system_announcements.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "Không tìm thấy thông báo hệ thống");
  }

  const data = { updated_at: new Date() };
  if (typeof payload?.isActive === "boolean") {
    data.is_active = payload.isActive;
  }
  if (typeof payload?.title === "string") {
    const t = payload.title.trim();
    if (t.length < 3 || t.length > 200) {
      throw new ApiError(400, "Tiêu đề thông báo phải từ 3 đến 200 ký tự");
    }
    data.title = t;
  }
  if (typeof payload?.content === "string") {
    const c = payload.content.trim();
    if (c.length < 5 || c.length > 3000) {
      throw new ApiError(400, "Nội dung thông báo phải từ 5 đến 3000 ký tự");
    }
    data.content = c;
  }
  if (payload?.severity !== undefined) {
    if (!VALID_SEVERITIES.has(payload.severity)) {
      throw new ApiError(400, "Mức độ cảnh báo không hợp lệ");
    }
    data.severity = payload.severity;
  }
  if (payload?.targetRole !== undefined) {
    if (!VALID_TARGET_ROLES.has(payload.targetRole)) {
      throw new ApiError(400, "Đối tượng nhận thông báo không hợp lệ");
    }
    data.target_role = payload.targetRole;
  }
  if (payload?.expiresAt !== undefined) {
    if (!payload.expiresAt) {
      data.expires_at = null;
    } else {
      const parsed = new Date(payload.expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new ApiError(400, "Thời gian hết hạn không hợp lệ");
      }
      data.expires_at = parsed;
    }
  }

  const updated = await prisma.system_announcements.update({
    where: { id },
    data,
    include: {
      author: { select: { id: true, first_name: true, last_name: true, email: true } },
    },
  });

  return formatAnnouncement(updated);
};

const deleteAnnouncement = async (idInput) => {
  await ensureAnnouncementsTable();
  const id = Number(idInput);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, "Mã thông báo không hợp lệ");
  }
  const existing = await prisma.system_announcements.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "Không tìm thấy thông báo hệ thống");
  }
  await prisma.system_announcements.delete({ where: { id } });
  return { id, message: "Đã xóa thông báo hệ thống" };
};

/**
 * Lấy danh sách Thông báo từ Admin & Cảnh báo bảo mật tự động từ Hệ thống
 * dành cho tài khoản đang đăng nhập (Admin, Giáo viên hoặc Học sinh).
 */
const getActiveNoticesForUser = async (userId) => {
  await ensureAnnouncementsTable();
  const uid = Number(userId);
  const now = new Date();

  const user = await prisma.users.findUnique({ where: { id: uid } });
  if (!user) {
    throw new ApiError(404, "Không tìm thấy người dùng");
  }

  const role = user.role || "student";
  const targetRoles = role === "admin" ? ["all", "teacher", "student"] : ["all", role];

  const rows = await prisma.system_announcements.findMany({
    where: {
      is_active: true,
      target_role: { in: targetRoles },
      OR: [{ expires_at: null }, { expires_at: { gt: now } }],
    },
    orderBy: [{ created_at: "desc" }],
    include: {
      author: { select: { id: true, first_name: true, last_name: true, email: true } },
    },
    take: 20,
  });

  const adminAnnouncements = rows
    .map(formatAnnouncement)
    .sort((a, b) => {
      const pDiff = (SEVERITY_PRIORITY[a.severity] ?? 9) - (SEVERITY_PRIORITY[b.severity] ?? 9);
      if (pDiff !== 0) return pDiff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

  const securityMeta = buildUserSecurityMeta(user);
  const profileSecurityPath =
    role === "admin"
      ? "/admin/profile?tab=security"
      : role === "teacher"
        ? "/teacher/profile?tab=security"
        : "/student/profile?tab=security";

  const systemAlerts = [];

  if (securityMeta.passwordExpiredWarning) {
    systemAlerts.push({
      id: "auto-password-expired-90d",
      source: "system",
      severity: "critical",
      severityLabel: "Yêu cầu bảo mật bắt buộc",
      title: `Mật khẩu của bạn đã quá ${PASSWORD_MAX_AGE_DAYS} ngày chưa thay đổi`,
      content: `Lần thay đổi mật khẩu gần nhất đã cách đây ${securityMeta.daysSincePasswordChange} ngày. Theo chính sách bảo mật áp dụng cho tất cả tài khoản (Admin, Giáo viên, Học sinh), vui lòng đổi sang mật khẩu mạnh mới (≥ 12 ký tự, không trùng 5 mật khẩu gần nhất).`,
      actionUrl: profileSecurityPath,
      actionLabel: "Đổi mật khẩu ngay",
      createdAt: securityMeta.password_changed_at,
    });
  }

  if (securityMeta.weakPasswordWarning) {
    const issueSuffix =
      Array.isArray(securityMeta.weakPasswordIssues) && securityMeta.weakPasswordIssues.length > 0
        ? ` (đang thiếu: ${securityMeta.weakPasswordIssues.join(", ")})`
        : "";
    systemAlerts.push({
      id: "auto-weak-password",
      source: "system",
      severity: "warning",
      severityLabel: "Cảnh báo bảo mật tài khoản",
      title: "Mật khẩu hiện tại chưa đạt quy chuẩn bảo mật mới",
      content: `Mật khẩu hiện tại của bạn chưa đáp ứng quy chuẩn mới${issueSuffix}. Vui lòng cập nhật mật khẩu tối thiểu 12 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt.`,
      actionUrl: profileSecurityPath,
      actionLabel: "Cập nhật mật khẩu",
      createdAt: now.toISOString(),
    });
  }

  if (role === "admin" && !securityMeta.two_factor_enabled) {
    systemAlerts.push({
      id: "auto-admin-2fa",
      source: "system",
      severity: "critical",
      severityLabel: "Cảnh báo quản trị",
      title: "Tài khoản Quản trị viên chưa bật xác thực 2 lớp (2FA)",
      content:
        "Vui lòng kích hoạt Google Authenticator (TOTP) để ngăn chặn truy cập trái phép vào hệ thống quản trị.",
      actionUrl: "/admin/profile?tab=security",
      actionLabel: "Thiết lập 2FA ngay",
      createdAt: now.toISOString(),
    });
  }

  // Lấy thông báo cá nhân (ca thi mới, báo cáo đề từ GV/HS, phản hồi báo cáo...)
  const personalNotifications = await notificationService.getUserNotifications(uid, 40);
  const existingRefKeys = new Set(
    personalNotifications.map((n) => n.refKey).filter(Boolean),
  );

  // Tương thích ngược: bổ sung các báo cáo đang chờ xử lý (pending) tạo trước khi có bảng user_notifications
  try {
    if (role === "teacher") {
      const pendingTeacherReports = await prisma.reports.findMany({
        where: { target_role: "teacher", target_teacher_id: uid, status: "pending" },
        orderBy: { created_at: "desc" },
        take: 15,
        include: {
          reporter: { select: { first_name: true, last_name: true, email: true, role: true } },
          exam_sessions: { select: { name: true } },
        },
      });
      for (const r of pendingTeacherReports) {
        const refKey = `report:${r.id}`;
        if (existingRefKeys.has(refKey)) continue;
        const rName =
          [r.reporter?.last_name, r.reporter?.first_name].filter(Boolean).join(" ").trim() ||
          r.reporter?.email ||
          "Người dùng";
        const fromTeacher = r.reporter?.role === "teacher";
        personalNotifications.push({
          id: -r.id,
          category: "report_received",
          categoryLabel: "Báo cáo chờ xử lý",
          severity: "warning",
          senderRole: fromTeacher ? "teacher" : "student",
          senderRoleLabel: fromTeacher ? "Giáo viên" : "Học sinh",
          senderName: rName,
          title: fromTeacher
            ? `GV ${rName} báo cáo câu hỏi kho chia sẻ`
            : `Học sinh ${rName} báo cáo ${r.exam_sessions?.name ? `ca thi "${r.exam_sessions.name}"` : "đề thi"}`,
          content: `Lý do: ${r.reason}. ${String(r.content || "").slice(0, 160)}`,
          actionUrl: "/teacher/reports",
          actionLabel: "Xem & xử lý báo cáo",
          isRead: false,
          refKey,
          createdAt: r.created_at ? r.created_at.toISOString() : null,
        });
      }
    } else if (role === "admin") {
      const pendingAdminReports = await prisma.reports.findMany({
        where: { target_role: "admin", status: "pending" },
        orderBy: { created_at: "desc" },
        take: 15,
        include: {
          reporter: { select: { first_name: true, last_name: true, email: true, role: true } },
        },
      });
      for (const r of pendingAdminReports) {
        const refKey = `report:${r.id}`;
        if (existingRefKeys.has(refKey)) continue;
        const rName =
          [r.reporter?.last_name, r.reporter?.first_name].filter(Boolean).join(" ").trim() ||
          r.reporter?.email ||
          "Người dùng";
        personalNotifications.push({
          id: -r.id,
          category: "report_received",
          categoryLabel: "Báo cáo chờ duyệt",
          severity: "warning",
          senderRole: r.reporter?.role || "teacher",
          senderRoleLabel: r.reporter?.role === "student" ? "Học sinh" : "Giáo viên",
          senderName: rName,
          title: `Báo cáo học liệu mới từ ${rName}`,
          content: `Lý do: ${r.reason}. ${String(r.content || "").slice(0, 160)}`,
          actionUrl: "/admin/reports",
          actionLabel: "Mở trang duyệt báo cáo",
          isRead: false,
          refKey,
          createdAt: r.created_at ? r.created_at.toISOString() : null,
        });
      }
    }
  } catch (err) {
    console.warn("[Notices] Không thể tải báo cáo chờ xử lý:", err?.message || err);
  }

  personalNotifications.sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );

  const unreadPersonalCount = personalNotifications.filter((n) => !n.isRead).length;
  const unreadCount = unreadPersonalCount + systemAlerts.length + adminAnnouncements.length;

  return {
    systemAlerts,
    adminAnnouncements,
    personalNotifications,
    securityMeta,
    unreadCount,
    totalCount: systemAlerts.length + adminAnnouncements.length + personalNotifications.length,
  };
};

module.exports = {
  ensureAnnouncementsTable,
  getAdminAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getActiveNoticesForUser,
};
