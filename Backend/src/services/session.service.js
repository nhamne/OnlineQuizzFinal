const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const integrityService = require("./integrityTimeline.service");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");
const notificationService = require("./notification.service");
const emailService = require("./email.service");
const { formatDateTimeVN } = require("../helpers/dateFormat");
const {
  ANSWER_VIEW_MODES,
  resolveAnswerViewMode,
  parseAnswerViewModePayload,
  canStudentViewAnswers,
  getAnswerViewModeLabel,
  parseMaxAttemptsPayload,
  isUnlimitedAttempts,
} = require("../helpers/sessionAnswerPolicy");

const PARTICIPANT_STATUS_LABEL = {
  not_started: "Chưa làm",
  in_progress: "Đang làm",
  submitted: "Đã nộp bài",
  suspened: "Đình chỉ",
  suspended: "Đình chỉ",
};

const mapParticipantStatusLabel = (status) =>
  PARTICIPANT_STATUS_LABEL[status] || status || "Chưa làm";

const isParticipantSubmitted = (status) =>
  status === "submitted" || status === "Đã nộp bài";

const computeSessionStatus = (startTime, endTime) => {
  const now = new Date();
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (now < start) {
    return { status: "Sắp diễn ra", statusKey: "upcoming" };
  }
  if (now > end) {
    return { status: "Đã kết thúc", statusKey: "finished" };
  }
  return { status: "Đang diễn ra", statusKey: "running" };
};

const formatSessionItem = (session) => {
  const { status, statusKey } = computeSessionStatus(
    session.start_time,
    session.end_time,
  );
  const classList = (session.session_classes || [])
    .map((sc) => sc.classes)
    .filter(Boolean);
  const nameClass =
    classList.map((c) => c.name).join(", ") || "Chưa gán lớp";
  const classIds = classList.map((c) => c.id);
  const totalStudents = classList.reduce(
    (sum, c) => sum + (c._count?.class_student ?? 0),
    0,
  );
  const participants = session.exam_participants || [];
  const submittedCount = participants.filter((p) =>
    isParticipantSubmitted(p.status),
  ).length;

  const answerViewMode = resolveAnswerViewMode(session);
  const canViewAnswersNow = canStudentViewAnswers(session);
  const rawMaxAttempts =
    session.max_attempts === null || session.max_attempts === undefined
      ? 1
      : Number(session.max_attempts);
  const unlimitedAttempts = isUnlimitedAttempts(rawMaxAttempts);

  return {
    id: session.id,
    nameSession: session.name,
    examId: session.exam_id,
    examName: session.exams?.name || "",
    duration: session.exams?.duration ?? 0,
    questionCount:
      session.exams?.questions_per_variant ||
      session.exams?._count?.questions ||
      0,
    variantCount: session.exams?.variant_count || 1,
    subjectId: session.exams?.category_id ?? null,
    subjectName: session.exams?.categories?.name || "",
    classIds,
    nameClass,
    password: session.password || "",
    startTime: session.start_time ? session.start_time.toISOString() : "",
    endTime: session.end_time ? session.end_time.toISOString() : "",
    showAnswers: canViewAnswersNow,
    answerViewMode,
    answerViewModeLabel: getAnswerViewModeLabel(answerViewMode),
    canViewAnswersNow,
    isShuffled: Boolean(session.is_shuffled),
    maxAttempts: rawMaxAttempts,
    isUnlimitedAttempts: unlimitedAttempts,
    allowRetake: unlimitedAttempts || rawMaxAttempts > 1,
    note: session.note || "",
    status,
    statusKey,
    totalStudents,
    submittedCount,
    participantCount: participants.length,
  };
};

const getSessionsByTeacher = async (teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  if (!numericTeacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const sessions = await prisma.exam_sessions.findMany({
    where: { teacher_id: numericTeacherId },
    orderBy: { id: "desc" },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          variant_count: true,
          questions_per_variant: true,
          category_id: true,
          categories: { select: { id: true, name: true } },
          exam_variants: {
            orderBy: { id: "asc" },
            select: { id: true, variant_code: true },
          },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        include: {
          classes: {
            select: {
              id: true,
              name: true,
              _count: { select: { class_student: true } },
            },
          },
        },
      },
      exam_participants: {
        select: {
          id: true,
          student_id: true,
          status: true,
        },
      },
    },
  });

  return sessions.map(formatSessionItem);
};

const getSessionFormOptions = async (teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const [subjects, exams, classes] = await Promise.all([
    prisma.categories.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.exams.findMany({
      where: { teacher_id: numericTeacherId, is_public: true, archived_at: null },
      orderBy: { id: "desc" },
      select: {
        id: true,
        name: true,
        category_id: true,
        duration: true,
        is_public: true,
        variant_count: true,
        questions_per_variant: true,
        _count: { select: { questions: true } },
      },
    }),
    prisma.classes.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        _count: { select: { class_student: true } },
      },
    }),
  ]);

  return {
    subjects,
    exams: exams.map((e) => ({
      id: e.id,
      name: e.name,
      subjectId: e.category_id,
      duration: e.duration,
      isPublic: Boolean(e.is_public),
      questionCount: e.questions_per_variant || e._count?.questions || 0,
      variantCount: e.variant_count || 1,
    })),
    classes: classes.map((c) => ({
      id: c.id,
      name: c.name,
      studentCount: c._count?.class_student ?? 0,
    })),
  };
};

const findOwnedSession = async (sessionId, teacherId) => {
  const numericId = Number(sessionId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã ca thi không hợp lệ");
  }
  const session = await prisma.exam_sessions.findUnique({
    where: { id: numericId },
  });
  if (!session) {
    throw new ApiError(404, "Không tìm thấy ca thi");
  }
  if (session.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền thao tác ca thi này");
  }
  return session;
};

const validateSessionPayload = async (payload, teacherId, existingSession = null) => {
  const numericTeacherId = Number(teacherId);
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  const examId = Number(payload?.examId);
  const rawClassIds = Array.isArray(payload?.classIds)
    ? payload.classIds
    : payload?.classId
      ? [payload.classId]
      : [];
  const classIds = Array.from(
    new Set(rawClassIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)),
  );
  const startTime = payload?.startTime ? new Date(payload.startTime) : null;
  const endTime = payload?.endTime ? new Date(payload.endTime) : null;
  const password =
    typeof payload?.password === "string" && payload.password.trim()
      ? payload.password.trim()
      : null;
  const answerViewMode = parseAnswerViewModePayload(
    payload,
    existingSession ? resolveAnswerViewMode(existingSession) : ANSWER_VIEW_MODES.NEVER,
  );
  const showAnswers = answerViewMode === ANSWER_VIEW_MODES.AFTER_SUBMIT;
  const isShuffled = Boolean(payload?.isShuffled);
  const maxAttempts = parseMaxAttemptsPayload(payload);
  const note = typeof payload?.note === "string" ? payload.note.trim() : "";

  if (!name) {
    throw new ApiError(400, "Vui lòng nhập tên ca thi");
  }
  if (!Number.isInteger(examId) || examId <= 0) {
    throw new ApiError(400, "Vui lòng chọn đề thi");
  }
  if (classIds.length === 0) {
    throw new ApiError(400, "Vui lòng chọn ít nhất một lớp thi");
  }
  if (!startTime || Number.isNaN(startTime.getTime())) {
    throw new ApiError(400, "Vui lòng chọn thời gian bắt đầu hợp lệ");
  }
  if (!endTime || Number.isNaN(endTime.getTime())) {
    throw new ApiError(400, "Vui lòng chọn thời gian kết thúc hợp lệ");
  }
  if (endTime <= startTime) {
    throw new ApiError(400, "Thời gian kết thúc phải lớn hơn thời gian bắt đầu");
  }

  const now = new Date();
  if (!existingSession) {
    if (startTime < now) {
      throw new ApiError(400, "Thời gian bắt đầu không được ở trong quá khứ");
    }
    if (endTime < now) {
      throw new ApiError(400, "Thời gian kết thúc không được ở trong quá khứ");
    }
  } else {
    const startChanged =
      Math.abs(startTime.getTime() - new Date(existingSession.start_time).getTime()) > 1000;
    const endChanged =
      Math.abs(endTime.getTime() - new Date(existingSession.end_time).getTime()) > 1000;
    if (startChanged && startTime < now) {
      throw new ApiError(400, "Thời gian bắt đầu không được ở trong quá khứ");
    }
    if (endChanged && endTime < now) {
      throw new ApiError(400, "Thời gian kết thúc không được ở trong quá khứ");
    }
  }

  const [exam, ownedClasses] = await Promise.all([
    prisma.exams.findUnique({ where: { id: examId } }),
    prisma.classes.findMany({
      where: { id: { in: classIds }, teacher_id: numericTeacherId },
      select: { id: true },
    }),
  ]);

  if (!exam || exam.teacher_id !== numericTeacherId) {
    throw new ApiError(403, "Đề thi không hợp lệ");
  }
  if (exam.archived_at) {
    throw new ApiError(
      400,
      "Đề thi này đang ở mục Lưu trữ. Vui lòng khôi phục đề thi trước khi gán cho ca thi mới.",
    );
  }
  if (!exam.is_public) {
    throw new ApiError(400, "Chỉ được chọn đề thi đã xuất bản cho ca thi");
  }
  if (ownedClasses.length !== classIds.length) {
    throw new ApiError(403, "Lớp học được chọn không hợp lệ");
  }

  const sessionDurationMinutes = Math.floor(
    (endTime.getTime() - startTime.getTime()) / 60000,
  );
  if (sessionDurationMinutes < exam.duration) {
    throw new ApiError(
      400,
      `Tổng thời gian ca thi (${sessionDurationMinutes} phút) không được nhỏ hơn thời gian làm bài của đề thi (${exam.duration} phút)`,
    );
  }

  const overlappingSession = await prisma.exam_sessions.findFirst({
    where: {
      ...(existingSession ? { id: { not: existingSession.id } } : {}),
      start_time: { lt: endTime },
      end_time: { gt: startTime },
      session_classes: {
        some: {
          class_id: { in: classIds },
        },
      },
    },
    include: {
      session_classes: {
        where: { class_id: { in: classIds } },
        include: {
          classes: { select: { name: true } },
        },
      },
    },
  });

  if (overlappingSession) {
    const conflictClassNames = overlappingSession.session_classes
      .map((sc) => sc.classes?.name)
      .filter(Boolean)
      .join(", ");
    throw new ApiError(
      400,
      `Lớp ${conflictClassNames} đã có ca thi "${overlappingSession.name}" trùng khoảng thời gian này`,
    );
  }

  return {
    name,
    examId,
    classIds,
    startTime,
    endTime,
    password,
    showAnswers,
    answerViewMode,
    isShuffled,
    maxAttempts,
    note,
  };
};

const SESSION_DETAIL_INCLUDE = {
  exams: {
    select: {
      id: true,
      name: true,
      duration: true,
      variant_count: true,
      questions_per_variant: true,
      category_id: true,
      categories: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  },
  session_classes: {
    include: {
      classes: {
        select: {
          id: true,
          name: true,
          _count: { select: { class_student: true } },
        },
      },
    },
  },
  exam_participants: {
    select: { id: true, student_id: true, status: true },
  },
};

const createSession = async (payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const data = await validateSessionPayload(payload, numericTeacherId);

  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.exam_sessions.create({
      data: {
        teacher_id: numericTeacherId,
        exam_id: data.examId,
        name: data.name,
        password: data.password,
        start_time: data.startTime,
        end_time: data.endTime,
        show_answers: data.showAnswers,
        answer_view_mode: data.answerViewMode,
        is_shuffled: data.isShuffled,
        max_attempts: data.maxAttempts,
        note: data.note || null,
      },
    });

    await tx.session_classes.createMany({
      data: data.classIds.map((classId) => ({
        session_id: session.id,
        class_id: classId,
      })),
    });

    return tx.exam_sessions.findUnique({
      where: { id: session.id },
      include: SESSION_DETAIL_INCLUDE,
    });
  });

  const formatted = formatSessionItem(created);
  const sendEmailNotification = payload?.sendEmailNotification !== false;

  // Thông báo trong hệ thống (Chuông thông báo) & gửi Email cho toàn bộ học sinh thuộc các lớp trong ca thi
  let notifiedStudentCount = 0;
  let emailScheduled = false;
  const emailProvider = emailService.getConfiguredEmailProvider();

  try {
    const [teacherUser, enrollments] = await Promise.all([
      prisma.users.findUnique({
        where: { id: numericTeacherId },
        select: { first_name: true, last_name: true, email: true },
      }),
      prisma.class_student.findMany({
        where: { class_id: { in: data.classIds } },
        include: {
          users: {
            select: {
              id: true,
              email: true,
              first_name: true,
              last_name: true,
              is_active: true,
            },
          },
          classes: { select: { name: true } },
        },
      }),
    ]);

    const teacherName =
      [teacherUser?.last_name, teacherUser?.first_name].filter(Boolean).join(" ").trim() ||
      teacherUser?.email ||
      "Giáo viên";

    const uniqueStudentsMap = new Map();
    for (const row of enrollments) {
      const u = row.users;
      if (!u || u.is_active === false || uniqueStudentsMap.has(u.id)) continue;
      const fullName = [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.email;
      uniqueStudentsMap.set(u.id, {
        id: u.id,
        email: u.email,
        fullName,
        className: row.classes?.name || formatted.nameClass,
      });
    }

    const targetStudents = Array.from(uniqueStudentsMap.values());
    notifiedStudentCount = targetStudents.length;

    if (targetStudents.length > 0) {
      const startLabel = formatDateTimeVN(created.start_time);
      const endLabel = formatDateTimeVN(created.end_time);
      const subjectSuffix = formatted.subjectName ? ` (${formatted.subjectName})` : "";

      await notificationService.createNotificationsForUsers(
        targetStudents.map((s) => s.id),
        {
          category: "exam_session",
          severity: "info",
          senderRole: "teacher",
          senderName: teacherName,
          title: `Ca thi mới: ${formatted.nameSession}`,
          content: `GV ${teacherName} vừa tạo ca thi${subjectSuffix} cho lớp ${formatted.nameClass}. Mở thi: ${startLabel} – ${endLabel} (${formatted.duration} phút).`,
          actionUrl: `/student/my-sessions/${formatted.id}`,
          actionLabel: "Xem chi tiết ca thi",
          refKey: `session:${formatted.id}`,
        },
      );

      if (sendEmailNotification) {
        emailScheduled = Boolean(emailProvider);
        // Chạy nền (non-blocking) để không làm chậm phản hồi tạo ca thi
        emailService
          .sendNewSessionEmailsToStudents(targetStudents, {
            id: formatted.id,
            name: formatted.nameSession,
            examName: formatted.examName,
            subjectName: formatted.subjectName,
            className: formatted.nameClass,
            teacherName,
            startTime: created.start_time,
            endTime: created.end_time,
            duration: formatted.duration,
            questionCount: formatted.questionCount,
            hasPassword: Boolean(created.password),
            note: formatted.note,
          })
          .catch((err) => {
            console.warn("[Session] Lỗi gửi email thông báo ca thi mới:", err?.message || err);
          });
      }
    }
  } catch (notifyErr) {
    console.warn("[Session] Không thể gửi thông báo ca thi mới:", notifyErr?.message || notifyErr);
  }

  return {
    ...formatted,
    notificationSummary: {
      notifiedStudentCount,
      emailScheduled,
      emailProvider,
    },
  };
};

const updateSession = async (sessionId, payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedSession(sessionId, numericTeacherId);
  const { statusKey } = computeSessionStatus(existing.start_time, existing.end_time);
  if (statusKey === "running") {
    throw new ApiError(400, "Không thể chỉnh sửa ca thi đang diễn ra");
  }
  if (statusKey === "finished") {
    throw new ApiError(400, "Không thể chỉnh sửa ca thi đã kết thúc");
  }
  const data = await validateSessionPayload(payload, numericTeacherId, existing);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.exam_sessions.update({
      where: { id: existing.id },
      data: {
        exam_id: data.examId,
        name: data.name,
        password: data.password,
        start_time: data.startTime,
        end_time: data.endTime,
        show_answers: data.showAnswers,
        answer_view_mode: data.answerViewMode,
        is_shuffled: data.isShuffled,
        max_attempts: data.maxAttempts,
        note: data.note || null,
      },
    });

    await tx.session_classes.deleteMany({
      where: { session_id: existing.id },
    });

    await tx.session_classes.createMany({
      data: data.classIds.map((classId) => ({
        session_id: existing.id,
        class_id: classId,
      })),
    });

    return tx.exam_sessions.findUnique({
      where: { id: existing.id },
      include: SESSION_DETAIL_INCLUDE,
    });
  });

  return formatSessionItem(updated);
};

/**
 * Cho phép giáo viên thay đổi chế độ hiển thị đáp án (Ẩn / Xem ngay / Sau khi kết thúc ca thi)
 * ở mọi trạng thái ca thi — kể cả khi ca thi đang diễn ra hoặc đã kết thúc —
 * mà không ảnh hưởng tới đề thi, thời gian hay bảng điểm đã chấm.
 */
const updateSessionAnswerVisibility = async (sessionId, payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedSession(sessionId, numericTeacherId);

  const previousMode = resolveAnswerViewMode(existing);
  const nextMode = parseAnswerViewModePayload(payload, previousMode);
  const wasVisibleNow = canStudentViewAnswers(existing);

  const updated = await prisma.exam_sessions.update({
    where: { id: existing.id },
    data: {
      answer_view_mode: nextMode,
      show_answers: nextMode === ANSWER_VIEW_MODES.AFTER_SUBMIT,
    },
    include: SESSION_DETAIL_INCLUDE,
  });

  const isVisibleNow = canStudentViewAnswers(updated);
  let notifiedStudentCount = 0;

  // Khi giáo viên vừa mở công bố đáp án cho các học sinh đã nộp bài -> gửi thông báo vào Chuông
  if (!wasVisibleNow && isVisibleNow) {
    try {
      const [teacherUser, submittedParticipants] = await Promise.all([
        prisma.users.findUnique({
          where: { id: numericTeacherId },
          select: { first_name: true, last_name: true, email: true },
        }),
        prisma.exam_participants.findMany({
          where: {
            session_id: updated.id,
            status: { in: ["submitted", "Đã nộp bài"] },
          },
          orderBy: { attempt_number: "desc" },
          select: { id: true, student_id: true },
        }),
      ]);

      const latestByStudent = new Map();
      for (const p of submittedParticipants) {
        if (p.student_id && !latestByStudent.has(p.student_id)) {
          latestByStudent.set(p.student_id, p.id);
        }
      }

      if (latestByStudent.size > 0) {
        const teacherName =
          [teacherUser?.last_name, teacherUser?.first_name].filter(Boolean).join(" ").trim() ||
          teacherUser?.email ||
          "Giáo viên";

        await notificationService.ensureUserNotificationsTable();
        const nowKey = Date.now();
        await prisma.user_notifications.createMany({
          data: Array.from(latestByStudent.entries()).map(([studentId, participantId]) => ({
            user_id: studentId,
            category: "exam_session",
            severity: "info",
            sender_role: "teacher",
            sender_name: teacherName.slice(0, 120),
            title: `Đã công bố đáp án: ${updated.name}`.slice(0, 200),
            content: `GV ${teacherName} vừa mở quyền xem đáp án chi tiết cho ca thi "${updated.name}". Bạn có thể vào xem lại bài làm ngay bây giờ.`,
            action_url: `/student/results/${participantId}`,
            action_label: "Xem đáp án",
            ref_key: `session_answers:${updated.id}:${nowKey}`.slice(0, 120),
          })),
        });
        notifiedStudentCount = latestByStudent.size;
      }
    } catch (notifyErr) {
      console.warn(
        "[Session] Không thể gửi thông báo công bố đáp án:",
        notifyErr?.message || notifyErr,
      );
    }
  }

  return {
    ...formatSessionItem(updated),
    notifiedStudentCount,
  };
};

const deleteSession = async (sessionId, teacherId) => {
  const existing = await findOwnedSession(sessionId, teacherId);
  const { statusKey } = computeSessionStatus(existing.start_time, existing.end_time);
  if (statusKey === "running") {
    throw new ApiError(400, "Không thể xóa ca thi đang diễn ra");
  }

  const participantCount = await prisma.exam_participants.count({
    where: { session_id: existing.id },
  });
  if (participantCount > 0) {
    throw new ApiError(
      400,
      "Không thể xóa ca thi đã có học sinh tham gia làm bài để bảo toàn kết quả thi",
    );
  }

  await prisma.exam_sessions.delete({ where: { id: existing.id } });
  return { message: "Đã xóa ca thi thành công" };
};

const getSessionDetail = async (sessionId, teacherId) => {
  await ensureExamVariantsSchema();
  const owned = await findOwnedSession(sessionId, teacherId);

  const session = await prisma.exam_sessions.findUnique({
    where: { id: owned.id },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          variant_count: true,
          questions_per_variant: true,
          category_id: true,
          categories: { select: { id: true, name: true } },
          exam_variants: {
            orderBy: { id: "asc" },
            select: { id: true, variant_code: true },
          },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        include: {
          classes: {
            include: {
              class_student: {
                include: {
                  users: {
                    select: {
                      id: true,
                      first_name: true,
                      last_name: true,
                      email: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      exam_participants: {
        orderBy: { attempt_number: "desc" },
        include: {
          exam_variants: {
            select: {
              id: true,
              variant_code: true,
            },
          },
          users: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  const base = formatSessionItem({
    ...session,
    session_classes: session.session_classes.map((sc) => ({
      ...sc,
      classes: sc.classes
        ? {
            id: sc.classes.id,
            name: sc.classes.name,
            _count: { class_student: sc.classes.class_student.length },
          }
        : null,
    })),
  });

  const participantByStudent = new Map();
  for (const p of session.exam_participants || []) {
    if (!p.student_id) continue;
    if (!participantByStudent.has(p.student_id)) {
      participantByStudent.set(p.student_id, p);
    }
  }

  const studentMap = new Map();
  for (const sc of session.session_classes || []) {
    for (const cs of sc.classes?.class_student || []) {
      const u = cs.users;
      if (!u || studentMap.has(u.id)) continue;
      const p = participantByStudent.get(u.id);
      const fullName = [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.email;
      studentMap.set(u.id, {
        id: u.id,
        participantId: p?.id || null,
        variantCode: p?.exam_variants?.variant_code || null,
        name: fullName,
        email: u.email,
        className: sc.classes?.name || "",
        status: mapParticipantStatusLabel(p?.status),
        countViolation: p?.violation_count ?? 0,
        score: p?.score !== null && p?.score !== undefined ? Number(p.score) : null,
        startAt: p?.start_at ? p.start_at.toISOString() : null,
        submittedAt: p?.submitted_at ? p.submitted_at.toISOString() : null,
      });
    }
  }

  // Include any participant who might no longer be in class_student
  for (const [studentId, p] of participantByStudent.entries()) {
    if (studentMap.has(studentId) || !p.users) continue;
    const u = p.users;
    const fullName = [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.email;
    studentMap.set(studentId, {
      id: u.id,
      participantId: p.id,
      variantCode: p?.exam_variants?.variant_code || null,
      name: fullName,
      email: u.email,
      className: "",
      status: mapParticipantStatusLabel(p.status),
      countViolation: p.violation_count ?? 0,
      score: p.score !== null && p.score !== undefined ? Number(p.score) : null,
      startAt: p.start_at ? p.start_at.toISOString() : null,
      submittedAt: p.submitted_at ? p.submitted_at.toISOString() : null,
    });
  }

  const students = Array.from(studentMap.values());
  const submittedStudents = students.filter((s) => s.status === "Đã nộp bài").length;
  const activeStudents = students.filter((s) => s.status === "Đang làm").length;

  const examVariantCodes = (session.exams?.exam_variants || []).map((v) => v.variant_code);
  const variantCountMap = new Map(examVariantCodes.map((code) => [code, 0]));
  for (const st of students) {
    if (st.variantCode) {
      variantCountMap.set(st.variantCode, (variantCountMap.get(st.variantCode) || 0) + 1);
    }
  }
  const variantDistribution = Array.from(variantCountMap.entries()).map(([code, count]) => ({
    code,
    count,
  }));

  return {
    ...base,
    variantCount: Math.max(base.variantCount || 1, examVariantCodes.length || 1),
    variantDistribution,
    students,
    stats: {
      totalStudents: students.length,
      submittedStudents,
      activeStudents,
    },
  };
};

const handleParticipantsAction = async (sessionId, payload, teacherId) => {
  const existing = await findOwnedSession(sessionId, teacherId);
  const action = typeof payload?.action === "string" ? payload.action.trim() : "";
  const rawIds = Array.isArray(payload?.studentIds) ? payload.studentIds : [];
  const studentIds = Array.from(
    new Set(rawIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)),
  );

  if (studentIds.length === 0) {
    throw new ApiError(400, "Vui lòng chọn ít nhất một thí sinh");
  }

  if (action === "suspend") {
    const targets = await prisma.exam_participants.findMany({
      where: {
        session_id: existing.id,
        student_id: { in: studentIds },
        status: "in_progress",
      },
      select: { id: true },
    });
    if (targets.length === 0) {
      throw new ApiError(
        400,
        "Không có thí sinh nào đang ở trạng thái 'Đang làm' trong danh sách đã chọn",
      );
    }
    const targetIds = targets.map((t) => t.id);
    const result = await prisma.exam_participants.updateMany({
      where: { id: { in: targetIds } },
      data: {
        status: "suspened",
        score: 0,
        submitted_at: new Date(),
      },
    });
    await Promise.all(
      targetIds.map((pid) =>
        integrityService.logIntegrityEvent(pid, {
          eventType: "teacher_action",
          severity: "danger",
          title: "Giảng viên đình chỉ bài thi",
          detail: "Điểm số bị đặt về 0 do vi phạm quy chế thi",
          metadata: { action: "suspend", teacherId },
        }),
      ),
    );
    return {
      affectedCount: result.count,
      message: `Đã đình chỉ thi ${result.count} thí sinh.`,
    };
  }

  if (action === "reset_attempt") {
    const result = await prisma.exam_participants.deleteMany({
      where: {
        session_id: existing.id,
        student_id: { in: studentIds },
      },
    });
    if (result.count === 0) {
      throw new ApiError(400, "Các thí sinh đã chọn chưa có lượt làm bài nào để đặt lại");
    }
    return {
      affectedCount: result.count,
      message: `Đã cho phép thi lại (đặt lại ${result.count} lượt làm bài).`,
    };
  }

  if (action === "reset_violations") {
    const targets = await prisma.exam_participants.findMany({
      where: {
        session_id: existing.id,
        student_id: { in: studentIds },
      },
      select: { id: true },
    });
    if (targets.length === 0) {
      throw new ApiError(400, "Các thí sinh đã chọn chưa có bản ghi thi để xóa cảnh báo");
    }
    const targetIds = targets.map((t) => t.id);
    const result = await prisma.exam_participants.updateMany({
      where: { id: { in: targetIds } },
      data: {
        violation_count: 0,
      },
    });
    await Promise.all(
      targetIds.map((pid) =>
        integrityService.logIntegrityEvent(pid, {
          eventType: "teacher_action",
          severity: "info",
          title: "Giảng viên đặt lại cảnh báo vi phạm",
          detail: "Số lượt vi phạm được đặt lại về 0",
          metadata: { action: "reset_violations", teacherId },
        }),
      ),
    );
    return {
      affectedCount: result.count,
      message: `Đã đặt lại số lần vi phạm về 0 cho ${result.count} lượt thi.`,
    };
  }

  throw new ApiError(400, "Hành động không hợp lệ");
};

module.exports = {
  getSessionsByTeacher,
  getSessionFormOptions,
  getSessionDetail,
  createSession,
  updateSession,
  updateSessionAnswerVisibility,
  deleteSession,
  handleParticipantsAction,
};
