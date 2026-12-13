const express = require("express");
const router = express.Router();

const studentController = require("../controllers/student.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("student"));

router.get("/dashboard", studentController.getDashboard);
router.get("/classes", studentController.getClasses);
router.post("/classes/join", studentController.joinClass);
router.get("/classes/:id", studentController.getClassDetail);
router.get("/sessions", studentController.getSessions);
router.get("/sessions/:id", studentController.getSessionDetail);
router.post("/sessions/:id/start", studentController.startSession);
router.post("/participants/:id/answer", studentController.saveAnswer);
router.post("/participants/:id/sync-answers", studentController.syncAnswers);
router.post("/participants/:id/violation", studentController.recordViolation);
router.post("/participants/:id/integrity-events", studentController.logIntegrityEvents);
router.post("/participants/:id/submit", studentController.submitExam);
router.get("/results", studentController.getResults);
router.get("/results/:id", studentController.getResultDetail);
router.get("/knowledge-map", studentController.getKnowledgeMap);
router.get("/leaderboard", studentController.getLeaderboard);

module.exports = router;
