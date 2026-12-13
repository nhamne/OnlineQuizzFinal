const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const notificationService = require("./notification.service");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");
const { canStudentViewAnswers } = require("../helpers/sessionAnswerPolicy");

const formatUserName = (u) =>
  [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() || u?.email || "Người dùng";

const STATUS_LABELS = {
  pending: "Chờ xử lý",
  resolved: "Đã xử lý",
  rejected: "Từ chối",
};

const SOURCE_LABELS = {
  exam_session: "Đề thi / Ca thi",
  shared_bank: "Kho chia sẻ",
  system: "Hệ thống",
};

const formatReport = (r, viewerRole = "student") => {
  const canRevealCorrectAnswers =
    viewerRole === "teacher" ||
    viewerRole === "admin" ||
    canStudentViewAnswers(r.exam_sessions);

  return {
    id: r.id,
    targetRole: r.target_role,
    sourceType: r.source_type,
    sourceLabel: SOURCE_LABELS[r.source_type] || r.source_type,
    reason: r.reason,
    content: r.content,
    status: r.status,
    statusLabel: STATUS_LABELS[r.status] || r.status,
    responseNote: r.response_note || "",
    createdAt: r.created_at ? r.created_at.toISOString() : null,
    resolvedAt: r.resolved_at ? r.resolved_at.toISOString() : null,
    reporter: r.reporter
      ? {
          id: r.reporter.id,
          name: formatUserName(r.reporter),
          email: r.reporter.email,
          role: r.reporter.role,
        }
      : null,
    targetTeacher: r.target_teacher
      ? {
          id: r.target_teacher.id,
          name: formatUserName(r.target_teacher),
          email: r.target_teacher.email,
        }
      : null,
    session: r.exam_sessions
      ? {
          id: r.exam_sessions.id,
          name: r.exam_sessions.name,
          examId: r.exam_sessions.exam_id,
        }
      : null,
    question: r.questions
      ? {
          id: r.questions.id,
          examId: r.questions.exam_id,
          content: r.questions.content,
          points: Number(r.questions.points ?? 0),
          isShared: Boolean(r.questions.is_shared),
          answers: (r.questions.answers || []).map((a) => ({
            id: a.id,
            content: a.content,
            ...(canRevealCorrectAnswers ? { isCorrect: Boolean(a.is_correct) } : {}),
          })),
        }
      : null,
  };
};

const REPORT_INCLUDE = {
  reporter: { select: { id: true, first_name: true, last_name: true, email: true, role: true } },
  target_teacher: { select: { id: true, first_name: true, last_name: true, email: true } },
  exam_sessions: {
    select: {
      id: true,
      name: true,
      exam_id: true,
      show_answers: true,
      answer_view_mode: true,
      end_time: true,
    },
  },
  questions: {
    include: {
      answers: { orderBy: { id: "asc" } },
    },
  },
};

const assertStudentHasSessionAccess = async (studentId, sessionId) => {
  const [participant, classMembership] = await Promise.all([
    prisma.exam_participants.findFirst({
      where: { session_id: sessionId, student_id: studentId },
      select: { id: true },
    }),
    prisma.session_classes.findFirst({
      where: {
        session_id: sessionId,
        classes: {
          class_student: {
            some: { student_id: studentId },
          },
        },
      },
      select: { session_id: true },
    }),
  ]);

  if (!participant && !classMembership) {
    throw new ApiError(403, "Bạn không có quyền báo cáo ca thi này");
  }
};

const createReport = async (reporterId, payload, reporterRoleInput = null) => {
  await ensureExamVariantsSchema();
  const uid = Number(reporterId);
  let reporterRole = reporterRoleInput;
  if (!reporterRole) {
    const reporter = await prisma.users.findUnique({
      where: { id: uid },
      select: { role: true },
    });
    reporterRole = reporter?.role || "student";
  }

  const targetRole = payload?.targetRole === "admin" ? "admin" : "teacher";
  const sourceType = ["exam_session", "shared_bank", "system"].includes(payload?.sourceType)
    ? payload.sourceType
    : targetRole === "admin"
      ? "shared_bank"
      : "exam_session";
  const reason = typeof payload?.reason === "string" ? payload.reason.trim() : "";
  const content = typeof payload?.content === "string" ? payload.content.trim() : "";
  const sessionId = payload?.sessionId ? Number(payload.sessionId) : null;
  const questionId = payload?.questionId ? Number(payload.questionId) : null;

  // Không cho Học sinh / Giáo viên gửi báo cáo lỗi hệ thống / bảo mật lên Admin:
  // Cảnh báo sự cố & bảo mật do Hệ thống / Quản trị viên chủ động phát xuống người dùng.
  if (sourceType === "system") {
    throw new ApiError(
      400,
      "Chức năng báo lỗi hệ thống/bảo mật từ phía người dùng đã được tắt. Mọi cảnh báo bảo mật & bảo trì sẽ được Quản trị viên và Hệ thống thông báo trực tiếp tới tài khoản của bạn.",
    );
  }
  if (reporterRole === "student" && targetRole === "admin") {
    throw new ApiError(
      403,
      "Học sinh chỉ gửi báo cáo về câu hỏi/đáp án trong ca thi trực tiếp tới Giáo viên phụ trách.",
    );
  }

  if (!reason) {
    throw new ApiError(400, "Vui lòng chọn lý do báo cáo");
  }
  if (!content || content.length < 5) {
    throw new ApiError(400, "Vui lòng nhập mô tả chi tiết (ít nhất 5 ký tự)");
  }

  let resolvedTeacherId = null;
  let loadedQuestion = null;
  let loadedSession = null;

  if (questionId && Number.isInteger(questionId) && questionId > 0) {
    loadedQuestion = await prisma.questions.findUnique({
      where: { id: questionId },
      select: {
        id: true,
        teacher_id: true,
        exam_id: true,
        is_shared: true,
        categories: { select: { is_shared: true } },
      },
    });
    if (!loadedQuestion) {
      throw new ApiError(404, "Không tìm thấy câu hỏi được báo cáo");
    }
    if (targetRole === "teacher") {
      resolvedTeacherId = loadedQuestion.teacher_id;
    }
  }

  if (sessionId && Number.isInteger(sessionId) && sessionId > 0) {
    loadedSession = await prisma.exam_sessions.findUnique({
      where: { id: sessionId },
      select: { id: true, teacher_id: true, exam_id: true },
    });
    if (!loadedSession) {
      throw new ApiError(404, "Không tìm thấy ca thi được báo cáo");
    }
    if (targetRole === "teacher" && !resolvedTeacherId) {
      resolvedTeacherId = loadedSession.teacher_id;
    }
  }

  // Kiểm tra quyền sở hữu / tham gia chống IDOR và chống dò đáp án ngân hàng câu hỏi
  if (reporterRole === "student") {
    if (loadedSession) {
      await assertStudentHasSessionAccess(uid, loadedSession.id);
    }

    if (loadedQuestion) {
      if (!loadedQuestion.exam_id) {
        throw new ApiError(403, "Bạn không có quyền báo cáo câu hỏi này");
      }
      if (loadedSession) {
        if (loadedSession.exam_id !== loadedQuestion.exam_id) {
          throw new ApiError(403, "Câu hỏi không thuộc ca thi bạn đang tham gia");
        }
      } else {
        const [participantInExam, assignedSessionInExam] = await Promise.all([
          prisma.exam_participants.findFirst({
            where: {
              student_id: uid,
              exam_sessions: { exam_id: loadedQuestion.exam_id },
            },
            select: { id: true },
          }),
          prisma.exam_sessions.findFirst({
            where: {
              exam_id: loadedQuestion.exam_id,
              session_classes: {
                some: {
                  classes: {
                    class_student: { some: { student_id: uid } },
                  },
                },
              },
            },
            select: { id: true },
          }),
        ]);
        if (!participantInExam && !assignedSessionInExam) {
          throw new ApiError(403, "Bạn không có quyền báo cáo câu hỏi này");
        }
      }
    }
  } else if (reporterRole === "teacher") {
    if (loadedSession && loadedSession.teacher_id !== uid) {
      throw new ApiError(403, "Bạn không có quyền báo cáo ca thi của giáo viên khác");
    }
    if (loadedQuestion && loadedQuestion.teacher_id !== uid) {
      const isPublicShared =
        Boolean(loadedQuestion.is_shared) || Boolean(loadedQuestion.categories?.is_shared);
      if (!isPublicShared) {
        throw new ApiError(403, "Bạn không có quyền báo cáo câu hỏi riêng tư này");
      }
    }
  }

  if (targetRole === "teacher" && !resolvedTeacherId) {
    throw new ApiError(400, "Không xác định được giáo viên phụ trách để gửi báo cáo");
  }

  if (targetRole === "teacher" && resolvedTeacherId === uid) {
    throw new ApiError(400, "Bạn không thể tự gửi báo cáo cho chính mình");
  }

  const created = await prisma.reports.create({
    data: {
      reporter_id: uid,
      target_role: targetRole,
      target_teacher_id: targetRole === "teacher" ? resolvedTeacherId : null,
      source_type: sourceType,
      session_id: loadedSession ? loadedSession.id : null,
      question_id: loadedQuestion ? loadedQuestion.id : null,
      reason: reason.slice(0, 100),
      content,
      status: "pending",
    },
    include: REPORT_INCLUDE,
  });

  const formatted = formatReport(created, reporterRole);

  // Gửi thông báo vào Trung tâm thông báo của người nhận báo cáo (Giáo viên hoặc Admin)
  try {
    const reporterName = formatted.reporter?.name || "Người dùng";
    const isFromTeacher = reporterRole === "teacher";
    const sourceText =
      sourceType === "shared_bank"
        ? "câu hỏi trong Kho chia sẻ"
        : formatted.session?.name
          ? `ca thi "${formatted.session.name}"`
          : "đề thi";

    if (targetRole === "teacher" && resolvedTeacherId) {
      await notificationService.createNotificationsForUsers([resolvedTeacherId], {
        category: "report_received",
        severity: "warning",
        senderRole: isFromTeacher ? "teacher" : "student",
        senderName: reporterName,
        title: isFromTeacher
          ? `GV ${reporterName} báo cáo ${sourceText}`
          : `Học sinh ${reporterName} báo cáo ${sourceText}`,
        content: `Lý do: ${formatted.reason}. ${formatted.content.slice(0, 180)}`,
        actionUrl: "/teacher/reports",
        actionLabel: "Xem & xử lý báo cáo",
        refKey: `report:${created.id}`,
      });
    } else if (targetRole === "admin") {
      const admins = await prisma.users.findMany({
        where: { role: "admin", is_active: true },
        select: { id: true },
      });
      if (admins.length > 0) {
        await notificationService.createNotificationsForUsers(
          admins.map((a) => a.id),
          {
            category: "report_received",
            severity: "warning",
            senderRole: reporterRole,
            senderName: reporterName,
            title: `Báo cáo mới từ ${isFromTeacher ? "GV" : "HS"} ${reporterName}`,
            content: `Lý do: ${formatted.reason}. ${formatted.content.slice(0, 180)}`,
            actionUrl: "/admin/reports",
            actionLabel: "Mở trang duyệt báo cáo",
            refKey: `report:${created.id}`,
          },
        );
      }
    }
  } catch (notifyErr) {
    console.warn("[Reports] Không thể tạo thông báo báo cáo mới:", notifyErr?.message || notifyErr);
  }

  return formatted;
};

const getMyReports = async (userId, viewerRole = "student") => {
  await ensureExamVariantsSchema();
  const rows = await prisma.reports.findMany({
    where: { reporter_id: Number(userId) },
    orderBy: { created_at: "desc" },
    include: REPORT_INCLUDE,
  });
  return rows.map((row) => formatReport(row, viewerRole));
};

const getTeacherInboxReports = async (teacherId) => {
  await ensureExamVariantsSchema();
  const rows = await prisma.reports.findMany({
    where: {
      target_role: "teacher",
      target_teacher_id: Number(teacherId),
    },
    orderBy: [{ status: "asc" }, { created_at: "desc" }],
    include: REPORT_INCLUDE,
  });
  return rows.map((row) => formatReport(row, "teacher"));
};

const resolveTeacherReport = async (reportId, teacherId, payload) => {
  await ensureExamVariantsSchema();
  const rid = Number(reportId);
  const tid = Number(teacherId);
  if (!Number.isInteger(rid) || rid <= 0) {
    throw new ApiError(400, "Mã báo cáo không hợp lệ");
  }

  const report = await prisma.reports.findUnique({
    where: { id: rid },
    include: REPORT_INCLUDE,
  });

  if (!report || report.target_role !== "teacher" || report.target_teacher_id !== tid) {
    throw new ApiError(404, "Không tìm thấy báo cáo thuộc quyền quản lý của bạn");
  }

  const action = payload?.action === "reject" ? "reject" : "resolve";
  const responseNote =
    typeof payload?.responseNote === "string" ? payload.responseNote.trim() : "";

  if (action === "reject") {
    const updated = await prisma.reports.update({
      where: { id: rid },
      data: {
        status: "rejected",
        response_note: responseNote || "Giáo viên đã kiểm tra và giữ nguyên câu hỏi/đáp án.",
        resolved_at: new Date(),
      },
      include: REPORT_INCLUDE,
    });
    const teacherName = formatUserName(updated.target_teacher);
    await notificationService.createNotificationsForUsers([updated.reporter_id], {
      category: "report_resolved",
      severity: "info",
      senderRole: "teacher",
      senderName: teacherName,
      title: `GV ${teacherName} đã phản hồi báo cáo của bạn`,
      content: updated.response_note || "Giáo viên đã kiểm tra và giữ nguyên câu hỏi/đáp án.",
      actionUrl: updated.reporter?.role === "teacher" ? "/teacher/reports" : "/student/my-reports",
      actionLabel: "Xem phản hồi",
      refKey: `report-resolved:${updated.id}`,
    });
    return { report: formatReport(updated, "teacher"), regradedCount: 0 };
  }

  let regradedCount = 0;
  const updatedQuestionPayload = payload?.updatedQuestion || null;

  await prisma.$transaction(async (tx) => {
    if (updatedQuestionPayload && report.question_id) {
      const q = await tx.questions.findUnique({
        where: { id: report.question_id },
        include: { answers: { orderBy: { id: "asc" } } },
      });

      if (q && q.teacher_id === tid) {
        const nextContent =
          typeof updatedQuestionPayload.content === "string" &&
          updatedQuestionPayload.content.trim()
            ? updatedQuestionPayload.content.trim()
            : q.content;

        const incomingAnswers = Array.isArray(updatedQuestionPayload.answers)
          ? updatedQuestionPayload.answers
          : [];

        if (incomingAnswers.length > 0) {
          if (!incomingAnswers.some((a) => Boolean(a.isCorrect))) {
            throw new ApiError(400, "Câu hỏi phải có ít nhất một đáp án đúng");
          }
          const existingAnswerIds = new Set(q.answers.map((a) => a.id));
          for (const ans of incomingAnswers) {
            const aid = Number(ans.id);
            if (!existingAnswerIds.has(aid)) continue;
            const ansText =
              typeof ans.content === "string" && ans.content.trim() ? ans.content.trim() : null;
            await tx.answers.update({
              where: { id: aid },
              data: {
                ...(ansText ? { content: ansText } : {}),
                is_correct: Boolean(ans.isCorrect),
              },
            });
          }
        }

        await tx.questions.update({
          where: { id: q.id },
          data: { content: nextContent },
        });

        // Tự động chấm lại điểm (Re-grade) cho toàn bộ bài đã nộp nếu câu hỏi thuộc đề thi
        if (q.exam_id) {
          const examQuestions = await tx.questions.findMany({
            where: { exam_id: q.exam_id },
            include: { answers: true },
          });

          const correctAnswerByQ = new Map();
          const pointsByQ = new Map();
          for (const eq of examQuestions) {
            const correctIds = new Set(
              (eq.answers || []).filter((a) => Boolean(a.is_correct)).map((a) => a.id),
            );
            correctAnswerByQ.set(eq.id, correctIds);
            pointsByQ.set(eq.id, Number(eq.points ?? 0));
          }

          const submittedParticipants = await tx.exam_participants.findMany({
            where: {
              status: "submitted",
              exam_sessions: { exam_id: q.exam_id },
            },
            include: { participant_answer: true },
          });

          for (const part of submittedParticipants) {
            let newScore = 0;
            for (const pa of part.participant_answer || []) {
              const correctSet = correctAnswerByQ.get(pa.question_id);
              const isNowCorrect = Boolean(correctSet && pa.answer_id && correctSet.has(pa.answer_id));
              if (Boolean(pa.is_correct) !== isNowCorrect) {
                await tx.participant_answer.update({
                  where: { id: pa.id },
                  data: { is_correct: isNowCorrect },
                });
              }
              if (isNowCorrect) {
                newScore += pointsByQ.get(pa.question_id) || 0;
              }
            }
            const roundedScore = Number(Math.min(10, newScore).toFixed(2));
            await tx.exam_participants.update({
              where: { id: part.id },
              data: { score: roundedScore },
            });
            regradedCount += 1;
          }
        }
      }
    }

    await tx.reports.update({
      where: { id: rid },
      data: {
        status: "resolved",
        response_note:
          responseNote ||
          (regradedCount > 0
            ? `Đã cập nhật câu hỏi/đáp án và tự động chấm lại điểm cho ${regradedCount} bài thi.`
            : "Giáo viên đã kiểm tra và cập nhật câu hỏi."),
        resolved_at: new Date(),
      },
    });
  });

  const refreshed = await prisma.reports.findUnique({
    where: { id: rid },
    include: REPORT_INCLUDE,
  });

  if (refreshed?.reporter_id) {
    const teacherName = formatUserName(refreshed.target_teacher);
    await notificationService.createNotificationsForUsers([refreshed.reporter_id], {
      category: "report_resolved",
      severity: "info",
      senderRole: "teacher",
      senderName: teacherName,
      title: `GV ${teacherName} đã xử lý báo cáo của bạn`,
      content:
        refreshed.response_note ||
        (regradedCount > 0
          ? `Đã cập nhật câu hỏi/đáp án và chấm lại điểm cho ${regradedCount} bài thi.`
          : "Giáo viên đã cập nhật câu hỏi/đáp án theo báo cáo của bạn."),
      actionUrl: refreshed.reporter?.role === "teacher" ? "/teacher/reports" : "/student/my-reports",
      actionLabel: "Xem phản hồi",
      refKey: `report-resolved:${refreshed.id}`,
    });
  }

  return {
    report: formatReport(refreshed, "teacher"),
    regradedCount,
  };
};

const getAdminInboxReports = async () => {
  await ensureExamVariantsSchema();
  const rows = await prisma.reports.findMany({
    where: { target_role: "admin" },
    orderBy: [{ status: "asc" }, { created_at: "desc" }],
    include: REPORT_INCLUDE,
  });
  return rows.map((row) => formatReport(row, "admin"));
};

const resolveAdminReport = async (reportId, payload) => {
  await ensureExamVariantsSchema();
  const rid = Number(reportId);
  if (!Number.isInteger(rid) || rid <= 0) {
    throw new ApiError(400, "Mã báo cáo không hợp lệ");
  }

  const report = await prisma.reports.findUnique({
    where: { id: rid },
    include: REPORT_INCLUDE,
  });
  if (!report || report.target_role !== "admin") {
    throw new ApiError(404, "Không tìm thấy báo cáo hệ thống");
  }

  const status = payload?.action === "reject" ? "rejected" : "resolved";
  const responseNote =
    typeof payload?.responseNote === "string" ? payload.responseNote.trim() : "";
  const unshareQuestion = Boolean(payload?.unshareQuestion);

  await prisma.$transaction(async (tx) => {
    if (unshareQuestion && report.question_id) {
      await tx.questions.updateMany({
        where: { id: report.question_id, exam_id: null },
        data: { is_shared: false },
      });
    }
    await tx.reports.update({
      where: { id: rid },
      data: {
        status,
        response_note:
          responseNote ||
          (unshareQuestion
            ? "Quản trị viên đã gỡ câu hỏi khỏi kho chia sẻ và xử lý báo cáo."
            : status === "resolved"
              ? "Quản trị viên đã ghi nhận và xử lý báo cáo."
              : "Báo cáo đã được xem xét và đóng."),
        resolved_at: new Date(),
      },
    });
  });

  const refreshed = await prisma.reports.findUnique({
    where: { id: rid },
    include: REPORT_INCLUDE,
  });

  if (refreshed?.reporter_id) {
    await notificationService.createNotificationsForUsers([refreshed.reporter_id], {
      category: "report_resolved",
      severity: "info",
      senderRole: "admin",
      senderName: "Quản trị viên",
      title: "Quản trị viên đã xử lý báo cáo của bạn",
      content: refreshed.response_note || "Báo cáo học liệu của bạn đã được xử lý.",
      actionUrl: refreshed.reporter?.role === "teacher" ? "/teacher/reports" : "/student/my-reports",
      actionLabel: "Xem chi tiết",
      refKey: `report-resolved:${refreshed.id}`,
    });
  }

  if (
    unshareQuestion &&
    refreshed?.questions?.teacher_id &&
    refreshed.questions.teacher_id !== refreshed.reporter_id
  ) {
    await notificationService.createNotificationsForUsers([refreshed.questions.teacher_id], {
      category: "shared_bank",
      severity: "warning",
      senderRole: "admin",
      senderName: "Quản trị viên",
      title: "Quản trị viên đã gỡ 1 câu hỏi khỏi Kho chia sẻ",
      content:
        refreshed.response_note ||
        "Một câu hỏi bạn chia sẻ đã được Quản trị viên gỡ khỏi Kho chia sẻ sau khi tiếp nhận báo cáo.",
      actionUrl: "/teacher/question-bank",
      actionLabel: "Kiểm tra kho câu hỏi",
      refKey: `report-unshare:${refreshed.id}`,
    });
  }

  return formatReport(refreshed, "admin");
};

module.exports = {
  createReport,
  getMyReports,
  getTeacherInboxReports,
  resolveTeacherReport,
  getAdminInboxReports,
  resolveAdminReport,
};
