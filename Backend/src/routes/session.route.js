const express = require("express");
const router = express.Router();

const sessionController = require("../controllers/session.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("teacher"));

router.get("/", sessionController.getSessions);
router.get("/form-options", sessionController.getFormOptions);
router.get("/:id", sessionController.getSessionDetail);
router.get("/:id/integrity", sessionController.getSessionIntegrity);
router.get("/:id/integrity/:participantId", sessionController.getParticipantIntegrity);
router.post("/:id/participants/action", sessionController.participantsAction);
router.post("/", sessionController.createSession);
router.put("/:id", sessionController.updateSession);
router.patch("/:id/answer-visibility", sessionController.updateAnswerVisibility);
router.delete("/:id", sessionController.deleteSession);

module.exports = router;
