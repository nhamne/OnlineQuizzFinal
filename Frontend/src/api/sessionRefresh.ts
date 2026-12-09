import { refreshTokenApi } from './auth.api'

export interface RefreshSessionResult {
  token: string
  user?: any
}

type AuthError = Error & { code?: string; status?: number }

const TERMINAL_FAILURE_COOLDOWN_MS = 15_000

let activeRefreshPromise: Promise<RefreshSessionResult> | null = null
let terminalFailure: { error: AuthError; failedAt: number } | null = null

/**
 * Xóa trạng thái lỗi phiên cũ khi người dùng vừa đăng nhập mới thành công.
 */
export const resetSessionRefreshState = () => {
  terminalFailure = null
}

/**
 * Cơ chế làm mới Access Token duy nhất (single-flight) dùng chung cho:
 * - router.beforeEach (khôi phục phiên từ HttpOnly cookie sau khi F5)
 * - fetchWithAuth (khi API gặp 401)
 * - sessionEvents SSE stream (khi stream gặp 401)
 *
 * Khi nhận 401/403 từ /api/auth/refresh, lập tức dừng mọi lời gọi trùng lặp khác
 * trong cửa sổ cooldown để không phát sinh nhiều request refresh liên tiếp.
 */
export const refreshSessionSingleFlight = async (): Promise<RefreshSessionResult> => {
  if (terminalFailure) {
    if (Date.now() - terminalFailure.failedAt < TERMINAL_FAILURE_COOLDOWN_MS) {
      throw terminalFailure.error
    }
    terminalFailure = null
  }

  if (!activeRefreshPromise) {
    activeRefreshPromise = refreshTokenApi()
      .then((data) => {
        if (!data?.token) {
          const err = new Error('Không nhận được Access Token mới') as AuthError
          err.status = 401
          throw err
        }
        terminalFailure = null
        return {
          token: data.token as string,
          user: data.user,
        }
      })
      .catch((err: AuthError) => {
        if (err?.status === 401 || err?.status === 403 || err?.code === 'ACCOUNT_LOCKED') {
          terminalFailure = {
            error: err,
            failedAt: Date.now(),
          }
        }
        throw err
      })
      .finally(() => {
        activeRefreshPromise = null
      })
  }

  return activeRefreshPromise
}
