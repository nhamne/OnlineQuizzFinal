const isProduction = process.env.NODE_ENV === "production";

const resolveJwtSecret = (envName, devFallback) => {
  const raw = typeof process.env[envName] === "string" ? process.env[envName].trim() : "";

  if (isProduction) {
    if (!raw || raw.length < 32) {
      throw new Error(
        `[Security] Biến môi trường ${envName} bắt buộc phải được cấu hình và dài tối thiểu 32 ký tự khi NODE_ENV=production.`,
      );
    }
    return raw;
  }

  return raw || devFallback;
};

const parseTrustProxyHops = () => {
  const raw = process.env.TRUST_PROXY_HOPS;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return 1;
  }
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10) {
    return 1;
  }
  return parsed;
};

const JWT_SECRET = resolveJwtSecret("JWT_SECRET", "123123");
const JWT_REFRESH_SECRET = resolveJwtSecret("JWT_REFRESH_SECRET", "refresh_123123");
const TRUST_PROXY_HOPS = parseTrustProxyHops();
const REQUIRE_ADMIN_2FA = String(process.env.REQUIRE_ADMIN_2FA || "").trim().toLowerCase() === "true";

module.exports = {
  isProduction,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  TRUST_PROXY_HOPS,
  REQUIRE_ADMIN_2FA,
};
