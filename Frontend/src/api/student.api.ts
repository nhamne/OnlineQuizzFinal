import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_STUDENT_BASE = `${API_BASE}/student`

export interface StudentClassDto {
  id: number
  nameClass: string
  code: string
  joinDate: string
  joinedAt: string | null
  nameTeacher: string
  quantitySession: number
  nameSessionRecent: string
  timeSessionRecent: string
  statusSessionRecent: string
}

export interface StudentClassDetailDto {
  id: number
  nameClass: string
  code: string
  nameTeacher: string
  teacherEmail: string
  joinDate: string
  quantitySession: number
  students: {
    id: number
    studentCode: string
    name: string
    email: string
    joinDate: string
    isCurrentUser: boolean
  }[]
  sessions: {
    id: number
    title: string
    status: string
    statusKey: 'upcoming' | 'ongoing' | 'finished'
    duration: string
    questionCount: number
    startTime: string
    myScore: number | null
    myResultId: number | null
  }[]
}

export interface StudentSessionItemDto {
  id: number
  nameSession: string
  examName: string
  subjectName: string
  nameClass: string
  startAt: string
  finishAt: string
  startTimeIso: string
  endTimeIso: string
  time: number
  questionCount: number
  hasPassword: boolean
  maxAttempts: number
  isUnlimitedAttempts?: boolean
  attemptsUsed: number
  status: 'upcoming' | 'ongoing' | 'finished'
  statusLabel: string
  inProgressParticipantId: number | null
  latestScore: number | null
  latestResultId: number | null
}

export interface StudentSessionDetailDto extends StudentSessionItemDto {
  note: string
  canStart: boolean
  attempts: {
    id: number
    attemptNumber: number
    score: number
    submittedAt: string
  }[]
}

export interface StudentTakeExamDataDto {
  participantId: number
  sessionId: number
  examTitle: string
  variantCode?: string | null
  className: string
  studentName: string
  duration: number
  remainingSeconds: number
  serverNow?: number
  expiresAt?: number
  violationCount: number
  savedAnswers: Record<number, number>
  questions: {
    id: number
    content: string
    points: number
    answers: { id: number; content: string }[]
  }[]
}

export interface StudentSyncAnswersResponseDto {
  synced: boolean
  status: string
  savedCount: number
  remainingSeconds: number
  serverNow: number
  expiresAt: number
}

export interface StudentDashboardDto {
  classes: { key: string; name: string }[]
  chart: {
    categories: string[]
    scores: number[]
  }
  recentSessions: StudentSessionItemDto[]
}

export interface StudentResultsDto {
  completion: {
    completed: number
    total: number
    percent: number
  }
  chart: {
    categories: string[]
    studentScores: number[]
    classAverages: number[]
  }
  subjects: string[]
  results: {
    id: number
    sessionId: number
    title: string
    subject: string
    className: string
    score: number
    progress: number
    attemptNumber: number
    violationCount?: number
    submittedAt: string
  }[]
}

export interface StudentResultDetailDto {
  examInfo: {
    id: number
    sessionId?: number
    code: string
    examCode: string
    variantCode?: string | null
    title: string
    subject: string
    className: string
    studentName: string
    teacher: string
    submittedAt: string
    duration: string
    score: number
    grade: string
    showAnswers: boolean
    answerViewMode?: 'never' | 'after_submit' | 'after_session_end'
    sessionEnded?: boolean
    sessionEndTime?: string
    violationCount: number
  }
  questions: {
    id: number
    questionNumber: number
    score: number
    content: string
    options: { id: string; content: string }[]
    selectedAnswer: string
    correctAnswer: string
    isCorrect: boolean | null
  }[]
}

const parseStudentResponse = async (response: Response, fallbackError: string) => {
  const text = await response.text()
  let data: any = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(
      `Máy chủ phản hồi không đúng định dạng (${response.status} ${response.statusText || 'Error'})`,
    )
  }
  if (!response.ok) {
    throw new Error(data.message || `${fallbackError} (Mã lỗi ${response.status})`)
  }
  return data
}

export const getStudentDashboardApi = async (classId = 'all'): Promise<StudentDashboardDto> => {
  const qs = classId && classId !== 'all' ? `?classId=${encodeURIComponent(classId)}` : ''
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/dashboard${qs}`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải dữ liệu tổng quan')
  return result.data
}

export const getStudentClassesApi = async (): Promise<StudentClassDto[]> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/classes`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải danh sách lớp học')
  return result.data || []
}

export const joinStudentClassApi = async (joinCode: string): Promise<{ id: number; nameClass: string }> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/classes/join`, {
    method: 'POST',
    body: JSON.stringify({ joinCode }),
  })
  const result = await parseStudentResponse(response, 'Tham gia lớp học thất bại')
  return result.data
}

export const getStudentClassDetailApi = async (id: number): Promise<StudentClassDetailDto> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/classes/${id}`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải chi tiết lớp học')
  return result.data
}

export const getStudentSessionsApi = async (): Promise<StudentSessionItemDto[]> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/sessions`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải danh sách ca thi')
  return result.data || []
}

export const getStudentSessionDetailApi = async (id: number): Promise<StudentSessionDetailDto> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/sessions/${id}`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải thông tin ca thi')
  return result.data
}

let prefetchedExamStart: { sessionId: number; data: StudentTakeExamDataDto; at: number } | null =
  null

export const stashPrefetchedExamStart = (data: StudentTakeExamDataDto) => {
  prefetchedExamStart = { sessionId: data.sessionId, data, at: Date.now() }
}

export const consumePrefetchedExamStart = (sessionId: number): StudentTakeExamDataDto | null => {
  if (!prefetchedExamStart) return null
  const current = prefetchedExamStart
  prefetchedExamStart = null
  if (current.sessionId === sessionId && Date.now() - current.at < 30_000) {
    return current.data
  }
  return null
}

export const startStudentSessionApi = async (
  sessionId: number,
  password?: string,
): Promise<StudentTakeExamDataDto> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/sessions/${sessionId}/start`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
  const result = await parseStudentResponse(response, 'Không thể vào phòng thi')
  return result.data
}

export const saveStudentAnswerApi = async (
  participantId: number,
  questionId: number,
  answerId: number,
): Promise<void> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/participants/${participantId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ questionId, answerId }),
  })
  await parseStudentResponse(response, 'Lưu đáp án thất bại')
}

export const syncStudentAnswersApi = async (
  participantId: number,
  answers: { questionId: number; answerId: number }[],
): Promise<StudentSyncAnswersResponseDto> => {
  const response = await fetchWithAuth(
    `${API_STUDENT_BASE}/participants/${participantId}/sync-answers`,
    {
      method: 'POST',
      body: JSON.stringify({ answers }),
    },
  )
  const result = await parseStudentResponse(response, 'Đồng bộ bài làm thất bại')
  return result.data
}

export interface StudentIntegrityEventPayload {
  eventType:
    | 'network_offline'
    | 'network_online'
    | 'devtools_blocked'
    | 'exam_resumed'
    | 'fullscreen_exit'
  title?: string
  detail?: string
  metadata?: Record<string, any>
  clientTimestamp?: string
}

export const recordStudentViolationApi = async (
  participantId: number,
  details?: { eventType?: 'tab_switch' | 'window_blur' | 'split_screen' | 'violation'; reason?: string },
): Promise<{ violationCount: number }> => {
  const response = await fetchWithAuth(
    `${API_STUDENT_BASE}/participants/${participantId}/violation`,
    {
      method: 'POST',
      body: JSON.stringify(details || {}),
    },
  )
  const result = await parseStudentResponse(response, 'Ghi nhận vi phạm thất bại')
  return result.data || { violationCount: 0 }
}

export const logStudentIntegrityEventsApi = async (
  participantId: number,
  events: StudentIntegrityEventPayload[],
): Promise<void> => {
  if (!events.length) return
  const response = await fetchWithAuth(
    `${API_STUDENT_BASE}/participants/${participantId}/integrity-events`,
    {
      method: 'POST',
      body: JSON.stringify({ events }),
    },
  )
  await parseStudentResponse(response, 'Ghi nhận nhật ký phiên thi thất bại')
}

export const submitStudentExamApi = async (
  participantId: number,
  answers: { questionId: number; answerId: number }[],
  submitReason: 'manual' | 'timeout' | 'max_violations' = 'manual',
): Promise<{ participantId: number; score: number }> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/participants/${participantId}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers, submitReason }),
  })
  const result = await parseStudentResponse(response, 'Nộp bài thi thất bại')
  return result.data
}

export const getStudentResultsApi = async (): Promise<StudentResultsDto> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/results`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải kết quả thi')
  return result.data
}

export const getStudentResultDetailApi = async (id: number): Promise<StudentResultDetailDto> => {
  const response = await fetchWithAuth(`${API_STUDENT_BASE}/results/${id}`, { method: 'GET' })
  const result = await parseStudentResponse(response, 'Không thể tải chi tiết bài thi')
  return result.data
}
