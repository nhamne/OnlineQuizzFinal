const nodemailer = require("nodemailer");
const { formatDateTimeVN } = require("../helpers/dateFormat");

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getFrontendBaseUrl = () => {
  const raw = String(process.env.FRONTEND_URL || "https://nguyenthithuynham.id.vn")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .find(Boolean);
  return raw || "https://nguyenthithuynham.id.vn";
};

const parseFromAddress = () => {
  const fromEmail =
    (process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || "").trim() ||
    "noreply@nguyenthithuynham.id.vn";
  const fromName = (process.env.MAIL_FROM_NAME || "OnlineQuizz").trim();
  const formatted = (process.env.MAIL_FROM || "").trim() || `${fromName} <${fromEmail}>`;
  return { fromEmail, fromName, formatted };
};

const getConfiguredEmailProvider = () => {
  if (String(process.env.RESEND_API_KEY || "").trim()) return "resend";
  if (String(process.env.BREVO_API_KEY || "").trim()) return "brevo";
  if (
    String(process.env.SMTP_HOST || "").trim() &&
    String(process.env.SMTP_USER || "").trim() &&
    String(process.env.SMTP_PASS || "").trim()
  ) {
    return "smtp";
  }
  return null;
};

let cachedSmtpTransporter = null;

const getSmtpTransporter = () => {
  if (cachedSmtpTransporter) return cachedSmtpTransporter;
  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;

  cachedSmtpTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: String(process.env.SMTP_USER || "").trim(),
      pass: String(process.env.SMTP_PASS || "").trim(),
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return cachedSmtpTransporter;
};

const sendEmail = async ({ to, subject, html, text }) => {
  const recipient = String(to || "").trim();
  if (!recipient || !recipient.includes("@")) {
    return { ok: false, skipped: true, reason: "invalid_recipient" };
  }

  const provider = getConfiguredEmailProvider();
  if (!provider) {
    return { ok: false, skipped: true, reason: "provider_not_configured" };
  }

  const { fromEmail, fromName, formatted } = parseFromAddress();

  if (provider === "resend") {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${String(process.env.RESEND_API_KEY).trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: formatted,
        to: [recipient],
        subject,
        html,
        text,
      }),
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Resend HTTP ${response.status}: ${errBody.slice(0, 200)}`);
    }
    return { ok: true, provider: "resend" };
  }

  if (provider === "brevo") {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": String(process.env.BREVO_API_KEY).trim(),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: recipient }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Brevo HTTP ${response.status}: ${errBody.slice(0, 200)}`);
    }
    return { ok: true, provider: "brevo" };
  }

  // SMTP via nodemailer
  const transporter = getSmtpTransporter();
  await transporter.sendMail({
    from: formatted,
    to: recipient,
    subject,
    text,
    html,
  });
  return { ok: true, provider: "smtp" };
};

const buildNewSessionEmailPayload = ({ studentName, session }) => {
  const baseUrl = getFrontendBaseUrl();
  const sessionUrl = `${baseUrl}/student/my-sessions/${session.id}`;
  const startLabel = formatDateTimeVN(session.startTime);
  const endLabel = formatDateTimeVN(session.endTime);

  const safeStudent = escapeHtml(studentName || "bạn");
  const safeSessionName = escapeHtml(session.name);
  const safeExamName = escapeHtml(session.examName || "Đề thi trắc nghiệm");
  const safeSubject = escapeHtml(session.subjectName || "Chưa phân môn");
  const safeClassName = escapeHtml(session.className || "");
  const safeTeacher = escapeHtml(session.teacherName || "Giáo viên phụ trách");
  const safeNote = session.note ? escapeHtml(session.note) : "";
  const safeDuration = Number(session.duration) || 0;
  const safeQuestions = Number(session.questionCount) || 0;
  const hasPassword = Boolean(session.hasPassword);

  const subject = `[OnlineQuizz] Thông báo ca thi mới: ${session.name}`;

  const textLines = [
    `Xin chào ${studentName || "bạn"},`,
    "",
    `Giáo viên ${session.teacherName || ""} vừa tạo một ca thi mới cho lớp ${session.className || ""}:`,
    `- Tên ca thi: ${session.name}`,
    `- Môn học: ${session.subjectName || "Chưa phân môn"}`,
    `- Đề thi: ${session.examName || ""}`,
    `- Thời gian mở ca: ${startLabel}`,
    `- Thời gian đóng ca: ${endLabel}`,
    `- Thời lượng làm bài: ${safeDuration} phút (${safeQuestions} câu hỏi)`,
    hasPassword
      ? "- Bảo mật phòng thi: Ca thi có mật khẩu (vui lòng nhận mật khẩu từ giáo viên khi vào thi)."
      : "- Bảo mật phòng thi: Không yêu cầu mật khẩu phòng thi.",
    session.note ? `- Ghi chú từ giáo viên: ${session.note}` : null,
    "",
    `Truy cập ca thi tại: ${sessionUrl}`,
    "",
    "Trân trọng,",
    "Hệ thống thi trực tuyến OnlineQuizz",
  ].filter((line) => line !== null);

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 14px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0c5b9c,#1d4ed8);padding:24px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">OnlineQuizz • Thông báo ca thi mới</div>
              <h1 style="margin:8px 0 0;font-size:20px;line-height:1.35;font-weight:700;">${safeSessionName}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">Xin chào <strong>${safeStudent}</strong>,</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                Giáo viên <strong>${safeTeacher}</strong> vừa tổ chức một ca thi mới cho lớp <strong>${safeClassName}</strong>. Dưới đây là thông tin chi tiết để bạn chuẩn bị đúng giờ:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:13px;">
                <tr>
                  <td style="padding:6px 0;color:#64748b;width:140px;">Môn học:</td>
                  <td style="padding:6px 0;font-weight:600;color:#0f172a;">${safeSubject}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;color:#64748b;">Đề thi:</td>
                  <td style="padding:6px 0;font-weight:600;color:#0f172a;">${safeExamName}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;color:#64748b;">Thời gian mở:</td>
                  <td style="padding:6px 0;font-weight:600;color:#0f766e;">${escapeHtml(startLabel)}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;color:#64748b;">Thời gian đóng:</td>
                  <td style="padding:6px 0;font-weight:600;color:#b91c1c;">${escapeHtml(endLabel)}</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;color:#64748b;">Thời lượng:</td>
                  <td style="padding:6px 0;font-weight:600;color:#0f172a;">${safeDuration} phút (${safeQuestions} câu hỏi)</td>
                </tr>
                <tr>
                  <td style="padding:6px 0;color:#64748b;">Mật khẩu thi:</td>
                  <td style="padding:6px 0;color:#334155;">${hasPassword ? "Có mật khẩu bảo vệ (giáo viên cung cấp tại giờ thi)" : "Không yêu cầu mật khẩu"}</td>
                </tr>
                ${
                  safeNote
                    ? `<tr><td style="padding:6px 0;color:#64748b;vertical-align:top;">Ghi chú:</td><td style="padding:6px 0;color:#334155;">${safeNote}</td></tr>`
                    : ""
                }
              </table>

              <div style="text-align:center;margin:22px 0 10px;">
                <a href="${escapeHtml(sessionUrl)}" style="display:inline-block;padding:12px 26px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:700;">
                  Xem chi tiết ca thi
                </a>
              </div>

              <p style="margin:18px 0 0;font-size:12px;color:#64748b;line-height:1.5;text-align:center;">
                Nếu nút không hoạt động, hãy sao chép đường dẫn sau vào trình duyệt:<br />
                <a href="${escapeHtml(sessionUrl)}" style="color:#1d4ed8;word-break:break-all;">${escapeHtml(sessionUrl)}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 28px;text-align:center;font-size:11px;color:#94a3b8;">
              Email tự động từ hệ thống thi trực tuyến OnlineQuizz. Vui lòng không chia sẻ tài khoản hoặc mật khẩu đăng nhập với bất kỳ ai.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return { subject, html, text: textLines.join("\n") };
};

/**
 * Gửi email thông báo ca thi mới tới danh sách học sinh theo từng lô nhỏ (batch) để không nghẽn API.
 */
const sendNewSessionEmailsToStudents = async (students = [], sessionInfo = {}) => {
  const provider = getConfiguredEmailProvider();
  const validStudents = (Array.isArray(students) ? students : []).filter(
    (s) => s && typeof s.email === "string" && s.email.includes("@"),
  );

  if (validStudents.length === 0) {
    return { provider, total: 0, sent: 0, failed: 0, skipped: 0 };
  }

  if (!provider) {
    console.info(
      `[EmailService] Chưa cấu hình dịch vụ Email (BREVO_API_KEY / RESEND_API_KEY / SMTP_*) — bỏ qua gửi email cho ${validStudents.length} học sinh của ca thi "${sessionInfo.name}".`,
    );
    return {
      provider: null,
      total: validStudents.length,
      sent: 0,
      failed: 0,
      skipped: validStudents.length,
    };
  }

  let sent = 0;
  let failed = 0;
  const BATCH_SIZE = 5;

  for (let i = 0; i < validStudents.length; i += BATCH_SIZE) {
    const batch = validStudents.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (student) => {
        const mail = buildNewSessionEmailPayload({
          studentName: student.fullName,
          session: sessionInfo,
        });
        await sendEmail({
          to: student.email,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
        });
      }),
    );

    for (const res of results) {
      if (res.status === "fulfilled") {
        sent += 1;
      } else {
        failed += 1;
        console.warn("[EmailService] Gửi email ca thi thất bại:", res.reason?.message || res.reason);
      }
    }

    if (i + BATCH_SIZE < validStudents.length) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  console.info(
    `[EmailService:${provider}] Đã gửi email thông báo ca thi "${sessionInfo.name}": thành công ${sent}/${validStudents.length}, lỗi ${failed}.`,
  );

  return { provider, total: validStudents.length, sent, failed, skipped: 0 };
};

const OTP_PURPOSE_CONFIG = {
  register: {
    subject: "[OnlineQuizz] Mã OTP xác thực đăng ký tài khoản",
    heading: "Xác thực địa chỉ email đăng ký",
    intro: "Bạn đang yêu cầu tạo tài khoản mới trên hệ thống thi trực tuyến OnlineQuizz.",
    actionNote: "Nhập mã OTP dưới đây vào màn hình đăng ký để hoàn tất tạo tài khoản:",
    warning: "Nếu bạn không thực hiện yêu cầu đăng ký này, hãy bỏ qua email này.",
  },
  login: {
    subject: "[OnlineQuizz] Mã OTP xác thực đăng nhập",
    heading: "Xác thực đăng nhập 2 lớp qua Email",
    intro: "Hệ thống ghi nhận một yêu cầu đăng nhập vào tài khoản OnlineQuizz của bạn.",
    actionNote: "Nhập mã OTP 6 chữ số bên dưới để hoàn tất đăng nhập:",
    warning:
      "Nếu không phải bạn vừa đăng nhập, hãy đổi mật khẩu ngay lập tức và KHÔNG chia sẻ mã này cho bất kỳ ai.",
  },
  change_password: {
    subject: "[OnlineQuizz] Mã OTP xác nhận đổi mật khẩu",
    heading: "Xác nhận thay đổi mật khẩu tài khoản",
    intro: "Bạn vừa gửi yêu cầu cập nhật mật khẩu mới cho tài khoản OnlineQuizz.",
    actionNote: "Nhập mã OTP dưới đây để xác nhận đổi mật khẩu:",
    warning:
      "Nếu bạn không yêu cầu đổi mật khẩu, tài khoản của bạn có thể đang bị người khác truy cập — hãy kiểm tra bảo mật ngay.",
  },
  forgot_password: {
    subject: "[OnlineQuizz] Mã OTP đặt lại mật khẩu",
    heading: "Khôi phục mật khẩu tài khoản",
    intro: "Bạn vừa yêu cầu đặt lại mật khẩu trên hệ thống OnlineQuizz.",
    actionNote: "Nhập mã OTP 6 chữ số bên dưới để thiết lập mật khẩu mới:",
    warning: "Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.",
  },
};

const buildOtpEmailPayload = ({ recipientName, otp, purpose = "login", expiresMinutes = 5 }) => {
  const cfg = OTP_PURPOSE_CONFIG[purpose] || OTP_PURPOSE_CONFIG.login;
  const safeName = escapeHtml(recipientName || "bạn");
  const safeOtp = escapeHtml(otp);
  const safeMinutes = Math.max(1, Number(expiresMinutes) || 5);

  const text = [
    `Xin chào ${recipientName || "bạn"},`,
    "",
    cfg.intro,
    cfg.actionNote,
    "",
    `MÃ OTP CỦA BẠN: ${otp}`,
    `(Hiệu lực trong ${safeMinutes} phút — tuyệt đối không chia sẻ mã này cho bất kỳ ai)`,
    "",
    cfg.warning,
    "",
    "Trân trọng,",
    "Hệ thống OnlineQuizz",
  ].join("\n");

  const html = `
  <div style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#0369a1,#1d4ed8);padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">OnlineQuizz Security</div>
        <h1 style="margin:6px 0 0;font-size:19px;font-weight:700;line-height:1.3;">${escapeHtml(cfg.heading)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 10px;font-size:14px;line-height:1.6;">Xin chào <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(cfg.intro)}</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(cfg.actionNote)}</p>
        <div style="text-align:center;margin:0 0 18px;">
          <div style="display:inline-block;padding:14px 28px;border-radius:14px;background:#eff6ff;border:2px dashed #3b82f6;font-size:30px;font-weight:800;letter-spacing:8px;color:#1e3a8a;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
            ${safeOtp}
          </div>
          <div style="margin-top:8px;font-size:12px;color:#64748b;">
            Mã có hiệu lực trong <strong>${safeMinutes} phút</strong> và chỉ sử dụng 1 lần.
          </div>
        </div>
        <div style="padding:12px 14px;border-radius:12px;background:#fef2f2;border:1px solid #fecaca;font-size:12.5px;line-height:1.55;color:#991b1b;">
          <strong>Lưu ý bảo mật:</strong> ${escapeHtml(cfg.warning)}
        </div>
      </div>
      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11.5px;color:#94a3b8;text-align:center;">
        Email tự động từ Hệ thống thi trắc nghiệm trực tuyến OnlineQuizz — vui lòng không trả lời thư này.
      </div>
    </div>
  </div>`;

  return { subject: cfg.subject, html, text };
};

const sendOtpEmail = async ({ to, recipientName, otp, purpose = "login", expiresMinutes = 5 }) => {
  const payload = buildOtpEmailPayload({ recipientName, otp, purpose, expiresMinutes });
  return sendEmail({
    to,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  });
};

module.exports = {
  getConfiguredEmailProvider,
  sendEmail,
  buildNewSessionEmailPayload,
  sendNewSessionEmailsToStudents,
  buildOtpEmailPayload,
  sendOtpEmail,
};
