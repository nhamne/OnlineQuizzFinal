import router from '@/router'
import { useAuthStore } from '@/stores/authStore'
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

/**
 * Wrapper quanh fetch tự động gắn Access Token và tự refresh khi gặp HTTP 401.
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

  if (response.status === 401) {
    try {
      const newAccessToken = await getFreshAccessToken()
      authStore.setToken(newAccessToken)
      response = await executeFetch(newAccessToken)
    } catch {
      authStore.reset()
      router.push('/auth/login')
      throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại')
    }
  }

  return response
}
