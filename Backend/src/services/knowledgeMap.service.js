const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { formatDateVN } = require("../helpers/dateFormat");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");
const { canStudentViewAnswers } = require("../helpers/sessionAnswerPolicy");

const BLOOM_META = [
  { key: "easy", bloom: "Nhận biết", shortLabel: "Nhận biết", levelLabel: "Dễ", order: 1 },
  { key: "medium", bloom: "Thông hiểu", shortLabel: "Thông hiểu", levelLabel: "Trung bình", order: 2 },
  { key: "hard", bloom: "Vận dụng", shortLabel: "Vận dụng", levelLabel: "Khó", order: 3 },
  { key: "very_hard", bloom: "Vận dụng cao", shortLabel: "Vận dụng cao", levelLabel: "Rất khó", order: 4 },
];

const BLOOM_BY_KEY = Object.fromEntries(BLOOM_META.map((b) => [b.key, b]));

const formatFullName = (u) =>
  [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() || u?.email || "Học sinh";

const classifyMastery = (accuracy, total) => {
  if (!total) return { key: "nodata", label: "Chưa có dữ liệu" };
  if (accuracy >= 80) return { key: "strong", label: "Thành thạo" };
  if (accuracy >= 50) return { key: "moderate", label: "Cần củng cố" };
  return { key: "weak", label: "Cần ôn gấp" };
};

const getOverallRank = (avgScore, accuracy) => {
  if (accuracy >= 85 && avgScore >= 8.5) return { label: "Xuất sắc", color: "emerald" };
  if (accuracy >= 70 && avgScore >= 7.0) return { label: "Khá tốt", color: "blue" };
  if (accuracy >= 50 && avgScore >= 5.0) return { label: "Trung bình", color: "amber" };
  return { label: "Cần hỗ trợ", color: "red" };
};

const buildRuleBasedInsights = ({
  studentName,
  isTeacherView,
  overview,
  bloomLevels,
  chapters,
  timeline,
}) => {
  const pronoun = isTeacherView ? `Học sinh ${studentName}` : "Bạn";
  const strongChapters = chapters.filter((c) => c.status === "strong");
  const moderateChapters = chapters.filter((c) => c.status === "moderate");
  const weakChapters = chapters.filter((c) => c.status === "weak");

  const activeBlooms = bloomLevels.filter((b) => b.total > 0);
  const strongestBloom = [...activeBlooms].sort((a, b) => b.accuracy - a.accuracy)[0] || null;
  const weakestBloom = [...activeBlooms].sort((a, b) => a.accuracy - b.accuracy)[0] || null;

  // Trend analysis
  let trendNote = "";
  if (timeline.length >= 2) {
    const firstHalf = timeline.slice(0, Math.ceil(timeline.length / 2));
    const secondHalf = timeline.slice(Math.ceil(timeline.length / 2));
    const avgFirst = firstHalf.reduce((s, t) => s + t.score, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((s, t) => s + t.score, 0) / secondHalf.length;
    const diff = Number((avgSecond - avgFirst).toFixed(2));
    if (diff >= 0.5) {
      trendNote = ` Phong độ gần đây đang tiến bộ rõ rệt (+${diff} điểm trung bình so với giai đoạn đầu).`;
    } else if (diff <= -0.5) {
      trendNote = ` Phong độ gần đây có dấu hiệu chững lại (${diff} điểm so với giai đoạn đầu), cần rà soát lại các phần kiến thức mới.`;
    } else {
      trendNote = " Phong độ làm bài qua các ca thi khá ổn định.";
    }
  }

  let summary = "";
  if (overview.totalExams === 0) {
    summary = `${pronoun} chưa có bài thi nào trong phạm vi đang chọn.`;
  } else {
    const parts = [
      `Điểm TB ${overview.avgScore}/10 (${overview.overallAccuracy}% câu đúng).`,
    ];
    if (strongestBloom && weakestBloom && strongestBloom.key !== weakestBloom.key) {
      parts.push(
        `Mạnh nhất ở ${strongestBloom.bloom} (${strongestBloom.accuracy}%), cần cải thiện ${weakestBloom.bloom} (${weakestBloom.accuracy}%).`,
      );
    } else if (strongestBloom) {
      parts.push(`Mức ${strongestBloom.bloom} đạt ${strongestBloom.accuracy}%.`);
    }
    if (weakChapters.length > 0) {
      const weakNames = weakChapters
        .slice(0, 2)
        .map((c) => `${c.chapterName} (${c.accuracy}%)`)
        .join(", ");
      parts.push(`Lỗ hổng chính: ${weakNames}.`);
    } else if (strongChapters.length > 0) {
      const topNames = strongChapters
        .slice(0, 2)
        .map((c) => `${c.chapterName} (${c.accuracy}%)`)
        .join(", ");
      parts.push(`Nổi bật: ${topNames}.`);
    }
    summary = parts.join(" ") + trendNote;
  }

  const recommendations = [];

  // Ưu tiên 1: Các chương yếu (< 50%)
  for (const ch of weakChapters.slice(0, 3)) {
    const worstBloomInCh = [...(ch.bloomBreakdown || [])]
      .filter((b) => b.total > 0)
      .sort((a, b) => a.accuracy - b.accuracy)[0];
    recommendations.push({
      priority: "high",
      priorityLabel: "Ưu tiên cao",
      title: `Ôn tập: ${ch.chapterName}`,
      subjectName: ch.subjectName,
      currentAccuracy: ch.accuracy,
      targetAccuracy: 75,
      detail: worstBloomInCh
        ? `Đạt ${ch.correct}/${ch.total} câu; yếu nhất ở mức ${worstBloomInCh.bloom} (${worstBloomInCh.accuracy}%). Ôn lại lý thuyết và luyện câu ${worstBloomInCh.bloom}.`
        : `Đạt ${ch.correct}/${ch.total} câu. Cần hệ thống lại kiến thức nền tảng và xem lại câu sai.`,
    });
  }

  // Ưu tiên 2: Các chương trung bình (50-79%)
  for (const ch of moderateChapters.slice(0, 2)) {
    recommendations.push({
      priority: "medium",
      priorityLabel: "Cần củng cố",
      title: `Củng cố: ${ch.chapterName}`,
      subjectName: ch.subjectName,
      currentAccuracy: ch.accuracy,
      targetAccuracy: 85,
      detail: `Đạt ${ch.correct}/${ch.total} câu. Luyện thêm câu Thông hiểu và Vận dụng để vượt mốc 85%.`,
    });
  }

  // Ưu tiên 3: Khoảng trống mức độ Bloom
  if (weakestBloom && weakestBloom.accuracy < 70 && overview.totalExams > 0) {
    const bloomAdviceMap = {
      easy: "Ôn lại định nghĩa, công thức cơ bản và đọc kỹ đề.",
      medium: "Tập trung hiểu bản chất khái niệm và so sánh trường hợp tương tự.",
      hard: "Luyện bài tập tình huống và áp dụng thực tế.",
      very_hard: "Rèn câu phân loại và kỹ năng kết hợp nhiều kiến thức.",
    };
    recommendations.push({
      priority: weakestBloom.accuracy < 50 ? "high" : "medium",
      priorityLabel: weakestBloom.accuracy < 50 ? "Lỗ hổng tư duy" : "Cải thiện tư duy",
      title: `Nâng mức ${weakestBloom.bloom}`,
      subjectName: "Mức độ Bloom",
      currentAccuracy: weakestBloom.accuracy,
      targetAccuracy: Math.min(90, weakestBloom.accuracy + 20),
      detail: `${bloomAdviceMap[weakestBloom.key] || ""} (${weakestBloom.correct}/${weakestBloom.total} câu đúng).`,
    });
  }

  if (recommendations.length === 0 && overview.totalExams > 0) {
    recommendations.push({
      priority: "low",
      priorityLabel: "Ổn định",
      title: "Duy trì phong độ & thử thách nâng cao",
      subjectName: "Tổng hợp",
      currentAccuracy: overview.overallAccuracy,
      targetAccuracy: 95,
      detail: `Đạt kết quả tốt ở tất cả các chương. Có thể luyện thêm nhóm câu Vận dụng cao.`,
    });
  }

  return {
    summary,
    strongChapters: strongChapters.map((c) => ({
      chapterName: c.chapterName,
      subjectName: c.subjectName,
      accuracy: c.accuracy,
      correct: c.correct,
      total: c.total,
    })),
    weakChapters: [...weakChapters, ...moderateChapters.filter((c) => c.accuracy < 65)].map(
      (c) => ({
        chapterName: c.chapterName,
        subjectName: c.subjectName,
        accuracy: c.accuracy,
        correct: c.correct,
        total: c.total,
        status: c.status,
      }),
    ),
    recommendations,
  };
};

const getKnowledgeMapData = async (studentId, options = {}) => {
  const sid = Number(studentId);
  if (!Number.isInteger(sid) || sid <= 0) {
    throw new ApiError(400, "Mã học sinh không hợp lệ");
  }

  const teacherScopeId = options.teacherScopeId ? Number(options.teacherScopeId) : null;
  const subjectFilterId =
    options.subjectId && options.subjectId !== "all" ? Number(options.subjectId) : null;

  const studentUser = await prisma.users.findUnique({
    where: { id: sid },
    select: { id: true, first_name: true, last_name: true, email: true, role: true, avatar_url: true },
  });

  if (!studentUser || studentUser.role !== "student") {
    throw new ApiError(404, "Không tìm thấy học sinh");
  }

  let peerStudents = [];
  if (teacherScopeId) {
    const teacherClasses = await prisma.classes.findMany({
      where: { teacher_id: teacherScopeId },
      include: {
        class_student: {
          include: {
            users: { select: { id: true, first_name: true, last_name: true, email: true } },
          },
        },
      },
    });

    const studentMap = new Map();
    for (const cls of teacherClasses) {
      for (const cs of cls.class_student || []) {
        if (!cs.users) continue;
        if (!studentMap.has(cs.users.id)) {
          studentMap.set(cs.users.id, {
            id: cs.users.id,
            name: formatFullName(cs.users),
            email: cs.users.email,
            classNames: [cls.name],
          });
        } else {
          studentMap.get(cs.users.id).classNames.push(cls.name);
        }
      }
    }

    const hasSubmittedTeacherSession = await prisma.exam_participants.findFirst({
      where: {
        student_id: sid,
        exam_sessions: { teacher_id: teacherScopeId },
      },
      select: { id: true },
    });

    if (!studentMap.has(sid) && !hasSubmittedTeacherSession) {
      throw new ApiError(403, "Bạn không có quyền xem đánh giá năng lực của học sinh này");
    }

    peerStudents = Array.from(studentMap.values()).map((st) => ({
      id: st.id,
      name: st.name,
      email: st.email,
      className: st.classNames.join(", "),
    }));
  }

  await ensureExamVariantsSchema();

  const allSubmitted = await prisma.exam_participants.findMany({
    where: {
      student_id: sid,
      status: "submitted",
      ...(teacherScopeId ? { exam_sessions: { teacher_id: teacherScopeId } } : {}),
    },
    orderBy: { submitted_at: "asc" },
    include: {
      participant_answer: true,
      exam_sessions: {
        include: {
          exams: {
            include: {
              categories: { select: { id: true, name: true } },
              questions: {
                orderBy: { id: "asc" },
                include: {
                  categories: { select: { id: true, name: true } },
                  chapters: { select: { id: true, name: true } },
                  answers: { orderBy: { id: "asc" } },
                },
              },
            },
          },
        },
      },
    },
  });

  // Collect available subjects before applying subject filter
  const availableSubjectsMap = new Map();
  for (const p of allSubmitted) {
    const cat = p.exam_sessions?.exams?.categories;
    if (cat) {
      availableSubjectsMap.set(cat.id, { id: cat.id, name: cat.name });
    }
  }
  const availableSubjects = Array.from(availableSubjectsMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "vi"),
  );

  const filteredSubmitted = subjectFilterId
    ? allSubmitted.filter((p) => p.exam_sessions?.exams?.category_id === subjectFilterId)
    : allSubmitted;

  const bloomAgg = new Map(
    BLOOM_META.map((b) => [b.key, { ...b, correct: 0, total: 0 }]),
  );
  const chapterAgg = new Map();
  const subjectAgg = new Map();
  const timeline = [];
  const wrongQuestions = [];

  let totalQuestions = 0;
  let totalCorrect = 0;
  let scoreSum = 0;

  for (const part of filteredSubmitted) {
    const sess = part.exam_sessions;
    const exam = sess?.exams;
    if (!exam) continue;

    const examSubjectId = exam.category_id || 0;
    const examSubjectName = exam.categories?.name || "Chưa phân môn";
    const scoreNum = Number(part.score ?? 0);
    scoreSum += scoreNum;

    const paByQuestion = new Map(
      (part.participant_answer || []).map((pa) => [pa.question_id, pa]),
    );

    let attemptCorrect = 0;
    const examQuestions = exam.questions || [];

    for (const q of examQuestions) {
      const pa = paByQuestion.get(q.id);
      const isCorrect = Boolean(pa?.is_correct);
      totalQuestions += 1;
      if (isCorrect) {
        totalCorrect += 1;
        attemptCorrect += 1;
      }

      const levelKey = BLOOM_BY_KEY[q.level] ? q.level : "easy";
      const bloomEntry = bloomAgg.get(levelKey);
      bloomEntry.total += 1;
      if (isCorrect) bloomEntry.correct += 1;

      const qSubjectId = q.category_id || examSubjectId;
      const qSubjectName = q.categories?.name || examSubjectName;
      const chapterKey = q.chapter_id
        ? `ch-${q.chapter_id}`
        : `general-${qSubjectId}`;
      const chapterName = q.chapters?.name || `Kiến thức chung (${qSubjectName})`;

      let chEntry = chapterAgg.get(chapterKey);
      if (!chEntry) {
        chEntry = {
          key: chapterKey,
          chapterId: q.chapter_id || null,
          chapterName,
          subjectId: qSubjectId,
          subjectName: qSubjectName,
          correct: 0,
          total: 0,
          bloomMap: new Map(
            BLOOM_META.map((b) => [b.key, { key: b.key, bloom: b.bloom, correct: 0, total: 0 }]),
          ),
        };
        chapterAgg.set(chapterKey, chEntry);
      }
      chEntry.total += 1;
      if (isCorrect) chEntry.correct += 1;
      const chBloom = chEntry.bloomMap.get(levelKey);
      chBloom.total += 1;
      if (isCorrect) chBloom.correct += 1;

      // Record wrong questions for review
      if (!isCorrect) {
        const selectedAns = (q.answers || []).find((a) => a.id === pa?.answer_id);
        const correctAns = (q.answers || []).find((a) => Boolean(a.is_correct));
        const canShowCorrect = Boolean(teacherScopeId) || canStudentViewAnswers(sess);
        wrongQuestions.push({
          participantId: part.id,
          questionId: q.id,
          content: q.content,
          chapterName,
          subjectName: qSubjectName,
          bloomLabel: BLOOM_BY_KEY[levelKey].bloom,
          sessionName: sess.name,
          submittedAt: formatDateVN(part.submitted_at),
          selectedAnswer: selectedAns ? selectedAns.content : "Chưa chọn đáp án",
          correctAnswer: canShowCorrect && correctAns ? correctAns.content : null,
        });
      }
    }

    const attemptAccuracy =
      examQuestions.length > 0 ? Math.round((attemptCorrect / examQuestions.length) * 100) : 0;

    timeline.push({
      participantId: part.id,
      sessionName: sess.name,
      subjectName: examSubjectName,
      score: scoreNum,
      accuracy: attemptAccuracy,
      submittedAt: formatDateVN(part.submitted_at),
    });

    let subjEntry = subjectAgg.get(examSubjectId);
    if (!subjEntry) {
      subjEntry = {
        subjectId: examSubjectId,
        subjectName: examSubjectName,
        examCount: 0,
        scoreSum: 0,
        correct: 0,
        total: 0,
      };
      subjectAgg.set(examSubjectId, subjEntry);
    }
    subjEntry.examCount += 1;
    subjEntry.scoreSum += scoreNum;
    subjEntry.correct += attemptCorrect;
    subjEntry.total += examQuestions.length;
  }

  const totalExams = filteredSubmitted.length;
  const avgScore = totalExams > 0 ? Number((scoreSum / totalExams).toFixed(2)) : 0;
  const overallAccuracy =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const bloomLevels = Array.from(bloomAgg.values())
    .sort((a, b) => a.order - b.order)
    .map((b) => {
      const accuracy = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      const st = classifyMastery(accuracy, b.total);
      return {
        key: b.key,
        bloom: b.bloom,
        levelLabel: b.levelLabel,
        correct: b.correct,
        total: b.total,
        accuracy,
        status: st.key,
        statusLabel: st.label,
      };
    });

  const chapters = Array.from(chapterAgg.values())
    .map((c) => {
      const accuracy = c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0;
      const st = classifyMastery(accuracy, c.total);
      const bloomBreakdown = Array.from(c.bloomMap.values())
        .filter((b) => b.total > 0)
        .map((b) => ({
          key: b.key,
          bloom: b.bloom,
          correct: b.correct,
          total: b.total,
          accuracy: Math.round((b.correct / b.total) * 100),
        }));
      return {
        key: c.key,
        chapterId: c.chapterId,
        chapterName: c.chapterName,
        subjectId: c.subjectId,
        subjectName: c.subjectName,
        correct: c.correct,
        total: c.total,
        accuracy,
        status: st.key,
        statusLabel: st.label,
        bloomBreakdown,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy); // Yếu nhất lên trước để dễ phát hiện lỗ hổng

  const subjectMastery = Array.from(subjectAgg.values())
    .map((s) => {
      const accuracy = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
      const st = classifyMastery(accuracy, s.total);
      return {
        subjectId: s.subjectId,
        subjectName: s.subjectName,
        examCount: s.examCount,
        avgScore: Number((s.scoreSum / s.examCount).toFixed(2)),
        correct: s.correct,
        total: s.total,
        accuracy,
        status: st.key,
        statusLabel: st.label,
      };
    })
    .sort((a, b) => b.accuracy - a.accuracy);

  const overview = {
    totalExams,
    totalQuestions,
    totalCorrect,
    avgScore,
    overallAccuracy,
    rank: getOverallRank(avgScore, overallAccuracy),
    strongChapterCount: chapters.filter((c) => c.status === "strong").length,
    weakChapterCount: chapters.filter((c) => c.status === "weak").length,
  };

  const aiInsights = buildRuleBasedInsights({
    studentName: formatFullName(studentUser),
    isTeacherView: Boolean(teacherScopeId),
    overview,
    bloomLevels,
    chapters,
    timeline,
  });

  return {
    student: {
      id: studentUser.id,
      name: formatFullName(studentUser),
      email: studentUser.email,
      avatarUrl: studentUser.avatar_url || null,
    },
    availableSubjects,
    peerStudents,
    overview,
    bloomLevels,
    chapters,
    subjectMastery,
    timeline: timeline.slice(-10),
    recentMistakes: wrongQuestions.slice(-8).reverse(),
    aiInsights,
  };
};

module.exports = {
  getKnowledgeMapData,
};
