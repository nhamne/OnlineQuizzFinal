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

router.post("/register", registerLimiter, verifyTurnstile, authController.register);  // chống spam -> chặn bot -> kiểm tra đồng ý dkhoan bảo mật
router.post("/login", authBruteForceLimiter, verifyTurnstile, authController.login); 
router.post("/login/2fa", authBruteForceLimiter, authController.verifyLogin2FA);
router.post("/google", authController.googleLogin);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.get("/session-events", sseStreamLimiter, verifyToken, authController.sessionEventsStream);
router.post("/forgot-password", authBruteForceLimiter, verifyTurnstile, authController.forgotPassword);
router.post("/reset-password", authBruteForceLimiter, authController.resetPassword);

module.exports = router;
