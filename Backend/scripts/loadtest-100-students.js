#!/usr/bin/env node
/**
 * Kịch bản kiểm thử chịu tải (Load Test): 100 học sinh cùng vào thi đồng thời
 *
 * Quy trình mô phỏng sát thực tế nhất (giống hệt luồng TakeExam.vue + ResultDetail.vue):
 *   Pha 0: Kiểm tra sức khỏe server (/api/health), tạo 100 học sinh ảo + lớp tạm + ca thi tạm (dùng đề đã xuất bản)
 *   Pha 1: 100 học sinh đồng loạt xem thông tin ca thi & bấm "Bắt đầu làm bài" (/sessions/:id + /sessions/:id/start)
 *   Pha 2: 100 học sinh đồng loạt đồng bộ đáp án nửa đầu đề thi (/participants/:id/sync-answers)
 *   Pha 3: 100 học sinh đồng loạt đồng bộ đáp án nửa sau đề thi (/participants/:id/sync-answers)
 *   Pha 4: 100 học sinh đồng loạt nộp bài + xem chi tiết kết quả + tải bảng xếp hạng (/submit + /results/:id + /leaderboard)
 *   Pha 5: Đối chiếu toàn vẹn CSDL (100/100 submitted, đủ điểm, đủ đáp án, phân bổ mã đề) & tự động dọn dữ liệu tạm.
 *
 * Cách chạy:
 *   1) Test trên Local (chạy `npm start` trong Backend trước):
 *      node Backend/scripts/loadtest-100-students.js --users=100 --base-url=http://localhost:3000
 *
 *   2) Test trực tiếp trên Production (Render + Cloudflare + Neon):
 *      JWT_SECRET="<JWT_SECRET từ Render>" node Backend/scripts/loadtest-100-students.js --users=100 --base-url=https://api.nguyenthithuynham.id.vn
 *
 *   3) Tùy chọn bổ sung:
 *      --exam-id=16       Chọn đích danh ID đề thi muốn test (mặc định tự chọn đề xuất bản mới nhất)
 *      --wave-size=100    Số người bắn đồng thời mỗi đợt (100 = 100 người bấm cùng 1 giây; 25 = 4 đợt x 25 người)
 *      --keep-data        Giữ lại dữ liệu ca thi ảo sau khi chạy để vào UI Giáo viên xem trực quan
 *      --cleanup-only     Chỉ dọn dẹp dữ liệu loadtest còn sót lại từ các lần chạy trước
 */

const path = require("path");
const crypto = require("crypto");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const prisma = require("../src/config/db");
const { JWT_SECRET } = require("../src/config/security");
const {
  ensureExamVariantsSchema,
} = require("../src/helpers/examVariantSchema");

const LOADTEST_EMAIL_DOMAIN = "@loadtest.onlinequizz.local";
const LOADTEST_CLASS_PREFIX = "[LOADTEST]";
const LOADTEST_SESSION_PREFIX = "[LOADTEST]";

const parseCliArgs = (argv) => {
  const args = {
    users: 100,
    baseUrl: "http://localhost:3000",
    examId: null,
    waveSize: null,
    timeoutMs: 30000,
    keepData: false,
    cleanupOnly: false,
  };

  for (const raw of argv) {
    if (raw === "--keep-data") {
      args.keepData = true;
    } else if (raw === "--cleanup-only") {
      args.cleanupOnly = true;
    } else if (raw.startsWith("--users=")) {
      args.users = Math.max(
        1,
        Math.min(500, Number.parseInt(raw.split("=")[1], 10) || 100),
      );
    } else if (raw.startsWith("--base-url=")) {
      args.baseUrl = raw.slice("--base-url=".length).replace(/\/+$/, "");
    } else if (raw.startsWith("--exam-id=")) {
      const parsed = Number.parseInt(raw.split("=")[1], 10);
      if (Number.isInteger(parsed) && parsed > 0) args.examId = parsed;
    } else if (raw.startsWith("--wave-size=")) {
      const parsed = Number.parseInt(raw.split("=")[1], 10);
      if (Number.isInteger(parsed) && parsed > 0) args.waveSize = parsed;
    } else if (raw.startsWith("--timeout-ms=")) {
      const parsed = Number.parseInt(raw.split("=")[1], 10);
      if (Number.isInteger(parsed) && parsed >= 3000) args.timeoutMs = parsed;
    }
  }

  if (!args.waveSize) {
    args.waveSize = args.users;
  }
  return args;
};

const percentile = (sortedNumbers, p) => {
  if (!sortedNumbers.length) return 0;
  const idx = Math.min(
    sortedNumbers.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedNumbers.length) - 1),
  );
  return Math.round(sortedNumbers[idx]);
};

const summarizePhase = (name, records) => {
  const latencies = records.map((r) => r.latencyMs).sort((a, b) => a - b);
  const okCount = records.filter((r) => r.ok).length;
  const status429 = records.filter((r) => r.status === 429).length;
  const status5xx = records.filter(
    (r) => r.status >= 500 && r.status < 600,
  ).length;
  const status4xx = records.filter(
    (r) => r.status >= 400 && r.status < 500 && r.status !== 429,
  ).length;
  const networkErr = records.filter((r) => r.status === 0).length;
  const avg = latencies.length
    ? Math.round(latencies.reduce((sum, n) => sum + n, 0) / latencies.length)
    : 0;

  return {
    name,
    total: records.length,
    okCount,
    failCount: records.length - okCount,
    status429,
    status4xx,
    status5xx,
    networkErr,
    avgMs: avg,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: latencies.length ? Math.round(latencies[latencies.length - 1]) : 0,
    sampleErrors: records
      .filter((r) => !r.ok)
      .slice(0, 3)
      .map((r) => `HTTP ${r.status}: ${r.error || "Unknown"}`),
  };
};

const runInWaves = async (items, waveSize, workerFn) => {
  const results = new Array(items.length);
  for (let start = 0; start < items.length; start += waveSize) {
    const end = Math.min(items.length, start + waveSize);
    const slice = items.slice(start, end);
    const waveResults = await Promise.all(
      slice.map((item, offset) => workerFn(item, start + offset)),
    );
    for (let i = 0; i < waveResults.length; i++) {
      results[start + i] = waveResults[i];
    }
  }
  return results;
};

const apiRequest = async ({
  baseUrl,
  endpoint,
  method = "GET",
  token,
  body,
  timeoutMs = 30000,
}) => {
  const startedAt = performance.now();
  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "OnlineQuizz-LoadTest/1.0",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    const latencyMs = performance.now() - startedAt;
    const ok = res.ok && json?.success !== false;
    return {
      ok,
      status: res.status,
      latencyMs,
      data: json?.data ?? null,
      error: ok ? null : json?.message || text?.slice(0, 140) || res.statusText,
    };
  } catch (err) {
    const latencyMs = performance.now() - startedAt;
    return {
      ok: false,
      status: 0,
      latencyMs,
      data: null,
      error:
        err?.name === "TimeoutError"
          ? `Timeout > ${timeoutMs}ms`
          : err?.message || "Network error",
    };
  }
};

const cleanupLoadtestData = async () => {
  const [deletedSessions, deletedClasses, deletedUsers] = await Promise.all([
    prisma.exam_sessions.deleteMany({
      where: { name: { startsWith: LOADTEST_SESSION_PREFIX } },
    }),
    prisma.classes.deleteMany({
      where: { name: { startsWith: LOADTEST_CLASS_PREFIX } },
    }),
    prisma.users.deleteMany({
      where: { email: { endsWith: LOADTEST_EMAIL_DOMAIN } },
    }),
  ]);
  return {
    sessions: deletedSessions.count,
    classes: deletedClasses.count,
    users: deletedUsers.count,
  };
};

const formatRow = (cols, widths) =>
  cols.map((c, idx) => String(c).padEnd(widths[idx])).join(" | ");

const main = async () => {
  const args = parseCliArgs(process.argv.slice(2));
  const signingSecret = (process.env.JWT_SECRET || JWT_SECRET || "").trim();

  console.log(
    "========================================================================",
  );
  console.log("  ONLINEQUIZZ — KIỂM THỬ CHỊU TẢI (LOAD TEST) ĐỒNG THỜI");
  console.log(
    "========================================================================",
  );

  await ensureExamVariantsSchema();

  if (args.cleanupOnly) {
    const cleaned = await cleanupLoadtestData();
    console.log(
      `Đã dọn dẹp dữ liệu loadtest: ${cleaned.sessions} ca thi, ${cleaned.classes} lớp, ${cleaned.users} tài khoản ảo.`,
    );
    return;
  }

  const dbUrl = process.env.DATABASE_URL || "";
  let dbHost = "unknown";
  try {
    dbHost = new URL(dbUrl).host;
  } catch {
    dbHost = "unknown";
  }

  const isLocalDb = /^(localhost|127\.0\.0\.1|host\.docker\.internal)(:|$)/i.test(dbHost);
  const isLocalApi = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(args.baseUrl);

  console.log(`• Mục tiêu API   : ${args.baseUrl}`);
  console.log(`• Database đích  : ${dbHost}`);
  console.log(
    `• Số thí sinh    : ${args.users} học sinh (đồng thời ${args.waveSize} người/đợt)`,
  );
  console.log(`• Timeout/request: ${args.timeoutMs} ms`);
  console.log(
    `• Tự động dọn DB : ${args.keepData ? "KHÔNG (--keep-data)" : "CÓ (ngay sau khi test xong)"}`,
  );
  console.log(
    "------------------------------------------------------------------------",
  );

  if (isLocalDb && !isLocalApi) {
    throw new Error(
      `LỆCH DATABASE! Bạn đang gọi API Production (${args.baseUrl}) nhưng DATABASE_URL trong Backend/.env đang trỏ vào DB local (${dbHost}).\n` +
        `→ Cách 1 (Test Server thật trên Render + Neon): truyền đủ cả DATABASE_URL và JWT_SECRET từ Render Environment:\n` +
        `  DATABASE_URL="<DATABASE_URL_NEON_TREN_RENDER>" JWT_SECRET="<JWT_SECRET_TREN_RENDER>" node Backend/scripts/loadtest-100-students.js --users=${args.users} --base-url=${args.baseUrl}\n` +
        `→ Cách 2 (Test Local): bật Backend local (cd Backend && npm start) rồi đổi --base-url=http://localhost:3000`,
    );
  }

  // 0. Kiểm tra server sống & warm-up (quan trọng với Render Free hay sleep sau 15 phút)
  process.stdout.write("[Pha 0] Kiểm tra kết nối /api/health ... ");
  const health = await apiRequest({
    baseUrl: args.baseUrl,
    endpoint: "/api/health",
    timeoutMs: 60000,
  });
  if (!health.ok) {
    throw new Error(
      `Server mục tiêu (${args.baseUrl}/api/health) không sẵn sàng (HTTP ${health.status}: ${health.error}). Hãy bật Backend hoặc kiểm tra URL.`,
    );
  }
  console.log(`OK (${Math.round(health.latencyMs)} ms)`);

  // Dọn dữ liệu rác từ lần chạy cũ (nếu có) trước khi tạo mới
  await cleanupLoadtestData();

  // 1. Chọn đề thi đã xuất bản (ưu tiên đề chỉ định hoặc đề có nhiều mã đề)
  const targetExam = args.examId
    ? await prisma.exams.findFirst({
        where: { id: args.examId, archived_at: null },
        include: {
          exam_variants: { select: { id: true, variant_code: true } },
          _count: { select: { questions: true } },
        },
      })
    : await prisma.exams.findFirst({
        where: {
          is_public: true,
          archived_at: null,
          questions: { some: {} },
        },
        orderBy: [{ variant_count: "desc" }, { id: "desc" }],
        include: {
          exam_variants: { select: { id: true, variant_code: true } },
          _count: { select: { questions: true } },
        },
      });

  if (
    !targetExam ||
    !targetExam.teacher_id ||
    targetExam._count.questions === 0
  ) {
    throw new Error(
      "Không tìm thấy đề thi đã xuất bản nào có câu hỏi trong DB. Hãy tạo & xuất bản ít nhất 1 đề thi trước.",
    );
  }

  console.log(
    `[Pha 0] Đề thi được chọn: #${targetExam.id} "${targetExam.name}" (${targetExam.questions_per_variant || targetExam._count.questions} câu, ${targetExam.variant_count || 1} mã đề, ${targetExam.duration} phút)`,
  );

  // 2. Tạo 100 học sinh ảo + 1 lớp tạm + 1 ca thi tạm
  const setupStart = performance.now();
  const runTag = crypto.randomBytes(3).toString("hex");
  const dummyPasswordHash = await bcrypt.hash("LoadTest@OnlineQuizz2026!", 8);
  const emails = Array.from(
    { length: args.users },
    (_, i) =>
      `loadtest.sv${String(i + 1).padStart(3, "0")}.${runTag}${LOADTEST_EMAIL_DOMAIN}`,
  );

  await prisma.users.createMany({
    data: emails.map((email, idx) => ({
      email,
      password: dummyPasswordHash,
      first_name: `SV${String(idx + 1).padStart(3, "0")}`,
      last_name: "LoadTest",
      role: "student",
      is_active: true,
    })),
  });

  const testStudents = await prisma.users.findMany({
    where: { email: { in: emails } },
    orderBy: { id: "asc" },
    select: { id: true, email: true },
  });

  const joinCode = `LT${runTag.toUpperCase()}`.slice(0, 10);
  const testClass = await prisma.classes.create({
    data: {
      name: `${LOADTEST_CLASS_PREFIX} Lớp chịu tải ${args.users} SV (${runTag})`,
      teacher_id: targetExam.teacher_id,
      join_code: joinCode,
    },
  });

  await prisma.class_student.createMany({
    data: testStudents.map((s) => ({
      class_id: testClass.id,
      student_id: s.id,
    })),
  });

  const now = new Date();
  const testSession = await prisma.exam_sessions.create({
    data: {
      teacher_id: targetExam.teacher_id,
      exam_id: targetExam.id,
      name: `${LOADTEST_SESSION_PREFIX} Ca thi chịu tải ${args.users} thí sinh (${runTag})`,
      start_time: new Date(now.getTime() - 2 * 60 * 1000),
      end_time: new Date(
        now.getTime() + Math.max(60, targetExam.duration + 30) * 60 * 1000,
      ),
      show_answers: true,
      answer_view_mode: "after_submit",
      is_shuffled: true,
      max_attempts: 1,
      note: "Ca thi tạm sinh tự động phục vụ kiểm thử chịu tải.",
    },
  });

  await prisma.session_classes.create({
    data: {
      session_id: testSession.id,
      class_id: testClass.id,
    },
  });

  const virtualUsers = testStudents.map((s) => ({
    userId: s.id,
    email: s.email,
    token: jwt.sign({ userID: s.id, role: "student" }, signingSecret, {
      expiresIn: "30m",
    }),
    participantId: null,
    variantCode: null,
    questions: [],
    chosenAnswers: [],
  }));

  console.log(
    `[Pha 0] Đã khởi tạo ${virtualUsers.length} tài khoản ảo + ca thi #${testSession.id} trong ${Math.round(performance.now() - setupStart)} ms.`,
  );

  const phaseSummaries = [];

  try {
    // Kiểm tra nhanh chữ ký JWT bằng học sinh #1 trước khi thả toàn bộ 100 học sinh
    const probe = await apiRequest({
      baseUrl: args.baseUrl,
      endpoint: `/api/student/sessions/${testSession.id}`,
      token: virtualUsers[0].token,
      timeoutMs: args.timeoutMs,
    });
    if (probe.status === 401) {
      throw new Error(
        `JWT_SECRET hiện tại không khớp với server ${args.baseUrl} (HTTP 401: ${probe.error}).\n` +
          `→ Nếu test trên Render, hãy truyền đúng JWT_SECRET từ Render Environment:\n` +
          `  DATABASE_URL="<DATABASE_URL_NEON>" JWT_SECRET="<JWT_SECRET_TREN_RENDER>" node Backend/scripts/loadtest-100-students.js --users=${args.users} --base-url=${args.baseUrl}`,
      );
    }
    if (!probe.ok) {
      throw new Error(
        `Pre-flight học sinh #1 thất bại (HTTP ${probe.status}: ${probe.error}). Kiểm tra lại DATABASE_URL có trùng với DB mà server ${args.baseUrl} đang kết nối không.`,
      );
    }

    // =========================================================================
    // PHA 1A: 100 học sinh mở màn chuẩn bị ca thi đồng loạt
    // =========================================================================
    console.log(
      `\n[Pha 1A] ${args.users} học sinh cùng mở trang chuẩn bị ca thi (GET /sessions/${testSession.id}) ...`,
    );
    const p1aRecords = await runInWaves(virtualUsers, args.waveSize, (vu) =>
      apiRequest({
        baseUrl: args.baseUrl,
        endpoint: `/api/student/sessions/${testSession.id}`,
        token: vu.token,
        timeoutMs: args.timeoutMs,
      }),
    );
    phaseSummaries.push(
      summarizePhase("1A. Mở trang chuẩn bị ca thi", p1aRecords),
    );

    // =========================================================================
    // PHA 1B: 100 học sinh bấm "Bắt đầu làm bài" CÙNG 1 THỜI ĐIỂM (Thundering Herd)
    // =========================================================================
    console.log(
      `[Pha 1B] ${args.users} học sinh bấm "Bắt đầu làm bài" đồng loạt (POST /sessions/${testSession.id}/start) ...`,
    );
    const p1bRecords = await runInWaves(
      virtualUsers,
      args.waveSize,
      async (vu) => {
        const res = await apiRequest({
          baseUrl: args.baseUrl,
          endpoint: `/api/student/sessions/${testSession.id}/start`,
          method: "POST",
          token: vu.token,
          body: {},
          timeoutMs: args.timeoutMs,
        });
        if (res.ok && res.data?.participantId) {
          vu.participantId = res.data.participantId;
          vu.variantCode = res.data.variantCode || null;
          vu.questions = Array.isArray(res.data.questions)
            ? res.data.questions
            : [];
          // Chọn ngẫu nhiên 1 đáp án cho mỗi câu hỏi
          vu.chosenAnswers = vu.questions
            .map((q) => {
              const opts = Array.isArray(q.answers) ? q.answers : [];
              if (opts.length === 0) return null;
              const pick = opts[Math.floor(Math.random() * opts.length)];
              return { questionId: q.id, answerId: pick.id };
            })
            .filter(Boolean);
        }
        return res;
      },
    );
    phaseSummaries.push(
      summarizePhase("1B. Bắt đầu thi (Start & phát mã đề)", p1bRecords),
    );

    const startedUsers = virtualUsers.filter((vu) => vu.participantId !== null);

    // =========================================================================
    // PHA 2: 100 học sinh tự động lưu bài nửa đầu đề thi (sync-answers đợt 1)
    // =========================================================================
    console.log(
      `[Pha 2]  ${startedUsers.length} học sinh đồng bộ đáp án nửa đầu bài (POST /sync-answers #1) ...`,
    );
    const p2Records = await runInWaves(startedUsers, args.waveSize, (vu) => {
      const mid = Math.max(1, Math.ceil(vu.chosenAnswers.length / 2));
      return apiRequest({
        baseUrl: args.baseUrl,
        endpoint: `/api/student/participants/${vu.participantId}/sync-answers`,
        method: "POST",
        token: vu.token,
        body: { answers: vu.chosenAnswers.slice(0, mid) },
        timeoutMs: args.timeoutMs,
      });
    });
    phaseSummaries.push(
      summarizePhase("2. Auto-save đáp án (đợt 1)", p2Records),
    );

    // =========================================================================
    // PHA 3: 100 học sinh tự động lưu bài nửa sau đề thi (sync-answers đợt 2)
    // =========================================================================
    console.log(
      `[Pha 3]  ${startedUsers.length} học sinh đồng bộ đáp án nửa sau bài (POST /sync-answers #2) ...`,
    );
    const p3Records = await runInWaves(startedUsers, args.waveSize, (vu) => {
      const mid = Math.max(1, Math.ceil(vu.chosenAnswers.length / 2));
      return apiRequest({
        baseUrl: args.baseUrl,
        endpoint: `/api/student/participants/${vu.participantId}/sync-answers`,
        method: "POST",
        token: vu.token,
        body: { answers: vu.chosenAnswers.slice(mid) },
        timeoutMs: args.timeoutMs,
      });
    });
    phaseSummaries.push(
      summarizePhase("3. Auto-save đáp án (đợt 2)", p3Records),
    );

    // =========================================================================
    // PHA 4A: 100 học sinh nộp bài ĐỒNG LOẠT (Submit Spike)
    // =========================================================================
    console.log(
      `[Pha 4A] ${startedUsers.length} học sinh nộp bài & chấm điểm đồng loạt (POST /submit) ...`,
    );
    const p4aRecords = await runInWaves(startedUsers, args.waveSize, (vu) =>
      apiRequest({
        baseUrl: args.baseUrl,
        endpoint: `/api/student/participants/${vu.participantId}/submit`,
        method: "POST",
        token: vu.token,
        body: { answers: vu.chosenAnswers, submitReason: "manual" },
        timeoutMs: args.timeoutMs,
      }),
    );
    phaseSummaries.push(
      summarizePhase("4A. Nộp bài & chấm điểm tự động", p4aRecords),
    );

    // =========================================================================
    // PHA 4B: 100 học sinh cùng mở trang Kết quả + Bảng xếp hạng ngay sau khi nộp
    // =========================================================================
    console.log(
      `[Pha 4B] ${startedUsers.length} học sinh xem chi tiết kết quả & bảng xếp hạng ...`,
    );
    const p4bResultRecords = await runInWaves(
      startedUsers,
      args.waveSize,
      (vu) =>
        apiRequest({
          baseUrl: args.baseUrl,
          endpoint: `/api/student/results/${vu.participantId}`,
          token: vu.token,
          timeoutMs: args.timeoutMs,
        }),
    );
    phaseSummaries.push(
      summarizePhase("4B. Tải chi tiết kết quả bài thi", p4bResultRecords),
    );

    const p4cLeaderboardRecords = await runInWaves(
      startedUsers,
      args.waveSize,
      (vu) =>
        apiRequest({
          baseUrl: args.baseUrl,
          endpoint: `/api/student/leaderboard?period=session&sessionId=${testSession.id}`,
          token: vu.token,
          timeoutMs: args.timeoutMs,
        }),
    );
    phaseSummaries.push(
      summarizePhase("4C. Tải bảng xếp hạng ca thi", p4cLeaderboardRecords),
    );

    // =========================================================================
    // PHA 5: Kiểm tra toàn vẹn dữ liệu trong PostgreSQL (Neon)
    // =========================================================================
    const dbParticipants = await prisma.exam_participants.findMany({
      where: { session_id: testSession.id },
      include: {
        exam_variants: { select: { variant_code: true } },
        _count: { select: { participant_answer: true } },
      },
    });
    const submittedInDb = dbParticipants.filter(
      (p) => p.status === "submitted" && p.score !== null,
    ).length;
    const totalSavedAnswersInDb = dbParticipants.reduce(
      (sum, p) => sum + (p._count?.participant_answer || 0),
      0,
    );
    const expectedQuestionCount =
      targetExam.questions_per_variant || targetExam._count.questions;

    const variantDist = new Map();
    for (const p of dbParticipants) {
      const code = p.exam_variants?.variant_code || "Đề chung";
      variantDist.set(code, (variantDist.get(code) || 0) + 1);
    }

    // In báo cáo tổng hợp
    console.log(
      "\n========================================================================",
    );
    console.log("  KẾT QUẢ KIỂM THỬ CHỊU TẢI (BÁO CÁO CHI TIẾT)");
    console.log(
      "========================================================================",
    );
    const widths = [38, 9, 5, 5, 5, 7, 7, 7, 7];
    console.log(
      formatRow(
        [
          "Giai đoạn (Phase)",
          "OK/Tổng",
          "429",
          "5xx",
          "Net",
          "Avg",
          "P50",
          "P95",
          "Max",
        ],
        widths,
      ),
    );
    console.log("-".repeat(widths.reduce((a, b) => a + b + 3, -3)));

    let grandTotal = 0;
    let grandOk = 0;
    let grand429 = 0;
    let grand5xx = 0;
    let grandNet = 0;
    let worstP95 = 0;

    for (const s of phaseSummaries) {
      grandTotal += s.total;
      grandOk += s.okCount;
      grand429 += s.status429;
      grand5xx += s.status5xx;
      grandNet += s.networkErr;
      if (s.p95Ms > worstP95) worstP95 = s.p95Ms;

      console.log(
        formatRow(
          [
            s.name.slice(0, 38),
            `${s.okCount}/${s.total}`,
            s.status429,
            s.status5xx,
            s.networkErr,
            `${s.avgMs}ms`,
            `${s.p50Ms}ms`,
            `${s.p95Ms}ms`,
            `${s.maxMs}ms`,
          ],
          widths,
        ),
      );
      if (s.sampleErrors.length > 0) {
        console.log(`   ↳ Lỗi mẫu: ${s.sampleErrors.join(" | ")}`);
      }
    }

    const successRate =
      grandTotal > 0 ? ((grandOk / grandTotal) * 100).toFixed(2) : "0.00";
    console.log(
      "------------------------------------------------------------------------",
    );
    console.log(
      `• Tổng số request thực thi : ${grandTotal} (${grandOk} thành công — ${successRate}%)`,
    );
    console.log(
      `• Lỗi Rate Limit (HTTP 429): ${grand429} (Kiểm chứng chống chặn nhầm 100 SV chung 1 IP Wi-Fi)`,
    );
    console.log(`• Lỗi Server (HTTP 5xx)    : ${grand5xx}`);
    console.log(`• Lỗi Timeout / Mạng       : ${grandNet}`);
    console.log(
      `• Toàn vẹn DB (submitted)  : ${submittedInDb}/${args.users} bài thi đã chấm điểm xong`,
    );
    console.log(
      `• Tổng đáp án đã lưu DB    : ${totalSavedAnswersInDb} / ${args.users * expectedQuestionCount} câu trả lời`,
    );
    if (variantDist.size > 0) {
      const distText = Array.from(variantDist.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([code, cnt]) => `${code}: ${cnt} SV`)
        .join(" | ");
      console.log(`• Phân bổ mã đề            : ${distText}`);
    }

    const passed =
      grandOk === grandTotal &&
      grand429 === 0 &&
      grand5xx === 0 &&
      grandNet === 0 &&
      submittedInDb === args.users;

    console.log(
      "------------------------------------------------------------------------",
    );
    if (passed && worstP95 <= 5000) {
      console.log(
        `=> KẾT LUẬN: ĐẠT (PASS) — Hệ thống chịu tải trọn vẹn ${args.users} thí sinh đồng thời (P95 cao nhất: ${worstP95} ms).`,
      );
    } else if (passed) {
      console.log(
        `=> KẾT LUẬN: ĐẠT CÓ LƯU Ý — 100% bài thi hợp lệ (${submittedInDb}/${args.users}), không lỗi 429/5xx, nhưng độ trễ P95 cao (${worstP95} ms) do giới hạn tài nguyên gói Free.`,
      );
    } else {
      console.log(
        `=> KẾT LUẬN: CẦN TỐI ƯU — Tỷ lệ thành công ${successRate}%, DB lưu ${submittedInDb}/${args.users} bài (429: ${grand429}, 5xx: ${grand5xx}, Net: ${grandNet}).`,
      );
    }
    console.log(
      "========================================================================\n",
    );
  } finally {
    if (args.keepData) {
      console.log(
        `[Giữ dữ liệu] Bạn có thể xem ca thi #${testSession.id} trên giao diện Giáo viên. Khi xong chạy:\n` +
          `  node Backend/scripts/loadtest-100-students.js --cleanup-only`,
      );
    } else {
      const cleaned = await cleanupLoadtestData();
      console.log(
        `[Dọn dẹp tự động] Đã xóa sạch dữ liệu ảo: ${cleaned.sessions} ca thi, ${cleaned.classes} lớp, ${cleaned.users} tài khoản loadtest.`,
      );
    }
  }
};

main()
  .catch((err) => {
    console.error("\n[LOADTEST ERROR]", err?.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
