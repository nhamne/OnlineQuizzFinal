const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { formatDateTimeVN, formatDateVN } = require("../helpers/dateFormat");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");

const DB_TO_LEVEL = {
  easy: "Dễ",
  medium: "Trung bình",
  hard: "Khó",
  very_hard: "Rất khó",
};

const getTeacherDashboard = async (teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  if (!numericTeacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const [classes, totalExams, totalQuestions, sessions] = await Promise.all([
    prisma.classes.findMany({
      where: { teacher_id: numericTeacherId },
      include: { class_student: { select: { student_id: true } } },
    }),
    prisma.exams.count({ where: { teacher_id: numericTeacherId, archived_at: null } }),
    prisma.questions.count({
      where: { teacher_id: numericTeacherId, exam_id: null },
    }),
    prisma.exam_sessions.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { id: "desc" },
      include: {
        exams: { select: { id: true, name: true, categories: { select: { name: true } } } },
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
        exam_participants: { select: { student_id: true, status: true } },
      },
    }),
  ]);

  const uniqueStudentIds = new Set();
  for (const cls of classes) {
    for (const cs of cls.class_student) {
      uniqueStudentIds.add(cs.student_id);
    }
  }

  const sessionsToday = sessions.filter(
    (s) => s.start_time < endOfToday && s.end_time >= startOfToday,
  ).length;

  const recentSessions = sessions.slice(0, 6).map((s) => {
    const status =
      now < s.start_time
        ? "Sắp diễn ra"
        : now > s.end_time
          ? "Đã kết thúc"
          : "Đang diễn ra";
    const classNames = s.session_classes
      .map((sc) => sc.classes?.name)
      .filter(Boolean)
      .join(", ");
    const totalStudents = s.session_classes.reduce(
      (sum, sc) => sum + (sc.classes?._count?.class_student ?? 0),
      0,
    );
    const submittedCount = new Set(
      s.exam_participants
        .filter((p) => p.status === "submitted")
        .map((p) => p.student_id),
    ).size;

    return {
      id: s.id,
      name: s.name,
      subject: s.exams?.categories?.name || classNames || "Chưa phân môn",
      className: classNames || "Chưa gán lớp",
      time: formatDateTimeVN(s.start_time),
      quantity: `${submittedCount}/${totalStudents}`,
      status,
    };
  });

  return {
    stats: {
      totalClasses: classes.length,
      totalStudents: uniqueStudentIds.size,
      totalExams,
      totalQuestions,
      totalSessions: sessions.length,
      sessionsToday,
    },
    recentSessions,
  };
};

const getTeacherReports = async (teacherId, filters = {}) => {
  const numericTeacherId = Number(teacherId);
  const classId = filters.classId && filters.classId !== "all" ? Number(filters.classId) : null;
  const sessionId =
    filters.sessionId && filters.sessionId !== "all" ? Number(filters.sessionId) : null;
  const periodDays = filters.period && filters.period !== "all" ? Number(filters.period) : null;

  const [classes, allSessions] = await Promise.all([
    prisma.classes.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.exam_sessions.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { start_time: "desc" },
      include: {
        exams: {
          include: {
            categories: { select: { name: true } },
            questions: {
              select: { id: true, content: true, level: true, points: true },
            },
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
          include: {
            users: {
              select: { id: true, first_name: true, last_name: true, email: true },
            },
            participant_answer: {
              select: { question_id: true, is_correct: true },
            },
          },
        },
      },
    }),
  ]);

  const cutoffDate =
    periodDays && Number.isFinite(periodDays) && periodDays > 0
      ? new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000)
      : null;

  const filteredSessions = allSessions.filter((s) => {
    if (classId && !s.session_classes.some((sc) => sc.class_id === classId)) {
      return false;
    }
    if (sessionId && s.id !== sessionId) {
      return false;
    }
    if (cutoffDate && s.start_time < cutoffDate) {
      return false;
    }
    return true;
  });

  const submittedParticipants = [];
  let totalViolations = 0;
  let totalAssignedStudents = 0;

  const difficultyStatsMap = {
    easy: { label: "Dễ", correct: 0, total: 0 },
    medium: { label: "Trung bình", correct: 0, total: 0 },
    hard: { label: "Khó", correct: 0, total: 0 },
    very_hard: { label: "Rất khó", correct: 0, total: 0 },
  };

  const sessionSummaries = filteredSessions.map((s) => {
    const classNames = s.session_classes
      .map((sc) => sc.classes?.name)
      .filter(Boolean)
      .join(", ");
    const assignedCount = s.session_classes.reduce(
      (sum, sc) => sum + (sc.classes?._count?.class_student ?? 0),
      0,
    );
    totalAssignedStudents += assignedCount;

    const questionMap = new Map((s.exams?.questions || []).map((q) => [q.id, q]));
    const qMistakeCounts = new Map();

    const submitted = (s.exam_participants || []).filter(
      (p) => p.status === "submitted",
    );

    let scoreSum = 0;
    let passCount = 0;
    let sessionViolations = 0;

    for (const p of submitted) {
      const scoreNum = Number(p.score ?? 0);
      scoreSum += scoreNum;
      if (scoreNum >= 5) passCount += 1;
      const vCount = p.violation_count ?? 0;
      sessionViolations += vCount;
      totalViolations += vCount;

      submittedParticipants.push({
        participantId: p.id,
        studentId: p.student_id,
        name:
          [p.users?.last_name, p.users?.first_name].filter(Boolean).join(" ").trim() ||
          p.users?.email ||
          "Học sinh",
        email: p.users?.email || "",
        className: classNames || "Chưa gán lớp",
        sessionId: s.id,
        sessionName: s.name,
        score: scoreNum,
        violations: vCount,
        submittedAt: formatDateVN(p.submitted_at),
      });

      for (const ans of p.participant_answer || []) {
        const q = questionMap.get(ans.question_id);
        if (!q) continue;
        const lvlKey = difficultyStatsMap[q.level] ? q.level : "easy";
        difficultyStatsMap[lvlKey].total += 1;
        if (ans.is_correct) {
          difficultyStatsMap[lvlKey].correct += 1;
        } else {
          const entry = qMistakeCounts.get(q.id) || {
            id: q.id,
            content: q.content,
            level: DB_TO_LEVEL[q.level] || "Dễ",
            wrongCount: 0,
            totalAnswered: 0,
          };
          entry.wrongCount += 1;
          qMistakeCounts.set(q.id, entry);
        }
        if (qMistakeCounts.has(q.id)) {
          qMistakeCounts.get(q.id).totalAnswered += 1;
        } else if (ans.is_correct) {
          qMistakeCounts.set(q.id, {
            id: q.id,
            content: q.content,
            level: DB_TO_LEVEL[q.level] || "Dễ",
            wrongCount: 0,
            totalAnswered: 1,
          });
        }
      }
    }

    const avgScore =
      submitted.length > 0 ? Number((scoreSum / submitted.length).toFixed(2)) : 0;
    const passRate =
      submitted.length > 0 ? Math.round((passCount / submitted.length) * 100) : 0;

    const topMistakes = Array.from(qMistakeCounts.values())
      .filter((m) => m.wrongCount > 0)
      .sort((a, b) => b.wrongCount - a.wrongCount)
      .slice(0, 5)
      .map((m) => ({
        ...m,
        wrongRate:
          m.totalAnswered > 0 ? Math.round((m.wrongCount / m.totalAnswered) * 100) : 0,
      }));

    return {
      id: s.id,
      code: `CA-${String(s.id).padStart(4, "0")}`,
      name: s.name,
      className: classNames || "Chưa gán lớp",
      subjectName: s.exams?.categories?.name || "",
      date: formatDateVN(s.start_time),
      submittedCount: submitted.length,
      assignedCount,
      avgScore,
      passRate,
      violations: sessionViolations,
      topMistakes,
    };
  });

  const totalSubmissions = submittedParticipants.length;
  const avgScoreOverall =
    totalSubmissions > 0
      ? Number(
          (
            submittedParticipants.reduce((sum, p) => sum + p.score, 0) /
            totalSubmissions
          ).toFixed(2),
        )
      : 0;
  const passCountOverall = submittedParticipants.filter((p) => p.score >= 5).length;
  const passRateOverall =
    totalSubmissions > 0 ? Math.round((passCountOverall / totalSubmissions) * 100) : 0;
  const completionRate =
    totalAssignedStudents > 0
      ? Math.min(100, Math.round((totalSubmissions / totalAssignedStudents) * 100))
      : 0;

  // Score distribution buckets: <4, 4-5, 5-6.5, 6.5-8, 8-9, 9-10
  const buckets = [0, 0, 0, 0, 0, 0];
  for (const p of submittedParticipants) {
    if (p.score < 4) buckets[0] += 1;
    else if (p.score < 5) buckets[1] += 1;
    else if (p.score < 6.5) buckets[2] += 1;
    else if (p.score < 8) buckets[3] += 1;
    else if (p.score < 9) buckets[4] += 1;
    else buckets[5] += 1;
  }

  // Aggregate per-student performance for Top & At-Risk lists
  const studentAgg = new Map();
  for (const p of submittedParticipants) {
    const key = p.studentId;
    const prev = studentAgg.get(key) || {
      id: p.studentId,
      code: `SV-${String(p.studentId).padStart(4, "0")}`,
      name: p.name,
      email: p.email,
      className: p.className,
      totalScore: 0,
      examsTaken: 0,
      violations: 0,
    };
    prev.totalScore += p.score;
    prev.examsTaken += 1;
    prev.violations += p.violations;
    studentAgg.set(key, prev);
  }

  const studentPerformances = Array.from(studentAgg.values()).map((st) => ({
    ...st,
    avgScore: Number((st.totalScore / st.examsTaken).toFixed(2)),
  }));

  const topStudents = [...studentPerformances]
    .sort((a, b) => b.avgScore - a.avgScore)
    .slice(0, 5);

  const atRiskStudents = [...studentPerformances]
    .filter((s) => s.avgScore < 5 || s.violations > 0)
    .sort((a, b) => a.avgScore - b.avgScore)
    .slice(0, 5);

  const difficultyBreakdown = Object.values(difficultyStatsMap).map((d) => ({
    label: d.label,
    correct: d.correct,
    total: d.total,
    accuracy: d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0,
  }));

  return {
    filters: {
      classes,
      sessions: allSessions.map((s) => ({ id: s.id, name: s.name })),
    },
    kpi: {
      avgScore: avgScoreOverall,
      passRate: passRateOverall,
      totalSubmissions,
      completionRate,
      totalViolations,
    },
    scoreDistribution: {
      categories: ["< 4.0", "4.0 - 5.0", "5.0 - 6.5", "6.5 - 8.0", "8.0 - 9.0", "9.0 - 10"],
      counts: buckets,
    },
    difficultyBreakdown,
    sessions: sessionSummaries,
    topStudents,
    atRiskStudents,
  };
};

module.exports = {
  getTeacherDashboard,
  getTeacherReports,
};
