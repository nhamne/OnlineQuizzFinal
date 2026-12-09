import router from '@/router'
import { useAuthStore } from '@/stores/authStore'
import { handleForceAccountLocked, stopSessionEventStream } from '@/utils/sessionEvents'
import { refreshSessionSingleFlight } from './sessionRefresh'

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
      const refreshed = await refreshSessionSingleFlight()
      if (refreshed.user) {
        authStore.setAuth(refreshed.user, refreshed.token)
      } else {
        authStore.setToken(refreshed.token)
      }
      response = await executeFetch(refreshed.token)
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
      const isAdminPath = router.currentRoute.value.path.startsWith('/admin')
      const loginTarget = isAdminPath ? '/auth/system-admin/login' : '/auth/login'
      stopSessionEventStream()
      authStore.reset()
      if (router.currentRoute.value.path !== loginTarget) {
        router.push(loginTarget)
      }
      throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại')
    }
  }

  return response
}
