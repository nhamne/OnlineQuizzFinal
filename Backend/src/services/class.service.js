const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");

const generateClassCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

const formatClassItem = (cls) => ({
  id: cls.id,
  name: cls.name,
  join_code: cls.join_code || "",
  created_at: cls.created_at,
  student_count: cls._count?.class_student ?? 0,
});

const getClassesByTeacher = async (teacherId) => {
  if (!teacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const classes = await prisma.classes.findMany({
    where: { teacher_id: Number(teacherId) },
    orderBy: { id: "desc" },
    include: {
      _count: {
        select: { class_student: true },
      },
    },
  });

  return classes.map(formatClassItem);
};

const generateUniqueJoinCode = async () => {
  for (let i = 0; i < 10; i++) {
    const code = generateClassCode();
    const existing = await prisma.classes.findUnique({
      where: { join_code: code },
      select: { id: true },
    });
    if (!existing) return code;
  }
  return Date.now().toString(36).slice(-6).toUpperCase();
};

const createClass = async (name, teacherId) => {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!trimmedName) {
    throw new ApiError(400, "Tên lớp học không được để trống");
  }
  if (!teacherId) {
    throw new ApiError(400, "Không xác định được giáo viên");
  }

  const newCode = await generateUniqueJoinCode();
  const created = await prisma.classes.create({
    data: {
      name: trimmedName,
      teacher_id: Number(teacherId),
      join_code: newCode,
    },
    include: {
      _count: {
        select: { class_student: true },
      },
    },
  });

  return formatClassItem(created);
};

const findOwnedClass = async (classId, teacherId) => {
  const numericId = Number(classId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new ApiError(400, "Mã lớp học không hợp lệ");
  }

  const existingClass = await prisma.classes.findUnique({
    where: { id: numericId },
  });
  if (!existingClass) {
    throw new ApiError(404, "Không tìm thấy lớp học này");
  }
  if (existingClass.teacher_id !== Number(teacherId)) {
    throw new ApiError(403, "Bạn không có quyền chỉnh sửa lớp học này");
  }
  return existingClass;
};

const updateClass = async (classId, newName, teacherId) => {
  const trimmedName = typeof newName === "string" ? newName.trim() : "";
  if (!trimmedName) {
    throw new ApiError(400, "Tên lớp học không được để trống");
  }

  await findOwnedClass(classId, teacherId);

  const updated = await prisma.classes.update({
    where: { id: Number(classId) },
    data: { name: trimmedName },
    include: {
      _count: {
        select: { class_student: true },
      },
    },
  });

  return formatClassItem(updated);
};

const deleteClass = async (classId, teacherId) => {
  await findOwnedClass(classId, teacherId);
  await prisma.classes.delete({ where: { id: Number(classId) } });
  return { message: "Đã xóa lớp học thành công" };
};

const getClassDetail = async (classId, teacherId) => {
  await findOwnedClass(classId, teacherId);
  const numericId = Number(classId);

  const cls = await prisma.classes.findUnique({
    where: { id: numericId },
    include: {
      class_student: {
        orderBy: { joined_at: "desc" },
        include: {
          users: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              phone: true,
            },
          },
        },
      },
      session_classes: {
        include: {
          exam_sessions: {
            include: {
              exams: { select: { id: true, name: true, duration: true } },
              exam_participants: {
                select: { student_id: true, status: true, score: true },
              },
            },
          },
        },
      },
    },
  });

  const now = new Date();
  const studentIds = new Set(cls.class_student.map((cs) => cs.student_id));

  const students = cls.class_student.map((cs) => {
    const u = cs.users;
    const fullName =
      [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() ||
      u?.email ||
      "Học sinh";
    return {
      id: cs.student_id,
      name: fullName,
      email: u?.email || "",
      phone: u?.phone || "",
      dateJoin: cs.joined_at ? cs.joined_at.toLocaleDateString("vi-VN") : "",
      joinedAt: cs.joined_at ? cs.joined_at.toISOString() : null,
    };
  });

  const sessions = cls.session_classes
    .map((sc) => sc.exam_sessions)
    .filter(Boolean)
    .sort((a, b) => b.id - a.id)
    .map((s) => {
      const status =
        now < s.start_time
          ? "Sắp diễn ra"
          : now > s.end_time
            ? "Đã kết thúc"
            : "Đang diễn ra";
      const classParticipants = (s.exam_participants || []).filter(
        (p) => p.student_id && studentIds.has(p.student_id) && p.status === "submitted",
      );
      const uniqueSubmitted = new Set(classParticipants.map((p) => p.student_id)).size;
      return {
        id: s.id,
        name: s.name,
        examName: s.exams?.name || "",
        duration: s.exams?.duration ?? 0,
        startTime: s.start_time ? s.start_time.toISOString() : "",
        endTime: s.end_time ? s.end_time.toISOString() : "",
        date: s.start_time ? s.start_time.toLocaleDateString("vi-VN") : "",
        status,
        submittedCount: uniqueSubmitted,
        totalStudents: students.length,
        quantity: `${uniqueSubmitted}/${students.length}`,
      };
    });

  return {
    id: cls.id,
    name: cls.name,
    code: cls.join_code || "",
    studentCount: students.length,
    createdAt: cls.created_at ? cls.created_at.toISOString() : null,
    students,
    sessions,
  };
};

const removeStudentFromClass = async (classId, studentId, teacherId) => {
  await findOwnedClass(classId, teacherId);
  const numericClassId = Number(classId);
  const numericStudentId = Number(studentId);
  if (!Number.isInteger(numericStudentId) || numericStudentId <= 0) {
    throw new ApiError(400, "Mã học sinh không hợp lệ");
  }

  await prisma.class_student.deleteMany({
    where: {
      class_id: numericClassId,
      student_id: numericStudentId,
    },
  });

  return { message: "Đã xóa học sinh khỏi lớp thành công" };
};

module.exports = {
  getClassesByTeacher,
  getClassDetail,
  createClass,
  updateClass,
  deleteClass,
  removeStudentFromClass,
};
