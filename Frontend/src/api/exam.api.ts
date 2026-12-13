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
  isArchived?: boolean
  archivedAt?: string | null
  duration: number
  time: string
  questionCount: number
  poolQuestionCount?: number
  variantCount?: number
  variantCodes?: string[]
  distinctSetCount?: number
  overlapStats?: VariantOverlapStatsDto | null
  sessionCount?: number
  runningSessionCount?: number
  upcomingSessionCount?: number
  finishedSessionCount?: number
  activeSessionCount?: number
  canHardDelete?: boolean
  canArchive?: boolean
  deleteBlockedReason?: string
  createdAt: string
}

export interface ExamStatsDto {
  totalExams: number
  archivedExams?: number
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

export type ExamVariantMode = 'auto' | 'max_overlap' | 'shuffle_only'

export interface VariantOverlapStatsDto {
  avgOverlapPercent: number
  maxOverlapPercent: number
  minOverlapPercent: number
  distinctSetCount: number
}

export interface CreateFromBankPayload {
  name: string
  subjectId: number
  duration: number
  totalScore?: number
  variantCount?: number
  variantMode?: ExamVariantMode
  maxOverlapPercent?: number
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

export interface ExamVariantDto {
  id: number
  code: string
  questionIds: number[]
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
  status: 'Xuất bản' | 'Bản nháp' | 'Đã lưu trữ'
  isPublic: boolean
  isArchived?: boolean
  archivedAt?: string | null
  sessionCount?: number
  runningSessionCount?: number
  upcomingSessionCount?: number
  finishedSessionCount?: number
  activeSessionCount?: number
  duration: number
  time: string
  variantCount?: number
  questionsPerVariant?: number
  variants?: ExamVariantDto[]
  overlapStats?: VariantOverlapStatsDto | null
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
  status?: 'completed' | 'processing' | 'failed'
  jobId?: string
  message?: string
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const isNetworkFetchError = (err: unknown): boolean => {
  if (!(err instanceof Error)) return false
  return /failed to fetch|load failed|networkerror|network request failed/i.test(err.message)
}

const isRetryableGatewayStatus = (status: number): boolean =>
  status === 502 || status === 503 || status === 504

const warmupServerConnection = async () => {
  try {
    await fetch(`${API_BASE}/health`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
    })
  } catch {
    // Bỏ qua lỗi ping đánh thức máy chủ
  }
}

const toFriendlyNetworkError = (err: unknown): Error => {
  if (isNetworkFetchError(err)) {
    return new Error(
      'Không kết nối được tới máy chủ nhận dạng (máy chủ đang khởi động lại hoặc mạng bị ngắt tạm thời). Vui lòng đợi vài giây rồi thử lại.',
    )
  }
  return err instanceof Error ? err : new Error('Không thể phân tích tệp đề thi')
}

export const parseExamFileApi = async (payload: {
  fileName: string
  mimeType: string
  base64Data: string
  preferAi?: boolean
}): Promise<ParseExamFileResponseDto> => {
  let initialResponse: Response | null = null
  const MAX_POST_ATTEMPTS = 3

  for (let attempt = 0; attempt < MAX_POST_ATTEMPTS; attempt++) {
    try {
      initialResponse = await fetchWithAuth(`${API_EXAM_BASE}/parse-file`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      if (isRetryableGatewayStatus(initialResponse.status) && attempt < MAX_POST_ATTEMPTS - 1) {
        await warmupServerConnection()
        await sleep(1500 * (attempt + 1))
        continue
      }
      break
    } catch (err) {
      if (attempt < MAX_POST_ATTEMPTS - 1 && isNetworkFetchError(err)) {
        // Máy chủ Render Free có thể đang thức dậy hoặc kết nối keep-alive vừa làm mới -> đánh thức /api/health rồi gửi lại
        await warmupServerConnection()
        await sleep(1500 * (attempt + 1))
        continue
      }
      throw toFriendlyNetworkError(err)
    }
  }

  if (!initialResponse) {
    throw new Error('Không thể gửi tệp lên máy chủ nhận dạng.')
  }

  const firstResult = await parseExamResponse(initialResponse, 'Không thể phân tích tệp đề thi')
  const firstData = firstResult.data as ParseExamFileResponseDto

  if (firstData?.status === 'failed') {
    throw new Error(firstData.message || 'Gemini AI chưa nhận dạng được tệp đề thi.')
  }

  if (firstData?.status !== 'processing' || !firstData.jobId) {
    return firstData
  }

  // Hỏi kết quả bằng các request GET ngắn (<30ms) để proxy Cloudflare/Render không bao giờ cắt kết nối hay gây lỗi 502/CORS
  const jobId = encodeURIComponent(firstData.jobId)
  const MAX_POLLS = 85 // tối đa ~125 giây
  let transientErrors = 0

  for (let i = 0; i < MAX_POLLS; i++) {
    const delayMs = i === 0 ? 800 : i === 1 ? 1200 : 1500
    await sleep(delayMs)

    let pollResponse: Response
    try {
      pollResponse = await fetchWithAuth(`${API_EXAM_BASE}/parse-file/jobs/${jobId}`, {
        method: 'GET',
      })
      if (isRetryableGatewayStatus(pollResponse.status) && transientErrors < 5) {
        transientErrors += 1
        await warmupServerConnection()
        continue
      }
      transientErrors = 0
    } catch (err) {
      if (isNetworkFetchError(err) && transientErrors < 5) {
        transientErrors += 1
        await warmupServerConnection()
        continue
      }
      throw toFriendlyNetworkError(err)
    }

    const pollResult = await parseExamResponse(pollResponse, 'Không thể lấy kết quả nhận dạng đề thi')
    const pollData = pollResult.data as ParseExamFileResponseDto

    if (pollData?.status === 'failed') {
      throw new Error(pollData.message || 'Gemini AI chưa nhận dạng được tệp đề thi.')
    }
    if (pollData?.status !== 'processing') {
      return pollData
    }
  }

  throw new Error('Gemini AI xử lý quá thời gian chờ. Vui lòng thử lại hoặc chia nhỏ tệp đề thi.')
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

export const deleteExamApi = async (
  id: number,
): Promise<{ action?: 'deleted' | 'archived'; message: string }> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}`, { method: 'DELETE' })
  const result = await parseExamResponse(response, 'Xóa đề thi thất bại')
  return {
    action: result.data?.action,
    message: result.message || 'Đã xử lý đề thi thành công',
  }
}

export const bulkDeleteExamsApi = async (
  ids: number[],
): Promise<{
  deletedCount: number
  archivedCount: number
  skippedCount: number
  message: string
}> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/bulk-delete`, {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
  const result = await parseExamResponse(response, 'Xóa nhiều đề thi thất bại')
  return {
    deletedCount: result.data?.deletedCount ?? 0,
    archivedCount: result.data?.archivedCount ?? 0,
    skippedCount: result.data?.skippedCount ?? 0,
    message: result.message || `Đã xóa ${result.data?.deletedCount ?? 0} đề thi`,
  }
}

export const restoreExamApi = async (
  id: number,
): Promise<{ data: ExamItemDto; message: string }> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}/restore`, {
    method: 'PATCH',
  })
  const result = await parseExamResponse(response, 'Khôi phục đề thi thất bại')
  return {
    data: result.data,
    message: result.message || 'Đã khôi phục đề thi thành công!',
  }
}

export const duplicateExamApi = async (id: number): Promise<ExamItemDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}/duplicate`, {
    method: 'POST',
  })
  const result = await parseExamResponse(response, 'Sao chép đề thi thất bại')
  return result.data
}

export const generateExamVariantsApi = async (
  id: number,
  variantCount: number,
): Promise<ExamDetailDto> => {
  const response = await fetchWithAuth(`${API_EXAM_BASE}/${id}/variants`, {
    method: 'POST',
    body: JSON.stringify({ variantCount }),
  })
  const result = await parseExamResponse(response, 'Sinh mã đề thất bại')
  return result.data
}
