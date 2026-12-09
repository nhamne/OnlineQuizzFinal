const express = require("express");
const router = express.Router();

const questionBankController = require("../controllers/questionBank.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("teacher"));

router.get("/", questionBankController.getQuestionBank);
router.post("/subjects", questionBankController.createSubject);
router.put("/subjects/:id", questionBankController.updateSubject);
router.patch("/subjects/:id/share", questionBankController.toggleShareSubject);
router.delete("/subjects/:id", questionBankController.deleteSubject);
router.post("/chapters", questionBankController.createChapter);
router.put("/chapters/:id", questionBankController.updateChapter);
router.delete("/chapters/:id", questionBankController.deleteChapter);
router.post("/questions", questionBankController.createQuestion);
router.post("/questions/bulk", questionBankController.createBulkQuestions);
router.put("/questions/:id", questionBankController.updateQuestion);
router.patch("/questions/:id/share", questionBankController.toggleShareQuestion);
router.delete("/questions/:id", questionBankController.deleteQuestion);
router.post("/shared/clone", questionBankController.cloneSharedQuestions);

module.exports = router;
