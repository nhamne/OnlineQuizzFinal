const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");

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

const formatQuestion = (q) => ({
  id: q.id,
  subjectId: q.category_id,
  subject: q.categories?.name || "",
  chapterId: q.chapter_id,
  chapter: q.chapters?.name || "",
  level: DB_TO_LEVEL[q.level] || "Dễ",
  type: "Câu hỏi trắc nghiệm",
  content: q.content,
  isShared: Boolean(q.is_shared || q.categories?.is_shared),
  isOwnSharedFlag: Boolean(q.is_shared),
  sourceQuestionId: q.source_question_id ?? null,
  answers: (q.answers || []).map((a) => ({
    id: a.id,
    text: a.content,
    isCorrect: Boolean(a.is_correct),
  })),
  createdAt: q.create_at ? q.create_at.toISOString().slice(0, 10) : "",
});

const formatAuthorName = (user) =>
  [user?.last_name, user?.first_name].filter(Boolean).join(" ").trim() ||
  user?.email ||
  "Giảng viên";

const getQuestionBankData = async (teacherId) => {
  const numericTeacherId = Number(teacherId);
  if (!numericTeacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const [subjects, questions, sharedCategoriesRaw, sharedQuestionsRaw] = await Promise.all([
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
      orderBy: { id: "desc" },
      include: {
        categories: { select: { id: true, name: true, is_shared: true } },
        chapters: { select: { id: true, name: true } },
        answers: { orderBy: { id: "asc" } },
      },
    }),
    prisma.categories.findMany({
      where: { is_shared: true },
      orderBy: { id: "asc" },
      include: {
        chapters: { orderBy: { id: "asc" } },
        users: { select: { id: true, first_name: true, last_name: true, email: true } },
      },
    }),
    prisma.questions.findMany({
      where: {
        exam_id: null,
        OR: [{ is_shared: true }, { categories: { is_shared: true } }],
      },
      orderBy: { id: "desc" },
      include: {
        categories: { select: { id: true, name: true, is_shared: true } },
        chapters: { select: { id: true, name: true } },
        users: { select: { id: true, first_name: true, last_name: true, email: true } },
        answers: { orderBy: { id: "asc" } },
      },
    }),
  ]);

  const savedSourceIds = new Set(
    questions
      .map((q) => q.source_question_id)
      .filter((id) => Number.isInteger(id) && id > 0),
  );

  const sharedQuestions = sharedQuestionsRaw.map((q) => {
    const isOwn = q.teacher_id === numericTeacherId;
    return {
      ...formatQuestion(q),
      isShared: true,
      isOwn,
      authorId: q.teacher_id,
      authorName: isOwn ? "Bạn" : formatAuthorName(q.users),
      isAlreadySaved: !isOwn && savedSourceIds.has(q.id),
    };
  });

  const sharedSubjectMap = new Map();

  // Seed toàn bộ kho/môn được bật is_shared (kể cả khi chưa có câu hỏi hoặc chương chưa có câu hỏi)
  for (const cat of sharedCategoriesRaw) {
    const isOwn = cat.teacher_id === numericTeacherId;
    const chaptersMap = new Map();
    for (const ch of cat.chapters || []) {
      chaptersMap.set(ch.id, {
        id: ch.id,
        name: ch.name,
        subjectId: cat.id,
        questionCount: 0,
      });
    }
    sharedSubjectMap.set(cat.id, {
      id: cat.id,
      name: cat.name,
      isOwn,
      authorName: isOwn ? "Bạn" : formatAuthorName(cat.users),
      questionCount: 0,
      chaptersMap,
    });
  }

  for (const q of sharedQuestions) {
    if (!q.subjectId) continue;
    let entry = sharedSubjectMap.get(q.subjectId);
    if (!entry) {
      entry = {
        id: q.subjectId,
        name: q.subject,
        isOwn: q.isOwn,
        authorName: q.authorName,
        questionCount: 0,
        chaptersMap: new Map(),
      };
      sharedSubjectMap.set(q.subjectId, entry);
    }
    entry.questionCount += 1;
    if (q.chapterId) {
      let chapEntry = entry.chaptersMap.get(q.chapterId);
      if (!chapEntry) {
        chapEntry = {
          id: q.chapterId,
          name: q.chapter,
          subjectId: q.subjectId,
          questionCount: 0,
        };
        entry.chaptersMap.set(q.chapterId, chapEntry);
      }
      chapEntry.questionCount += 1;
    }
  }

  const sharedSubjects = Array.from(sharedSubjectMap.values()).map((s) => ({
    id: s.id,
    name: s.name,
    isOwn: Boolean(s.isOwn),
    authorName: s.authorName,
    questionCount: s.questionCount,
    chapters: Array.from(s.chaptersMap.values()),
  }));

  return {
    subjects: subjects.map((s) => ({
      id: s.id,
      name: s.name,
      isShared: Boolean(s.is_shared),
      chapters: s.chapters.map((c) => ({
        id: c.id,
        name: c.name,
        subjectId: c.category_id,
      })),
    })),
    questions: questions.map(formatQuestion),
    sharedSubjects,
    sharedQuestions,
  };
};

const createSubject = async (name, teacherId, isShared = false) => {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!trimmedName) {
    throw new ApiError(400, "Vui lòng nhập tên kho / môn học mới");
  }

  const numericTeacherId = Number(teacherId);
  const existing = await prisma.categories.findFirst({
    where: {
      teacher_id: numericTeacherId,
      name: { equals: trimmedName, mode: "insensitive" },
    },
  });
  if (existing) {
    throw new ApiError(400, `Kho "${trimmedName}" đã tồn tại`);
  }

  const created = await prisma.categories.create({
    data: {
      name: trimmedName,
      teacher_id: numericTeacherId,
      is_shared: Boolean(isShared),
    },
  });

  return {
    id: created.id,
    name: created.name,
    isShared: Boolean(created.is_shared),
    chapters: [],
  };
};

const findOwnedSubject = async (subjectId, teacherId) => {
  const numericId = Number(subjectId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã môn học không hợp lệ");
  }
  const subject = await prisma.categories.findUnique({ where: { id: numericId } });
  if (!subject) {
    throw new ApiError(404, "Không tìm thấy môn học");
  }
  if (subject.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền thao tác môn học này");
  }
  return subject;
};

const updateSubject = async (subjectId, name, teacherId) => {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!trimmedName) {
    throw new ApiError(400, "Tên môn học không được để trống");
  }
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedSubject(subjectId, numericTeacherId);

  const duplicate = await prisma.categories.findFirst({
    where: {
      teacher_id: numericTeacherId,
      name: { equals: trimmedName, mode: "insensitive" },
      NOT: { id: existing.id },
    },
  });
  if (duplicate) {
    throw new ApiError(400, `Môn học "${trimmedName}" đã tồn tại`);
  }

  const updated = await prisma.categories.update({
    where: { id: existing.id },
    data: { name: trimmedName },
  });

  return { id: updated.id, name: updated.name };
};

const deleteSubject = async (subjectId, teacherId) => {
  const existing = await findOwnedSubject(subjectId, teacherId);
  await prisma.categories.delete({ where: { id: existing.id } });
  return { message: "Đã xóa môn học thành công" };
};

const createChapter = async (subjectId, name, teacherId) => {
  const numericSubjectId = Number(subjectId);
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!Number.isInteger(numericSubjectId) || numericSubjectId <= 0) {
    throw new ApiError(400, "Vui lòng chọn môn học");
  }
  if (!trimmedName) {
    throw new ApiError(400, "Vui lòng nhập tên chương");
  }

  const numericTeacherId = Number(teacherId);
  const subject = await prisma.categories.findUnique({
    where: { id: numericSubjectId },
  });
  if (!subject) {
    throw new ApiError(404, "Không tìm thấy môn học");
  }
  if (subject.teacher_id !== numericTeacherId) {
    throw new ApiError(403, "Bạn không có quyền thêm chương vào môn học này");
  }

  const existing = await prisma.chapters.findFirst({
    where: {
      category_id: numericSubjectId,
      name: { equals: trimmedName, mode: "insensitive" },
    },
  });
  if (existing) {
    throw new ApiError(400, `Chương "${trimmedName}" đã tồn tại trong môn ${subject.name}`);
  }

  const created = await prisma.chapters.create({
    data: {
      name: trimmedName,
      category_id: numericSubjectId,
    },
  });

  return {
    id: created.id,
    name: created.name,
    subjectId: created.category_id,
    subjectName: subject.name,
  };
};

const findOwnedChapter = async (chapterId, teacherId) => {
  const numericId = Number(chapterId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã chương không hợp lệ");
  }
  const chapter = await prisma.chapters.findUnique({
    where: { id: numericId },
    include: { categories: { select: { id: true, teacher_id: true, name: true } } },
  });
  if (!chapter) {
    throw new ApiError(404, "Không tìm thấy chương");
  }
  if (!chapter.categories || chapter.categories.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền thao tác chương này");
  }
  return chapter;
};

const updateChapter = async (chapterId, name, teacherId) => {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!trimmedName) {
    throw new ApiError(400, "Tên chương không được để trống");
  }
  const existing = await findOwnedChapter(chapterId, teacherId);

  const duplicate = await prisma.chapters.findFirst({
    where: {
      category_id: existing.category_id,
      name: { equals: trimmedName, mode: "insensitive" },
      NOT: { id: existing.id },
    },
  });
  if (duplicate) {
    throw new ApiError(400, `Chương "${trimmedName}" đã tồn tại trong môn ${existing.categories.name}`);
  }

  const updated = await prisma.chapters.update({
    where: { id: existing.id },
    data: { name: trimmedName },
  });

  return {
    id: updated.id,
    name: updated.name,
    subjectId: updated.category_id,
    subjectName: existing.categories.name,
  };
};

const deleteChapter = async (chapterId, teacherId) => {
  const existing = await findOwnedChapter(chapterId, teacherId);
  await prisma.chapters.delete({ where: { id: existing.id } });
  return { message: "Đã xóa chương thành công" };
};

const validateQuestionPayload = async (payload, teacherId) => {
  const numericTeacherId = Number(teacherId);
  const subjectId = Number(payload?.subjectId);
  const chapterId = Number(payload?.chapterId);
  const content = typeof payload?.content === "string" ? payload.content.trim() : "";
  const dbLevel = LEVEL_TO_DB[payload?.level];
  const answers = Array.isArray(payload?.answers) ? payload.answers : [];

  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    throw new ApiError(400, "Vui lòng chọn môn học");
  }
  if (!Number.isInteger(chapterId) || chapterId <= 0) {
    throw new ApiError(400, "Vui lòng chọn chương cho câu hỏi");
  }
  if (!dbLevel) {
    throw new ApiError(400, "Mức độ câu hỏi không hợp lệ");
  }
  if (!content) {
    throw new ApiError(400, "Vui lòng nhập nội dung câu hỏi");
  }
  if (answers.length < 2 || answers.some((a) => !String(a?.text || "").trim())) {
    throw new ApiError(400, "Vui lòng nhập đầy đủ nội dung các đáp án");
  }
  if (!answers.some((a) => Boolean(a?.isCorrect))) {
    throw new ApiError(400, "Vui lòng chọn ít nhất một đáp án đúng");
  }

  const [subject, chapter] = await Promise.all([
    prisma.categories.findUnique({ where: { id: subjectId } }),
    prisma.chapters.findUnique({ where: { id: chapterId } }),
  ]);

  if (!subject || subject.teacher_id !== numericTeacherId) {
    throw new ApiError(403, "Môn học không hợp lệ");
  }
  if (!chapter || chapter.category_id !== subjectId) {
    throw new ApiError(400, "Chương không thuộc môn học đã chọn");
  }

  return {
    subjectId,
    chapterId,
    dbLevel,
    content,
    answers: answers.map((a) => ({
      content: String(a.text).trim(),
      is_correct: Boolean(a.isCorrect),
    })),
  };
};

const createQuestion = async (payload, teacherId) => {
  const numericTeacherId = Number(teacherId);
  const valid = await validateQuestionPayload(payload, numericTeacherId);

  const created = await prisma.questions.create({
    data: {
      category_id: valid.subjectId,
      chapter_id: valid.chapterId,
      teacher_id: numericTeacherId,
      level: valid.dbLevel,
      content: valid.content,
      answers: {
        create: valid.answers,
      },
    },
    include: {
      categories: { select: { id: true, name: true } },
      chapters: { select: { id: true, name: true } },
      answers: { orderBy: { id: "asc" } },
    },
  });

  return formatQuestion(created);
};

const createBulkQuestions = async (payload, teacherId) => {
  const numericTeacherId = Number(teacherId);
  const subjectId = Number(payload?.subjectId);
  const chapterId = Number(payload?.chapterId);
  const items = Array.isArray(payload?.questions) ? payload.questions : [];

  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    throw new ApiError(400, "Vui lòng chọn môn học");
  }
  if (!Number.isInteger(chapterId) || chapterId <= 0) {
    throw new ApiError(400, "Vui lòng chọn chương cho câu hỏi");
  }
  if (items.length === 0) {
    throw new ApiError(400, "Danh sách câu hỏi không được để trống");
  }

  const [subject, chapter] = await Promise.all([
    prisma.categories.findUnique({ where: { id: subjectId } }),
    prisma.chapters.findUnique({ where: { id: chapterId } }),
  ]);

  if (!subject || subject.teacher_id !== numericTeacherId) {
    throw new ApiError(403, "Môn học không hợp lệ");
  }
  if (!chapter || chapter.category_id !== subjectId) {
    throw new ApiError(400, "Chương không thuộc môn học đã chọn");
  }

  const validatedItems = items.map((item, idx) => {
    const num = idx + 1;
    const dbLevel = LEVEL_TO_DB[item?.level];
    const content = typeof item?.content === "string" ? item.content.trim() : "";
    const answers = Array.isArray(item?.answers) ? item.answers : [];

    if (!dbLevel) {
      throw new ApiError(400, `Câu ${num}: Mức độ câu hỏi không hợp lệ`);
    }
    if (!content) {
      throw new ApiError(400, `Câu ${num}: Vui lòng nhập nội dung câu hỏi`);
    }
    if (answers.length < 2 || answers.some((a) => !String(a?.text || "").trim())) {
      throw new ApiError(400, `Câu ${num}: Vui lòng nhập đầy đủ nội dung các đáp án`);
    }
    if (!answers.some((a) => Boolean(a?.isCorrect))) {
      throw new ApiError(400, `Câu ${num}: Vui lòng chọn ít nhất một đáp án đúng`);
    }

    return {
      dbLevel,
      content,
      answers: answers.map((a) => ({
        content: String(a.text).trim(),
        is_correct: Boolean(a.isCorrect),
      })),
    };
  });

  const createdList = await prisma.$transaction(
    validatedItems.map((item) =>
      prisma.questions.create({
        data: {
          category_id: subjectId,
          chapter_id: chapterId,
          teacher_id: numericTeacherId,
          level: item.dbLevel,
          content: item.content,
          answers: {
            create: item.answers,
          },
        },
        include: {
          categories: { select: { id: true, name: true } },
          chapters: { select: { id: true, name: true } },
          answers: { orderBy: { id: "asc" } },
        },
      }),
    ),
  );

  return createdList.map(formatQuestion);
};

const findOwnedQuestion = async (questionId, teacherId) => {
  const numericId = Number(questionId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã câu hỏi không hợp lệ");
  }

  const existing = await prisma.questions.findUnique({ where: { id: numericId } });
  if (!existing) {
    throw new ApiError(404, "Không tìm thấy câu hỏi");
  }
  if (existing.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền thao tác câu hỏi này");
  }
  return existing;
};

const updateQuestion = async (questionId, payload, teacherId) => {
  const numericTeacherId = Number(teacherId);
  const existing = await findOwnedQuestion(questionId, numericTeacherId);
  const valid = await validateQuestionPayload(payload, numericTeacherId);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.answers.deleteMany({ where: { question_id: existing.id } });
    return tx.questions.update({
      where: { id: existing.id },
      data: {
        category_id: valid.subjectId,
        chapter_id: valid.chapterId,
        level: valid.dbLevel,
        content: valid.content,
        answers: {
          create: valid.answers,
        },
      },
      include: {
        categories: { select: { id: true, name: true } },
        chapters: { select: { id: true, name: true } },
        answers: { orderBy: { id: "asc" } },
      },
    });
  });

  return formatQuestion(updated);
};

const deleteQuestion = async (questionId, teacherId) => {
  const existing = await findOwnedQuestion(questionId, teacherId);
  await prisma.questions.delete({ where: { id: existing.id } });
  return { message: "Đã xóa câu hỏi thành công" };
};

const toggleShareSubject = async (subjectId, isShared, teacherId) => {
  const subject = await findOwnedSubject(subjectId, teacherId);
  const nextShared = Boolean(isShared);

  await prisma.$transaction([
    prisma.categories.update({
      where: { id: subject.id },
      data: { is_shared: nextShared },
    }),
    prisma.questions.updateMany({
      where: {
        category_id: subject.id,
        teacher_id: Number(teacherId),
        exam_id: null,
      },
      data: { is_shared: nextShared },
    }),
  ]);

  return {
    id: subject.id,
    isShared: nextShared,
    message: nextShared
      ? `Đã chia sẻ môn "${subject.name}" lên Kho chia sẻ!`
      : `Đã ngừng chia sẻ môn "${subject.name}".`,
  };
};

const toggleShareQuestion = async (questionId, isShared, teacherId) => {
  const existing = await findOwnedQuestion(questionId, teacherId);
  if (existing.exam_id !== null) {
    throw new ApiError(400, "Chỉ có thể chia sẻ câu hỏi trong ngân hàng");
  }
  const nextShared = Boolean(isShared);

  await prisma.questions.update({
    where: { id: existing.id },
    data: { is_shared: nextShared },
  });

  return {
    id: existing.id,
    isShared: nextShared,
    message: nextShared
      ? "Đã chia sẻ câu hỏi lên Kho chia sẻ!"
      : "Đã ngừng chia sẻ câu hỏi này.",
  };
};

const cloneSharedQuestions = async (payload, teacherId) => {
  const numericTeacherId = Number(teacherId);
  const rawIds = Array.isArray(payload?.questionIds) ? payload.questionIds : [];
  const questionIds = Array.from(
    new Set(rawIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)),
  );
  const sourceSubjectId = payload?.sourceSubjectId ? Number(payload.sourceSubjectId) : null;
  const sourceChapterId = payload?.sourceChapterId ? Number(payload.sourceChapterId) : null;
  const preserveChapters = Boolean(payload?.preserveChapters);
  const skipAlreadySaved = Boolean(payload?.skipAlreadySaved);

  const hasSourceSubject = Number.isInteger(sourceSubjectId) && sourceSubjectId > 0;
  const hasSourceChapter = Number.isInteger(sourceChapterId) && sourceChapterId > 0;

  if (questionIds.length === 0 && !hasSourceSubject && !hasSourceChapter) {
    throw new ApiError(400, "Vui lòng chọn ít nhất một câu hỏi, chương hoặc môn học để lưu về kho");
  }

  let targetSubjectId = payload?.targetSubjectId ? Number(payload.targetSubjectId) : null;
  let targetChapterId = payload?.targetChapterId ? Number(payload.targetChapterId) : null;
  const newSubjectName =
    typeof payload?.newSubjectName === "string" ? payload.newSubjectName.trim() : "";
  const newChapterName =
    typeof payload?.newChapterName === "string" ? payload.newChapterName.trim() : "";

  if (newSubjectName) {
    const existingSubj = await prisma.categories.findFirst({
      where: {
        teacher_id: numericTeacherId,
        name: { equals: newSubjectName, mode: "insensitive" },
      },
    });
    if (existingSubj) {
      targetSubjectId = existingSubj.id;
    } else {
      const createdSubj = await prisma.categories.create({
        data: { name: newSubjectName.slice(0, 100), teacher_id: numericTeacherId },
      });
      targetSubjectId = createdSubj.id;
    }
  }

  if (!targetSubjectId || !Number.isInteger(targetSubjectId)) {
    throw new ApiError(400, "Vui lòng chọn hoặc nhập tên môn học đích");
  }

  const ownedSubject = await findOwnedSubject(targetSubjectId, numericTeacherId);

  let ownedChapter = null;
  if (!preserveChapters) {
    if (newChapterName) {
      const existingChap = await prisma.chapters.findFirst({
        where: {
          category_id: ownedSubject.id,
          name: { equals: newChapterName, mode: "insensitive" },
        },
      });
      if (existingChap) {
        targetChapterId = existingChap.id;
      } else {
        const createdChap = await prisma.chapters.create({
          data: { name: newChapterName.slice(0, 255), category_id: ownedSubject.id },
        });
        targetChapterId = createdChap.id;
      }
    }

    if (!targetChapterId || !Number.isInteger(targetChapterId)) {
      throw new ApiError(400, "Vui lòng chọn hoặc nhập tên chương đích");
    }

    ownedChapter = await prisma.chapters.findUnique({
      where: { id: targetChapterId },
    });
    if (!ownedChapter || ownedChapter.category_id !== ownedSubject.id) {
      throw new ApiError(400, "Chương đích không thuộc môn học đã chọn");
    }
  }

  const sourceWhere = {
    exam_id: null,
    teacher_id: { not: numericTeacherId },
    OR: [{ is_shared: true }, { categories: { is_shared: true } }],
    ...(questionIds.length > 0 ? { id: { in: questionIds } } : {}),
    ...(hasSourceSubject ? { category_id: sourceSubjectId } : {}),
    ...(hasSourceChapter ? { chapter_id: sourceChapterId } : {}),
  };

  const candidateQuestions = await prisma.questions.findMany({
    where: sourceWhere,
    orderBy: { id: "asc" },
    include: {
      chapters: { select: { id: true, name: true } },
      answers: { orderBy: { id: "asc" } },
    },
  });

  if (candidateQuestions.length === 0) {
    throw new ApiError(404, "Không tìm thấy câu hỏi chia sẻ hợp lệ để lưu");
  }

  let sourceQuestions = candidateQuestions;
  let skippedCount = 0;

  if (skipAlreadySaved) {
    const existingSaved = await prisma.questions.findMany({
      where: {
        teacher_id: numericTeacherId,
        exam_id: null,
        source_question_id: { in: candidateQuestions.map((q) => q.id) },
      },
      select: { source_question_id: true },
    });
    const savedSet = new Set(existingSaved.map((q) => q.source_question_id).filter(Boolean));
    sourceQuestions = candidateQuestions.filter((q) => !savedSet.has(q.id));
    skippedCount = candidateQuestions.length - sourceQuestions.length;

    if (sourceQuestions.length === 0) {
      return {
        clonedCount: 0,
        skippedCount,
        targetSubjectName: ownedSubject.name,
        targetChapterName: preserveChapters
          ? "Giữ nguyên các chương gốc"
          : ownedChapter?.name || "",
        questions: [],
      };
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const chapterMap = new Map();
    let createdChapterCount = 0;

    if (preserveChapters) {
      const existingTargetChapters = await tx.chapters.findMany({
        where: { category_id: ownedSubject.id },
        select: { id: true, name: true },
      });
      for (const ch of existingTargetChapters) {
        chapterMap.set(ch.name.trim().toLowerCase(), ch.id);
      }

      for (const sq of sourceQuestions) {
        const rawName = (sq.chapters?.name || "Chung").trim() || "Chung";
        const key = rawName.toLowerCase();
        if (!chapterMap.has(key)) {
          const createdChap = await tx.chapters.create({
            data: {
              name: rawName.slice(0, 255),
              category_id: ownedSubject.id,
            },
          });
          chapterMap.set(key, createdChap.id);
          createdChapterCount += 1;
        }
      }
    }

    const createdList = [];
    const usedChapterIds = new Set();

    for (const sq of sourceQuestions) {
      const resolvedChapterId = preserveChapters
        ? chapterMap.get(((sq.chapters?.name || "Chung").trim() || "Chung").toLowerCase())
        : ownedChapter.id;

      if (resolvedChapterId) usedChapterIds.add(resolvedChapterId);

      const created = await tx.questions.create({
        data: {
          category_id: ownedSubject.id,
          chapter_id: resolvedChapterId,
          teacher_id: numericTeacherId,
          level: sq.level,
          content: sq.content,
          is_shared: false,
          source_question_id: sq.id,
          answers: {
            create: (sq.answers || []).map((a) => ({
              content: a.content,
              is_correct: Boolean(a.is_correct),
            })),
          },
        },
        include: {
          categories: { select: { id: true, name: true, is_shared: true } },
          chapters: { select: { id: true, name: true } },
          answers: { orderBy: { id: "asc" } },
        },
      });
      createdList.push(created);
    }

    return { createdList, usedChapterCount: usedChapterIds.size, createdChapterCount };
  });

  return {
    clonedCount: result.createdList.length,
    skippedCount,
    createdChapterCount: result.createdChapterCount,
    targetSubjectName: ownedSubject.name,
    targetChapterName: preserveChapters
      ? `${result.usedChapterCount} chương (giữ cấu trúc gốc)`
      : ownedChapter.name,
    questions: result.createdList.map(formatQuestion),
  };
};

module.exports = {
  getQuestionBankData,
  createSubject,
  updateSubject,
  deleteSubject,
  createChapter,
  updateChapter,
  deleteChapter,
  createQuestion,
  createBulkQuestions,
  updateQuestion,
  deleteQuestion,
  toggleShareSubject,
  toggleShareQuestion,
  cloneSharedQuestions,
};
