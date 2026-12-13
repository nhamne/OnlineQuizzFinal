import { fetchWithAuth } from './http'
import { API_ORIGIN } from './config'

const API_USER_BASE = `${API_ORIGIN}/api/users`

export const resolveMediaUrl = (url?: string | null): string => {
  if (!url) return ''
  // Tự động chuyển URL cũ trỏ vào bucket Supabase private sang endpoint proxy an toàn trên API
  const legacySupabaseMatch = url.match(
    /\/clean\/media\/(u\d+\/(?:avatar|cover)-[0-9a-f-]{8,64}\.(?:webp|png|jpe?g|gif))(?:[?#].*)?$/i,
  )
  if (legacySupabaseMatch && url.includes('supabase.co')) {
    return `${API_ORIGIN}/api/users/media/${legacySupabaseMatch[1]}`
  }
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`
}

export interface UserProfileDto {
  id: number
  email: string
  first_name: string
  last_name: string
  fullName: string
  phone: string
  role: string
  birthday: string | null
  gender: string
  avatar_url: string | null
  cover_url: string | null
  is_active: boolean
  created_at: string | null
  two_factor_enabled?: boolean
  password_changed_at?: string | null
  daysSincePasswordChange?: number
  daysUntilPasswordExpiry?: number
  passwordMaxAgeDays?: number
  passwordExpiredWarning?: boolean
  require2FASetup?: boolean
  weakPasswordWarning?: boolean
  weakPasswordIssues?: string[]
}

export interface UpdateProfilePayload {
  first_name: string
  last_name: string
  email: string
  phone?: string
  birthday?: string | null
  gender?: string
}

const parseUserResponse = async (response: Response, fallbackError: string) => {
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

export const getProfileApi = async (): Promise<UserProfileDto> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me`, { method: 'GET' })
  const result = await parseUserResponse(response, 'Không thể tải thông tin tài khoản')
  return result.data
}

export const updateProfileApi = async (
  payload: UpdateProfilePayload,
): Promise<UserProfileDto> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const result = await parseUserResponse(response, 'Cập nhật thông tin thất bại')
  return result.data
}

export const sendChangePasswordOtpApi = async (
  currentPassword: string,
  newPassword: string,
): Promise<{
  message: string
  maskedEmail: string
  expiresInSeconds: number
  resendCooldownSeconds: number
  devOtp?: string
}> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/password/send-otp`, {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
  return parseUserResponse(response, 'Không thể gửi mã OTP xác nhận đổi mật khẩu')
}

export const changePasswordApi = async (
  currentPassword: string,
  newPassword: string,
  otp: string,
): Promise<void> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/password`, {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword, otp }),
  })
  await parseUserResponse(response, 'Đổi mật khẩu thất bại')
}

export const updateMyMediaApi = async (
  type: 'avatar' | 'cover',
  imageData: string | null,
): Promise<UserProfileDto> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/media`, {
    method: 'PUT',
    body: JSON.stringify({ type, imageData }),
  })
  const result = await parseUserResponse(
    response,
    type === 'cover' ? 'Cập nhật ảnh bìa thất bại' : 'Cập nhật ảnh đại diện thất bại',
  )
  return result.data
}

export const getMy2FAStatusApi = async (): Promise<{ enabled: boolean; email: string }> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/2fa/status`, { method: 'GET' })
  const result = await parseUserResponse(response, 'Không thể kiểm tra trạng thái 2FA')
  return result.data
}

export const setupMy2FAApi = async (): Promise<{
  secret: string
  qrCodeDataUrl: string
  enabled: boolean
}> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/2fa/setup`, { method: 'POST' })
  const result = await parseUserResponse(response, 'Không thể tạo mã QR 2FA')
  return result.data
}

export const enableMy2FAApi = async (code: string): Promise<{ enabled: boolean }> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/2fa/enable`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
  const result = await parseUserResponse(response, 'Kích hoạt 2FA thất bại')
  return result.data
}

export const disableMy2FAApi = async (
  currentPassword: string,
  code: string,
): Promise<{ enabled: boolean }> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/2fa/disable`, {
    method: 'POST',
    body: JSON.stringify({ currentPassword, code }),
  })
  const result = await parseUserResponse(response, 'Tắt 2FA thất bại')
  return result.data
}

export interface SystemAutoAlertDto {
  id: string
  source: 'system'
  severity: 'info' | 'warning' | 'critical'
  severityLabel: string
  title: string
  content: string
  actionUrl?: string
  actionLabel?: string
  createdAt?: string | null
}

export interface UserAnnouncementItemDto {
  id: number
  title: string
  content: string
  severity: 'info' | 'warning' | 'critical'
  severityLabel: string
  targetRole: 'all' | 'teacher' | 'student'
  targetRoleLabel: string
  expiresAt: string | null
  createdAt: string | null
  authorName: string
}

export interface PersonalNotificationItemDto {
  id: number
  category: 'exam_session' | 'report_received' | 'report_resolved' | 'shared_bank' | 'admin_announcement' | 'system' | string
  categoryLabel: string
  severity: 'info' | 'warning' | 'critical'
  senderRole: 'admin' | 'teacher' | 'student' | 'system' | string
  senderRoleLabel: string
  senderName: string
  title: string
  content: string
  actionUrl?: string
  actionLabel?: string
  isRead: boolean
  refKey?: string | null
  createdAt?: string | null
}

export interface UserNoticesResponseDto {
  systemAlerts: SystemAutoAlertDto[]
  adminAnnouncements: UserAnnouncementItemDto[]
  personalNotifications?: PersonalNotificationItemDto[]
  securityMeta?: Partial<UserProfileDto>
  unreadCount?: number
  totalCount: number
}

export const getMyNoticesApi = async (): Promise<UserNoticesResponseDto> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/notices`, { method: 'GET' })
  const result = await parseUserResponse(response, 'Không thể tải thông báo hệ thống')
  return result.data
}

export const markNoticesReadApi = async (notificationId?: number): Promise<{ updatedCount: number }> => {
  const response = await fetchWithAuth(`${API_USER_BASE}/me/notices/read`, {
    method: 'POST',
    body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
  })
  const result = await parseUserResponse(response, 'Không thể cập nhật trạng thái đã đọc')
  return result.data || { updatedCount: 0 }
}
