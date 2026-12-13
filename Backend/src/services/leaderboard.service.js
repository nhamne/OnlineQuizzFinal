const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");
const { formatDateTimeVN } = require("../helpers/dateFormat");
const { normalizeUserMediaUrl } = require("./cloudStorage.service");

const VALID_PERIODS = new Set(["session", "week", "month", "all"]);
const VALID_SORT_BY = new Set(["score", "completed"]);

// Mốc thời gian theo múi giờ Việt Nam (UTC+7)
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const getVnPeriodBounds = (nowDate = new Date()) => {
  const vnNow = new Date(nowDate.getTime() + VN_OFFSET_MS);
  const year = vnNow.getUTCFullYear();
  const month = vnNow.getUTCMonth();
  const day = vnNow.getUTCDate();
  const dow = vnNow.getUTCDay(); // 0 = CN, 1 = T2 ... 6 = T7
  const daysSinceMonday = dow === 0 ? 6 : dow - 1;

  // 00:00 Thứ 2 đầu tuần (giờ VN) quy đổi sang Date UTC
  const weekStartUtcMs = Date.UTC(year, month, day - daysSinceMonday, 0, 0, 0) - VN_OFFSET_MS;
  // 00:00 ngày mùng 1 đầu tháng (giờ VN) quy đổi sang Date UTC
  const monthStartUtcMs = Date.UTC(year, month, 1, 0, 0, 0) - VN_OFFSET_MS;

  const weekStartVn = new Date(weekStartUtcMs + VN_OFFSET_MS);
  const weekLabel = `${String(weekStartVn.getUTCDate()).padStart(2, "0")}/${String(
    weekStartVn.getUTCMonth() + 1,
  ).padStart(2, "0")}`;
  const monthLabel = `${String(month + 1).padStart(2, "0")}/${year}`;

  return {
    weekStart: new Date(weekStartUtcMs),
    monthStart: new Date(monthStartUtcMs),
    weekLabel: `Tuần này (từ ${weekLabel})`,
    monthLabel: `Tháng ${monthLabel}`,
  };
};

const formatStudentName = (u) =>
  [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() ||
  u?.email?.split("@")[0] ||
  "Học sinh";

const computeDurationMinutes = (startedAt, submittedAt) => {
  if (!startedAt || !submittedAt) return null;
  const diffSec = Math.max(0, Math.round((submittedAt.getTime() - startedAt.getTime()) / 1000));
  return Number((diffSec / 60).toFixed(1));
};

/**
 * Gom nhóm danh sách bài nộp theo từng học sinh và sắp xếp theo tiêu chí `score` hoặc `completed`.
 */
const aggregateAndRankParticipants = (
  participants,
  { sortBy = "score", period = "all", currentStudentId = null, includeEmail = false } = {},
) => {
  const byStudent = new Map();

  for (const p of participants) {
    const sid = Number(p.student_id);
    if (!sid) continue;

    const score = Number(p.score ?? 0);
    const durMin = computeDurationMinutes(p.start_at || p.started_at, p.submitted_at);
    const submittedMs = p.submitted_at ? p.submitted_at.getTime() : 0;

    let acc = byStudent.get(sid);
    if (!acc) {
      acc = {
        studentId: sid,
        name: formatStudentName(p.users),
        ...(includeEmail ? { email: p.users?.email || "" } : {}),
        avatarUrl: normalizeUserMediaUrl(p.users?.avatar_url),
        completedExams: 0,
        sessionIds: new Set(),
        totalScore: 0,
        bestScore: -1,
        bestScoreDurationMin: null,
        durationSum: 0,
        durationCount: 0,
        latestSubmittedMs: 0,
        latestSubmittedAt: null,
      };
      byStudent.set(sid, acc);
    }

    acc.completedExams += 1;
    if (p.session_id) acc.sessionIds.add(p.session_id);
    acc.totalScore += score;

    if (
      score > acc.bestScore ||
      (score === acc.bestScore &&
        durMin !== null &&
        (acc.bestScoreDurationMin === null || durMin < acc.bestScoreDurationMin))
    ) {
      acc.bestScore = score;
      acc.bestScoreDurationMin = durMin;
    }

    if (durMin !== null) {
      acc.durationSum += durMin;
      acc.durationCount += 1;
    }
    if (submittedMs > acc.latestSubmittedMs) {
      acc.latestSubmittedMs = submittedMs;
      acc.latestSubmittedAt = p.submitted_at;
    }
  }

  const rows = Array.from(byStudent.values()).map((acc) => {
    const avgScore =
      acc.completedExams > 0 ? Number((acc.totalScore / acc.completedExams).toFixed(2)) : 0;
    const totalScore = Number(acc.totalScore.toFixed(2));
    const bestScore = acc.bestScore >= 0 ? Number(acc.bestScore.toFixed(2)) : 0;
    const avgDurationMinutes =
      acc.durationCount > 0 ? Number((acc.durationSum / acc.durationCount).toFixed(1)) : null;

    return {
      studentId: acc.studentId,
      name: acc.name,
      ...(includeEmail ? { email: acc.email } : {}),
      avatarUrl: acc.avatarUrl,
      completedExams: acc.completedExams,
      uniqueSessions: acc.sessionIds.size,
      avgScore,
      bestScore,
      totalScore,
      displayScore: period === "session" ? bestScore : avgScore,
      avgDurationMinutes:
        period === "session" ? acc.bestScoreDurationMin ?? avgDurationMinutes : avgDurationMinutes,
      latestSubmittedAt: acc.latestSubmittedAt ? formatDateTimeVN(acc.latestSubmittedAt) : "",
      isCurrentUser: currentStudentId !== null && acc.studentId === Number(currentStudentId),
    };
  });

  rows.sort((a, b) => {
    if (sortBy === "completed") {
      if (b.completedExams !== a.completedExams) return b.completedExams - a.completedExams;
      if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
      return b.totalScore - a.totalScore;
    }
    // sortBy === "score"
    if (period === "session") {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      const durA = a.avgDurationMinutes ?? Number.MAX_SAFE_INTEGER;
      const durB = b.avgDurationMinutes ?? Number.MAX_SAFE_INTEGER;
      if (durA !== durB) return durA - durB;
      return b.completedExams - a.completedExams;
    }
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.completedExams - a.completedExams;
  });

  return rows.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));
};

const summarizePeriod = (participants, { sortBy, currentStudentId, label }) => {
  const ranked = aggregateAndRankParticipants(participants, {
    sortBy,
    period: "all",
    currentStudentId,
    includeEmail: false,
  });
  const totalSubmissions = participants.length;
  const avgScore =
    totalSubmissions > 0
      ? Number(
          (
            participants.reduce((sum, p) => sum + Number(p.score ?? 0), 0) / totalSubmissions
          ).toFixed(2),
        )
      : 0;
  const leader = ranked[0] || null;
  const myRow =
    currentStudentId !== null
      ? ranked.find((r) => r.studentId === Number(currentStudentId)) || null
      : null;

  return {
    label,
    totalSubmissions,
    activeStudents: ranked.length,
    avgScore,
    topStudent: leader
      ? {
          name: leader.name,
          avgScore: leader.avgScore,
          completedExams: leader.completedExams,
        }
      : null,
    myStats: myRow
      ? {
          rank: myRow.rank,
          avgScore: myRow.avgScore,
          completedExams: myRow.completedExams,
          totalScore: myRow.totalScore,
        }
      : null,
  };
};

/**
 * Bảng xếp hạng học sinh dành cho Học sinh (hiển thị ngay sau khi nộp bài thi tại ResultDetail):
 * - Chỉ truy vấn trong phạm vi ca thi hoặc các lớp học mà học sinh đang tham gia (chống IDOR/lộ dữ liệu ngoài lớp).
 * - Không trả email/SĐT của bạn cùng lớp để bảo vệ quyền riêng tư.
 */
const getStudentLeaderboard = async (studentId, query = {}) => {
  const uid = Number(studentId);
  const rawPeriod = String(query.period || "session").trim().toLowerCase();
  const sortBy = VALID_SORT_BY.has(String(query.sortBy || "").trim().toLowerCase())
    ? String(query.sortBy).trim().toLowerCase()
    : "score";
  const sessionId = query.sessionId ? Number(query.sessionId) : null;
  const period =
    VALID_PERIODS.has(rawPeriod) && (rawPeriod !== "session" || (sessionId && sessionId > 0))
      ? rawPeriod
      : sessionId && sessionId > 0
        ? "session"
        : "week";

  // 1. Lấy danh sách lớp học mà học sinh đang tham gia
  const memberships = await prisma.class_student.findMany({
    where: { student_id: uid },
    select: { class_id: true },
  });
  const myClassIds = memberships.map((m) => m.class_id);

  // 2. Nếu có sessionId -> xác minh học sinh có quyền xem ca thi này
  let sessionMeta = null;
  if (sessionId && Number.isInteger(sessionId) && sessionId > 0) {
    const [sessionRecord, participated] = await Promise.all([
      prisma.exam_sessions.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          name: true,
          session_classes: { select: { class_id: true } },
        },
      }),
      prisma.exam_participants.findFirst({
        where: { session_id: sessionId, student_id: uid },
        select: { id: true },
      }),
    ]);

    if (!sessionRecord) {
      throw new ApiError(404, "Không tìm thấy ca thi");
    }

    const sessionClassIds = sessionRecord.session_classes.map((sc) => sc.class_id);
    const inSessionClass = sessionClassIds.some((cid) => myClassIds.includes(cid));
    if (!participated && !inSessionClass) {
      throw new ApiError(403, "Bạn không có quyền xem bảng xếp hạng của ca thi này");
    }

    sessionMeta = {
      id: sessionRecord.id,
      name: sessionRecord.name,
      classIds: sessionClassIds,
    };
  }

  // 3. Lấy toàn bộ bài nộp trong phạm vi các lớp học của học sinh (để tính thống kê tuần / tháng / tất cả)
  const scopeSessionWhere =
    myClassIds.length > 0
      ? {
          OR: [
            ...(sessionMeta ? [{ id: sessionMeta.id }] : []),
            { session_classes: { some: { class_id: { in: myClassIds } } } },
          ],
        }
      : sessionMeta
        ? { id: sessionMeta.id }
        : { id: -1 };

  const allScopeParticipants = await prisma.exam_participants.findMany({
    where: {
      status: "submitted",
      exam_sessions: scopeSessionWhere,
    },
    select: {
      id: true,
      session_id: true,
      student_id: true,
      score: true,
      start_at: true,
      submitted_at: true,
      users: {
        select: { id: true, first_name: true, last_name: true, avatar_url: true },
      },
    },
  });

  const bounds = getVnPeriodBounds();
  const weekParticipants = allScopeParticipants.filter(
    (p) => p.submitted_at && p.submitted_at >= bounds.weekStart,
  );
  const monthParticipants = allScopeParticipants.filter(
    (p) => p.submitted_at && p.submitted_at >= bounds.monthStart,
  );
  const sessionParticipants = sessionMeta
    ? allScopeParticipants.filter((p) => p.session_id === sessionMeta.id)
    : [];

  const activeParticipants =
    period === "session"
      ? sessionParticipants
      : period === "week"
        ? weekParticipants
        : period === "month"
          ? monthParticipants
          : allScopeParticipants;

  const fullRanking = aggregateAndRankParticipants(activeParticipants, {
    sortBy,
    period,
    currentStudentId: uid,
    includeEmail: false,
  });

  const currentUserEntry = fullRanking.find((r) => r.isCurrentUser) || null;

  return {
    period,
    sortBy,
    scopeLabel:
      period === "session" && sessionMeta
        ? `Ca thi: ${sessionMeta.name}`
        : period === "week"
          ? `${bounds.weekLabel} • Các lớp bạn tham gia`
          : period === "month"
            ? `${bounds.monthLabel} • Các lớp bạn tham gia`
            : "Tất cả thời gian • Các lớp bạn tham gia",
    sessionName: sessionMeta?.name || null,
    totalRankedStudents: fullRanking.length,
    totalSubmissions: activeParticipants.length,
    currentUserRank: currentUserEntry,
    leaderboard: fullRanking.slice(0, 30),
    periodSummary: {
      week: summarizePeriod(weekParticipants, {
        sortBy,
        currentStudentId: uid,
        label: bounds.weekLabel,
      }),
      month: summarizePeriod(monthParticipants, {
        sortBy,
        currentStudentId: uid,
        label: bounds.monthLabel,
      }),
    },
  };
};

/**
 * Bảng xếp hạng học sinh dành cho Giáo viên (nhúng tại màn Theo dõi ca thi & Báo cáo thống kê):
 * - Chỉ truy vấn học sinh thuộc các ca thi do chính giáo viên này quản lý (chống IDOR).
 */
const getTeacherLeaderboard = async (teacherId, query = {}) => {
  const tid = Number(teacherId);
  const rawPeriod = String(query.period || "session").trim().toLowerCase();
  const sortBy = VALID_SORT_BY.has(String(query.sortBy || "").trim().toLowerCase())
    ? String(query.sortBy).trim().toLowerCase()
    : "score";
  const sessionId = query.sessionId ? Number(query.sessionId) : null;
  const classId = query.classId && query.classId !== "all" ? Number(query.classId) : null;
  const period =
    VALID_PERIODS.has(rawPeriod) && (rawPeriod !== "session" || (sessionId && sessionId > 0))
      ? rawPeriod
      : sessionId && sessionId > 0
        ? "session"
        : "week";

  let sessionMeta = null;
  if (sessionId && Number.isInteger(sessionId) && sessionId > 0) {
    const found = await prisma.exam_sessions.findUnique({
      where: { id: sessionId },
      select: { id: true, name: true, teacher_id: true },
    });
    if (!found) throw new ApiError(404, "Không tìm thấy ca thi");
    if (found.teacher_id !== tid) {
      throw new ApiError(403, "Bạn không có quyền xem bảng xếp hạng của ca thi này");
    }
    sessionMeta = { id: found.id, name: found.name };
  }

  const allTeacherParticipants = await prisma.exam_participants.findMany({
    where: {
      status: "submitted",
      exam_sessions: {
        teacher_id: tid,
        ...(classId && Number.isInteger(classId) && classId > 0
          ? { session_classes: { some: { class_id: classId } } }
          : {}),
      },
    },
    select: {
      id: true,
      session_id: true,
      student_id: true,
      score: true,
      start_at: true,
      submitted_at: true,
      users: {
        select: { id: true, first_name: true, last_name: true, email: true, avatar_url: true },
      },
    },
  });

  const bounds = getVnPeriodBounds();
  const weekParticipants = allTeacherParticipants.filter(
    (p) => p.submitted_at && p.submitted_at >= bounds.weekStart,
  );
  const monthParticipants = allTeacherParticipants.filter(
    (p) => p.submitted_at && p.submitted_at >= bounds.monthStart,
  );
  const sessionParticipants = sessionMeta
    ? allTeacherParticipants.filter((p) => p.session_id === sessionMeta.id)
    : [];

  const activeParticipants =
    period === "session"
      ? sessionParticipants
      : period === "week"
        ? weekParticipants
        : period === "month"
          ? monthParticipants
          : allTeacherParticipants;

  const fullRanking = aggregateAndRankParticipants(activeParticipants, {
    sortBy,
    period,
    currentStudentId: null,
    includeEmail: true,
  });

  return {
    period,
    sortBy,
    scopeLabel:
      period === "session" && sessionMeta
        ? `Ca thi: ${sessionMeta.name}`
        : period === "week"
          ? `${bounds.weekLabel} • Toàn bộ ca thi của bạn`
          : period === "month"
            ? `${bounds.monthLabel} • Toàn bộ ca thi của bạn`
            : "Tất cả thời gian • Toàn bộ ca thi của bạn",
    sessionName: sessionMeta?.name || null,
    totalRankedStudents: fullRanking.length,
    totalSubmissions: activeParticipants.length,
    currentUserRank: null,
    leaderboard: fullRanking.slice(0, 50),
    periodSummary: {
      week: summarizePeriod(weekParticipants, {
        sortBy,
        currentStudentId: null,
        label: bounds.weekLabel,
      }),
      month: summarizePeriod(monthParticipants, {
        sortBy,
        currentStudentId: null,
        label: bounds.monthLabel,
      }),
    },
  };
};

module.exports = {
  getVnPeriodBounds,
  aggregateAndRankParticipants,
  getStudentLeaderboard,
  getTeacherLeaderboard,
};
