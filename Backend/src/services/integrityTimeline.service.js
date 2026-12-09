const prisma = require("../config/db");
const ApiError = require("../helpers/apiError");

const ALLOWED_CLIENT_EVENTS = new Set([
  "network_offline",
  "network_online",
  "devtools_blocked",
  "exam_resumed",
  "fullscreen_exit",
]);

const EVENT_CATEGORY_MAP = {
  exam_started: "lifecycle",
  exam_resumed: "lifecycle",
  exam_submitted: "lifecycle",
  auto_submit: "lifecycle",
  draft_saved: "save",
  answer_selected: "answer",
  answer_changed: "answer",
  network_offline: "network",
  network_online: "network",
  tab_switch: "anomaly",
  window_blur: "anomaly",
  split_screen: "anomaly",
  devtools_blocked: "anomaly",
  fullscreen_exit: "anomaly",
  violation: "anomaly",
  teacher_action: "teacher",
};

const PARTICIPANT_STATUS_LABEL = {
  not_started: "Chưa làm",
  in_progress: "Đang làm",
  submitted: "Đã nộp bài",
  suspened: "Đình chỉ",
  suspended: "Đình chỉ",
};

const formatFullName = (u) =>
  [u?.last_name, u?.first_name].filter(Boolean).join(" ").trim() || u?.email || "Học sinh";

const formatDurationShort = (seconds) => {
  if (seconds === null || seconds === undefined || seconds < 0) return "--";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs} giây`;
  return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
};

const formatOffsetLabel = (offsetSec) => {
  const safe = Math.max(0, Math.floor(offsetSec || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `+${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `+${pad(mins)}:${pad(secs)}`;
};

const logIntegrityEvent = async (
  participantId,
  { eventType, severity = "info", title, detail = null, metadata = null, createdAt = null },
) => {
  const pid = Number(participantId);
  if (!Number.isInteger(pid) || pid <= 0 || !eventType || !title) return null;

  try {
    return await prisma.exam_integrity_logs.create({
      data: {
        participant_id: pid,
        event_type: String(eventType).slice(0, 40),
        severity: String(severity).slice(0, 20),
        title: String(title).slice(0, 160),
        detail: detail ? String(detail) : null,
        metadata: metadata && typeof metadata === "object" ? metadata : undefined,
        ...(createdAt instanceof Date && !Number.isNaN(createdAt.getTime())
          ? { created_at: createdAt }
          : {}),
      },
    });
  } catch (err) {
    console.error("Failed to write exam_integrity_logs:", err.message);
    return null;
  }
};

const logDraftSaveThrottled = async (participantId, savedCount, totalQuestions = null) => {
  const pid = Number(participantId);
  if (!Number.isInteger(pid) || pid <= 0) return null;

  try {
    const lastSave = await prisma.exam_integrity_logs.findFirst({
      where: { participant_id: pid, event_type: "draft_saved" },
      orderBy: { created_at: "desc" },
    });

    const now = Date.now();
    const lastCount = lastSave?.metadata?.savedCount ?? null;
    const elapsedMs = lastSave ? now - new Date(lastSave.created_at).getTime() : Infinity;

    // Tránh spam: chỉ ghi mốc mới nếu đã qua >= 60s hoặc có thay đổi số câu sau >= 15s
    if (elapsedMs < 15_000) return null;
    if (lastCount === savedCount && elapsedMs < 90_000) return null;

    const progressText =
      totalQuestions && totalQuestions > 0
        ? `${savedCount}/${totalQuestions} câu đã trả lời`
        : `${savedCount} câu đã lưu`;

    return await logIntegrityEvent(pid, {
      eventType: "draft_saved",
      severity: "info",
      title: "Lưu nháp bài làm",
      detail: progressText,
      metadata: { savedCount, totalQuestions },
    });
  } catch (err) {
    console.error("Failed throttled draft save log:", err.message);
    return null;
  }
};

const logStudentClientEvents = async (studentId, participantId, rawEvents = []) => {
  const sid = Number(studentId);
  const pid = Number(participantId);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new ApiError(400, "Mã lượt thi không hợp lệ");
  }

  const participant = await prisma.exam_participants.findUnique({ where: { id: pid } });
  if (!participant || participant.student_id !== sid) {
    throw new ApiError(403, "Không có quyền ghi nhật ký cho bài thi này");
  }

  if (!Array.isArray(rawEvents) || rawEvents.length === 0) {
    return { logged: 0 };
  }

  const nowMs = Date.now();
  const startMs = participant.start_at
    ? new Date(participant.start_at).getTime() - 60_000
    : nowMs - 3600_000;

  const rows = [];
  for (const ev of rawEvents.slice(0, 20)) {
    const type = String(ev?.eventType || "").trim();
    if (!ALLOWED_CLIENT_EVENTS.has(type)) continue;

    let severity = "info";
    let defaultTitle = "Sự kiện phiên thi";
    if (type === "network_offline") {
      severity = "warning";
      defaultTitle = "Mất kết nối mạng";
    } else if (type === "network_online") {
      severity = "info";
      defaultTitle = "Kết nối lại mạng";
    } else if (type === "devtools_blocked") {
      severity = "danger";
      defaultTitle = "Chặn mở công cụ nhà phát triển (DevTools)";
    } else if (type === "exam_resumed") {
      severity = "warning";
      defaultTitle = "Tải lại / vào lại phòng thi";
    } else if (type === "fullscreen_exit") {
      severity = "warning";
      defaultTitle = "Thoát chế độ toàn màn hình";
    }

    let eventDate = new Date();
    if (ev?.clientTimestamp) {
      const parsed = new Date(ev.clientTimestamp);
      const t = parsed.getTime();
      if (!Number.isNaN(t) && t >= startMs && t <= nowMs + 60_000) {
        eventDate = parsed;
      }
    }

    rows.push({
      participant_id: pid,
      event_type: type,
      severity,
      title: String(ev?.title || defaultTitle).slice(0, 160),
      detail: ev?.detail ? String(ev.detail).slice(0, 500) : null,
      metadata: ev?.metadata && typeof ev.metadata === "object" ? ev.metadata : undefined,
      created_at: eventDate,
    });
  }

  if (rows.length > 0) {
    await prisma.exam_integrity_logs.createMany({ data: rows });
  }

  return { logged: rows.length };
};

const evaluateParticipantIntegrity = (participant, rawLogs, examDurationMinutes, questionCount) => {
  const startMs = participant.start_at ? new Date(participant.start_at).getTime() : null;
  const endMs = participant.submitted_at ? new Date(participant.submitted_at).getTime() : null;
  const durationSeconds =
    startMs && endMs && endMs >= startMs ? Math.round((endMs - startMs) / 1000) : null;

  const isSyntheticFallback = rawLogs.length === 0 && (startMs !== null || endMs !== null);
  let normalizedLogs = [];

  if (isSyntheticFallback) {
    let syntheticId = -1;
    if (participant.start_at) {
      normalizedLogs.push({
        id: syntheticId--,
        eventType: "exam_started",
        category: "lifecycle",
        severity: "info",
        title: "Bắt đầu làm bài thi",
        detail: `Lượt thi #${participant.attempt_number || 1}`,
        metadata: null,
        createdAt: new Date(participant.start_at),
      });
    }
    if ((participant.violation_count || 0) > 0) {
      const midTime =
        startMs && endMs ? new Date(Math.round((startMs + endMs) / 2)) : participant.submitted_at || participant.start_at;
      normalizedLogs.push({
        id: syntheticId--,
        eventType: "violation",
        category: "anomaly",
        severity: "danger",
        title: `Ghi nhận ${participant.violation_count} lượt vi phạm quy chế`,
        detail: "Dữ liệu tổng hợp trước khi bật ghi log chi tiết từng mốc",
        metadata: { violationCount: participant.violation_count },
        createdAt: new Date(midTime),
      });
    }
    if (participant.submitted_at) {
      const isSuspended = participant.status === "suspened" || participant.status === "suspended";
      normalizedLogs.push({
        id: syntheticId--,
        eventType: isSuspended ? "teacher_action" : "exam_submitted",
        category: isSuspended ? "teacher" : "lifecycle",
        severity: isSuspended ? "danger" : "success",
        title: isSuspended ? "Bị đình chỉ bài thi" : "Nộp bài thi",
        detail:
          participant.score !== null && participant.score !== undefined
            ? `Điểm: ${Number(participant.score)}/10`
            : null,
        metadata: null,
        createdAt: new Date(participant.submitted_at),
      });
    }
  } else {
    normalizedLogs = rawLogs.map((log) => ({
      id: log.id,
      eventType: log.event_type,
      category: EVENT_CATEGORY_MAP[log.event_type] || "lifecycle",
      severity: log.severity || "info",
      title: log.title,
      detail: log.detail || null,
      metadata: log.metadata || null,
      createdAt: new Date(log.created_at),
    }));
  }

  normalizedLogs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const anchorMs = startMs || normalizedLogs[0]?.createdAt.getTime() || Date.now();
  const events = normalizedLogs.map((ev) => {
    const offsetSeconds = Math.max(0, Math.floor((ev.createdAt.getTime() - anchorMs) / 1000));
    return {
      id: ev.id,
      eventType: ev.eventType,
      category: ev.category,
      severity: ev.severity,
      title: ev.title,
      detail: ev.detail,
      metadata: ev.metadata,
      timestamp: ev.createdAt.toISOString(),
      offsetSeconds,
      offsetLabel: formatOffsetLabel(offsetSeconds),
    };
  });

  // Đếm nhóm sự kiện
  const violationEvents = events.filter((e) =>
    ["tab_switch", "window_blur", "split_screen", "violation"].includes(e.eventType),
  );
  const answerSelectionEvents = events.filter((e) => e.eventType === "answer_selected");
  const answerChangeEvents = events.filter((e) => e.eventType === "answer_changed");
  const totalAnswerEvents = answerSelectionEvents.length + answerChangeEvents.length;
  const devtoolsCount = events.filter((e) => e.eventType === "devtools_blocked").length;
  const disconnectCount = events.filter((e) => e.eventType === "network_offline").length;
  const resumeCount = events.filter((e) => e.eventType === "exam_resumed").length;
  const saveCount = events.filter((e) => e.eventType === "draft_saved").length;
  const recordedViolations = Math.max(participant.violation_count ?? 0, violationEvents.length);

  // Phát hiện bất thường & tính điểm tin cậy (0 - 100)
  let integrityScore = 100;
  const anomalies = [];

  if (participant.status === "suspened" || participant.status === "suspended") {
    integrityScore -= 60;
    anomalies.push({
      code: "suspended",
      severity: "danger",
      label: "Bị đình chỉ bài thi",
    });
  }

  if (recordedViolations > 0) {
    integrityScore -= Math.min(55, recordedViolations * 15);
    anomalies.push({
      code: "violations",
      severity: recordedViolations >= 3 ? "danger" : "warning",
      label: `Rời màn hình / vi phạm ${recordedViolations} lần`,
    });
  }

  if (devtoolsCount > 0) {
    integrityScore -= Math.min(30, devtoolsCount * 15);
    anomalies.push({
      code: "devtools",
      severity: "danger",
      label: `Thử mở DevTools ${devtoolsCount} lần`,
    });
  }

  if (disconnectCount >= 2) {
    integrityScore -= Math.min(20, disconnectCount * 5);
    anomalies.push({
      code: "disconnect",
      severity: "warning",
      label: `Mất kết nối ${disconnectCount} lần`,
    });
  } else if (disconnectCount === 1) {
    integrityScore -= 5;
  }

  if (resumeCount >= 2) {
    integrityScore -= Math.min(15, resumeCount * 5);
    anomalies.push({
      code: "reload",
      severity: "warning",
      label: `Tải lại phòng thi ${resumeCount} lần`,
    });
  }

  // Kiểm tra nộp bài bất thường quá nhanh
  const examDurationSec = (Number(examDurationMinutes) || 0) * 60;
  const numericScore = participant.score !== null && participant.score !== undefined ? Number(participant.score) : null;
  if (
    participant.status === "submitted" &&
    durationSeconds !== null &&
    examDurationSec >= 300 &&
    questionCount >= 5 &&
    durationSeconds < Math.max(45, examDurationSec * 0.12)
  ) {
    const isHighScoreFast = numericScore !== null && numericScore >= 7.5;
    integrityScore -= isHighScoreFast ? 15 : 8;
    anomalies.push({
      code: "fast_submit",
      severity: isHighScoreFast ? "warning" : "info",
      label: `Nộp bài nhanh (${formatDurationShort(durationSeconds)})`,
    });
  }

  // Kiểm tra hành vi đổi đáp án ngay sau khi rời màn hình / chuyển tab (trong vòng 20 giây)
  if (violationEvents.length > 0 && answerChangeEvents.length > 0) {
    const violationTimes = violationEvents.map((v) => new Date(v.timestamp).getTime());
    const suspiciousChanges = answerChangeEvents.filter((ch) => {
      const chMs = new Date(ch.timestamp).getTime();
      return violationTimes.some((vMs) => chMs >= vMs && chMs - vMs <= 20_000);
    });
    if (suspiciousChanges.length > 0) {
      integrityScore -= Math.min(20, suspiciousChanges.length * 8);
      anomalies.push({
        code: "change_after_violation",
        severity: suspiciousChanges.length >= 2 ? "danger" : "warning",
        label: `Đổi đáp án sau khi rời màn hình (${suspiciousChanges.length} lần)`,
      });
    }
  }

  // Kiểm tra chọn nhiều đáp án liên tiếp quá nhanh (>= 5 câu khác nhau trong <= 8 giây)
  if (answerSelectionEvents.length >= 5) {
    let fastestWindowSec = null;
    for (let i = 0; i <= answerSelectionEvents.length - 5; i++) {
      const startT = new Date(answerSelectionEvents[i].timestamp).getTime();
      const endT = new Date(answerSelectionEvents[i + 4].timestamp).getTime();
      const spanSec = Math.max(1, Math.round((endT - startT) / 1000));
      if (spanSec <= 8 && (fastestWindowSec === null || spanSec < fastestWindowSec)) {
        fastestWindowSec = spanSec;
      }
    }
    if (fastestWindowSec !== null) {
      integrityScore -= 10;
      anomalies.push({
        code: "rapid_answering",
        severity: "warning",
        label: `Chọn nhanh 5 câu trong ${fastestWindowSec} giây`,
      });
    }
  }

  integrityScore = Math.max(0, Math.min(100, integrityScore));

  let riskLevel = "normal";
  let riskLabel = "Bình thường";
  if (integrityScore < 60 || recordedViolations >= 3 || participant.status === "suspened") {
    riskLevel = "high";
    riskLabel = "Nguy cơ cao";
  } else if (integrityScore < 85 || anomalies.length > 0) {
    riskLevel = "warning";
    riskLabel = "Cần xem xét";
  }

  return {
    durationSeconds,
    durationLabel: formatDurationShort(durationSeconds),
    isSyntheticFallback,
    integrity: {
      score: integrityScore,
      riskLevel,
      riskLabel,
      anomalies,
      counts: {
        total: events.length,
        anomalies: anomalies.length,
        violations: recordedViolations,
        saves: saveCount,
        disconnects: disconnectCount,
        resumes: resumeCount,
        answers: totalAnswerEvents,
        answerChanges: answerChangeEvents.length,
      },
    },
    events,
  };
};

const getSessionIntegrityOverview = async (sessionId, teacherId) => {
  const sid = Number(sessionId);
  const tid = Number(teacherId);
  if (!Number.isInteger(sid) || sid <= 0) {
    throw new ApiError(400, "Mã ca thi không hợp lệ");
  }

  const session = await prisma.exam_sessions.findFirst({
    where: { id: sid, teacher_id: tid },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          categories: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        include: { classes: { select: { id: true, name: true } } },
      },
      exam_participants: {
        orderBy: [{ submitted_at: "desc" }, { id: "desc" }],
        include: {
          users: { select: { id: true, first_name: true, last_name: true, email: true } },
          participant_answer: { select: { id: true, is_correct: true } },
          exam_integrity_logs: { orderBy: { created_at: "asc" } },
        },
      },
    },
  });

  if (!session) {
    throw new ApiError(404, "Không tìm thấy ca thi hoặc bạn không có quyền truy cập");
  }

  const durationMinutes = session.exams?.duration ?? 0;
  const questionCount = session.exams?._count?.questions ?? 0;

  const participants = (session.exam_participants || []).map((p) => {
    const evalResult = evaluateParticipantIntegrity(
      p,
      p.exam_integrity_logs || [],
      durationMinutes,
      questionCount,
    );
    return {
      participantId: p.id,
      studentId: p.student_id,
      studentName: formatFullName(p.users),
      studentEmail: p.users?.email || "",
      attemptNumber: p.attempt_number ?? 1,
      status: PARTICIPANT_STATUS_LABEL[p.status] || p.status || "Chưa làm",
      statusKey: p.status || "not_started",
      score: p.score !== null && p.score !== undefined ? Number(p.score) : null,
      answeredCount: (p.participant_answer || []).length,
      correctCount: (p.participant_answer || []).filter((a) => a.is_correct).length,
      startAt: p.start_at ? p.start_at.toISOString() : null,
      submittedAt: p.submitted_at ? p.submitted_at.toISOString() : null,
      durationSeconds: evalResult.durationSeconds,
      durationLabel: evalResult.durationLabel,
      integrityScore: evalResult.integrity.score,
      riskLevel: evalResult.integrity.riskLevel,
      riskLabel: evalResult.integrity.riskLabel,
      anomalies: evalResult.integrity.anomalies,
      counts: evalResult.integrity.counts,
      isSyntheticFallback: evalResult.isSyntheticFallback,
    };
  });

  // Sắp xếp ưu tiên các lượt có rủi ro cao lên trước
  const riskOrder = { high: 0, warning: 1, normal: 2 };
  participants.sort((a, b) => {
    const diff = (riskOrder[a.riskLevel] ?? 2) - (riskOrder[b.riskLevel] ?? 2);
    if (diff !== 0) return diff;
    return a.integrityScore - b.integrityScore;
  });

  const highRiskCount = participants.filter((p) => p.riskLevel === "high").length;
  const warningCount = participants.filter((p) => p.riskLevel === "warning").length;
  const normalCount = participants.filter((p) => p.riskLevel === "normal").length;
  const avgIntegrityScore =
    participants.length > 0
      ? Math.round(participants.reduce((sum, p) => sum + p.integrityScore, 0) / participants.length)
      : 100;

  return {
    session: {
      id: session.id,
      name: session.name,
      examName: session.exams?.name || "",
      subjectName: session.exams?.categories?.name || "",
      classNames: (session.session_classes || [])
        .map((sc) => sc.classes?.name)
        .filter(Boolean)
        .join(", "),
      duration: durationMinutes,
      questionCount,
      startTime: session.start_time.toISOString(),
      endTime: session.end_time.toISOString(),
    },
    summary: {
      totalParticipants: participants.length,
      highRiskCount,
      warningCount,
      normalCount,
      avgIntegrityScore,
    },
    participants,
  };
};

const getParticipantIntegrityTimeline = async (sessionId, participantId, teacherId) => {
  const sid = Number(sessionId);
  const pid = Number(participantId);
  const tid = Number(teacherId);

  if (!Number.isInteger(sid) || sid <= 0 || !Number.isInteger(pid) || pid <= 0) {
    throw new ApiError(400, "Tham số ca thi hoặc lượt thi không hợp lệ");
  }

  const session = await prisma.exam_sessions.findFirst({
    where: { id: sid, teacher_id: tid },
    include: {
      exams: {
        select: {
          id: true,
          name: true,
          duration: true,
          categories: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      },
      session_classes: {
        include: { classes: { select: { id: true, name: true } } },
      },
    },
  });

  if (!session) {
    throw new ApiError(404, "Không tìm thấy ca thi hoặc bạn không có quyền truy cập");
  }

  const participant = await prisma.exam_participants.findFirst({
    where: { id: pid, session_id: sid },
    include: {
      users: { select: { id: true, first_name: true, last_name: true, email: true } },
      participant_answer: { select: { id: true, is_correct: true } },
      exam_integrity_logs: { orderBy: { created_at: "asc" } },
    },
  });

  if (!participant) {
    throw new ApiError(404, "Không tìm thấy lượt làm bài trong ca thi này");
  }

  const durationMinutes = session.exams?.duration ?? 0;
  const questionCount = session.exams?._count?.questions ?? 0;

  const evalResult = evaluateParticipantIntegrity(
    participant,
    participant.exam_integrity_logs || [],
    durationMinutes,
    questionCount,
  );

  return {
    session: {
      id: session.id,
      name: session.name,
      examName: session.exams?.name || "",
      subjectName: session.exams?.categories?.name || "",
      classNames: (session.session_classes || [])
        .map((sc) => sc.classes?.name)
        .filter(Boolean)
        .join(", "),
      duration: durationMinutes,
      questionCount,
      startTime: session.start_time.toISOString(),
      endTime: session.end_time.toISOString(),
    },
    participant: {
      participantId: participant.id,
      studentId: participant.student_id,
      studentName: formatFullName(participant.users),
      studentEmail: participant.users?.email || "",
      attemptNumber: participant.attempt_number ?? 1,
      status: PARTICIPANT_STATUS_LABEL[participant.status] || participant.status || "Chưa làm",
      statusKey: participant.status || "not_started",
      score: participant.score !== null && participant.score !== undefined ? Number(participant.score) : null,
      violationCount: participant.violation_count ?? 0,
      answeredCount: (participant.participant_answer || []).length,
      correctCount: (participant.participant_answer || []).filter((a) => a.is_correct).length,
      startAt: participant.start_at ? participant.start_at.toISOString() : null,
      submittedAt: participant.submitted_at ? participant.submitted_at.toISOString() : null,
      durationSeconds: evalResult.durationSeconds,
      durationLabel: evalResult.durationLabel,
    },
    integrity: evalResult.integrity,
    isSyntheticFallback: evalResult.isSyntheticFallback,
    events: evalResult.events,
  };
};

module.exports = {
  logIntegrityEvent,
  logDraftSaveThrottled,
  logStudentClientEvents,
  getSessionIntegrityOverview,
  getParticipantIntegrityTimeline,
};
