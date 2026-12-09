/**
 * Middleware ghi nhật ký truy cập HTTP dạng 1 dòng JSON ra stdout (phục vụ Render/Cloud Logs & Slide 10).
 * Tuyệt đối không ghi request body, query nhạy cảm hay header (password, token, authorization, cookie, base64Data).
 */
const requestLogger = (req, res, next) => {
  const startNs = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const rawUrl = req.originalUrl || req.url || "/";
    const safePath = String(rawUrl).split("?")[0];

    const entry = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: safePath,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      ip: req.ip || req.socket?.remoteAddress || "unknown",
      userId: req.user?.userID ?? null,
    };

    process.stdout.write(`${JSON.stringify(entry)}\n`);
  });

  next();
};

module.exports = requestLogger;
