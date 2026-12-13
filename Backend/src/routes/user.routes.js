const express = require("express");
const router = express.Router();

const userController = require("../controllers/user.controller");
const { verifyToken } = require("../middlewares/auth.middleware");

// Route công khai chỉ đọc ảnh đại diện / ảnh bìa sạch từ Cloud Storage (đã kiểm soát chặt regex key, cấm truy cập file đề thi)
router.get("/media/:userFolder/:fileName", userController.serveUserMedia);

router.use(verifyToken);

router.get("/me", userController.getProfile);
router.get("/me/notices", userController.getMyNotices);
router.post("/me/notices/read", userController.markMyNoticesRead);
router.put("/me", userController.updateProfile);
router.put("/me/media", userController.updateMedia);
router.post("/me/password/send-otp", userController.sendChangePasswordOtp);
router.put("/me/password", userController.changePassword);
router.get("/me/2fa/status", userController.getMy2FAStatus);
router.post("/me/2fa/setup", userController.setupMy2FA);
router.post("/me/2fa/enable", userController.enableMy2FA);
router.post("/me/2fa/disable", userController.disableMy2FA);

module.exports = router;
