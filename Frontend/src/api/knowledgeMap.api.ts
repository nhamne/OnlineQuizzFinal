import { fetchWithAuth } from './http'
import { API_ORIGIN } from './config'

export interface KnowledgeMapBloomDto {
  key: 'easy' | 'medium' | 'hard' | 'very_hard'
  bloom: string
  levelLabel: string
  correct: number
  total: number
  accuracy: number
  status: 'strong' | 'moderate' | 'weak' | 'nodata'
  statusLabel: string
}

export interface KnowledgeMapChapterDto {
  key: string
  chapterId: number | null
  chapterName: string
  subjectId: number
  subjectName: string
  correct: number
  total: number
  accuracy: number
  status: 'strong' | 'moderate' | 'weak' | 'nodata'
  statusLabel: string
  bloomBreakdown: {
    key: string
    bloom: string
    correct: number
    total: number
    accuracy: number
  }[]
}

export interface KnowledgeMapRecommendationDto {
  priority: 'high' | 'medium' | 'low'
  priorityLabel: string
  title: string
  subjectName: string
  currentAccuracy: number
  targetAccuracy: number
  detail: string
}

export interface KnowledgeMapDto {
  student: {
    id: number
    name: string
    email: string
    avatarUrl: string | null
  }
  availableSubjects: { id: number; name: string }[]
  peerStudents: { id: number; name: string; email: string; className: string }[]
  overview: {
    totalExams: number
    totalQuestions: number
    totalCorrect: number
    avgScore: number
    overallAccuracy: number
    rank: { label: string; color: string }
    strongChapterCount: number
    weakChapterCount: number
  }
  bloomLevels: KnowledgeMapBloomDto[]
  chapters: KnowledgeMapChapterDto[]
  subjectMastery: {
    subjectId: number
    subjectName: string
    examCount: number
    avgScore: number
    correct: number
    total: number
    accuracy: number
    status: string
    statusLabel: string
  }[]
  timeline: {
    participantId: number
    sessionName: string
    subjectName: string
    score: number
    accuracy: number
    submittedAt: string
  }[]
  recentMistakes: {
    participantId: number
    questionId: number
    content: string
    chapterName: string
    subjectName: string
    bloomLabel: string
    sessionName: string
    submittedAt: string
    selectedAnswer: string
    correctAnswer: string | null
  }[]
  aiInsights: {
    summary: string
    strongChapters: {
      chapterName: string
      subjectName: string
      accuracy: number
      correct: number
      total: number
    }[]
    weakChapters: {
      chapterName: string
      subjectName: string
      accuracy: number
      correct: number
      total: number
      status: string
    }[]
    recommendations: KnowledgeMapRecommendationDto[]
  }
}

const parseResponse = async (response: Response, fallbackError: string) => {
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

export const getStudentKnowledgeMapApi = async (subjectId = 'all'): Promise<KnowledgeMapDto> => {
  const qs = subjectId && subjectId !== 'all' ? `?subjectId=${encodeURIComponent(subjectId)}` : ''
  const response = await fetchWithAuth(`${API_ORIGIN}/api/student/knowledge-map${qs}`, {
    method: 'GET',
  })
  const result = await parseResponse(response, 'Không thể tải bản đồ năng lực')
  return result.data
}

export const getTeacherStudentKnowledgeMapApi = async (
  studentId: number,
  subjectId = 'all',
): Promise<KnowledgeMapDto> => {
  const qs = subjectId && subjectId !== 'all' ? `?subjectId=${encodeURIComponent(subjectId)}` : ''
  const response = await fetchWithAuth(
    `${API_ORIGIN}/api/teacher/students/${studentId}/knowledge-map${qs}`,
    { method: 'GET' },
  )
  const result = await parseResponse(response, 'Không thể tải đánh giá năng lực học sinh')
  return result.data
}
