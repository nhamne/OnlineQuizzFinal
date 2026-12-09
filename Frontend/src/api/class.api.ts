import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_CLASS_BASE = `${API_BASE}/classes`

export interface TeacherClassDto {
  id: number
  name: string
  join_code: string
  created_at: string | null
  student_count: number
}

export interface TeacherClassStudentDto {
  id: number
  name: string
  email: string
  phone: string
  dateJoin: string
  joinedAt: string | null
}

export interface TeacherClassSessionDto {
  id: number
  name: string
  examName: string
  duration: number
  startTime: string
  endTime: string
  date: string
  status: string
  submittedCount: number
  totalStudents: number
  quantity: string
}

export interface TeacherClassDetailDto {
  id: number
  name: string
  code: string
  studentCount: number
  createdAt: string | null
  students: TeacherClassStudentDto[]
  sessions: TeacherClassSessionDto[]
}

const parseClassResponse = async (response: Response, fallbackError: string) => {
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

export const getTeacherClassesApi = async (): Promise<TeacherClassDto[]> => {
  const response = await fetchWithAuth(API_CLASS_BASE, { method: 'GET' })
  const result = await parseClassResponse(response, 'Không thể tải danh sách lớp học')
  return result.data || []
}

export const createClassApi = async (name: string): Promise<TeacherClassDto> => {
  const response = await fetchWithAuth(API_CLASS_BASE, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
  const result = await parseClassResponse(response, 'Tạo lớp học thất bại')
  return result.data
}

export const updateClassApi = async (id: number, name: string): Promise<TeacherClassDto> => {
  const response = await fetchWithAuth(`${API_CLASS_BASE}/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })
  const result = await parseClassResponse(response, 'Cập nhật lớp học thất bại')
  return result.data
}

export const deleteClassApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_CLASS_BASE}/${id}`, {
    method: 'DELETE',
  })
  await parseClassResponse(response, 'Xóa lớp học thất bại')
}

export const getTeacherClassDetailApi = async (id: number): Promise<TeacherClassDetailDto> => {
  const response = await fetchWithAuth(`${API_CLASS_BASE}/${id}`, { method: 'GET' })
  const result = await parseClassResponse(response, 'Không thể tải chi tiết lớp học')
  return result.data
}

export const removeStudentFromClassApi = async (
  classId: number,
  studentId: number,
): Promise<void> => {
  const response = await fetchWithAuth(`${API_CLASS_BASE}/${classId}/students/${studentId}`, {
    method: 'DELETE',
  })
  await parseClassResponse(response, 'Xóa học sinh khỏi lớp thất bại')
}
