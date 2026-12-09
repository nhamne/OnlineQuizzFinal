const express = require("express");
const router = express.Router();

const reportController = require("../controllers/report.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken);

// Học sinh & Giáo viên gửi báo cáo hoặc xem báo cáo mình đã gửi
router.post("/", reportController.createReport);
router.get("/mine", reportController.getMyReports);

// Giáo viên xem & review / sửa đáp án + chấm lại điểm
router.get("/teacher", requireRole("teacher"), reportController.getTeacherInbox);
router.put("/teacher/:id", requireRole("teacher"), reportController.resolveTeacherReport);

// Admin xem & xử lý báo cáo hệ thống
router.get("/admin", requireRole("admin"), reportController.getAdminInbox);
router.put("/admin/:id", requireRole("admin"), reportController.resolveAdminReport);

module.exports = router;
