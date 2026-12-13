const express = require("express");
const router = express.Router();

const userController = require("../controllers/user.controller");
const { verifyToken } = require("../middlewares/auth.middleware");

router.use(verifyToken);

router.get("/me", userController.getProfile);
router.get("/me/notices", userController.getMyNotices);
router.post("/me/notices/read", userController.markMyNoticesRead);
router.put("/me", userController.updateProfile);
router.put("/me/media", userController.updateMedia);
router.put("/me/password", userController.changePassword);
router.get("/me/2fa/status", userController.getMy2FAStatus);
router.post("/me/2fa/setup", userController.setupMy2FA);
router.post("/me/2fa/enable", userController.enableMy2FA);
router.post("/me/2fa/disable", userController.disableMy2FA);

module.exports = router;
