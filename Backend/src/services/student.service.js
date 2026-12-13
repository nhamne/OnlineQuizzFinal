const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { formatDateTimeVN, formatDateVN } = require("../helpers/dateFormat");
const integrityService = require("./integrityTimeline.service");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");
const {
  resolveAnswerViewMode,
  canStudentViewAnswers,
  isUnlimitedAttempts,
  hasRemainingAttempts,
} = require("../helpers/sessionAnswerPolicy");

const parseVariantQuestionIds = (raw) => {
  if (Array.isArray(raw)) {
    return raw.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(Number).filter((id) => Number.isInteger(id) && id > 0);
      }
    } catch {
      return [];
    }
  }
  return [];
};

const resolveParticipantQuestions = (exam, variant) => {
  const allQuestions = exam?.questions || [];
  const variantIds = parseVariantQuestionIds(variant?.question_ids);
  if (!variant || variantIds.length === 0) {
    return allQuestions;
  }
  const questionMap = new Map(allQuestions.map((q) => [q.id, q]));
  const picked = variantIds
    .map((id) => questionMap.get(id))
    .filter(Boolean);
  return picked.length > 0 ? picked : allQuestions;
};

const PARTICIPANT_STATUS = {
  NOT_STARTED: "not_started",
  IN_PROGRESS: "in_progress",
  SUBMITTED: "submitted",
  SUSPENDED: "suspened",
};

const getSessionStatus = (startTime, endTime) => {
  const now = new Date();
  if (now < new Date(startTime)) return { key: "upcoming", label: "Sắp diễn ra" };
  if (now > new Date(endTime)) return { key: "finished", label: "Đã kết thúc" };
  return { key: "ongoing", label: "Đang diễn ra" };
};

const formatFullName = (u) =>
  [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() || u?.email || "Người dùng";

const seededShuffleArray = (arr, seed) => {
  const copy = [...arr];
  let state = (Number(seed) || 1) >>> 0;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const computeServerTiming = (startAt, durationMinutes, sessionEndTime, now = new Date()) => {
  const nowMs = now.getTime();
  const durationMs = (Number(durationMinutes) || 45) * 60 * 1000;
  const startMs = startAt ? new Date(startAt).getTime() : nowMs;
  const personalDeadlineMs = startMs + durationMs;
  const sessionEndMs = sessionEndTime ? new Date(sessionEndTime).getTime() : personalDeadlineMs;
  const expiresAt = Math.min(personalDeadlineMs, sessionEndMs);
  const remainingSeconds = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  return {
    serverNow: nowMs,
    expiresAt,
    remainingSeconds,
  };
};

const getGradeFromScore = (score) => {
  if (score >= 8.5) return "Giỏi";
  if (score >= 7.0) return "Khá";
  if (score >= 5.0) return "Trung bình";
  return "Yếu";
};

const getStudentClasses = async (studentId) => {
  const sid = Number(studentId);
  const memberships = await prisma.class_student.findMany({
    where: { student_id: sid },
    orderBy: { joined_at: "desc" },
    include: {
      classes: {
        include: {
          users: { select: { first_name: true, last_name: true, email: true } },
          session_classes: {
            include: {
              exam_sessions: {
                select: { id: true, name: true, start_time: true, end_time: true },
              },
            },
          },
        },
      },
    },
  });

  return memberships
    .filter((m) => m.classes)
    .map((m) => {
      const cls = m.classes;
      const sessions = (cls.session_classes || [])
        .map((sc) => sc.exam_sessions)
        .filter(Boolean)
        .sort((a, b) => b.start_time.getTime() - a.start_time.getTime());
      const recent = sessions[0] || null;
      const recentStatus = recent
        ? getSessionStatus(recent.start_time, recent.end_time).label
        : "";

      return {
        id: cls.id,
        nameClass: cls.name,
        code: cls.join_code || "",
        joinDate: formatDateVN(m.joined_at),
        joinedAt: m.joined_at ? m.joined_at.toISOString() : null,
        nameTeacher: formatFullName(cls.users),
        quantitySession: sessions.length,
        nameSessionRecent: recent ? recent.name : "Chưa có ca thi",
        timeSessionRecent: recent ? formatDateTimeVN(recent.start_time) : "",
        statusSessionRecent: recentStatus,
      };
    });
};

const joinClassByCode = async (studentId, joinCode) => {
  const sid = Number(studentId);
  const code = typeof joinCode === "string" ? joinCode.trim().toUpperCase() : "";
  if (!code) {
    throw new ApiError(400, "Vui lòng nhập mã tham gia lớp học");
  }

  const cls = await prisma.classes.findFirst({
    where: { join_code: { equals: code, mode: "insensitive" } },
  });
  if (!cls) {
    throw new ApiError(404, "Không tìm thấy lớp học với mã tham gia này");
  }

  const existing = await prisma.class_student.findUnique({
    where: {
      class_id_student_id: { class_id: cls.id, student_id: sid },
    },
  });
  if (existing) {
    throw new ApiError(400, `Bạn đã tham gia lớp "${cls.name}" rồi`);
  }

  await prisma.class_student.create({
    data: { class_id: cls.id, student_id: sid },
  });

  return { id: cls.id, nameClass: cls.name, code: cls.join_code };
};

const getStudentClassDetail = async (studentId, classId) => {
  await ensureExamVariantsSchema();
  const sid = Number(studentId);
  const cid = Number(classId);
  if (!Number.isInteger(cid) || cid <= 0) {
    throw new ApiError(400, "Mã lớp học không hợp lệ");
  }

  const membership = await prisma.class_student.findUnique({
    where: { class_id_student_id: { class_id: cid, student_id: sid } },
  });
  if (!membership) {
    throw new ApiError(403, "Bạn chưa tham gia lớp học này");
  }

  const cls = await prisma.classes.findUnique({
    where: { id: cid },
    include: {
      users: { select: { first_name: true, last_name: true, email: true } },
      class_student: {
        orderBy: { joined_at: "asc" },
        include: {
          users: { select: { id: true, first_name: true, last_name: true, email: true } },
        },
      },
      session_classes: {
        include: {
          exam_sessions: {
            include: {
              exams: {
                select: {
                  id: true,
                  name: true,
                  duration: true,
                  questions_per_variant: true,
                  variant_count: true,
                  _count: { select: { questions: true } },
                },
              },
              exam_participants: {
                where: { student_id: sid },
                orderBy: { attempt_number: "desc" },
              },
            },
          },
        },
      },
    },
  });

  const students = (cls.class_student || []).map((cs) => ({
    id: cs.student_id,
    studentCode: `SV-${String(cs.student_id).padStart(4, "0")}`,
    name: formatFullName(cs.users),
    email: cs.users?.email || "",
    joinDate: formatDateVN(cs.joined_at),
    isCurrentUser: cs.student_id === sid,
  }));

  const sessions = (cls.session_classes || [])
    .map((sc) => sc.exam_sessions)
    .filter(Boolean)
    .sort((a, b) => b.start_time.getTime() - a.start_time.getTime())
    .map((s) => {
      const st = getSessionStatus(s.start_time, s.end_time);
      const submitted = (s.exam_participants || []).find(
        (p) => p.status === PARTICIPANT_STATUS.SUBMITTED,
      );
      return {
        id: s.id,
        title: s.name,
        status: st.label,
        statusKey: st.key,
        duration: `${s.exams?.duration ?? 0} phút`,
        questionCount: s.exams?.questions_per_variant || s.exams?._count?.questions || 0,
        startTime: formatDateTimeVN(s.start_time),
        myScore: submitted && submitted.score !== null ? Number(submitted.score) : null,
        myResultId: submitted ? submitted.id : null,
      };
    });

  return {
    id: cls.id,
    nameClass: cls.name,
    code: cls.join_code || "",
    nameTeacher: formatFullName(cls.users),
    teacherEmail: cls.users?.email || "",
    joinDate: formatDateVN(membership.joined_at),
    quantitySession: sessions.length,
    students,
    sessions,
  };
};

const getStudentSessions = async (studentId) => {
  await ensureExamVariantsSchema();
  const sid = Number(studentId);
  const memberships = await prisma.class_student.findMany({
    where: { student_id: sid },
    select: { class_id: true },
  });
  const classIds = memberships.map((m) => m.class_id);
  if (classIds.length === 0) return [];

  const sessions = await prisma.exam_sessions.findMany({
    where: {
      session_classes: { some: { class_id: { in: classIds } } },
    },
    orderBy: { start_time: "desc" },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          questions_per_variant: true,
          variant_count: true,
          categories: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        where: { class_id: { in: classIds } },
        include: { classes: { select: { id: true, name: true } } },
      },
      exam_participants: {
        where: { student_id: sid },
        orderBy: { attempt_number: "desc" },
      },
    },
  });

  return sessions.map((s) => {
    const st = getSessionStatus(s.start_time, s.end_time);
    const participants = s.exam_participants || [];
    const inProgress = participants.find((p) => p.status === PARTICIPANT_STATUS.IN_PROGRESS);
    const submitted = participants.filter((p) => p.status === PARTICIPANT_STATUS.SUBMITTED);
    const latestSubmitted = submitted[0] || null;

    return {
      id: s.id,
      nameSession: s.name,
      examName: s.exams?.name || "",
      subjectName: s.exams?.categories?.name || "",
      nameClass:
        s.session_classes
          .map((sc) => sc.classes?.name)
          .filter(Boolean)
          .join(", ") || "",
      startAt: formatDateTimeVN(s.start_time),
      finishAt: formatDateTimeVN(s.end_time),
      startTimeIso: s.start_time.toISOString(),
      endTimeIso: s.end_time.toISOString(),
      time: s.exams?.duration ?? 0,
      questionCount: s.exams?.questions_per_variant || s.exams?._count?.questions || 0,
      variantCount: s.exams?.variant_count || 1,
      hasPassword: Boolean(s.password),
      maxAttempts: s.max_attempts ?? 1,
      isUnlimitedAttempts: isUnlimitedAttempts(s.max_attempts ?? 1),
      attemptsUsed: submitted.length,
      status: st.key,
      statusLabel: st.label,
      inProgressParticipantId: inProgress?.id || null,
      latestScore:
        latestSubmitted && latestSubmitted.score !== null
          ? Number(latestSubmitted.score)
          : null,
      latestResultId: latestSubmitted?.id || null,
    };
  });
};

const getStudentDashboard = async (studentId, classIdFilter = null) => {
  const sid = Number(studentId);
  const [classes, sessions, submittedParticipants] = await Promise.all([
    getStudentClasses(sid),
    getStudentSessions(sid),
    prisma.exam_participants.findMany({
      where: { student_id: sid, status: PARTICIPANT_STATUS.SUBMITTED },
      orderBy: { submitted_at: "asc" },
      include: {
        exam_sessions: {
          include: {
            session_classes: { select: { class_id: true } },
          },
        },
      },
    }),
  ]);

  const cid =
    classIdFilter && classIdFilter !== "all" ? Number(classIdFilter) : null;

  const filteredParticipants = cid
    ? submittedParticipants.filter((p) =>
        p.exam_sessions?.session_classes?.some((sc) => sc.class_id === cid),
      )
    : submittedParticipants;

  const recentChart = filteredParticipants.slice(-7);

  return {
    classes: classes.map((c) => ({ key: String(c.id), name: c.nameClass })),
    chart: {
      categories: recentChart.map((p, idx) => p.exam_sessions?.name || `Ca ${idx + 1}`),
      scores: recentChart.map((p) => Number(p.score ?? 0)),
    },
    recentSessions: sessions.slice(0, 5),
  };
};

const getStudentSessionDetail = async (studentId, sessionId) => {
  await ensureExamVariantsSchema();
  const sid = Number(studentId);
  const sessId = Number(sessionId);
  if (!Number.isInteger(sessId) || sessId <= 0) {
    throw new ApiError(400, "Mã ca thi không hợp lệ");
  }

  const memberships = await prisma.class_student.findMany({
    where: { student_id: sid },
    select: { class_id: true },
  });
  const classIds = memberships.map((m) => m.class_id);

  const session = await prisma.exam_sessions.findFirst({
    where: {
      id: sessId,
      session_classes: { some: { class_id: { in: classIds } } },
    },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          questions_per_variant: true,
          variant_count: true,
          categories: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        where: { class_id: { in: classIds } },
        include: { classes: { select: { id: true, name: true } } },
      },
      exam_participants: {
        where: { student_id: sid },
        orderBy: { attempt_number: "desc" },
      },
    },
  });

  if (!session) {
    throw new ApiError(404, "Không tìm thấy ca thi hoặc bạn không thuộc lớp được giao ca thi này");
  }

  const st = getSessionStatus(session.start_time, session.end_time);
  const participants = session.exam_participants || [];
  const inProgress = participants.find((p) => p.status === PARTICIPANT_STATUS.IN_PROGRESS);
  const submitted = participants.filter((p) => p.status === PARTICIPANT_STATUS.SUBMITTED);
  const maxAttempts = session.max_attempts ?? 1;
  const canStart =
    st.key === "ongoing" &&
    (Boolean(inProgress) || hasRemainingAttempts(submitted.length, maxAttempts));

  return {
    id: session.id,
    nameSession: session.name,
    examName: session.exams?.name || "",
    subjectName: session.exams?.categories?.name || "",
    nameClass: session.session_classes
      .map((sc) => sc.classes?.name)
      .filter(Boolean)
      .join(", "),
    time: session.exams?.duration ?? 0,
    questionCount: session.exams?.questions_per_variant || session.exams?._count?.questions || 0,
    variantCount: session.exams?.variant_count || 1,
    hasPassword: Boolean(session.password),
    maxAttempts,
    isUnlimitedAttempts: isUnlimitedAttempts(maxAttempts),
    attemptsUsed: submitted.length,
    note: session.note || "",
    status: st.key,
    statusLabel: st.label,
    startAt: formatDateTimeVN(session.start_time),
    finishAt: formatDateTimeVN(session.end_time),
    canStart,
    inProgressParticipantId: inProgress?.id || null,
    attempts: submitted.map((p) => ({
      id: p.id,
      attemptNumber: p.attempt_number ?? 1,
      score: Number(p.score ?? 0),
      submittedAt: formatDateTimeVN(p.submitted_at),
    })),
  };
};

const startOrResumeSession = async (studentId, sessionId, passwordInput = "") => {
  await ensureExamVariantsSchema();
  const sid = Number(studentId);
  const sessId = Number(sessionId);
  if (!Number.isInteger(sessId) || sessId <= 0) {
    throw new ApiError(400, "Mã ca thi không hợp lệ");
  }

  const memberships = await prisma.class_student.findMany({
    where: { student_id: sid },
    select: { class_id: true },
  });
  const classIds = memberships.map((m) => m.class_id);

  const session = await prisma.exam_sessions.findFirst({
    where: {
      id: sessId,
      session_classes: { some: { class_id: { in: classIds } } },
    },
    include: {
      exams: {
        include: {
          exam_variants: {
            orderBy: { id: "asc" },
          },
          questions: {
            orderBy: { id: "asc" },
            include: {
              answers: { orderBy: { id: "asc" } },
            },
          },
        },
      },
      session_classes: {
        where: { class_id: { in: classIds } },
        include: { classes: { select: { name: true } } },
      },
      exam_participants: {
        where: { student_id: sid },
        orderBy: { attempt_number: "desc" },
        include: { participant_answer: true, exam_variants: true },
      },
    },
  });

  if (!session || !session.exams) {
    throw new ApiError(404, "Không tìm thấy ca thi hợp lệ");
  }

  const now = new Date();
  if (now < session.start_time) {
    throw new ApiError(400, "Ca thi chưa đến giờ bắt đầu");
  }
  if (now > session.end_time) {
    throw new ApiError(400, "Ca thi đã kết thúc");
  }

  const studentUser = await prisma.users.findUnique({
    where: { id: sid },
    select: { first_name: true, last_name: true, email: true },
  });

  let participant = (session.exam_participants || []).find(
    (p) => p.status === PARTICIPANT_STATUS.IN_PROGRESS,
  );
  let isResumedAttempt = Boolean(participant);
  const examVariants = session.exams.exam_variants || [];

  if (!participant) {
    if (session.password && String(passwordInput || "").trim() !== session.password) {
      throw new ApiError(400, "Mật khẩu vào phòng thi không chính xác");
    }

    const submittedCount = (session.exam_participants || []).filter(
      (p) => p.status === PARTICIPANT_STATUS.SUBMITTED,
    ).length;
    const maxAttempts = session.max_attempts ?? 1;
    if (!hasRemainingAttempts(submittedCount, maxAttempts)) {
      throw new ApiError(400, `Bạn đã sử dụng hết ${maxAttempts} lượt làm bài cho ca thi này`);
    }

    const notStarted = (session.exam_participants || []).find(
      (p) => p.status === PARTICIPANT_STATUS.NOT_STARTED,
    );

    if (notStarted) {
      participant = await prisma.exam_participants.update({
        where: { id: notStarted.id },
        data: {
          status: PARTICIPANT_STATUS.IN_PROGRESS,
          violation_count: notStarted.violation_count ?? 0,
          start_at: now,
        },
        include: { participant_answer: true, exam_variants: true },
      });
    } else {
      const nextAttempt = (session.exam_participants?.[0]?.attempt_number ?? 0) + 1;
      participant = await prisma.exam_participants.create({
        data: {
          session_id: session.id,
          student_id: sid,
          status: PARTICIPANT_STATUS.IN_PROGRESS,
          violation_count: 0,
          start_at: now,
          attempt_number: nextAttempt,
        },
        include: { participant_answer: true, exam_variants: true },
      });
    }
  }

  // Phân phát mã đề cân bằng tuyệt đối (Least-Used Balanced Assignment):
  // Đếm số thí sinh hiện đang giữ mỗi mã đề trong ca thi này -> luôn phát mã đề có ít người dùng nhất.
  // Đảm bảo: 2 mã đề chia đều 50/50 kể cả sau khi reset lượt thi; 60 học sinh với 60 mã -> 60 mã khác nhau;
  // nếu học sinh thi lại (lượt 2+) sẽ ưu tiên mã đề khác lượt trước.
  let assignedVariant = participant.exam_variants || null;
  if (examVariants.length > 0 && !assignedVariant) {
    const usageRows = await prisma.exam_participants.groupBy({
      by: ["variant_id"],
      where: {
        session_id: session.id,
        variant_id: { not: null },
        id: { not: participant.id },
      },
      _count: { id: true },
    });
    const usageCountByVariantId = new Map(
      usageRows.map((row) => [Number(row.variant_id), Number(row._count?.id || 0)]),
    );

    const previousVariantIds = new Set(
      (session.exam_participants || [])
        .filter((p) => p.id !== participant.id && p.variant_id)
        .map((p) => Number(p.variant_id)),
    );

    const shuffledVariants = seededShuffleArray(
      examVariants,
      session.id * 7919 + session.exams.id * 31,
    );

    const freshCandidates =
      examVariants.length > 1
        ? shuffledVariants.filter((v) => !previousVariantIds.has(v.id))
        : shuffledVariants;
    const candidatePool = freshCandidates.length > 0 ? freshCandidates : shuffledVariants;

    assignedVariant = candidatePool[0];
    let minUsage = usageCountByVariantId.get(assignedVariant.id) || 0;
    for (let i = 1; i < candidatePool.length; i++) {
      const candidate = candidatePool[i];
      const count = usageCountByVariantId.get(candidate.id) || 0;
      if (count < minUsage) {
        minUsage = count;
        assignedVariant = candidate;
      }
    }

    await prisma.exam_participants.update({
      where: { id: participant.id },
      data: { variant_id: assignedVariant.id },
    });
  }

  const activeQuestions = resolveParticipantQuestions(session.exams, assignedVariant);

  if (!isResumedAttempt) {
    const variantLabel = assignedVariant ? ` • Mã đề ${assignedVariant.variant_code}` : "";
    await integrityService.logIntegrityEvent(participant.id, {
      eventType: "exam_started",
      severity: "info",
      title: "Bắt đầu làm bài thi",
      detail: `Lượt thi #${participant.attempt_number || 1}${variantLabel} • ${session.exams.duration} phút • ${activeQuestions.length} câu hỏi`,
      metadata: {
        attemptNumber: participant.attempt_number || 1,
        variantCode: assignedVariant?.variant_code || null,
        duration: session.exams.duration,
        totalQuestions: activeQuestions.length,
      },
      createdAt: now,
    });
  } else {
    await integrityService.logIntegrityEvent(participant.id, {
      eventType: "exam_resumed",
      severity: "warning",
      title: "Tải lại / vào lại phòng thi",
      detail: `Khôi phục ${(participant.participant_answer || []).length} đáp án đã lưu`,
      metadata: {
        restoredAnswers: (participant.participant_answer || []).length,
        variantCode: assignedVariant?.variant_code || null,
      },
      createdAt: now,
    });
  }

  const timing = computeServerTiming(
    participant.start_at,
    session.exams.duration,
    session.end_time,
    now,
  );

  let questions = activeQuestions.map((q) => {
    const rawAnswers = (q.answers || []).map((a) => ({
      id: a.id,
      content: a.content,
    }));
    return {
      id: q.id,
      content: q.content,
      points: Number(q.points ?? 0),
      answers: session.is_shuffled
        ? seededShuffleArray(rawAnswers, participant.id * 997 + q.id)
        : rawAnswers,
    };
  });

  // Chỉ đảo thứ tự câu hỏi khi đề thi là 1 đề chung duy nhất;
  // nếu đề đã có mã đề riêng (101, 102...) thì giữ nguyên đúng thứ tự câu của mã đề để khớp bảng đáp án.
  if (session.is_shuffled && !assignedVariant) {
    questions = seededShuffleArray(questions, participant.id * 2654435761);
  }

  const savedAnswers = {};
  for (const pa of participant.participant_answer || []) {
    if (pa.question_id && pa.answer_id) {
      savedAnswers[pa.question_id] = pa.answer_id;
    }
  }

  return {
    participantId: participant.id,
    sessionId: session.id,
    examTitle: session.name,
    variantCode: assignedVariant?.variant_code || null,
    className: session.session_classes
      .map((sc) => sc.classes?.name)
      .filter(Boolean)
      .join(", "),
    studentName: formatFullName(studentUser),
    duration: session.exams.duration,
    remainingSeconds: timing.remainingSeconds,
    serverNow: timing.serverNow,
    expiresAt: timing.expiresAt,
    violationCount: participant.violation_count ?? 0,
    savedAnswers,
    questions,
  };
};

const saveParticipantAnswer = async (studentId, participantId, questionId, answerId) => {
  const sid = Number(studentId);
  const pid = Number(participantId);
  const qid = Number(questionId);
  const aid = Number(answerId);

  const participant = await prisma.exam_participants.findUnique({
    where: { id: pid },
    include: {
      exam_variants: true,
      exam_sessions: {
        select: {
          exam_id: true,
        },
      },
    },
  });
  if (!participant || participant.student_id !== sid) {
    throw new ApiError(403, "Bạn không có quyền cập nhật bài làm này");
  }
  if (participant.status !== PARTICIPANT_STATUS.IN_PROGRESS) {
    throw new ApiError(400, "Bài thi đã được nộp, không thể thay đổi đáp án");
  }

  const existing = await prisma.participant_answer.findFirst({
    where: { participant_id: pid, question_id: qid },
  });

  const previousAnswerId = existing?.answer_id ?? null;
  if (existing) {
    if (existing.answer_id !== aid) {
      await prisma.participant_answer.update({
        where: { id: existing.id },
        data: { answer_id: aid },
      });
    }
  } else {
    await prisma.participant_answer.create({
      data: { participant_id: pid, question_id: qid, answer_id: aid },
    });
  }

  // Ghi nhận lịch sử chọn / đổi đáp án (bỏ qua nếu bấm lại đúng đáp án đang chọn)
  if (previousAnswerId !== aid) {
    try {
      const parsedVariantIds = parseVariantQuestionIds(participant.exam_variants?.question_ids);
      const variantQuestionIds = parsedVariantIds.length > 0 ? parsedVariantIds : null;
      const examId = participant.exam_sessions?.exam_id;
      const [examQuestions, questionDetail] = await Promise.all([
        variantQuestionIds
          ? Promise.resolve(variantQuestionIds.map((id) => ({ id })))
          : examId
            ? prisma.questions.findMany({
                where: { exam_id: examId },
                orderBy: { id: "asc" },
                select: { id: true },
              })
            : Promise.resolve([]),
        prisma.questions.findUnique({
          where: { id: qid },
          select: {
            id: true,
            content: true,
            answers: { orderBy: { id: "asc" }, select: { id: true, content: true } },
          },
        }),
      ]);

      const qIdx = examQuestions.findIndex((q) => q.id === qid);
      const questionNumber = qIdx >= 0 ? qIdx + 1 : qid;
      const orderedAnswers = questionDetail?.answers || [];
      const toLetter = (targetId) => {
        const idx = orderedAnswers.findIndex((a) => a.id === targetId);
        return idx >= 0 ? String.fromCharCode(65 + idx) : `#${targetId}`;
      };
      const selectedAnsObj = orderedAnswers.find((a) => a.id === aid);
      const selectedLetter = toLetter(aid);
      const selectedPreview = (selectedAnsObj?.content || "").trim().slice(0, 80);

      if (previousAnswerId !== null) {
        const prevLetter = toLetter(previousAnswerId);
        await integrityService.logIntegrityEvent(pid, {
          eventType: "answer_changed",
          severity: "info",
          title: `Đổi đáp án Câu ${questionNumber}: ${prevLetter} → ${selectedLetter}`,
          detail: selectedPreview ? `Phương án mới (${selectedLetter}): ${selectedPreview}` : null,
          metadata: {
            questionId: qid,
            questionNumber,
            previousAnswerId,
            previousOption: prevLetter,
            selectedAnswerId: aid,
            selectedOption: selectedLetter,
          },
        });
      } else {
        await integrityService.logIntegrityEvent(pid, {
          eventType: "answer_selected",
          severity: "info",
          title: `Chọn đáp án Câu ${questionNumber}: ${selectedLetter}`,
          detail: selectedPreview ? `${selectedLetter}. ${selectedPreview}` : null,
          metadata: {
            questionId: qid,
            questionNumber,
            selectedAnswerId: aid,
            selectedOption: selectedLetter,
          },
        });
      }
    } catch (logErr) {
      console.error("Failed to log answer selection:", logErr.message);
    }
  }

  return { saved: true };
};

const syncParticipantAnswers = async (studentId, participantId, answers = []) => {
  const sid = Number(studentId);
  const pid = Number(participantId);

  const participant = await prisma.exam_participants.findUnique({
    where: { id: pid },
    include: {
      exam_sessions: {
        include: {
          exams: {
            select: {
              duration: true,
              questions_per_variant: true,
              _count: { select: { questions: true } },
            },
          },
        },
      },
      participant_answer: true,
    },
  });

  if (!participant || participant.student_id !== sid) {
    throw new ApiError(403, "Bạn không có quyền đồng bộ bài làm này");
  }

  const timing = computeServerTiming(
    participant.start_at,
    participant.exam_sessions?.exams?.duration,
    participant.exam_sessions?.end_time,
    new Date(),
  );

  if (participant.status !== PARTICIPANT_STATUS.IN_PROGRESS) {
    return {
      synced: false,
      status: participant.status,
      savedCount: 0,
      remainingSeconds: 0,
      serverNow: timing.serverNow,
      expiresAt: timing.expiresAt,
    };
  }

  const validEntries = [];
  if (Array.isArray(answers)) {
    const dedup = new Map();
    for (const item of answers) {
      const qid = Number(item?.questionId);
      const aid = Number(item?.answerId);
      if (Number.isInteger(qid) && qid > 0 && Number.isInteger(aid) && aid > 0) {
        dedup.set(qid, aid);
      }
    }
    for (const [questionId, answerId] of dedup.entries()) {
      validEntries.push({ questionId, answerId });
    }
  }

  if (validEntries.length > 0) {
    const existingMap = new Map(
      (participant.participant_answer || []).map((pa) => [pa.question_id, pa]),
    );

    const toCreate = [];
    const toUpdate = [];
    for (const { questionId, answerId } of validEntries) {
      const existing = existingMap.get(questionId);
      if (existing) {
        if (existing.answer_id !== answerId) {
          toUpdate.push({ id: existing.id, answerId });
        }
      } else {
        toCreate.push({
          participant_id: pid,
          question_id: questionId,
          answer_id: answerId,
        });
      }
    }

    if (toCreate.length > 0 || toUpdate.length > 0) {
      await prisma.$transaction(async (tx) => {
        if (toCreate.length > 0) {
          await tx.participant_answer.createMany({ data: toCreate });
        }
        if (toUpdate.length > 0) {
          await Promise.all(
            toUpdate.map((item) =>
              tx.participant_answer.update({
                where: { id: item.id },
                data: { answer_id: item.answerId },
              }),
            ),
          );
        }
      });
    }
  }

  if (validEntries.length > 0) {
    const mergedKeys = new Set((participant.participant_answer || []).map((pa) => pa.question_id));
    for (const item of validEntries) mergedKeys.add(item.questionId);
    const totalQuestions =
      participant.exam_sessions?.exams?.questions_per_variant ||
      participant.exam_sessions?.exams?._count?.questions ||
      null;
    await integrityService.logDraftSaveThrottled(pid, mergedKeys.size, totalQuestions);
  }

  return {
    synced: true,
    status: participant.status,
    savedCount: validEntries.length,
    remainingSeconds: timing.remainingSeconds,
    serverNow: timing.serverNow,
    expiresAt: timing.expiresAt,
  };
};

const recordViolation = async (studentId, participantId, details = {}) => {
  const sid = Number(studentId);
  const pid = Number(participantId);
  const participant = await prisma.exam_participants.findUnique({ where: { id: pid } });
  if (!participant || participant.student_id !== sid) {
    throw new ApiError(403, "Không có quyền thao tác");
  }
  if (participant.status !== PARTICIPANT_STATUS.IN_PROGRESS) {
    return { violationCount: participant.violation_count ?? 0 };
  }

  const updated = await prisma.exam_participants.update({
    where: { id: pid },
    data: { violation_count: (participant.violation_count ?? 0) + 1 },
  });

  const allowedTypes = new Set(["tab_switch", "window_blur", "split_screen", "violation"]);
  const eventType = allowedTypes.has(details?.eventType) ? details.eventType : "violation";
  const reasonText =
    typeof details?.reason === "string" && details.reason.trim()
      ? details.reason.trim()
      : "Phát hiện hành vi rời khỏi màn hình thi";

  const titleByType = {
    tab_switch: "Chuyển tab / ẩn màn hình thi",
    window_blur: "Rời khỏi cửa sổ làm bài",
    split_screen: "Thu nhỏ / chia đôi màn hình",
    violation: "Vi phạm quy chế thi",
  };

  await integrityService.logIntegrityEvent(pid, {
    eventType,
    severity: "danger",
    title: titleByType[eventType] || "Vi phạm quy chế thi",
    detail: `${reasonText} (Vi phạm lần #${updated.violation_count ?? 1})`,
    metadata: { violationCount: updated.violation_count ?? 1 },
  });

  return { violationCount: updated.violation_count ?? 0 };
};

const submitParticipantExam = async (
  studentId,
  participantId,
  finalAnswers = [],
  submitReason = "manual",
) => {
  const sid = Number(studentId);
  const pid = Number(participantId);

  const participant = await prisma.exam_participants.findUnique({
    where: { id: pid },
    include: {
      exam_variants: true,
      exam_sessions: {
        include: {
          exams: {
            include: {
              questions: {
                include: { answers: true },
              },
            },
          },
        },
      },
      participant_answer: true,
    },
  });

  if (!participant || participant.student_id !== sid) {
    throw new ApiError(403, "Không có quyền nộp bài thi này");
  }

  if (participant.status === "suspened" || participant.status === "suspended") {
    throw new ApiError(403, "Bài thi của bạn đã bị đình chỉ, không thể nộp bài");
  }

  if (participant.status === PARTICIPANT_STATUS.SUBMITTED) {
    return {
      participantId: participant.id,
      score: Number(participant.score ?? 0),
    };
  }

  const questions = resolveParticipantQuestions(
    participant.exam_sessions?.exams,
    participant.exam_variants,
  );
  const answerSelection = new Map();
  for (const pa of participant.participant_answer || []) {
    if (pa.question_id && pa.answer_id) {
      answerSelection.set(pa.question_id, pa.answer_id);
    }
  }
  if (Array.isArray(finalAnswers)) {
    for (const item of finalAnswers) {
      const qid = Number(item?.questionId);
      const aid = Number(item?.answerId);
      if (qid > 0 && aid > 0) {
        answerSelection.set(qid, aid);
      }
    }
  }

  let totalScore = 0;
  let correctCount = 0;

  const gradedRows = [];
  for (const q of questions) {
    const selectedAnswerId = answerSelection.get(q.id) || null;
    const correctAnswer = (q.answers || []).find((a) => Boolean(a.is_correct));
    const isCorrect =
      selectedAnswerId !== null &&
      correctAnswer !== undefined &&
      selectedAnswerId === correctAnswer.id;
    if (isCorrect) {
      correctCount += 1;
      totalScore += Number(q.points ?? 0);
    }
    if (selectedAnswerId !== null) {
      gradedRows.push({
        participant_id: pid,
        question_id: q.id,
        answer_id: selectedAnswerId,
        is_correct: isCorrect,
      });
    }
  }

  const maxPossibleScore = questions.reduce((sum, q) => sum + Number(q.points ?? 0), 0);
  const isStandardTenScale = maxPossibleScore <= 10.5;
  let finalScore = Number(
    (isStandardTenScale ? Math.min(10, totalScore) : totalScore).toFixed(2),
  );
  if (
    questions.length > 0 &&
    correctCount === questions.length &&
    isStandardTenScale &&
    Math.abs(10 - maxPossibleScore) <= 0.5
  ) {
    finalScore = 10;
  }

  const submittedAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.participant_answer.deleteMany({ where: { participant_id: pid } });
    if (gradedRows.length > 0) {
      await tx.participant_answer.createMany({ data: gradedRows });
    }
    await tx.exam_participants.update({
      where: { id: pid },
      data: {
        status: PARTICIPANT_STATUS.SUBMITTED,
        score: finalScore,
        submitted_at: submittedAt,
      },
    });
  });

  const isAutoSubmit = submitReason === "timeout" || submitReason === "max_violations";
  const reasonLabel =
    submitReason === "timeout"
      ? "Hết thời gian làm bài"
      : submitReason === "max_violations"
        ? "Vượt quá giới hạn vi phạm"
        : "Thí sinh chủ động nộp bài";

  await integrityService.logIntegrityEvent(pid, {
    eventType: isAutoSubmit ? "auto_submit" : "exam_submitted",
    severity: isAutoSubmit ? "warning" : "success",
    title: isAutoSubmit ? "Hệ thống tự động nộp bài" : "Nộp bài thi thành công",
    detail: `${reasonLabel} • ${finalScore}/10 điểm (${correctCount}/${questions.length} câu đúng)`,
    metadata: {
      submitReason,
      score: finalScore,
      correctCount,
      totalQuestions: questions.length,
    },
    createdAt: submittedAt,
  });

  return {
    participantId: pid,
    score: finalScore,
    correctCount,
    totalQuestions: questions.length,
  };
};

const getStudentResults = async (studentId) => {
  const sid = Number(studentId);

  const [assignedSessions, myParticipants] = await Promise.all([
    getStudentSessions(sid),
    prisma.exam_participants.findMany({
      where: { student_id: sid, status: PARTICIPANT_STATUS.SUBMITTED },
      orderBy: { submitted_at: "desc" },
      include: {
        exam_sessions: {
          include: {
            exams: {
              include: { categories: { select: { id: true, name: true } } },
            },
            session_classes: {
              include: { classes: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
  ]);

  const sessionIds = Array.from(
    new Set(myParticipants.map((p) => p.session_id).filter(Boolean)),
  );

  // Compute class average per session
  const sessionAvgMap = new Map();
  if (sessionIds.length > 0) {
    const allScores = await prisma.exam_participants.groupBy({
      by: ["session_id"],
      where: { session_id: { in: sessionIds }, status: PARTICIPANT_STATUS.SUBMITTED },
      _avg: { score: true },
    });
    for (const row of allScores) {
      sessionAvgMap.set(row.session_id, Number(row._avg?.score ?? 0));
    }
  }

  const results = myParticipants.map((p) => {
    const sess = p.exam_sessions;
    const scoreNum = Number(p.score ?? 0);
    return {
      id: p.id,
      sessionId: p.session_id,
      title: sess?.name || "Ca thi",
      subject: sess?.exams?.categories?.name || "Chưa phân môn",
      className:
        sess?.session_classes
          ?.map((sc) => sc.classes?.name)
          .filter(Boolean)
          .join(", ") || "",
      score: scoreNum,
      progress: Math.round(scoreNum * 10),
      attemptNumber: p.attempt_number ?? 1,
      violationCount: p.violation_count ?? 0,
      submittedAt: formatDateTimeVN(p.submitted_at),
    };
  });

  // Group by subject for comparison chart
  const subjMap = new Map();
  for (const p of myParticipants) {
    const subj = p.exam_sessions?.exams?.categories?.name || "Khác";
    const entry = subjMap.get(subj) || { mySum: 0, classSum: 0, count: 0 };
    entry.mySum += Number(p.score ?? 0);
    entry.classSum += sessionAvgMap.get(p.session_id) ?? Number(p.score ?? 0);
    entry.count += 1;
    subjMap.set(subj, entry);
  }

  const subjectLabels = Array.from(subjMap.keys());
  const mySubjectAvgs = subjectLabels.map((s) => {
    const e = subjMap.get(s);
    return Number((e.mySum / e.count).toFixed(2));
  });
  const classSubjectAvgs = subjectLabels.map((s) => {
    const e = subjMap.get(s);
    return Number((e.classSum / e.count).toFixed(2));
  });

  const uniqueCompletedSessionIds = new Set(myParticipants.map((p) => p.session_id));
  const totalAssigned = assignedSessions.length;
  const completedCount = uniqueCompletedSessionIds.size;
  const completionPercent =
    totalAssigned > 0 ? Math.min(100, Math.round((completedCount / totalAssigned) * 100)) : 0;

  return {
    completion: {
      completed: completedCount,
      total: totalAssigned,
      percent: completionPercent,
    },
    chart: {
      categories: subjectLabels,
      studentScores: mySubjectAvgs,
      classAverages: classSubjectAvgs,
    },
    subjects: subjectLabels,
    results,
  };
};

const getStudentResultDetail = async (studentId, idParam) => {
  await ensureExamVariantsSchema();
  const sid = Number(studentId);
  const numericId = Number(idParam);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã kết quả không hợp lệ");
  }

  let participant = await prisma.exam_participants.findFirst({
    where: { id: numericId, student_id: sid, status: PARTICIPANT_STATUS.SUBMITTED },
    include: {
      users: { select: { first_name: true, last_name: true, email: true } },
      exam_variants: true,
      participant_answer: true,
      exam_sessions: {
        include: {
          users: { select: { first_name: true, last_name: true, email: true } },
          session_classes: { include: { classes: { select: { name: true } } } },
          exams: {
            include: {
              categories: { select: { name: true } },
              questions: {
                orderBy: { id: "asc" },
                include: { answers: { orderBy: { id: "asc" } } },
              },
            },
          },
        },
      },
    },
  });

  // Fallback if navigated with session_id
  if (!participant) {
    participant = await prisma.exam_participants.findFirst({
      where: { session_id: numericId, student_id: sid, status: PARTICIPANT_STATUS.SUBMITTED },
      orderBy: { attempt_number: "desc" },
      include: {
        users: { select: { first_name: true, last_name: true, email: true } },
        exam_variants: true,
        participant_answer: true,
        exam_sessions: {
          include: {
            users: { select: { first_name: true, last_name: true, email: true } },
            session_classes: { include: { classes: { select: { name: true } } } },
            exams: {
              include: {
                categories: { select: { name: true } },
                questions: {
                  orderBy: { id: "asc" },
                  include: { answers: { orderBy: { id: "asc" } } },
                },
              },
            },
          },
        },
      },
    });
  }

  if (!participant || !participant.exam_sessions?.exams) {
    throw new ApiError(404, "Không tìm thấy kết quả bài thi");
  }

  const sess = participant.exam_sessions;
  const exam = sess.exams;
  const answerViewMode = resolveAnswerViewMode(sess);
  const showAnswers = canStudentViewAnswers(sess);
  const sessionEnded = sess.end_time ? new Date() >= new Date(sess.end_time) : false;
  const answerMap = new Map(
    (participant.participant_answer || []).map((pa) => [pa.question_id, pa]),
  );

  const resolvedQuestions = resolveParticipantQuestions(exam, participant.exam_variants);
  const questions = resolvedQuestions.map((q, idx) => {
    const pa = answerMap.get(q.id);
    const options = (q.answers || []).map((a, aIdx) => ({
      id: String.fromCharCode(65 + aIdx),
      answerId: a.id,
      content: a.content,
    }));
    const selectedOpt = options.find((o) => o.answerId === pa?.answer_id);
    const correctAns = showAnswers
      ? (q.answers || []).find((a) => Boolean(a.is_correct))
      : null;
    const correctOpt = showAnswers
      ? options.find((o) => o.answerId === correctAns?.id)
      : null;
    const isCorrect = showAnswers ? Boolean(pa?.is_correct) : null;

    return {
      id: q.id,
      questionNumber: idx + 1,
      score: Number(q.points ?? 0),
      content: q.content,
      options: options.map((o) => ({ id: o.id, content: o.content })),
      selectedAnswer: selectedOpt?.id || "",
      correctAnswer: showAnswers ? correctOpt?.id || "" : "",
      isCorrect,
    };
  });

  const scoreNum = Number(participant.score ?? 0);
  const spentMinutes =
    participant.start_at && participant.submitted_at
      ? Math.max(
          1,
          Math.round(
            (new Date(participant.submitted_at).getTime() -
              new Date(participant.start_at).getTime()) /
              60000,
          ),
        )
      : 0;

  return {
    examInfo: {
      id: participant.id,
      sessionId: sess.id,
      code: `CA-${String(sess.id).padStart(4, "0")}`,
      examCode: participant.exam_variants?.variant_code
        ? `EX-${String(exam.id).padStart(4, "0")} • Mã ${participant.exam_variants.variant_code}`
        : `EX-${String(exam.id).padStart(4, "0")}`,
      variantCode: participant.exam_variants?.variant_code || null,
      title: sess.name,
      subject: exam.categories?.name || "Chưa phân môn",
      className:
        sess.session_classes
          .map((sc) => sc.classes?.name)
          .filter(Boolean)
          .join(", ") || "",
      studentName: formatFullName(participant.users),
      teacher: formatFullName(sess.users),
      submittedAt: formatDateTimeVN(participant.submitted_at),
      duration: `${spentMinutes} / ${exam.duration} phút`,
      score: scoreNum,
      grade: getGradeFromScore(scoreNum),
      showAnswers,
      answerViewMode,
      sessionEnded,
      sessionEndTime: formatDateTimeVN(sess.end_time),
      violationCount: participant.violation_count ?? 0,
    },
    questions,
  };
};

module.exports = {
  getStudentDashboard,
  getStudentClasses,
  joinClassByCode,
  getStudentClassDetail,
  getStudentSessions,
  getStudentSessionDetail,
  startOrResumeSession,
  saveParticipantAnswer,
  syncParticipantAnswers,
  recordViolation,
  submitParticipantExam,
  getStudentResults,
  getStudentResultDetail,
};
