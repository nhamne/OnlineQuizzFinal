const express = require("express");
const router = express.Router();

const classController = require("../controllers/class.controller");
const { verifyToken, requireRole } = require("../middlewares/auth.middleware");

router.use(verifyToken, requireRole("teacher"));

router.get("/", classController.getMyClasses);
router.get("/:id", classController.getClassDetail);
router.post("/", classController.createClass);
router.put("/:id", classController.updateClass);
router.delete("/:id/students/:studentId", classController.removeStudent);
router.delete("/:id", classController.deleteClass);

module.exports = router;
