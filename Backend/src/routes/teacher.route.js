const express = require("express");
const router = express.Router();

const teacherController = require("../controllers/teacher.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("teacher"));

router.get("/dashboard", teacherController.getDashboard);
router.get("/reports", teacherController.getReports);
router.get("/students/:id/knowledge-map", teacherController.getStudentKnowledgeMap);

module.exports = router;
