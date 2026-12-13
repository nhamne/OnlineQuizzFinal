const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");
const { verifyToken } = require("../middlewares/auth.middleware");
const { verifyTurnstile } = require("../middlewares/turnstile.middleware");
const {
  authBruteForceLimiter,
  registerLimiter,
  sseStreamLimiter,
} = require("../middlewares/security.middleware");

router.post("/register/send-otp", registerLimiter, verifyTurnstile, authController.sendRegisterOtp);
router.post("/register/resend-otp", registerLimiter, authController.resendRegisterOtp);
router.post("/register", registerLimiter, authController.register);  // xác thực OTP đã gửi từ /register/send-otp -> tạo tài khoản
router.post("/login", authBruteForceLimiter, verifyTurnstile, authController.login); 
router.post("/login/2fa", authBruteForceLimiter, authController.verifyLogin2FA);
router.post("/login/verify-email-otp", authBruteForceLimiter, authController.verifyLoginEmailOtp);
router.post("/login/resend-email-otp", authBruteForceLimiter, authController.resendLoginEmailOtp);
router.post("/google", authController.googleLogin);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.get("/session-events", sseStreamLimiter, verifyToken, authController.sessionEventsStream);
router.post("/forgot-password", authBruteForceLimiter, verifyTurnstile, authController.forgotPassword);
router.post("/reset-password", authBruteForceLimiter, authController.resetPassword);

module.exports = router;
