const dns = require("dns").promises;
const ApiError = require("./apiError");
const { normalizeAndValidateEmail } = require("./inputValidation");

// Danh sách tên miền email rác / dùng 1 lần (Disposable / Temporary Email) phổ biến
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "10minutemail.org",
  "10minmail.com",
  "20minutemail.com",
  "20minutemail.it",
  "anonbox.net",
  "binkmail.com",
  "bobmail.info",
  "burnermail.io",
  "crazymailing.com",
  "deadaddress.com",
  "discard.email",
  "discardmail.com",
  "discardmail.de",
  "disposableemailaddresses.com",
  "dispostable.com",
  "dodgeit.com",
  "dodgit.com",
  "dropmail.me",
  "emailfake.com",
  "emailondeck.com",
  "emkei.cz",
  "fakeinbox.com",
  "fakemail.net",
  "fakemailgenerator.com",
  "filzmail.com",
  "fivermail.com",
  "getairmail.com",
  "getnada.com",
  "getonemail.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "harakirimail.com",
  "inboxalias.com",
  "incognitomail.com",
  "incognitomail.net",
  "incognitomail.org",
  "instant-mail.de",
  "jetable.org",
  "koszmail.pl",
  "mail-temporaire.fr",
  "mailcatch.com",
  "maildrop.cc",
  "maildu.de",
  "mailexpire.com",
  "mailforspam.com",
  "mailin8r.com",
  "mailinator.com",
  "mailinator.net",
  "mailinator.org",
  "mailinator2.com",
  "mailnesia.com",
  "mailnull.com",
  "mailsac.com",
  "mailscrap.com",
  "mailtemp.info",
  "mailtothis.com",
  "meltmail.com",
  "mintemail.com",
  "mohmal.com",
  "moakt.com",
  "mt2015.com",
  "mytemp.email",
  "mytrashmail.com",
  "nada.email",
  "no-spam.ws",
  "nospamfor.us",
  "nowmymail.com",
  "objectmail.com",
  "pjjkp.com",
  "pokemail.net",
  "proxymail.eu",
  "rcpt.at",
  "reallymymail.com",
  "recode.me",
  "safetymail.info",
  "sharklasers.com",
  "shiftmail.com",
  "shortmail.net",
  "sinnlos-mail.de",
  "slopsbox.com",
  "smellfear.com",
  "snakemail.com",
  "sneakemail.com",
  "sofort-mail.de",
  "spam4.me",
  "spamavert.com",
  "spambog.com",
  "spambog.de",
  "spambog.ru",
  "spambox.us",
  "spamcero.com",
  "spamcorptastic.com",
  "spamex.com",
  "spamfree24.org",
  "spamgourmet.com",
  "spamherelots.com",
  "spamhole.com",
  "spaml.com",
  "spammotel.com",
  "spamobox.com",
  "spamspot.com",
  "spamthis.co.uk",
  "superrito.com",
  "tagyourself.com",
  "teleworm.us",
  "temp-mail.io",
  "temp-mail.org",
  "temp-mail.ru",
  "tempail.com",
  "tempalias.com",
  "tempe-mail.com",
  "tempemail.biz",
  "tempemail.co.za",
  "tempemail.com",
  "tempemail.net",
  "tempinbox.co.uk",
  "tempinbox.com",
  "tempmail.com",
  "tempmail.de",
  "tempmail.eu",
  "tempmail.it",
  "tempmail.net",
  "tempmail.org",
  "tempmail.plus",
  "tempmailaddress.com",
  "tempmailo.com",
  "temporaryemail.net",
  "temporaryforwarding.com",
  "temporaryinbox.com",
  "thankyou2010.com",
  "throwam.com",
  "throwawayemailaddress.com",
  "throwawaymail.com",
  "tmpmail.net",
  "tmpmail.org",
  "trash-amil.com",
  "trash-mail.at",
  "trash-mail.com",
  "trash-mail.de",
  "trash2009.com",
  "trashdevil.com",
  "trashmail.at",
  "trashmail.com",
  "trashmail.de",
  "trashmail.me",
  "trashmail.net",
  "trashmail.org",
  "trashymail.com",
  "trbvm.com",
  "wegwerfemail.de",
  "wegwerfmail.de",
  "wegwerfmail.net",
  "wegwerfmail.org",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "zippymail.info",
]);

const COMMON_DOMAIN_TYPOS = {
  "gmial.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gnail.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.con": "outlook.com",
};

const isDisposableDomain = (domain) => {
  const clean = String(domain || "").trim().toLowerCase();
  if (!clean) return false;
  if (DISPOSABLE_EMAIL_DOMAINS.has(clean)) return true;
  const parts = clean.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    if (DISPOSABLE_EMAIL_DOMAINS.has(parent)) return true;
  }
  return false;
};

const mxCache = new Map();
const MX_CACHE_TTL_MS = 10 * 60 * 1000;

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => {
        const err = new Error("DNS_TIMEOUT");
        err.code = "ETIMEOUT";
        reject(err);
      }, ms),
    ),
  ]);

/**
 * Kiểm tra tên miền có bản ghi MX nhận thư thật hay không (chống tên miền bịa như @abcxyz123.com).
 */
const checkDomainHasMailServer = async (domain) => {
  const clean = String(domain || "").trim().toLowerCase();
  const cached = mxCache.get(clean);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.valid;
  }

  try {
    const records = await withTimeout(dns.resolveMx(clean), 3500);
    const hasValidMx =
      Array.isArray(records) &&
      records.some((r) => typeof r?.exchange === "string" && r.exchange.trim() !== "" && r.exchange !== ".");
    mxCache.set(clean, { valid: hasValidMx, expiresAt: Date.now() + MX_CACHE_TTL_MS });
    return hasValidMx;
  } catch (err) {
    const code = err?.code || "";
    // ENOTFOUND / ENODATA / EREFUSED: tên miền không tồn tại hoặc không có máy chủ mail
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "ESERVFAIL") {
      if (code === "ENODATA") {
        // Một số domain nhỏ không có MX nhưng có bản ghi A (RFC 5321 fallback)
        try {
          const ipv4 = await withTimeout(dns.resolve4(clean), 2500);
          const hasA = Array.isArray(ipv4) && ipv4.length > 0;
          mxCache.set(clean, { valid: hasA, expiresAt: Date.now() + MX_CACHE_TTL_MS });
          return hasA;
        } catch {
          mxCache.set(clean, { valid: false, expiresAt: Date.now() + MX_CACHE_TTL_MS });
          return false;
        }
      }
      mxCache.set(clean, { valid: false, expiresAt: Date.now() + MX_CACHE_TTL_MS });
      return false;
    }
    // Lỗi mạng tạm thời (timeout / EAI_AGAIN / không có mạng local) -> bỏ qua để không chặn nhầm email thật
    return true;
  }
};

/**
 * Xác thực email sâu khi đăng ký mới:
 * 1. Cú pháp chặt (normalizeAndValidateEmail)
 * 2. Chặn lỗi gõ nhầm domain phổ biến (gmial.com, gamil.com...)
 * 3. Chặn tên miền email rác / dùng 1 lần (10minutemail, tempmail, yopmail, guerrillamail...)
 * 4. Kiểm tra DNS MX Record để chắc chắn tên miền nhận được email thật
 */
const assertDeliverableEmail = async (emailInput, fieldLabel = "Email") => {
  const email = normalizeAndValidateEmail(emailInput, fieldLabel);
  const domain = email.split("@")[1] || "";

  if (COMMON_DOMAIN_TYPOS[domain]) {
    throw new ApiError(
      400,
      `Tên miền email "@${domain}" có vẻ bị gõ nhầm. Ý bạn có phải là "@${COMMON_DOMAIN_TYPOS[domain]}"?`,
      "EMAIL_DOMAIN_TYPO",
    );
  }

  if (isDisposableDomain(domain)) {
    throw new ApiError(
      400,
      `Hệ thống không chấp nhận email rác / email dùng một lần (@${domain}). Vui lòng sử dụng email thật để nhận mã xác thực OTP.`,
      "DISPOSABLE_EMAIL_BLOCKED",
    );
  }

  if (process.env.SKIP_EMAIL_MX_CHECK !== "true") {
    const hasMailServer = await checkDomainHasMailServer(domain);
    if (!hasMailServer) {
      throw new ApiError(
        400,
        `Tên miền email "@${domain}" không tồn tại hoặc không có máy chủ nhận thư (MX). Vui lòng kiểm tra lại địa chỉ email thật của bạn.`,
        "EMAIL_DOMAIN_INVALID",
      );
    }
  }

  return email;
};

const maskEmail = (email) => {
  const clean = String(email || "").trim().toLowerCase();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return clean;
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  if (local.length <= 5) return `${local.slice(0, 2)}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
};

module.exports = {
  DISPOSABLE_EMAIL_DOMAINS,
  isDisposableDomain,
  checkDomainHasMailServer,
  assertDeliverableEmail,
  maskEmail,
};
