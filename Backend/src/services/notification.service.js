const prisma = require("../config/db");

let ensurePromise = null;
let tableReady = false;

/**
 * Đảm bảo bảng user_notifications tồn tại trên PostgreSQL kể cả khi chưa chạy prisma db push thủ công.
 * Dùng câu lệnh DDL tĩnh qua Prisma tagged template (không nhận input người dùng).
 */
const ensureUserNotificationsTable = async () => {
  if (tableReady) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    try {
      await prisma.$executeRaw`
        CREATE TABLE IF NOT EXISTS public.user_notifications (
          id SERIAL PRIMARY KEY,
          user_id INT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
          category VARCHAR(40) NOT NULL DEFAULT 'system',
          severity VARCHAR(20) NOT NULL DEFAULT 'info',
          sender_role VARCHAR(20) NOT NULL DEFAULT 'system',
          sender_name VARCHAR(120) NULL,
          title VARCHAR(200) NOT NULL,
          content TEXT NOT NULL,
          action_url VARCHAR(255) NULL,
          action_label VARCHAR(80) NULL,
          is_read BOOLEAN NOT NULL DEFAULT false,
          ref_key VARCHAR(120) NULL,
          created_at TIMESTAMP(6) NOT NULL DEFAULT NOW()
        )
      `;
      await prisma.$executeRaw`
        CREATE INDEX IF NOT EXISTS idx_user_notifications_user_read_created
        ON public.user_notifications (user_id, is_read, created_at DESC)
      `;
      await prisma.$executeRaw`
        CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
        ON public.user_notifications (user_id, created_at DESC)
      `;
      tableReady = true;
    } catch (err) {
      ensurePromise = null;
      console.warn(
        "[Notifications] Không thể tự kiểm tra bảng user_notifications:",
        err?.message || err,
      );
    }
  })();

  return ensurePromise;
};

const CATEGORY_LABELS = {
  exam_session: "Ca thi mới",
  report_received: "Báo cáo mới",
  report_resolved: "Phản hồi báo cáo",
  shared_bank: "Kho chia sẻ",
  admin_announcement: "Thông báo Admin",
  system: "Hệ thống",
};

const SENDER_ROLE_LABELS = {
  admin: "Quản trị viên",
  teacher: "Giáo viên",
  student: "Học sinh",
  system: "Hệ thống",
};

const formatNotificationRow = (row) => ({
  id: row.id,
  category: row.category || "system",
  categoryLabel: CATEGORY_LABELS[row.category] || "Thông báo",
  severity: row.severity || "info",
  senderRole: row.sender_role || "system",
  senderRoleLabel: SENDER_ROLE_LABELS[row.sender_role] || "Hệ thống",
  senderName: row.sender_name || "",
  title: row.title,
  content: row.content,
  actionUrl: row.action_url || "",
  actionLabel: row.action_label || "",
  isRead: Boolean(row.is_read),
  refKey: row.ref_key || null,
  createdAt: row.created_at ? row.created_at.toISOString() : null,
});

/**
 * Tạo hàng loạt thông báo trong hệ thống cho danh sách userId.
 */
const createNotificationsForUsers = async (userIds = [], payload = {}) => {
  await ensureUserNotificationsTable();
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(userIds) ? userIds : [])
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );
  if (uniqueIds.length === 0) return { createdCount: 0 };

  const title = String(payload.title || "").trim().slice(0, 200);
  const content = String(payload.content || "").trim();
  if (!title || !content) return { createdCount: 0 };

  try {
    const result = await prisma.user_notifications.createMany({
      data: uniqueIds.map((uid) => ({
        user_id: uid,
        category: String(payload.category || "system").slice(0, 40),
        severity: ["info", "warning", "critical"].includes(payload.severity)
          ? payload.severity
          : "info",
        sender_role: String(payload.senderRole || "system").slice(0, 20),
        sender_name: payload.senderName ? String(payload.senderName).slice(0, 120) : null,
        title,
        content,
        action_url: payload.actionUrl ? String(payload.actionUrl).slice(0, 255) : null,
        action_label: payload.actionLabel ? String(payload.actionLabel).slice(0, 80) : null,
        ref_key: payload.refKey ? String(payload.refKey).slice(0, 120) : null,
        is_read: false,
      })),
    });
    return { createdCount: result.count || uniqueIds.length };
  } catch (err) {
    console.warn("[Notifications] Không thể tạo thông báo:", err?.message || err);
    return { createdCount: 0 };
  }
};

const getUserNotifications = async (userId, limit = 40) => {
  await ensureUserNotificationsTable();
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return [];

  try {
    const rows = await prisma.user_notifications.findMany({
      where: { user_id: uid },
      orderBy: [{ created_at: "desc" }],
      take: limit,
    });
    return rows.map(formatNotificationRow);
  } catch (err) {
    console.warn("[Notifications] Không thể đọc thông báo:", err?.message || err);
    return [];
  }
};

const markNotificationsRead = async (userId, options = {}) => {
  await ensureUserNotificationsTable();
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) return { updatedCount: 0 };

  const notificationId = Number(options.notificationId);
  if (Number.isInteger(notificationId) && notificationId > 0) {
    const res = await prisma.user_notifications.updateMany({
      where: { id: notificationId, user_id: uid, is_read: false },
      data: { is_read: true },
    });
    return { updatedCount: res.count };
  }

  const res = await prisma.user_notifications.updateMany({
    where: { user_id: uid, is_read: false },
    data: { is_read: true },
  });
  return { updatedCount: res.count };
};

module.exports = {
  ensureUserNotificationsTable,
  createNotificationsForUsers,
  getUserNotifications,
  markNotificationsRead,
  CATEGORY_LABELS,
  SENDER_ROLE_LABELS,
};
