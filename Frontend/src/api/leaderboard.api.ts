import { fetchWithAuth } from './http'
import { API_BASE } from './config'

export type LeaderboardPeriod = 'session' | 'week' | 'month' | 'all'
export type LeaderboardSortBy = 'score' | 'completed'

export interface LeaderboardEntryDto {
  rank: number
  studentId: number
  name: string
  email?: string
  avatarUrl: string | null
  completedExams: number
  uniqueSessions: number
  avgScore: number
  bestScore: number
  totalScore: number
  displayScore: number
  avgDurationMinutes: number | null
  latestSubmittedAt: string
  isCurrentUser: boolean
}

export interface PeriodAchievementSummaryDto {
  label: string
  totalSubmissions: number
  activeStudents: number
  avgScore: number
  topStudent: {
    name: string
    avgScore: number
    completedExams: number
  } | null
  myStats: {
    rank: number
    avgScore: number
    completedExams: number
    totalScore: number
  } | null
}

export interface LeaderboardResponseDto {
  period: LeaderboardPeriod
  sortBy: LeaderboardSortBy
  scopeLabel: string
  sessionName: string | null
  totalRankedStudents: number
  totalSubmissions: number
  currentUserRank: LeaderboardEntryDto | null
  leaderboard: LeaderboardEntryDto[]
  periodSummary: {
    week: PeriodAchievementSummaryDto
    month: PeriodAchievementSummaryDto
  }
}

export const getLeaderboardApi = async (
  role: 'student' | 'teacher',
  params: {
    period?: LeaderboardPeriod
    sortBy?: LeaderboardSortBy
    sessionId?: number | null
    classId?: number | string | null
  } = {},
): Promise<LeaderboardResponseDto> => {
  const qs = new URLSearchParams()
  if (params.period) qs.set('period', params.period)
  if (params.sortBy) qs.set('sortBy', params.sortBy)
  if (params.sessionId) qs.set('sessionId', String(params.sessionId))
  if (params.classId && params.classId !== 'all') qs.set('classId', String(params.classId))

  const basePath = role === 'teacher' ? `${API_BASE}/teacher/leaderboard` : `${API_BASE}/student/leaderboard`
  const url = qs.toString() ? `${basePath}?${qs.toString()}` : basePath

  const response = await fetchWithAuth(url, { method: 'GET' })
  const text = await response.text()
  let payload: any = {}
  try {
    payload = text ? JSON.parse(text) : {}
  } catch {
    throw new Error('Không thể đọc dữ liệu bảng xếp hạng')
  }
  if (!response.ok) {
    throw new Error(payload.message || 'Không thể tải bảng xếp hạng học sinh')
  }
  return payload.data
}
