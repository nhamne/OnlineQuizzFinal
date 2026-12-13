const ApiError = require("./apiError");

const ANSWER_VIEW_MODES = {
  NEVER: "never",
  AFTER_SUBMIT: "after_submit",
  AFTER_SESSION_END: "after_session_end",
};

const VALID_ANSWER_VIEW_MODES = new Set(Object.values(ANSWER_VIEW_MODES));
const MAX_FINITE_ATTEMPTS = 20;

const ANSWER_VIEW_MODE_LABELS = {
  [ANSWER_VIEW_MODES.NEVER]: "Ẩn đáp án",
  [ANSWER_VIEW_MODES.AFTER_SUBMIT]: "Hiển thị ngay sau khi nộp bài",
  [ANSWER_VIEW_MODES.AFTER_SESSION_END]: "Hiển thị sau khi ca thi kết thúc",
};

/**
 * Chuẩn hóa chế độ hiển thị đáp án từ bản ghi exam_sessions (tương thích ngược với cột show_answers cũ).
 */
const resolveAnswerViewMode = (session) => {
  const rawMode =
    typeof session?.answer_view_mode === "string"
      ? session.answer_view_mode.trim()
      : "";

  if (VALID_ANSWER_VIEW_MODES.has(rawMode)) {
    if (rawMode === ANSWER_VIEW_MODES.NEVER && session?.show_answers === true) {
      return ANSWER_VIEW_MODES.AFTER_SUBMIT;
    }
    return rawMode;
  }

  return session?.show_answers
    ? ANSWER_VIEW_MODES.AFTER_SUBMIT
    : ANSWER_VIEW_MODES.NEVER;
};

/**
 * Chuẩn hóa giá trị chế độ hiển thị đáp án từ request payload của giáo viên.
 */
const parseAnswerViewModePayload = (payload, fallbackMode = ANSWER_VIEW_MODES.NEVER) => {
  if (typeof payload?.answerViewMode === "string" && payload.answerViewMode.trim()) {
    const mode = payload.answerViewMode.trim();
    if (!VALID_ANSWER_VIEW_MODES.has(mode)) {
      throw new ApiError(400, "Chế độ hiển thị đáp án không hợp lệ");
    }
    return mode;
  }

  if (payload?.showAnswers !== undefined) {
    return Boolean(payload.showAnswers)
      ? ANSWER_VIEW_MODES.AFTER_SUBMIT
      : ANSWER_VIEW_MODES.NEVER;
  }

  return VALID_ANSWER_VIEW_MODES.has(fallbackMode)
    ? fallbackMode
    : ANSWER_VIEW_MODES.NEVER;
};

/**
 * Kiểm tra tại thời điểm `now`, học sinh có được phép xem đáp án đúng của ca thi hay không.
 */
const canStudentViewAnswers = (session, now = new Date()) => {
  const mode = resolveAnswerViewMode(session);
  if (mode === ANSWER_VIEW_MODES.AFTER_SUBMIT) {
    return true;
  }
  if (mode === ANSWER_VIEW_MODES.AFTER_SESSION_END) {
    if (!session?.end_time) return false;
    return now.getTime() >= new Date(session.end_time).getTime();
  }
  return false;
};

const getAnswerViewModeLabel = (mode) =>
  ANSWER_VIEW_MODE_LABELS[mode] || ANSWER_VIEW_MODE_LABELS[ANSWER_VIEW_MODES.NEVER];

/**
 * Chuẩn hóa số lần làm bài tối đa:
 * - 1: Chỉ được làm 1 lần (không thi lại)
 * - 2..20: Cho phép thi lại tối đa N lần
 * - 0: Không giới hạn số lần làm bài (dành cho ôn luyện)
 */
const parseMaxAttemptsPayload = (payload) => {
  const allowRetake = Boolean(payload?.allowRetake);
  if (!allowRetake) {
    return 1;
  }

  const isUnlimited =
    payload?.isUnlimitedAttempts === true ||
    payload?.unlimitedAttempts === true ||
    Number(payload?.maxAttempts) === 0;

  if (isUnlimited) {
    return 0;
  }

  if (payload?.maxAttempts === undefined || payload?.maxAttempts === null || payload?.maxAttempts === "") {
    return 2;
  }

  const parsed = Number(payload.maxAttempts);
  if (!Number.isInteger(parsed) || parsed < 2 || parsed > MAX_FINITE_ATTEMPTS) {
    throw new ApiError(
      400,
      `Số lần làm bài tối đa phải là số nguyên từ 2 đến ${MAX_FINITE_ATTEMPTS} (hoặc chọn Không giới hạn)`,
    );
  }

  return parsed;
};

const isUnlimitedAttempts = (maxAttempts) => Number(maxAttempts) === 0;

const hasRemainingAttempts = (submittedCount, maxAttempts) => {
  const normalizedMax = maxAttempts === null || maxAttempts === undefined ? 1 : Number(maxAttempts);
  if (normalizedMax === 0) return true;
  return submittedCount < normalizedMax;
};

module.exports = {
  ANSWER_VIEW_MODES,
  VALID_ANSWER_VIEW_MODES,
  MAX_FINITE_ATTEMPTS,
  resolveAnswerViewMode,
  parseAnswerViewModePayload,
  canStudentViewAnswers,
  getAnswerViewModeLabel,
  parseMaxAttemptsPayload,
  isUnlimitedAttempts,
  hasRemainingAttempts,
};
