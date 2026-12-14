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

const parseCookieSameSite = () => {
  const raw = String(process.env.COOKIE_SAME_SITE || "").trim().toLowerCase();
  if (raw === "strict" || raw === "lax" || raw === "none") {
    return raw;
  }
  // Mặc định dùng "lax" vì Frontend (nguyenthithuynham.id.vn) và Backend (api.nguyenthithuynham.id.vn) cùng 1 site
  return "lax";
};

const parsePositiveInt = (envName, defaultValue, min = 1, max = 1440) => {
  const raw = process.env[envName];
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return defaultValue;
  }
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return defaultValue;
  }
  return parsed;
};

const parseGeoBlockMode = () => {
  const raw = String(process.env.GEO_BLOCK_MODE || "").trim().toLowerCase();
  if (raw === "off" || raw === "admin_only" || raw === "all") {
    return raw;
  }
  // Mặc định chặn cứng IP nước ngoài / VPN cho toàn bộ API (Admin, Giáo viên, Học sinh; trừ /api/health)
  return "all";
};

const parseAllowedCountries = () => {
  const raw = String(process.env.GEO_ALLOWED_COUNTRIES || "VN").trim();
  const list = raw
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  return new Set(list.length > 0 ? list : ["VN"]);
};

const JWT_SECRET = resolveJwtSecret("JWT_SECRET", "123123");
const JWT_REFRESH_SECRET = resolveJwtSecret("JWT_REFRESH_SECRET", "refresh_123123");
const DATA_ENCRYPTION_KEY =
  typeof process.env.DATA_ENCRYPTION_KEY === "string"
    ? process.env.DATA_ENCRYPTION_KEY.trim()
    : "";
const TRUST_PROXY_HOPS = parseTrustProxyHops();
const REQUIRE_ADMIN_2FA = String(process.env.REQUIRE_ADMIN_2FA || "").trim().toLowerCase() === "true";
const COOKIE_SAME_SITE = parseCookieSameSite();
const TURNSTILE_SECRET_KEY =
  typeof process.env.TURNSTILE_SECRET_KEY === "string"
    ? process.env.TURNSTILE_SECRET_KEY.trim()
    : "";
const TURNSTILE_ENABLED = Boolean(TURNSTILE_SECRET_KEY);
const ACCOUNT_LOCKOUT_MAX_ATTEMPTS = parsePositiveInt("ACCOUNT_LOCKOUT_MAX_ATTEMPTS", 5, 3, 20);
const ACCOUNT_LOCKOUT_WINDOW_MINUTES = parsePositiveInt("ACCOUNT_LOCKOUT_WINDOW_MINUTES", 15, 1, 120);
const ACCOUNT_LOCKOUT_DURATION_MINUTES = parsePositiveInt("ACCOUNT_LOCKOUT_DURATION_MINUTES", 15, 1, 1440);
const GEO_BLOCK_MODE = parseGeoBlockMode();
const GEO_ALLOWED_COUNTRIES = parseAllowedCountries();

module.exports = {
  isProduction,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  DATA_ENCRYPTION_KEY,
  TRUST_PROXY_HOPS,
  REQUIRE_ADMIN_2FA,
  COOKIE_SAME_SITE,
  TURNSTILE_SECRET_KEY,
  TURNSTILE_ENABLED,
  ACCOUNT_LOCKOUT_MAX_ATTEMPTS,
  ACCOUNT_LOCKOUT_WINDOW_MINUTES,
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
  GEO_BLOCK_MODE,
  GEO_ALLOWED_COUNTRIES,
};
