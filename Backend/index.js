if (!process.env.TZ) {
  process.env.TZ = "Asia/Ho_Chi_Minh";
}
require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const prisma = require("./src/config/db");
const { ensureExamVariantsSchema } = require("./src/helpers/examVariantSchema");
const { ensureUserNotificationsTable } = require("./src/services/notification.service");
const { TRUST_PROXY_HOPS } = require("./src/config/security");
const {
  globalApiLimiter,
  geoGuard,
  wafGuard,
} = require("./src/middlewares/security.middleware");
const requestLogger = require("./src/middlewares/requestLogger.middleware");
const authRouter = require("./src/routes/auth.route");
const userRouter = require("./src/routes/user.routes");
const classRouter = require("./src/routes/class.route");
const questionBankRouter = require("./src/routes/questionBank.route");
const examRouter = require("./src/routes/exam.route");
const sessionRouter = require("./src/routes/session.route");
const teacherRouter = require("./src/routes/teacher.route");
const studentRouter = require("./src/routes/student.route");
const adminRouter = require("./src/routes/admin.route");
const reportRouter = require("./src/routes/report.route");

const app = express();
app.set("trust proxy", TRUST_PROXY_HOPS);

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);

app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = typeof origin === "string" ? origin.trim().replace(/\/+$/, "") : "";
      if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin không được phép bởi chính sách CORS"));
    },
    credentials: true,
    exposedHeaders: ["Retry-After"],
  }),
);

// Giới hạn kích thước JSON theo từng route để chống DoS RAM (chỉ nới cho 2 route upload)
const jsonDefaultParser = express.json({ limit: "1mb" });
const jsonMediaUploadParser = express.json({ limit: "5mb" });
const jsonExamFileParser = express.json({ limit: "20mb" });

app.use((req, res, next) => {
  const normalizedPath = req.path.replace(/\/+$/, "");
  if (req.method === "POST" && normalizedPath === "/api/exams/parse-file") {
    return jsonExamFileParser(req, res, next);
  }
  if (req.method === "PUT" && normalizedPath === "/api/users/me/media") {
    return jsonMediaUploadParser(req, res, next);
  }
  return jsonDefaultParser(req, res, next);
});
app.use(cookieParser());
app.use(requestLogger);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Healthcheck endpoint cho Render / UptimeRobot / Cloudflare Monitoring (không lộ stack trace)
app.get("/api/health", async (req, res) => {
  const basePayload = {
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      status: "ok",
      db: "connected",
      ...basePayload,
    });
  } catch {
    return res.status(503).json({
      status: "error",
      db: "disconnected",
      ...basePayload,
    });
  }
});

// Ngăn trình duyệt/proxy lưu cache dữ liệu API cá nhân & đề thi
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

// Bảo vệ toàn bộ /api bằng Rate Limiter, Kiểm soát vùng địa lý (Geo-blocking) & Application WAF
app.use("/api", globalApiLimiter, geoGuard, wafGuard);

app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/classes", classRouter);
app.use("/api/question-bank", questionBankRouter);
app.use("/api/exams", examRouter);
app.use("/api/sessions", sessionRouter);
app.use("/api/teacher", teacherRouter);
app.use("/api/student", studentRouter);
app.use("/api/admin", adminRouter);
app.use("/api/reports", reportRouter);

// Custom 404 JSON handler (ngăn Express 5 tự ghi đè CSP thành "default-src 'none'" thiếu frame-ancestors/form-action/base-uri)
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "Không tìm thấy tài nguyên yêu cầu.",
  });
});

// Xử lý lỗi chung từ middleware (PayloadTooLarge 413, JSON sai cú pháp, CORS...)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: "Dữ liệu gửi lên vượt quá giới hạn dung lượng cho phép.",
    });
  }
  if (err.type === "entity.parse.failed" || err.status === 400) {
    return res.status(400).json({
      success: false,
      message: "Dữ liệu JSON không hợp lệ.",
    });
  }
  if (err.message && err.message.includes("CORS")) {
    return res.status(403).json({
      success: false,
      message: err.message,
    });
  }
  console.error("Unhandled middleware error:", err.message);
  return res.status(500).json({
    success: false,
    message: "Lỗi hệ thống",
  });
});

const PORT = Number(process.env.PORT) || 3000;
ensureExamVariantsSchema().catch(() => {});
ensureUserNotificationsTable().catch(() => {});
const server = app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
// Giữ kết nối keep-alive lâu hơn ngưỡng pool ~60s của Render/Cloudflare Proxy để tránh lỗi 502 Bad Gateway ngẫu nhiên
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
