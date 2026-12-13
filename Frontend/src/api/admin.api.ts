import { fetchWithAuth } from './http'
import { API_BASE } from './config'

const API_ADMIN_BASE = `${API_BASE}/admin`

export interface StorageMeterDto {
  provider: string
  usedBytes: number
  quotaBytes: number
  remainingBytes: number
  usedPercent: number
}

export interface CloudStorageMeterDto extends StorageMeterDto {
  configured: boolean
  bucket: string | null
  objectCount: number
  error?: boolean
}

export interface ServerMemoryMeterDto extends StorageMeterDto {
  uptimeSeconds: number
}

export interface AdminDashboardDto {
  stats: {
    totalUsers: number
    teacherCount: number
    studentCount: number
    lockedUsers: number
    growthPercent: number
    blockedEvents24h: number
    failedLogins24h: number
    uniqueIps24h: number
    pendingReportsCount: number
    activeAnnouncementsCount: number
  }
  storage: {
    database: StorageMeterDto
    cloud: CloudStorageMeterDto
    serverMemory: ServerMemoryMeterDto
  }
  growthChart: {
    categories: string[]
    teachers: number[]
    students: number[]
  }
}

export interface AdminUserDto {
  id: number
  first_name: string
  last_name: string
  name: string
  email: string
  phone: string
  role: string
  gender: string
  birthday: string | null
  is_active: boolean
  status: 'online' | 'offline'
  datejoin: string
  createdAt: string | null
  stats: {
    classesCount: number
    examsCount: number
    sessionsCount: number
  }
}

const parseAdminResponse = async (response: Response, fallbackError: string) => {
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

export const getAdminDashboardApi = async (): Promise<AdminDashboardDto> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/dashboard`, { method: 'GET' })
  const result = await parseAdminResponse(response, 'Không thể tải thống kê quản trị')
  return result.data
}

export const getAdminUsersApi = async (): Promise<AdminUserDto[]> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/users`, { method: 'GET' })
  const result = await parseAdminResponse(response, 'Không thể tải danh sách người dùng')
  return result.data || []
}

export const toggleAdminUserStatusApi = async (
  id: number,
  is_active: boolean,
): Promise<AdminUserDto> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active }),
  })
  const result = await parseAdminResponse(response, 'Không thể cập nhật trạng thái tài khoản')
  return result.data
}

export const resetAdminUserPasswordApi = async (
  id: number,
  newPassword?: string,
): Promise<{ userId: number; email: string; newPassword: string }> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/users/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  })
  const result = await parseAdminResponse(response, 'Không thể đặt lại mật khẩu')
  return result.data
}

export interface AuditLogItemDto {
  id: number
  userId: number | null
  actorName: string
  actorEmail: string
  actorRole: string
  action: string
  actionLabel: string
  resource: string
  status: 'success' | 'failed' | 'warning' | 'blocked'
  ipAddress: string
  userAgent: string
  detail: string
  createdAt: string
}

export interface AdminAuditLogsResponseDto {
  summary: {
    totalLogs: number
    failedLogins24h: number
    blockedEvents24h: number
    uniqueIps24h: number
    suspiciousIps: { ip: string; count: number }[]
  }
  logs: AuditLogItemDto[]
}

export const getAdminAuditLogsApi = async (params?: {
  action?: string
  status?: string
  search?: string
  limit?: number
}): Promise<AdminAuditLogsResponseDto> => {
  const query = new URLSearchParams()
  if (params?.action && params.action !== 'all') query.set('action', params.action)
  if (params?.status && params.status !== 'all') query.set('status', params.status)
  if (params?.search?.trim()) query.set('search', params.search.trim())
  if (params?.limit) query.set('limit', String(params.limit))
  const qs = query.toString()
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/audit-logs${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  })
  const result = await parseAdminResponse(response, 'Không thể tải nhật ký giám sát')
  return result.data
}

export const getAdmin2FAStatusApi = async (): Promise<{ enabled: boolean; email: string }> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/security/2fa/status`, { method: 'GET' })
  const result = await parseAdminResponse(response, 'Không thể kiểm tra trạng thái 2FA')
  return result.data
}

export const setupAdmin2FAApi = async (): Promise<{
  secret: string
  qrCodeDataUrl: string
  enabled: boolean
}> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/security/2fa/setup`, { method: 'POST' })
  const result = await parseAdminResponse(response, 'Không thể tạo mã QR 2FA')
  return result.data
}

export const enableAdmin2FAApi = async (code: string): Promise<{ enabled: boolean }> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/security/2fa/enable`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
  const result = await parseAdminResponse(response, 'Kích hoạt 2FA thất bại')
  return result.data
}

export const disableAdmin2FAApi = async (
  currentPassword: string,
  code: string,
): Promise<{ enabled: boolean }> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/security/2fa/disable`, {
    method: 'POST',
    body: JSON.stringify({ currentPassword, code }),
  })
  const result = await parseAdminResponse(response, 'Tắt 2FA thất bại')
  return result.data
}

export type AnnouncementSeverity = 'info' | 'warning' | 'critical'
export type AnnouncementTargetRole = 'all' | 'teacher' | 'student'

export interface SystemAnnouncementDto {
  id: number
  title: string
  content: string
  severity: AnnouncementSeverity
  severityLabel: string
  targetRole: AnnouncementTargetRole
  targetRoleLabel: string
  isActive: boolean
  isExpired: boolean
  expiresAt: string | null
  createdAt: string | null
  updatedAt: string | null
  authorName: string
}

export interface AdminAnnouncementsResponseDto {
  summary: {
    total: number
    active: number
    critical: number
  }
  items: SystemAnnouncementDto[]
}

export const getAdminAnnouncementsApi = async (): Promise<AdminAnnouncementsResponseDto> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/announcements`, { method: 'GET' })
  const result = await parseAdminResponse(response, 'Không thể tải danh sách thông báo hệ thống')
  return result.data
}

export const createAdminAnnouncementApi = async (payload: {
  title: string
  content: string
  severity: AnnouncementSeverity
  targetRole: AnnouncementTargetRole
  expiresAt?: string | null
}): Promise<SystemAnnouncementDto> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/announcements`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const result = await parseAdminResponse(response, 'Không thể phát thông báo hệ thống')
  return result.data
}

export const updateAdminAnnouncementApi = async (
  id: number,
  payload: Partial<{
    title: string
    content: string
    severity: AnnouncementSeverity
    targetRole: AnnouncementTargetRole
    isActive: boolean
    expiresAt: string | null
  }>,
): Promise<SystemAnnouncementDto> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/announcements/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
  const result = await parseAdminResponse(response, 'Không thể cập nhật thông báo hệ thống')
  return result.data
}

export const deleteAdminAnnouncementApi = async (id: number): Promise<void> => {
  const response = await fetchWithAuth(`${API_ADMIN_BASE}/announcements/${id}`, {
    method: 'DELETE',
  })
  await parseAdminResponse(response, 'Không thể xóa thông báo hệ thống')
}
