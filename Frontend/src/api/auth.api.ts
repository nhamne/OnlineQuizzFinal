import { API_BASE } from './config'

const API_AUTH_BASE = `${API_BASE}/auth`

const parseJsonResponse = async (response: Response, fallbackError: string) => {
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
    const err = new Error(
      data.message || `${fallbackError} (Mã lỗi ${response.status})`,
    ) as Error & { code?: string; status?: number; retryAfterSeconds?: number }
    if (typeof data.code === 'string') err.code = data.code
    if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
      err.retryAfterSeconds = Math.ceil(data.retryAfterSeconds)
    }
    err.status = response.status
    throw err
  }

  return data
}

export const loginApi = async (
  email: string,
  password: string,
  rememberMe = false,
  captchaToken?: string,
) => {
  const response = await fetch(`${API_AUTH_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      email,
      password,
      rememberMe,
      ...(captchaToken ? { captchaToken } : {}),
    }),
  })
  return parseJsonResponse(response, 'Đăng nhập thất bại')
}

export const verifyAdmin2FALoginApi = async (tempToken: string, code: string) => {
  const response = await fetch(`${API_AUTH_BASE}/login/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ tempToken, code }),
  })
  return parseJsonResponse(response, 'Xác thực 2FA thất bại')
}

export const verifyLoginEmailOtpApi = async (tempToken: string, otp: string) => {
  const response = await fetch(`${API_AUTH_BASE}/login/verify-email-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ tempToken, otp }),
  })
  return parseJsonResponse(response, 'Xác thực OTP đăng nhập thất bại')
}

export const resendLoginEmailOtpApi = async (tempToken: string) => {
  const response = await fetch(`${API_AUTH_BASE}/login/resend-email-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ tempToken }),
  })
  return parseJsonResponse(response, 'Không thể gửi lại mã OTP')
}

export const sendRegisterOtpApi = async (
  email: string,
  password: string,
  fullName: string,
  role: string,
  captchaToken?: string,
  acceptedPolicy = true,
) => {
  const response = await fetch(`${API_AUTH_BASE}/register/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      fullName,
      role,
      acceptedPolicy,
      ...(captchaToken ? { captchaToken } : {}),
    }),
  })
  return parseJsonResponse(response, 'Không thể gửi mã OTP xác thực email')
}

export const resendRegisterOtpApi = async (otpToken: string) => {
  const response = await fetch(`${API_AUTH_BASE}/register/resend-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ otpToken }),
  })
  return parseJsonResponse(response, 'Không thể gửi lại mã OTP')
}

export const registerApi = async (
  email: string,
  password: string,
  fullName: string,
  role: string,
  otp: string,
  acceptedPolicy = true,
) => {
  const response = await fetch(`${API_AUTH_BASE}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      fullName,
      role,
      otp,
      acceptedPolicy,
    }),
  })
  return parseJsonResponse(response, 'Đăng ký thất bại')
}

export const refreshTokenApi = async () => {
  const response = await fetch(`${API_AUTH_BASE}/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
  return parseJsonResponse(response, 'Làm mới phiên đăng nhập thất bại')
}

export const logoutApi = async (onlyUserId?: number | null) => {
  const hasOnlyUserId = typeof onlyUserId === 'number' && Number.isInteger(onlyUserId) && onlyUserId > 0
  const response = await fetch(`${API_AUTH_BASE}/logout`, {
    method: 'POST',
    credentials: 'include',
    ...(hasOnlyUserId
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ onlyUserId }),
        }
      : {}),
  })
  return parseJsonResponse(response, 'Đăng xuất thất bại')
}

export const googleLoginApi = async (
  accessToken: string,
  role: string,
  rememberMe = true,
) => {
  const response = await fetch(`${API_AUTH_BASE}/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ accessToken, role, rememberMe }),
  })
  return parseJsonResponse(response, 'Đăng nhập bằng Google thất bại')
}

export const forgotPasswordApi = async (email: string, captchaToken?: string) => {
  const response = await fetch(`${API_AUTH_BASE}/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      ...(captchaToken ? { captchaToken } : {}),
    }),
  })
  return parseJsonResponse(response, 'Không thể gửi mã xác nhận')
}

export const resetPasswordApi = async (
  email: string,
  otp: string,
  newPassword: string,
) => {
  const response = await fetch(`${API_AUTH_BASE}/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp, newPassword }),
  })
  return parseJsonResponse(response, 'Đặt lại mật khẩu thất bại')
}
