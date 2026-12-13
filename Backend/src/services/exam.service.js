const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { ensureExamVariantsSchema } = require("../helpers/examVariantSchema");
const {
  MAX_VARIANT_COUNT,
  VALID_VARIANT_MODES,
  shuffleArray,
  calculateMatrixVariantCapacity,
  computeVariantOverlapStats,
  generateExamVariantPlans,
} = require("../helpers/examVariantGenerator");

const LEVEL_TO_DB = {
  "Dễ": "easy",
  "Trung bình": "medium",
  "Khó": "hard",
  "Rất khó": "very_hard",
};

const DB_TO_LEVEL = {
  easy: "Dễ",
  medium: "Trung bình",
  hard: "Khó",
  very_hard: "Rất khó",
};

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

const createQuestionsInChunks = async (tx, items, buildData, chunkSize = 10) => {
  const results = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize);
    const createdBatch = await Promise.all(
      slice.map((item, offset) =>
        tx.questions.create({
          data: buildData(item, i + offset),
          select: { id: true },
        }),
      ),
    );
    results.push(...createdBatch);
  }
  return results;
};

const formatExam = (exam) => ({
  id: exam.id,
  nameExam: exam.name,
  subjectId: exam.category_id,
  nameSubject: exam.categories?.name || "",
  status: exam.is_public ? "Xuất bản" : "Bản nháp",
  isPublic: Boolean(exam.is_public),
  duration: exam.duration,
  time: `${exam.duration} phút`,
  questionCount: exam.questions_per_variant || exam._count?.questions || 0,
  poolQuestionCount: exam._count?.questions ?? 0,
  variantCount: exam.variant_count || 1,
  createdAt: exam.create_at ? exam.create_at.toISOString().slice(0, 10) : "",
});

const getExamsByTeacher = async (teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  if (!numericTeacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const exams = await prisma.exams.findMany({
    where: { teacher_id: numericTeacherId },
    orderBy: { id: "desc" },
    include: {
      categories: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  });

  const formatted = exams.map(formatExam);
  const totalQuestions = formatted.reduce((sum, e) => sum + e.questionCount, 0);

  const subjectCounts = {};
  for (const e of formatted) {
    if (!e.nameSubject) continue;
    subjectCounts[e.nameSubject] = (subjectCounts[e.nameSubject] || 0) + 1;
  }
  let mostPopularSubject = "-";
  let maxCount = 0;
  for (const [subj, count] of Object.entries(subjectCounts)) {
    if (count > maxCount) {
      maxCount = count;
      mostPopularSubject = subj;
    }
  }

  return {
    exams: formatted,
    stats: {
      totalExams: formatted.length,
      mostPopularSubject,
      totalQuestions,
    },
  };
};

const getExamBankMatrix = async (teacherId) => {
  const numericTeacherId = Number(teacherId);
  const [subjects, bankQuestions] = await Promise.all([
    prisma.categories.findMany({
      where: { teacher_id: numericTeacherId },
      orderBy: { id: "asc" },
      include: {
        chapters: {
          orderBy: { id: "asc" },
        },
      },
    }),
    prisma.questions.findMany({
      where: { teacher_id: numericTeacherId, exam_id: null },
      select: { id: true, chapter_id: true, level: true },
    }),
  ]);

  const countMap = {};
  for (const q of bankQuestions) {
    if (!q.chapter_id) continue;
    if (!countMap[q.chapter_id]) {
      countMap[q.chapter_id] = { easy: 0, medium: 0, hard: 0, veryHard: 0 };
    }
    if (q.level === "easy") countMap[q.chapter_id].easy += 1;
    else if (q.level === "medium") countMap[q.chapter_id].medium += 1;
    else if (q.level === "hard") countMap[q.chapter_id].hard += 1;
    else if (q.level === "very_hard") countMap[q.chapter_id].veryHard += 1;
  }

  return subjects.map((s) => ({
    id: s.id,
    key: String(s.id),
    name: s.name,
    chapters: s.chapters.map((c) => ({
      id: String(c.id),
      chapterId: c.id,
      name: c.name,
      bank: countMap[c.id] || { easy: 0, medium: 0, hard: 0, veryHard: 0 },
    })),
  }));
};

const validateOwnedSubject = async (subjectId, teacherId) => {
  const numericSubjectId = Number(subjectId);
  if (!Number.isInteger(numericSubjectId) || numericSubjectId <= 0) {
    throw new ApiError(400, "Vui lòng chọn môn học");
  }
  const subject = await prisma.categories.findUnique({
    where: { id: numericSubjectId },
  });
  if (!subject || subject.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Môn học không hợp lệ");
  }
  return subject;
};

const distributePointsEvenly = (count, totalScore = 10) => {
  if (count <= 0) return [];
  const totalCents = Math.round((Number(totalScore) || 10) * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, idx) =>
    Number(((baseCents + (idx === count - 1 ? remainder : 0)) / 100).toFixed(2)),
  );
};

const createManualOrFileExam = async (payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  const duration = Number(payload?.duration);
  const isPublic = Boolean(payload?.isPublic);
  const totalScore = Number(payload?.totalScore) > 0 ? Number(payload.totalScore) : 10;
  const items = Array.isArray(payload?.questions) ? payload.questions : [];

  if (!name) {
    throw new ApiError(400, "Vui lòng nhập tên đề thi");
  }
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new ApiError(400, "Thời gian làm bài phải lớn hơn 0 phút");
  }
  if (items.length === 0) {
    throw new ApiError(400, "Đề thi phải có ít nhất 1 câu hỏi");
  }

  const subject = await validateOwnedSubject(payload?.subjectId, numericTeacherId);
  const defaultPoints = distributePointsEvenly(items.length, totalScore);

  const validatedQuestions = items.map((item, idx) => {
    const num = idx + 1;
    const content = typeof item?.content === "string" ? item.content.trim() : "";
    const dbLevel = LEVEL_TO_DB[item?.level] || "easy";
    const answers = Array.isArray(item?.answers) ? item.answers : [];
    const parsedPoints = Number(item?.points);
    const points =
      Number.isFinite(parsedPoints) && parsedPoints >= 0 && item?.points !== undefined
        ? Number(parsedPoints.toFixed(2))
        : defaultPoints[idx];

    if (!content) {
      throw new ApiError(400, `Câu ${num}: Nội dung câu hỏi không được để trống`);
    }
    if (answers.length < 2 || answers.some((a) => !String(a?.text || "").trim())) {
      throw new ApiError(400, `Câu ${num}: Vui lòng nhập đầy đủ các đáp án`);
    }
    if (!answers.some((a) => Boolean(a?.isCorrect))) {
      throw new ApiError(400, `Câu ${num}: Vui lòng chọn ít nhất một đáp án đúng`);
    }

    return {
      content,
      dbLevel,
      points,
      answers: answers.map((a) => ({
        content: String(a.text).trim(),
        is_correct: Boolean(a.isCorrect),
      })),
    };
  });

  const createdExam = await prisma.$transaction(async (tx) => {
    const exam = await tx.exams.create({
      data: {
        name,
        teacher_id: numericTeacherId,
        category_id: subject.id,
        duration,
        is_public: isPublic,
        variant_count: 1,
        questions_per_variant: validatedQuestions.length,
      },
    });

    for (const q of validatedQuestions) {
      await tx.questions.create({
        data: {
          teacher_id: numericTeacherId,
          category_id: subject.id,
          exam_id: exam.id,
          level: q.dbLevel,
          content: q.content,
          points: q.points,
          answers: {
            create: q.answers,
          },
        },
      });
    }

    return tx.exams.findUnique({
      where: { id: exam.id },
      include: {
        categories: { select: { id: true, name: true } },
        _count: { select: { questions: true } },
      },
    });
  });

  return formatExam(createdExam);
};

const createExamFromBank = async (payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  const duration = Number(payload?.duration);
  const isPublic = Boolean(payload?.isPublic);
  const matrix = Array.isArray(payload?.matrix) ? payload.matrix : [];
  const rawVariantCount =
    payload?.variantCount === undefined ||
    payload?.variantCount === null ||
    payload?.variantCount === ""
      ? 1
      : Number(payload.variantCount);

  if (!name) {
    throw new ApiError(400, "Vui lòng nhập tên đề thi");
  }
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new ApiError(400, "Thời gian làm bài phải lớn hơn 0 phút");
  }
  if (
    !Number.isInteger(rawVariantCount) ||
    rawVariantCount < 1 ||
    rawVariantCount > MAX_VARIANT_COUNT
  ) {
    throw new ApiError(
      400,
      `Số lượng mã đề phải là số nguyên từ 1 đến ${MAX_VARIANT_COUNT}`,
    );
  }
  const variantCount = rawVariantCount;

  if (matrix.length === 0) {
    throw new ApiError(400, "Vui lòng chọn ít nhất 1 chương trong ma trận");
  }

  const subject = await validateOwnedSubject(payload?.subjectId, numericTeacherId);

  const bankQuestions = await prisma.questions.findMany({
    where: {
      teacher_id: numericTeacherId,
      category_id: subject.id,
      exam_id: null,
    },
    include: {
      answers: { orderBy: { id: "asc" } },
      chapters: { select: { id: true, name: true } },
    },
  });

  const levelKeys = [
    { reqKey: "easy", dbLevel: "easy", label: "Nhận biết (Dễ)" },
    { reqKey: "medium", dbLevel: "medium", label: "Thông hiểu (Trung bình)" },
    { reqKey: "hard", dbLevel: "hard", label: "Vận dụng (Khó)" },
    { reqKey: "veryHard", dbLevel: "very_hard", label: "Vận dụng cao (Rất khó)" },
  ];

  const slots = [];
  for (const row of matrix) {
    const chapterId = Number(row.chapterId);
    for (const lvl of levelKeys) {
      const requested = Number(row[lvl.reqKey]) || 0;
      if (requested <= 0) continue;

      const pool = bankQuestions.filter(
        (q) => q.chapter_id === chapterId && q.level === lvl.dbLevel,
      );
      if (pool.length < requested) {
        const chapName = row.chapterName || pool[0]?.chapters?.name || `Chương #${chapterId}`;
        throw new ApiError(
          400,
          `${chapName} - mức ${lvl.label} chỉ có ${pool.length} câu trong ngân hàng (bạn yêu cầu ${requested} câu)`,
        );
      }

      slots.push({ pool, requested });
    }
  }

  if (slots.length === 0) {
    throw new ApiError(400, "Vui lòng nhập số lượng câu hỏi lớn hơn 0");
  }

  const totalScore = Number(payload?.totalScore) > 0 ? Number(payload.totalScore) : 10;

  // Trường hợp 1 mã đề: tạo 1 đề thi chung duy nhất
  if (variantCount === 1) {
    const pickedQuestions = slots.flatMap((slot) =>
      shuffleArray(slot.pool).slice(0, slot.requested),
    );
    const distributedPoints = distributePointsEvenly(pickedQuestions.length, totalScore);

    const createdExam = await prisma.$transaction(
      async (tx) => {
        const exam = await tx.exams.create({
          data: {
            name,
            teacher_id: numericTeacherId,
            category_id: subject.id,
            duration,
            is_public: isPublic,
            variant_count: 1,
            questions_per_variant: pickedQuestions.length,
          },
        });

        await createQuestionsInChunks(tx, pickedQuestions, (q, idx) => ({
          teacher_id: numericTeacherId,
          category_id: subject.id,
          chapter_id: q.chapter_id,
          exam_id: exam.id,
          level: q.level,
          content: q.content,
          points: distributedPoints[idx],
          answers: {
            create: q.answers.map((a) => ({
              content: a.content,
              is_correct: Boolean(a.is_correct),
            })),
          },
        }));

        return tx.exams.findUnique({
          where: { id: exam.id },
          include: {
            categories: { select: { id: true, name: true } },
            _count: { select: { questions: true } },
          },
        });
      },
      { maxWait: 10000, timeout: 30000 },
    );

    return formatExam(createdExam);
  }

  const variantMode =
    typeof payload?.variantMode === "string" && VALID_VARIANT_MODES.has(payload.variantMode)
      ? payload.variantMode
      : "auto";
  const rawMaxOverlap =
    payload?.maxOverlapPercent === undefined ||
    payload?.maxOverlapPercent === null ||
    payload?.maxOverlapPercent === ""
      ? 50
      : Number(payload.maxOverlapPercent);
  const maxOverlapPercent = Number.isFinite(rawMaxOverlap)
    ? Math.max(0, Math.min(95, Math.round(rawMaxOverlap)))
    : 50;

  // Trường hợp nhiều mã đề (2..200): kiểm tra năng lực tổ hợp & sinh N mã đề theo chế độ chọn
  const capacity = calculateMatrixVariantCapacity(slots);
  if (variantMode === "shuffle_only") {
    if (variantCount > capacity.maxShuffleOnlyVariants) {
      throw new ApiError(
        400,
        `Với ${capacity.questionsPerVariant} câu/đề ở chế độ cùng bộ câu hỏi chỉ đảo thứ tự, chỉ tạo được tối đa ${capacity.maxShuffleOnlyVariants} mã đề khác thứ tự (bạn đang yêu cầu ${variantCount} mã đề).`,
      );
    }
  } else if (variantMode === "max_overlap" && maxOverlapPercent === 0) {
    if (variantCount > capacity.maxDisjointVariants) {
      throw new ApiError(
        400,
        `Để không trùng câu hỏi nào (0%), ngân hàng hiện tại chỉ tạo được tối đa ${capacity.maxDisjointVariants} mã đề (bạn đang yêu cầu ${variantCount} mã đề). Hãy chọn tỷ lệ trùng cao hơn (30%–50%), chuyển sang chế độ Tối ưu tự động, hoặc bổ sung thêm câu hỏi vào ngân hàng.`,
      );
    }
  } else if (variantCount > capacity.maxDistinctOrders) {
    throw new ApiError(
      400,
      `Ngân hàng câu hỏi hiện tại chỉ tạo được tối đa ${capacity.maxDistinctOrders} mã đề không trùng hoàn toàn (bạn đang yêu cầu ${variantCount} mã đề). Vui lòng bổ sung thêm câu hỏi vào ngân hàng hoặc giảm số mã đề.`,
    );
  }

  let variantResult;
  try {
    variantResult = generateExamVariantPlans(slots, variantCount, {
      mode: variantMode,
      maxOverlapPercent,
    });
  } catch (genErr) {
    if (genErr?.code === "OVERLAP_LIMIT_EXCEEDED") {
      throw new ApiError(
        400,
        `Với giới hạn trùng tối đa ${genErr.maxOverlapPercent ?? maxOverlapPercent}%, ngân hàng hiện tại chỉ sinh được tối đa khoảng ${genErr.maxAllowed ?? 0} mã đề (bạn đang yêu cầu ${variantCount} mã). Hãy nới mức % trùng lặp, chuyển sang chế độ "Tối ưu tự động", hoặc bổ sung thêm câu hỏi vào kho.`,
      );
    }
    if (genErr?.code === "SHUFFLE_CAPACITY_EXCEEDED") {
      throw new ApiError(
        400,
        `Số lượng câu hỏi trong ma trận chỉ đủ tạo tối đa ${genErr.maxAllowed ?? 1} thứ tự khác nhau.`,
      );
    }
    throw new ApiError(
      400,
      `Không đủ tổ hợp câu hỏi khác nhau trong ngân hàng để tạo ${variantCount} mã đề. Vui lòng giảm số mã đề hoặc bổ sung thêm câu hỏi.`,
    );
  }

  const { variants: variantPlans, distinctSetCount, overlapStats } = variantResult;
  const questionsPerVariant = capacity.questionsPerVariant;
  const perQuestionPoint = Number((totalScore / questionsPerVariant).toFixed(2));

  // Gom tập câu hỏi duy nhất được dùng trong tất cả các mã đề để tránh nhân bản dư thừa trong DB
  const uniqueBankQuestions = new Map();
  for (const plan of variantPlans) {
    for (const q of plan.questions) {
      if (!uniqueBankQuestions.has(q.id)) {
        uniqueBankQuestions.set(q.id, q);
      }
    }
  }

  const createdExam = await prisma.$transaction(
    async (tx) => {
      const exam = await tx.exams.create({
        data: {
          name,
          teacher_id: numericTeacherId,
          category_id: subject.id,
          duration,
          is_public: isPublic,
          variant_count: variantCount,
          questions_per_variant: questionsPerVariant,
        },
      });

      const uniqueList = Array.from(uniqueBankQuestions.values());
      const createdQuestions = await createQuestionsInChunks(tx, uniqueList, (q) => ({
        teacher_id: numericTeacherId,
        category_id: subject.id,
        chapter_id: q.chapter_id,
        exam_id: exam.id,
        level: q.level,
        content: q.content,
        points: perQuestionPoint,
        answers: {
          create: q.answers.map((a) => ({
            content: a.content,
            is_correct: Boolean(a.is_correct),
          })),
        },
      }));

      const bankIdToExamQuestionId = new Map();
      for (let i = 0; i < uniqueList.length; i++) {
        bankIdToExamQuestionId.set(uniqueList[i].id, createdQuestions[i].id);
      }

      const variantRows = variantPlans.map((plan) => ({
        exam_id: exam.id,
        variant_code: plan.variantCode,
        question_ids: plan.questions
          .map((q) => bankIdToExamQuestionId.get(q.id))
          .filter((id) => Number.isInteger(id) && id > 0),
      }));

      const insertedVariants = await tx.exam_variants.createMany({
        data: variantRows,
      });

      if (insertedVariants.count !== variantPlans.length) {
        throw new ApiError(
          500,
          `Không thể lưu đủ ${variantPlans.length} mã đề vào cơ sở dữ liệu. Vui lòng thử lại.`,
        );
      }

      return tx.exams.findUnique({
        where: { id: exam.id },
        include: {
          categories: { select: { id: true, name: true } },
          _count: { select: { questions: true } },
        },
      });
    },
    { maxWait: 10000, timeout: 45000 },
  );

  return {
    ...formatExam(createdExam),
    variantCodes: variantPlans.map((v) => v.variantCode),
    distinctSetCount,
    overlapStats,
  };
};

const findOwnedExam = async (examId, teacherId) => {
  const numericId = Number(examId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã đề thi không hợp lệ");
  }
  const exam = await prisma.exams.findUnique({
    where: { id: numericId },
  });
  if (!exam) {
    throw new ApiError(404, "Không tìm thấy đề thi");
  }
  if (exam.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền thao tác đề thi này");
  }
  return exam;
};

const deleteExam = async (examId, teacherId) => {
  const existing = await findOwnedExam(examId, teacherId);
  await prisma.exams.delete({ where: { id: existing.id } });
  return { message: "Đã xóa đề thi thành công" };
};

const bulkDeleteExams = async (examIds, teacherId) => {
  const ids = Array.isArray(examIds)
    ? examIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
    : [];
  if (ids.length === 0) {
    throw new ApiError(400, "Vui lòng chọn ít nhất một đề thi để xóa");
  }
  const result = await prisma.exams.deleteMany({
    where: {
      id: { in: ids },
      teacher_id: Number(teacherId),
    },
  });
  return { deletedCount: result.count };
};

const duplicateExam = async (examId, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedExam(examId, numericTeacherId);
  const [sourceQuestions, sourceVariants] = await Promise.all([
    prisma.questions.findMany({
      where: { exam_id: existing.id },
      include: { answers: { orderBy: { id: "asc" } } },
      orderBy: { id: "asc" },
    }),
    prisma.exam_variants.findMany({
      where: { exam_id: existing.id },
      orderBy: { id: "asc" },
    }),
  ]);

  const copied = await prisma.$transaction(
    async (tx) => {
      const exam = await tx.exams.create({
        data: {
          name: `${existing.name} (Bản sao)`,
          teacher_id: numericTeacherId,
          category_id: existing.category_id,
          duration: existing.duration,
          is_public: false,
          variant_count: existing.variant_count || 1,
          questions_per_variant: existing.questions_per_variant || sourceQuestions.length,
        },
      });

      const oldToNewQuestionId = new Map();
      for (const q of sourceQuestions) {
        const createdQ = await tx.questions.create({
          data: {
            teacher_id: numericTeacherId,
            category_id: q.category_id,
            chapter_id: q.chapter_id,
            exam_id: exam.id,
            level: q.level,
            content: q.content,
            points: q.points,
            answers: {
              create: q.answers.map((a) => ({
                content: a.content,
                is_correct: Boolean(a.is_correct),
              })),
            },
          },
          select: { id: true },
        });
        oldToNewQuestionId.set(q.id, createdQ.id);
      }

      if (sourceVariants.length > 0) {
        await tx.exam_variants.createMany({
          data: sourceVariants.map((v) => ({
            exam_id: exam.id,
            variant_code: v.variant_code,
            question_ids: (Array.isArray(v.question_ids) ? v.question_ids : [])
              .map((oldId) => oldToNewQuestionId.get(Number(oldId)))
              .filter(Boolean),
          })),
        });
      }

      return tx.exams.findUnique({
        where: { id: exam.id },
        include: {
          categories: { select: { id: true, name: true } },
          _count: { select: { questions: true } },
        },
      });
    },
    { maxWait: 10000, timeout: 30000 },
  );

  return formatExam(copied);
};

const formatExamDetail = (exam) => {
  const questions = (exam.questions || []).map((q, idx) => {
    const answers = (q.answers || []).map((a, aIdx) => ({
      id: String.fromCharCode(65 + aIdx),
      answerId: a.id,
      content: a.content,
      isCorrect: Boolean(a.is_correct),
    }));
    const correctIdx = answers.findIndex((a) => a.isCorrect);
    return {
      id: q.id,
      questionNumber: idx + 1,
      score: Number(q.points ?? 0),
      difficulty: DB_TO_LEVEL[q.level] || "Dễ",
      chapterId: q.chapter_id || null,
      chapter: q.chapters?.name || "",
      content: q.content,
      options: answers,
      correctAnswer: correctIdx >= 0 ? answers[correctIdx].id : "A",
    };
  });

  const usedSessions = (exam.exam_sessions || []).map((s) => ({
    id: s.id,
    title: s.name,
    className:
      (s.session_classes || [])
        .map((sc) => sc.classes?.name)
        .filter(Boolean)
        .join(", ") || "Chưa gán lớp",
    date: s.start_time ? s.start_time.toISOString().slice(0, 10) : "",
  }));

  const variants = (exam.exam_variants || []).map((v) => ({
    id: v.id,
    code: v.variant_code,
    questionIds: parseVariantQuestionIds(v.question_ids),
  }));
  const overlapStats = variants.length > 1 ? computeVariantOverlapStats(variants) : null;

  return {
    id: exam.id,
    code: `EX-${String(exam.id).padStart(4, "0")}`,
    nameExam: exam.name,
    subjectId: exam.category_id,
    nameSubject: exam.categories?.name || "",
    status: exam.is_public ? "Xuất bản" : "Bản nháp",
    isPublic: Boolean(exam.is_public),
    duration: exam.duration,
    time: `${exam.duration} phút`,
    variantCount: variants.length > 1 ? variants.length : exam.variant_count || 1,
    questionsPerVariant: exam.questions_per_variant || questions.length,
    variants,
    overlapStats,
    createdAt: exam.create_at ? exam.create_at.toISOString().slice(0, 10) : "",
    usedSessions,
    questions,
  };
};

const getExamDetail = async (examId, teacherId) => {
  await ensureExamVariantsSchema();
  const owned = await findOwnedExam(examId, teacherId);

  const exam = await prisma.exams.findUnique({
    where: { id: owned.id },
    include: {
      categories: { select: { id: true, name: true } },
      exam_variants: {
        orderBy: { id: "asc" },
      },
      questions: {
        orderBy: { id: "asc" },
        include: {
          chapters: { select: { id: true, name: true } },
          answers: { orderBy: { id: "asc" } },
        },
      },
      exam_sessions: {
        orderBy: { id: "desc" },
        include: {
          session_classes: {
            include: { classes: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });

  return formatExamDetail(exam);
};

const updateExam = async (examId, payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedExam(examId, numericTeacherId);

  const updateData = {};

  if (payload?.name !== undefined) {
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    if (!name) {
      throw new ApiError(400, "Tên đề thi không được để trống");
    }
    updateData.name = name;
  }

  if (payload?.duration !== undefined) {
    const duration = Number(payload.duration);
    if (!Number.isInteger(duration) || duration <= 0) {
      throw new ApiError(400, "Thời gian làm bài phải lớn hơn 0 phút");
    }
    updateData.duration = duration;
  }

  if (payload?.isPublic !== undefined) {
    updateData.is_public = Boolean(payload.isPublic);
  }

  let targetSubjectId = existing.category_id;
  if (payload?.subjectId !== undefined) {
    const subject = await validateOwnedSubject(payload.subjectId, numericTeacherId);
    updateData.category_id = subject.id;
    targetSubjectId = subject.id;
  }

  const incomingQuestions = Array.isArray(payload?.questions)
    ? payload.questions
    : null;

  let validatedQuestions = null;
  if (incomingQuestions !== null) {
    if (incomingQuestions.length === 0) {
      throw new ApiError(400, "Đề thi phải có ít nhất 1 câu hỏi");
    }

    validatedQuestions = incomingQuestions.map((item, idx) => {
      const num = idx + 1;
      const content = typeof item?.content === "string" ? item.content.trim() : "";
      const dbLevel = LEVEL_TO_DB[item?.level] || "easy";
      const answers = Array.isArray(item?.answers) ? item.answers : [];
      const parsedPoints = Number(item?.points);
      const points =
        Number.isFinite(parsedPoints) && parsedPoints >= 0
          ? Number(parsedPoints.toFixed(2))
          : 0;

      if (!content) {
        throw new ApiError(400, `Câu ${num}: Nội dung câu hỏi không được để trống`);
      }
      if (answers.length < 2 || answers.some((a) => !String(a?.text || "").trim())) {
        throw new ApiError(400, `Câu ${num}: Vui lòng nhập đầy đủ các đáp án`);
      }
      if (!answers.some((a) => Boolean(a?.isCorrect))) {
        throw new ApiError(400, `Câu ${num}: Vui lòng chọn ít nhất một đáp án đúng`);
      }

      const rawId = Number(item?.id);
      const chapterId = Number(item?.chapterId);

      return {
        id: Number.isInteger(rawId) && rawId > 0 ? rawId : null,
        chapterId: Number.isInteger(chapterId) && chapterId > 0 ? chapterId : null,
        content,
        dbLevel,
        points,
        answers: answers.map((a) => ({
          id: Number.isInteger(Number(a?.answerId)) && Number(a.answerId) > 0 ? Number(a.answerId) : null,
          content: String(a.text).trim(),
          is_correct: Boolean(a.isCorrect),
        })),
      };
    });
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(updateData).length > 0) {
      await tx.exams.update({
        where: { id: existing.id },
        data: updateData,
      });
    }

    if (validatedQuestions !== null) {
      const existingQuestions = await tx.questions.findMany({
        where: { exam_id: existing.id },
        include: { answers: true },
      });
      const existingQuestionMap = new Map(existingQuestions.map((q) => [q.id, q]));
      const keptQuestionIds = new Set(
        validatedQuestions
          .map((q) => q.id)
          .filter((id) => id !== null && existingQuestionMap.has(id)),
      );

      const removedQuestionIds = existingQuestions
        .filter((q) => !keptQuestionIds.has(q.id))
        .map((q) => q.id);

      if (removedQuestionIds.length > 0) {
        await tx.questions.deleteMany({
          where: { id: { in: removedQuestionIds }, exam_id: existing.id },
        });
        const existingVariants = await tx.exam_variants.findMany({
          where: { exam_id: existing.id },
        });
        if (existingVariants.length > 0) {
          const removedSet = new Set(removedQuestionIds);
          for (const v of existingVariants) {
            const nextIds = (Array.isArray(v.question_ids) ? v.question_ids : [])
              .map(Number)
              .filter((id) => !removedSet.has(id));
            await tx.exam_variants.update({
              where: { id: v.id },
              data: { question_ids: nextIds },
            });
          }
        }
      }

      for (const q of validatedQuestions) {
        if (q.id !== null && existingQuestionMap.has(q.id)) {
          const prevQ = existingQuestionMap.get(q.id);
          await tx.questions.update({
            where: { id: q.id },
            data: {
              category_id: targetSubjectId,
              level: q.dbLevel,
              content: q.content,
              points: q.points,
            },
          });

          const prevAnswerIds = new Set(prevQ.answers.map((a) => a.id));
          const keptAnswerIds = new Set(
            q.answers.map((a) => a.id).filter((id) => id !== null && prevAnswerIds.has(id)),
          );
          const removedAnswerIds = prevQ.answers
            .filter((a) => !keptAnswerIds.has(a.id))
            .map((a) => a.id);

          if (removedAnswerIds.length > 0) {
            await tx.answers.deleteMany({
              where: { id: { in: removedAnswerIds }, question_id: q.id },
            });
          }

          for (const ans of q.answers) {
            if (ans.id !== null && prevAnswerIds.has(ans.id)) {
              await tx.answers.update({
                where: { id: ans.id },
                data: {
                  content: ans.content,
                  is_correct: ans.is_correct,
                },
              });
            } else {
              await tx.answers.create({
                data: {
                  question_id: q.id,
                  content: ans.content,
                  is_correct: ans.is_correct,
                },
              });
            }
          }
        } else {
          await tx.questions.create({
            data: {
              teacher_id: numericTeacherId,
              category_id: targetSubjectId,
              chapter_id: q.chapterId,
              exam_id: existing.id,
              level: q.dbLevel,
              content: q.content,
              points: q.points,
              answers: {
                create: q.answers.map((a) => ({
                  content: a.content,
                  is_correct: a.is_correct,
                })),
              },
            },
          });
        }
      }
    }
  });

  return getExamDetail(existing.id, numericTeacherId);
};

const generateVariantsForExam = async (examId, payload, teacherId) => {
  await ensureExamVariantsSchema();
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedExam(examId, numericTeacherId);

  const variantCount = Number(payload?.variantCount);
  if (
    !Number.isInteger(variantCount) ||
    variantCount < 2 ||
    variantCount > MAX_VARIANT_COUNT
  ) {
    throw new ApiError(
      400,
      `Số lượng mã đề phải là số nguyên từ 2 đến ${MAX_VARIANT_COUNT}`,
    );
  }

  const [examQuestions, activeParticipantCount] = await Promise.all([
    prisma.questions.findMany({
      where: { exam_id: existing.id },
      orderBy: { id: "asc" },
      select: { id: true },
    }),
    prisma.exam_participants.count({
      where: {
        exam_sessions: { exam_id: existing.id },
      },
    }),
  ]);

  if (examQuestions.length < 2) {
    throw new ApiError(
      400,
      "Đề thi cần có ít nhất 2 câu hỏi để trộn thành nhiều mã đề khác thứ tự.",
    );
  }

  if (activeParticipantCount > 0) {
    throw new ApiError(
      400,
      "Đề thi này đã có học sinh tham gia làm bài nên không thể sinh lại mã đề. Hãy nhân bản đề thi nếu muốn tạo bộ mã đề mới.",
    );
  }

  const requestedQuestionsPerVariant =
    existing.questions_per_variant &&
    existing.questions_per_variant > 0 &&
    existing.questions_per_variant <= examQuestions.length
      ? existing.questions_per_variant
      : examQuestions.length;

  const slots = [{ pool: examQuestions, requested: requestedQuestionsPerVariant }];
  const mode =
    requestedQuestionsPerVariant < examQuestions.length ? "auto" : "shuffle_only";

  let variantResult;
  try {
    variantResult = generateExamVariantPlans(slots, variantCount, { mode });
  } catch (genErr) {
    if (genErr?.code === "SHUFFLE_CAPACITY_EXCEEDED") {
      throw new ApiError(
        400,
        `Với ${requestedQuestionsPerVariant} câu hỏi hiện có, chỉ tạo được tối đa ${genErr.maxAllowed ?? 1} mã đề có thứ tự khác nhau.`,
      );
    }
    throw new ApiError(
      400,
      `Không đủ câu hỏi để tạo ${variantCount} mã đề không trùng hoàn toàn.`,
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.exam_variants.deleteMany({ where: { exam_id: existing.id } });
      await tx.exam_variants.createMany({
        data: variantResult.variants.map((plan) => ({
          exam_id: existing.id,
          variant_code: plan.variantCode,
          question_ids: plan.questions.map((q) => q.id),
        })),
      });
      await tx.exams.update({
        where: { id: existing.id },
        data: {
          variant_count: variantCount,
          questions_per_variant: requestedQuestionsPerVariant,
        },
      });
    },
    { maxWait: 10000, timeout: 30000 },
  );

  return getExamDetail(existing.id, numericTeacherId);
};

module.exports = {
  getExamsByTeacher,
  getExamBankMatrix,
  getExamDetail,
  createManualOrFileExam,
  createExamFromBank,
  updateExam,
  generateVariantsForExam,
  deleteExam,
  bulkDeleteExams,
  duplicateExam,
};
