import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_SESSION_BASE = `${API_BASE}/sessions`

export type AnswerViewMode = 'never' | 'after_submit' | 'after_session_end'

export interface SessionItemDto {
  id: number
  nameSession: string
  examId: number | null
  examName: string
  duration: number
  questionCount: number
  variantCount?: number
  subjectId: number | null
  subjectName: string
  classIds: number[]
  nameClass: string
  password: string
  startTime: string
  endTime: string
  showAnswers: boolean
  answerViewMode?: AnswerViewMode
  answerViewModeLabel?: string
  canViewAnswersNow?: boolean
  isShuffled: boolean
  maxAttempts: number
  isUnlimitedAttempts?: boolean
  allowRetake: boolean
  note: string
  status: 'Sắp diễn ra' | 'Đang diễn ra' | 'Đã kết thúc'
  statusKey: 'upcoming' | 'running' | 'finished'
  totalStudents: number
  submittedCount: number
  participantCount: number
  notifiedStudentCount?: number
  notificationSummary?: {
    notifiedStudentCount: number
    emailScheduled: boolean
    emailProvider: string | null
  }
}

export interface SessionFormOptionsDto {
  subjects: { id: number; name: string }[]
  exams: {
    id: number
    name: string
    subjectId: number | null
    duration: number
    isPublic: boolean
    questionCount: number
    variantCount?: number
  }[]
  classes: { id: number; name: string; studentCount: number }[]
}

export interface SessionStudentDto {
  id: number
  participantId: number | null
  variantCode?: string | null
  name: string
  email: string
  className: string
  status: string
  countViolation: number
  score: number | null
  startAt: string | null
  submittedAt: string | null
}

export interface SessionDetailDto extends SessionItemDto {
  variantDistribution?: { code: string; count: number }[]
  students: SessionStudentDto[]
  stats: {
    totalStudents: number
    submittedStudents: number
    activeStudents: number
  }
}

export interface SaveSessionPayload {
  name: string
  examId: number
  classIds: number[]
  startTime: string
  endTime: string
  password?: string
  showAnswers?: boolean
  answerViewMode: AnswerViewMode
  isShuffled: boolean
  allowRetake: boolean
  maxAttempts?: number
  isUnlimitedAttempts?: boolean
  note?: string
  sendEmailNotification?: boolean
}

const parseSessionResponse = async (response: Response, fallbackError: string) => {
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

export const getSessionsApi = async (): Promise<SessionItemDto[]> => {
  const response = await fetchWithAuth(API_SESSION_BASE, { method: 'GET' })
  const result = await parseSessionResponse(response, 'Không thể tải danh sách ca thi')
  return result.data || []
}

export const getSessionFormOptionsApi = async (): Promise<SessionFormOptionsDto> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/form-options`, { method: 'GET' })
  const result = await parseSessionResponse(response, 'Không thể tải dữ liệu tạo ca thi')
  return result.data || { subjects: [], exams: [], classes: [] }
}

export const getSessionDetailApi = async (id: number): Promise<SessionDetailDto> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${id}`, { method: 'GET' })
  const result = await parseSessionResponse(response, 'Không thể tải chi tiết ca thi')
  return result.data
}

export const createSessionApi = async (payload: SaveSessionPayload): Promise<SessionItemDto> => {
  const response = await fetchWithAuth(API_SESSION_BASE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseSessionResponse(response, 'Tạo ca thi thất bại')
  return result.data
}

export const updateSessionApi = async (
  id: number,
  payload: SaveSessionPayload,
): Promise<SessionItemDto> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseSessionResponse(response, 'Cập nhật ca thi thất bại')
  return result.data
}

export const updateSessionAnswerVisibilityApi = async (
  id: number,
  answerViewMode: AnswerViewMode,
): Promise<{ data: SessionItemDto; message: string }> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${id}/answer-visibility`, {
    method: 'PATCH',
    body: JSON.stringify({ answerViewMode }),
  })
  const result = await parseSessionResponse(response, 'Cập nhật chế độ xem đáp án thất bại')
  return {
    data: result.data,
    message: result.message || 'Đã cập nhật chế độ xem đáp án!',
  }
}

export const deleteSessionApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${id}`, { method: 'DELETE' })
  await parseSessionResponse(response, 'Xóa ca thi thất bại')
}

export type SessionParticipantBulkAction = 'suspend' | 'reset_attempt' | 'reset_violations'

export interface IntegrityAnomalyDto {
  code: string
  severity: 'info' | 'warning' | 'danger'
  label: string
}

export interface IntegrityEventCountsDto {
  total: number
  anomalies: number
  violations: number
  saves: number
  disconnects: number
  resumes: number
  answers?: number
  answerChanges?: number
}

export interface IntegritySessionMetaDto {
  id: number
  name: string
  examName: string
  subjectName: string
  classNames: string
  duration: number
  questionCount: number
  startTime: string
  endTime: string
}

export interface SessionIntegrityParticipantDto {
  participantId: number
  studentId: number | null
  studentName: string
  studentEmail: string
  attemptNumber: number
  status: string
  statusKey: string
  score: number | null
  answeredCount: number
  correctCount: number
  startAt: string | null
  submittedAt: string | null
  durationSeconds: number | null
  durationLabel: string
  integrityScore: number
  riskLevel: 'normal' | 'warning' | 'high'
  riskLabel: string
  anomalies: IntegrityAnomalyDto[]
  counts: IntegrityEventCountsDto
  isSyntheticFallback: boolean
}

export interface SessionIntegrityOverviewDto {
  session: IntegritySessionMetaDto
  summary: {
    totalParticipants: number
    highRiskCount: number
    warningCount: number
    normalCount: number
    avgIntegrityScore: number
  }
  participants: SessionIntegrityParticipantDto[]
}

export interface IntegrityTimelineEventDto {
  id: number
  eventType: string
  category: 'lifecycle' | 'save' | 'answer' | 'network' | 'anomaly' | 'teacher'
  severity: 'info' | 'success' | 'warning' | 'danger'
  title: string
  detail: string | null
  metadata: Record<string, any> | null
  timestamp: string
  offsetSeconds: number
  offsetLabel: string
}

export interface ParticipantIntegrityTimelineDto {
  session: IntegritySessionMetaDto
  participant: {
    participantId: number
    studentId: number | null
    studentName: string
    studentEmail: string
    attemptNumber: number
    status: string
    statusKey: string
    score: number | null
    violationCount: number
    answeredCount: number
    correctCount: number
    startAt: string | null
    submittedAt: string | null
    durationSeconds: number | null
    durationLabel: string
  }
  integrity: {
    score: number
    riskLevel: 'normal' | 'warning' | 'high'
    riskLabel: string
    anomalies: IntegrityAnomalyDto[]
    counts: IntegrityEventCountsDto
  }
  isSyntheticFallback: boolean
  events: IntegrityTimelineEventDto[]
}

export const getSessionIntegrityApi = async (
  sessionId: number,
): Promise<SessionIntegrityOverviewDto> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${sessionId}/integrity`, {
    method: 'GET',
  })
  const result = await parseSessionResponse(response, 'Không thể tải dữ liệu toàn vẹn ca thi')
  return result.data
}

export const getParticipantIntegrityApi = async (
  sessionId: number,
  participantId: number,
): Promise<ParticipantIntegrityTimelineDto> => {
  const response = await fetchWithAuth(
    `${API_SESSION_BASE}/${sessionId}/integrity/${participantId}`,
    { method: 'GET' },
  )
  const result = await parseSessionResponse(response, 'Không thể tải dòng thời gian bài thi')
  return result.data
}

export const sessionParticipantActionApi = async (
  sessionId: number,
  action: SessionParticipantBulkAction,
  studentIds: number[],
): Promise<{ affectedCount: number; message: string }> => {
  const response = await fetchWithAuth(`${API_SESSION_BASE}/${sessionId}/participants/action`, {
    method: 'POST',
    body: JSON.stringify({ action, studentIds }),
  })
  const result = await parseSessionResponse(response, 'Thao tác thất bại')
  return {
    affectedCount: result.data?.affectedCount ?? 0,
    message: result.message || 'Thao tác thành công!',
  }
}
