import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_QB_BASE = `${API_BASE}/question-bank`

export interface ChapterDto {
  id: number
  name: string
  subjectId: number
  questionCount?: number
}

export interface SubjectDto {
  id: number
  name: string
  isShared?: boolean
  chapters: ChapterDto[]
}

export interface AnswerDto {
  id?: number | string
  text: string
  isCorrect: boolean
}

export interface QuestionDto {
  id: number
  subjectId: number
  subject: string
  chapterId: number
  chapter: string
  level: string
  type: string
  content: string
  isShared?: boolean
  isOwnSharedFlag?: boolean
  sourceQuestionId?: number | null
  answers: AnswerDto[]
  createdAt: string
}

export interface SharedSubjectDto {
  id: number
  name: string
  isOwn?: boolean
  authorName: string
  questionCount: number
  chapters: ChapterDto[]
}

export interface SharedQuestionDto extends QuestionDto {
  authorId: number
  authorName: string
  isOwn?: boolean
  isAlreadySaved: boolean
}

export interface QuestionBankResponse {
  subjects: SubjectDto[]
  questions: QuestionDto[]
  sharedSubjects: SharedSubjectDto[]
  sharedQuestions: SharedQuestionDto[]
}

export interface QuestionPayload {
  subjectId: number
  chapterId: number
  level: string
  content: string
  answers: { text: string; isCorrect: boolean }[]
}

export interface BulkQuestionItemPayload {
  level: string
  content: string
  answers: { text: string; isCorrect: boolean }[]
}

export interface BulkQuestionPayload {
  subjectId: number
  chapterId: number
  questions: BulkQuestionItemPayload[]
}

const parseQbResponse = async (response: Response, fallbackError: string) => {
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

export const getQuestionBankApi = async (): Promise<QuestionBankResponse> => {
  const response = await fetchWithAuth(API_QB_BASE, { method: 'GET' })
  const result = await parseQbResponse(response, 'Không thể tải ngân hàng câu hỏi')
  return result.data || { subjects: [], questions: [], sharedSubjects: [], sharedQuestions: [] }
}

export const createSubjectApi = async (name: string, isShared = false): Promise<SubjectDto> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/subjects`, {
    method: 'POST',
    body: JSON.stringify({ name, isShared }),
  })
  const result = await parseQbResponse(response, 'Tạo môn học thất bại')
  return result.data
}

export const updateSubjectApi = async (
  id: number,
  name: string,
): Promise<{ id: number; name: string }> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/subjects/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })
  const result = await parseQbResponse(response, 'Đổi tên môn học thất bại')
  return result.data
}

export const deleteSubjectApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/subjects/${id}`, {
    method: 'DELETE',
  })
  await parseQbResponse(response, 'Xóa môn học thất bại')
}

export const createChapterApi = async (subjectId: number, name: string): Promise<ChapterDto> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/chapters`, {
    method: 'POST',
    body: JSON.stringify({ subjectId, name }),
  })
  const result = await parseQbResponse(response, 'Tạo chương thất bại')
  return result.data
}

export const updateChapterApi = async (
  id: number,
  name: string,
): Promise<{ id: number; name: string; subjectId: number }> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/chapters/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })
  const result = await parseQbResponse(response, 'Đổi tên chương thất bại')
  return result.data
}

export const deleteChapterApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/chapters/${id}`, {
    method: 'DELETE',
  })
  await parseQbResponse(response, 'Xóa chương thất bại')
}

export const createQuestionApi = async (payload: QuestionPayload): Promise<QuestionDto> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/questions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseQbResponse(response, 'Thêm câu hỏi thất bại')
  return result.data
}

export const createBulkQuestionsApi = async (
  payload: BulkQuestionPayload,
): Promise<QuestionDto[]> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/questions/bulk`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseQbResponse(response, 'Thêm hàng loạt câu hỏi thất bại')
  return result.data || []
}

export const updateQuestionApi = async (
  id: number,
  payload: QuestionPayload,
): Promise<QuestionDto> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/questions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseQbResponse(response, 'Cập nhật câu hỏi thất bại')
  return result.data
}

export const deleteQuestionApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/questions/${id}`, {
    method: 'DELETE',
  })
  await parseQbResponse(response, 'Xóa câu hỏi thất bại')
}

export const toggleShareSubjectApi = async (
  id: number,
  isShared: boolean,
): Promise<{ id: number; isShared: boolean; message: string }> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/subjects/${id}/share`, {
    method: 'PATCH',
    body: JSON.stringify({ isShared }),
  })
  const result = await parseQbResponse(response, 'Cập nhật trạng thái chia sẻ môn học thất bại')
  return {
    id: result.data?.id ?? id,
    isShared: Boolean(result.data?.isShared),
    message: result.message || 'Cập nhật chia sẻ thành công!',
  }
}

export const toggleShareQuestionApi = async (
  id: number,
  isShared: boolean,
): Promise<{ id: number; isShared: boolean; message: string }> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/questions/${id}/share`, {
    method: 'PATCH',
    body: JSON.stringify({ isShared }),
  })
  const result = await parseQbResponse(response, 'Cập nhật trạng thái chia sẻ câu hỏi thất bại')
  return {
    id: result.data?.id ?? id,
    isShared: Boolean(result.data?.isShared),
    message: result.message || 'Cập nhật chia sẻ thành công!',
  }
}

export interface CloneSharedQuestionsPayload {
  questionIds?: number[]
  sourceSubjectId?: number
  sourceChapterId?: number
  preserveChapters?: boolean
  skipAlreadySaved?: boolean
  targetSubjectId?: number
  targetChapterId?: number
  newSubjectName?: string
  newChapterName?: string
}

export const cloneSharedQuestionsApi = async (
  payload: CloneSharedQuestionsPayload,
): Promise<{
  clonedCount: number
  skippedCount?: number
  createdChapterCount?: number
  targetSubjectName: string
  targetChapterName: string
}> => {
  const response = await fetchWithAuth(`${API_QB_BASE}/shared/clone`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseQbResponse(response, 'Lưu câu hỏi về kho thất bại')
  return result.data
}
