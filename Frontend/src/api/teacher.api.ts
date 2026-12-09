import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_TEACHER_BASE = `${API_BASE}/teacher`

export interface TeacherDashboardDto {
  stats: {
    totalClasses: number
    totalStudents: number
    totalExams: number
    totalQuestions: number
    totalSessions: number
    sessionsToday: number
  }
  recentSessions: {
    id: number
    name: string
    subject: string
    className: string
    time: string
    quantity: string
    status: string
  }[]
}

export interface TeacherReportSessionDto {
  id: number
  code: string
  name: string
  className: string
  subjectName: string
  date: string
  submittedCount: number
  assignedCount: number
  avgScore: number
  passRate: number
  violations: number
  topMistakes: {
    id: number
    content: string
    level: string
    wrongCount: number
    totalAnswered: number
    wrongRate: number
  }[]
}

export interface TeacherReportStudentDto {
  id: number
  code: string
  name: string
  email: string
  className: string
  avgScore: number
  examsTaken: number
  violations: number
}

export interface TeacherReportsDto {
  filters: {
    classes: { id: number; name: string }[]
    sessions: { id: number; name: string }[]
  }
  kpi: {
    avgScore: number
    passRate: number
    totalSubmissions: number
    completionRate: number
    totalViolations: number
  }
  scoreDistribution: {
    categories: string[]
    counts: number[]
  }
  difficultyBreakdown: {
    label: string
    correct: number
    total: number
    accuracy: number
  }[]
  sessions: TeacherReportSessionDto[]
  topStudents: TeacherReportStudentDto[]
  atRiskStudents: TeacherReportStudentDto[]
}

const parseTeacherResponse = async (response: Response, fallbackError: string) => {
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

export const getTeacherDashboardApi = async (): Promise<TeacherDashboardDto> => {
  const response = await fetchWithAuth(`${API_TEACHER_BASE}/dashboard`, { method: 'GET' })
  const result = await parseTeacherResponse(response, 'Không thể tải dữ liệu tổng quan')
  return result.data
}

export const getTeacherReportsApi = async (params?: {
  classId?: string
  sessionId?: string
  period?: string
}): Promise<TeacherReportsDto> => {
  const query = new URLSearchParams()
  if (params?.classId && params.classId !== 'all') query.set('classId', params.classId)
  if (params?.sessionId && params.sessionId !== 'all') query.set('sessionId', params.sessionId)
  if (params?.period && params.period !== 'all') query.set('period', params.period)
  const qs = query.toString() ? `?${query.toString()}` : ''
  const response = await fetchWithAuth(`${API_TEACHER_BASE}/reports${qs}`, { method: 'GET' })
  const result = await parseTeacherResponse(response, 'Không thể tải báo cáo thống kê')
  return result.data
}
