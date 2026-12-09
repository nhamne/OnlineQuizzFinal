import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_REPORT_BASE = `${API_BASE}/reports`

export type ReportTargetRole = 'teacher' | 'admin'
export type ReportSourceType = 'exam_session' | 'shared_bank' | 'system'
export type ReportStatus = 'pending' | 'resolved' | 'rejected'

export interface ReportQuestionAnswerDto {
  id: number
  content: string
  isCorrect?: boolean
}

export interface ReportItemDto {
  id: number
  targetRole: ReportTargetRole
  sourceType: ReportSourceType
  sourceLabel: string
  reason: string
  content: string
  status: ReportStatus
  statusLabel: string
  responseNote: string
  createdAt: string | null
  resolvedAt: string | null
  reporter: {
    id: number
    name: string
    email: string
    role: string
  } | null
  targetTeacher: {
    id: number
    name: string
    email: string
  } | null
  session: {
    id: number
    name: string
    examId: number | null
  } | null
  question: {
    id: number
    examId: number | null
    content: string
    points: number
    isShared: boolean
    answers: ReportQuestionAnswerDto[]
  } | null
}

export interface CreateReportPayload {
  targetRole: ReportTargetRole
  sourceType: ReportSourceType
  sessionId?: number | null
  questionId?: number | null
  reason: string
  content: string
}

export interface ResolveTeacherReportPayload {
  action: 'resolve' | 'reject'
  responseNote?: string
  updatedQuestion?: {
    content: string
    answers: { id: number; content: string; isCorrect: boolean }[]
  }
}

export interface ResolveAdminReportPayload {
  action: 'resolve' | 'reject'
  responseNote?: string
  unshareQuestion?: boolean
}

const parseReportResponse = async (response: Response, fallbackError: string) => {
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

export const createReportApi = async (
  payload: CreateReportPayload,
): Promise<{ message: string; data: ReportItemDto }> => {
  const response = await fetchWithAuth(API_REPORT_BASE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseReportResponse(response, 'Gửi báo cáo thất bại')
  return { message: result.message || 'Gửi báo cáo thành công!', data: result.data }
}

export const getMyReportsApi = async (): Promise<ReportItemDto[]> => {
  const response = await fetchWithAuth(`${API_REPORT_BASE}/mine`, { method: 'GET' })
  const result = await parseReportResponse(response, 'Không thể tải danh sách báo cáo đã gửi')
  return result.data || []
}

export const getTeacherInboxReportsApi = async (): Promise<ReportItemDto[]> => {
  const response = await fetchWithAuth(`${API_REPORT_BASE}/teacher`, { method: 'GET' })
  const result = await parseReportResponse(response, 'Không thể tải danh sách báo cáo câu hỏi')
  return result.data || []
}

export const resolveTeacherReportApi = async (
  id: number,
  payload: ResolveTeacherReportPayload,
): Promise<{ message: string; report: ReportItemDto; regradedCount: number }> => {
  const response = await fetchWithAuth(`${API_REPORT_BASE}/teacher/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseReportResponse(response, 'Xử lý báo cáo thất bại')
  return {
    message: result.message || 'Đã xử lý báo cáo!',
    report: result.data?.report,
    regradedCount: result.data?.regradedCount ?? 0,
  }
}

export const getAdminInboxReportsApi = async (): Promise<ReportItemDto[]> => {
  const response = await fetchWithAuth(`${API_REPORT_BASE}/admin`, { method: 'GET' })
  const result = await parseReportResponse(response, 'Không thể tải danh sách báo cáo hệ thống')
  return result.data || []
}

export const resolveAdminReportApi = async (
  id: number,
  payload: ResolveAdminReportPayload,
): Promise<{ message: string; data: ReportItemDto }> => {
  const response = await fetchWithAuth(`${API_REPORT_BASE}/admin/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseReportResponse(response, 'Xử lý báo cáo thất bại')
  return { message: result.message || 'Đã xử lý báo cáo!', data: result.data }
}
