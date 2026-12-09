const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");
const { verifyToken } = require("../middlewares/auth.middleware");
const {
  authBruteForceLimiter,
  registerLimiter,
} = require("../middlewares/security.middleware");

router.post("/register", registerLimiter, authController.register);
router.post("/login", authBruteForceLimiter, authController.login);
router.post("/login/2fa", authBruteForceLimiter, authController.verifyLogin2FA);
router.post("/google", authController.googleLogin);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.get("/session-events", verifyToken, authController.sessionEventsStream);
router.post("/forgot-password", authBruteForceLimiter, authController.forgotPassword);
router.post("/reset-password", authBruteForceLimiter, authController.resetPassword);

module.exports = router;
