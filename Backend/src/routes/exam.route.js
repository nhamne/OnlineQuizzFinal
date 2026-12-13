const express = require("express");
const router = express.Router();

const examController = require("../controllers/exam.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("teacher"));

router.get("/", examController.getExams);
router.get("/bank-matrix", examController.getBankMatrix);
router.get("/parse-file/jobs/:jobId", examController.getParseExamJobStatus);
router.get("/:id", examController.getExamDetail);
router.post("/", examController.createExam);
router.post("/parse-file", examController.parseExamFile);
router.post("/from-bank", examController.createExamFromBank);
router.post("/bulk-delete", examController.bulkDeleteExams);
router.post("/:id/duplicate", examController.duplicateExam);
router.post("/:id/variants", examController.generateExamVariants);
router.patch("/:id/restore", examController.restoreExam);
router.put("/:id", examController.updateExam);
router.delete("/:id", examController.deleteExam);

module.exports = router;
