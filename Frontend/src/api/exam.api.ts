import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_EXAM_BASE = `${API_BASE}/exams`

export interface ExamItemDto {
  id: number
  nameExam: string
  subjectId: number | null
  nameSubject: string
  status: string
  isPublic: boolean
  duration: number
  time: string
  questionCount: number
  createdAt: string
}

export interface ExamStatsDto {
  totalExams: number
  mostPopularSubject: string
  totalQuestions: number
}

export interface ExamListResponse {
  exams: ExamItemDto[]
  stats: ExamStatsDto
}

export interface BankChapterMatrixDto {
  id: string
  chapterId: number
  name: string
  bank: {
    easy: number
    medium: number
    hard: number
    veryHard: number
  }
}

export interface BankSubjectMatrixDto {
  id: number
  key: string
  name: string
  chapters: BankChapterMatrixDto[]
}

export interface CreateManualExamPayload {
  name: string
  subjectId: number
  duration: number
  totalScore?: number
  isPublic: boolean
  questions: {
    level: string
    content: string
    points?: number
    answers: { text: string; isCorrect: boolean }[]
  }[]
}

export interface CreateFromBankPayload {
  name: string
  subjectId: number
  duration: number
  totalScore?: number
  isPublic: boolean
  matrix: {
    chapterId: number
    chapterName?: string
    easy: number
    medium: number
    hard: number
    veryHard: number
  }[]
}

export interface ExamUsedSessionDto {
  id: number
  title: string
  className: string
  date: string
}

export interface ExamDetailOptionDto {
  id: string
  answerId?: number
  content: string
  isCorrect: boolean
}

export interface ExamDetailQuestionDto {
  id: number
  questionNumber: number
  score: number
  difficulty: 'Dễ' | 'Trung bình' | 'Khó' | 'Rất khó'
  chapterId: number | null
  chapter: string
  content: string
  options: ExamDetailOptionDto[]
  correctAnswer: string
}

export interface ExamDetailDto {
  id: number
  code: string
  nameExam: string
  subjectId: number | null
  nameSubject: string
  status: 'Xuất bản' | 'Bản nháp'
  isPublic: boolean
  duration: number
  time: string
  createdAt: string
  usedSessions: ExamUsedSessionDto[]
  questions: ExamDetailQuestionDto[]
}

export interface UpdateExamPayload {
  name?: string
  subjectId?: number
  duration?: number
  isPublic?: boolean
  questions?: {
    id?: number | null
    chapterId?: number | null
    level: string
    content: string
    points: number
    answers: {
      answerId?: number | null
      text: string
      isCorrect: boolean
    }[]
  }[]
}

const parseExamResponse = async (response: Response, fallbackError: string) => {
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

export const getExamsApi = async (): Promise<ExamListResponse> => {
  const response = await fetchWithAuth(API_EXAM_BASE, { method: 'GET' })
  const result = await parseExamResponse(response, 'Không thể tải danh sách đề thi')
  return (
    result.data || {
      exams: [],
      stats: { totalExams: 0, mostPopularSubject: '-', totalQuestions: 0 },
    }
  )
}

export const getExamBankMatrixApi = async (): Promise<BankSubjectMatrixDto[]> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/bank-matrix`, { method: 'GET' })
  const result = await parseExamResponse(response, 'Không thể tải ma trận ngân hàng câu hỏi')
  return result.data || []
}

export const createExamApi = async (payload: CreateManualExamPayload): Promise<ExamItemDto> => {
  const response = await fetchWithAuth(API_EXAM_BASE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseExamResponse(response, 'Tạo đề thi thất bại')
  return result.data
}

export interface ParseExamFileResponseDto {
  engine: string
  engineLabel: string
  aiConfigured: boolean
  questions: {
    localId: string
    number: number
    level: string
    content: string
    answers: { id: string; text: string; isCorrect: boolean }[]
    hasExplicitCorrect: boolean
  }[]
  warnings: string[]
}

export const parseExamFileApi = async (payload: {
  fileName: string
  mimeType: string
  base64Data: string
  preferAi?: boolean
}): Promise<ParseExamFileResponseDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/parse-file`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseExamResponse(response, 'Không thể phân tích tệp đề thi')
  return result.data
}

export const createExamFromBankApi = async (
  payload: CreateFromBankPayload,
): Promise<ExamItemDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/from-bank`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseExamResponse(response, 'Tạo đề thi từ ngân hàng thất bại')
  return result.data
}

export const getExamDetailApi = async (id: number): Promise<ExamDetailDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}`, { method: 'GET' })
  const result = await parseExamResponse(response, 'Không thể tải chi tiết đề thi')
  return result.data
}

export const updateExamApi = async (
  id: number,
  payload: UpdateExamPayload,
): Promise<ExamDetailDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseExamResponse(response, 'Cập nhật đề thi thất bại')
  return result.data
}

export const deleteExamApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}`, { method: 'DELETE' })
  await parseExamResponse(response, 'Xóa đề thi thất bại')
}

export const bulkDeleteExamsApi = async (ids: number[]): Promise<{ deletedCount: number }> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/bulk-delete`, {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
  const result = await parseExamResponse(response, 'Xóa nhiều đề thi thất bại')
  return result.data || { deletedCount: 0 }
}

export const duplicateExamApi = async (id: number): Promise<ExamItemDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}/duplicate`, {
    method: 'POST',
  })
  const result = await parseExamResponse(response, 'Sao chép đề thi thất bại')
  return result.data
}
