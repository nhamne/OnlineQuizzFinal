const prisma = require("../config/db");

const ACTION_LABELS = {
  login_success: "Đăng nhập thành công",
  login_failed: "Đăng nhập thất bại",
  login_2fa_challenge: "Yêu cầu xác thực 2FA",
  admin_2fa_success: "Xác thực 2FA thành công",
  admin_2fa_failed: "Xác thực 2FA thất bại",
  admin_2fa_enabled: "Bật bảo mật 2FA",
  admin_2fa_disabled: "Tắt bảo mật 2FA",
  logout: "Đăng xuất",
  password_changed: "Đổi mật khẩu",
  password_reset: "Đặt lại mật khẩu (OTP)",
  admin_user_status_changed: "Khóa / Mở khóa tài khoản",
  admin_user_role_changed: "Thay đổi vai trò người dùng",
  admin_user_deleted: "Xóa tài khoản người dùng",
  report_resolved: "Xử lý báo cáo hệ thống",
  rate_limit_exceeded: "Chặn vượt giới hạn tần suất (Brute-force / DDoS)",
  account_login_locked: "Khóa tạm tài khoản (Sai mật khẩu nhiều lần)",
  captcha_failed: "Chặn nghi vấn Bot (CAPTCHA thất bại)",
  geo_ip_blocked: "Chặn truy cập từ IP nước ngoài (Geo-blocking)",
  waf_blocked: "WAF chặn yêu cầu độc hại (SQLi / XSS)",
  file_security_blocked: "Chặn tệp tải lên giả mạo / nguy hiểm (Deep Inspection)",
  malware_file_blocked: "Chặn mã độc trong tệp tải lên (Malware Scan)",
  exam_file_cloud_stored: "Lưu tệp đề thi sạch lên Cloud Storage",
  system_announcement_created: "Phát thông báo / cảnh báo bảo mật hệ thống",
  system_announcement_updated: "Cập nhật thông báo hệ thống",
  system_announcement_deleted: "Xóa thông báo hệ thống",
};

const extractRequestContext = (req) => {
  if (!req) return { ipAddress: null, userAgent: null };
  const forwarded = req.headers?.["x-forwarded-for"];
  const rawIp =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  const ipAddress = rawIp ? String(rawIp).replace(/^::ffff:/, "").slice(0, 64) : null;
  const rawUa = req.headers?.["user-agent"] || null;
  const userAgent = rawUa ? String(rawUa).slice(0, 255) : null;
  return { ipAddress, userAgent };
};

const writeAuditLog = async ({
  userId = null,
  actorEmail = null,
  actorRole = null,
  action,
  resource = null,
  status = "success",
  req = null,
  detail = null,
  metadata = null,
}) => {
  if (!action) return null;
  const { ipAddress, userAgent } = extractRequestContext(req);
  const numericUid = Number(userId);

  try {
    return await prisma.audit_logs.create({
      data: {
        user_id: Number.isInteger(numericUid) && numericUid > 0 ? numericUid : null,
        actor_email: actorEmail ? String(actorEmail).slice(0, 120) : null,
        actor_role: actorRole ? String(actorRole).slice(0, 20) : null,
        action: String(action).slice(0, 60),
        resource: resource ? String(resource).slice(0, 60) : null,
        status: String(status).slice(0, 20),
        ip_address: ipAddress,
        user_agent: userAgent,
        detail: detail ? String(detail).slice(0, 500) : null,
        metadata: metadata && typeof metadata === "object" ? metadata : undefined,
      },
    });
  } catch (err) {
    console.error("Failed to write audit_logs:", err.message);
    return null;
  }
};

const getAdminAuditLogs = async ({ action = "all", status = "all", search = "", limit = 100 } = {}) => {
  const safeLimit = Math.min(200, Math.max(10, Number(limit) || 100));
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const where = {};
  if (action && action !== "all") {
    where.action = String(action);
  }
  if (status && status !== "all") {
    where.status = String(status);
  }
  const kw = typeof search === "string" ? search.trim() : "";
  if (kw) {
    where.OR = [
      { actor_email: { contains: kw, mode: "insensitive" } },
      { ip_address: { contains: kw, mode: "insensitive" } },
      { detail: { contains: kw, mode: "insensitive" } },
      { action: { contains: kw, mode: "insensitive" } },
      { resource: { contains: kw, mode: "insensitive" } },
    ];
  }

  const [logsRaw, totalLogs, recent24hLogs] = await Promise.all([
    prisma.audit_logs.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: safeLimit,
      include: {
        users: {
          select: { id: true, first_name: true, last_name: true, email: true, role: true },
        },
      },
    }),
    prisma.audit_logs.count(),
    prisma.audit_logs.findMany({
      where: { created_at: { gte: since24h } },
      select: { action: true, status: true, ip_address: true },
    }),
  ]);

  let failedLogins24h = 0;
  let blockedEvents24h = 0;
  const uniqueIps = new Set();
  const riskByIp = new Map();

  for (const row of recent24hLogs) {
    if (row.ip_address) uniqueIps.add(row.ip_address);
    const isFailedAuth =
      row.action === "login_failed" || row.action === "admin_2fa_failed";
    const isBlocked =
      row.status === "blocked" ||
      row.action === "waf_blocked" ||
      row.action === "rate_limit_exceeded";

    if (isFailedAuth) failedLogins24h += 1;
    if (isBlocked) blockedEvents24h += 1;

    if ((isFailedAuth || isBlocked) && row.ip_address) {
      riskByIp.set(row.ip_address, (riskByIp.get(row.ip_address) || 0) + 1);
    }
  }

  const suspiciousIps = Array.from(riskByIp.entries())
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([ip, count]) => ({ ip, count }));

  const logs = logsRaw.map((log) => {
    const actorName = log.users
      ? [log.users.last_name, log.users.first_name].filter(Boolean).join(" ").trim() || log.users.email
      : log.actor_email || "Khách / Chưa đăng nhập";
    return {
      id: log.id,
      userId: log.user_id,
      actorName,
      actorEmail: log.actor_email || log.users?.email || "",
      actorRole: log.actor_role || log.users?.role || "guest",
      action: log.action,
      actionLabel: ACTION_LABELS[log.action] || log.action,
      resource: log.resource || "",
      status: log.status,
      ipAddress: log.ip_address || "--",
      userAgent: log.user_agent || "",
      detail: log.detail || "",
      createdAt: log.created_at.toISOString(),
    };
  });

  return {
    summary: {
      totalLogs,
      failedLogins24h,
      blockedEvents24h,
      uniqueIps24h: uniqueIps.size,
      suspiciousIps,
    },
    logs,
  };
};

module.exports = {
  ACTION_LABELS,
  extractRequestContext,
  writeAuditLog,
  getAdminAuditLogs,
};
