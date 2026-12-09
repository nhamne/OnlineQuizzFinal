import router from '@/router'
import { useAuthStore } from '@/stores/authStore'
import { handleForceAccountLocked } from '@/utils/sessionEvents'
import { refreshTokenApi } from './auth.api'

let refreshPromise: Promise<string> | null = null

const getFreshAccessToken = async (): Promise<string> => {
  if (!refreshPromise) {
    refreshPromise = refreshTokenApi()
      .then((data) => {
        if (!data?.token) {
          throw new Error('Không nhận được Access Token mới')
        }
        return data.token as string
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

const checkAccountLockedResponse = async (response: Response) => {
  if (response.status !== 403) return
  const body = await response
    .clone()
    .json()
    .catch(() => null)
  if (body?.code === 'ACCOUNT_LOCKED') {
    handleForceAccountLocked(body.message)
    throw new Error(body.message || 'Tài khoản của bạn đã bị khóa.')
  }
}

/**
 * Wrapper quanh fetch tự động gắn Access Token, tự refresh khi gặp HTTP 401
 * và phát hiện ngay khi tài khoản bị quản trị viên khóa (HTTP 403 ACCOUNT_LOCKED).
 */
export const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
  const authStore = useAuthStore()

  const executeFetch = (token: string | null) =>
    fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })

  let response = await executeFetch(authStore.token)
  await checkAccountLockedResponse(response)

  if (response.status === 401) {
    try {
      const newAccessToken = await getFreshAccessToken()
      authStore.setToken(newAccessToken)
      response = await executeFetch(newAccessToken)
      await checkAccountLockedResponse(response)
    } catch (error: any) {
      if (error?.code === 'ACCOUNT_LOCKED') {
        handleForceAccountLocked(error.message)
        throw new Error(error.message || 'Tài khoản của bạn đã bị khóa.')
      }
      // Nếu modal khóa tài khoản đang mở thì để modal tự điều hướng sau khi người dùng đọc thông báo
      if (authStore.accountLockedModal.isOpen) {
        throw new Error(authStore.accountLockedModal.message || 'Tài khoản của bạn đã bị khóa.')
      }
      authStore.reset()
      router.push('/auth/login')
      throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại')
    }
  }

  return response
}
