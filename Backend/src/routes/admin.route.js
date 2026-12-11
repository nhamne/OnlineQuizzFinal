// định tuyến api
const express = require("express");
const router = express.Router();

const adminController = require("../controllers/admin.controller");
const {
  verifyToken,
  requireRole,
  enforceAdmin2FAIfRequired,
} = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("admin"), enforceAdmin2FAIfRequired);

router.get("/dashboard", adminController.getDashboard);
router.get("/users", adminController.getUsers);
router.get("/users/:id", adminController.getUserDetail);
router.patch("/users/:id/status", adminController.toggleUserStatus);
router.post("/users/:id/reset-password", adminController.resetUserPassword);
router.get("/audit-logs", adminController.getAuditLogs);
router.get("/announcements", adminController.getAnnouncements);
router.post("/announcements", adminController.createAnnouncement);
router.patch("/announcements/:id", adminController.updateAnnouncement);
router.delete("/announcements/:id", adminController.deleteAnnouncement);
router.get("/security/2fa/status", adminController.get2FAStatus);
router.post("/security/2fa/setup", adminController.setup2FA);
router.post("/security/2fa/enable", adminController.enable2FA);
router.post("/security/2fa/disable", adminController.disable2FA);

module.exports = router;
