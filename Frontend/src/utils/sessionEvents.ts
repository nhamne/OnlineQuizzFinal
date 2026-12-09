import { API_BASE } from '@/api/config'
import { logoutApi } from '@/api/auth.api'
import { refreshSessionSingleFlight } from '@/api/sessionRefresh'
import { useAuthStore } from '@/stores/authStore'

let activeController: AbortController | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let isRunning = false
let connectedUserId: number | null = null
let reconnectAttempt = 0
let listenersAttached = false

const BASE_RECONNECT_DELAY_MS = 3000
const MAX_RECONNECT_DELAY_MS = 60000
const RATE_LIMIT_MIN_DELAY_MS = 60000

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
}

export const stopSessionEventStream = () => {
  isRunning = false
  connectedUserId = null
  reconnectAttempt = 0
  clearReconnectTimer()
  if (activeController) {
    activeController.abort()
    activeController = null
  }
}

export const handleForceAccountLocked = (message?: string) => {
  stopSessionEventStream()
  const authStore = useAuthStore()
  const lockedUserId = authStore.triggerAccountLocked(message)
  if (lockedUserId !== null) {
    logoutApi(lockedUserId).catch(() => {
      // Bỏ qua lỗi mạng khi dọn cookie HttpOnly ở background
    })
  }
}

const scheduleReconnect = (overrideDelayMs?: number) => {
  if (!isRunning) return
  const authStore = useAuthStore()
  if (!authStore.token || authStore.accountLockedModal.isOpen) {
    stopSessionEventStream()
    return
  }

  clearReconnectTimer()
  const computedDelay = Math.min(
    BASE_RECONNECT_DELAY_MS * Math.pow(2, reconnectAttempt),
    MAX_RECONNECT_DELAY_MS,
  )
  const delay =
    typeof overrideDelayMs === 'number' && Number.isFinite(overrideDelayMs) && overrideDelayMs > 0
      ? Math.max(overrideDelayMs, BASE_RECONNECT_DELAY_MS)
      : computedDelay
  reconnectAttempt = Math.min(reconnectAttempt + 1, 5)

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    if (isRunning) {
      void connectLoop()
    }
  }, delay)
}

const processSseFrame = (rawFrame: string) => {
  const lines = rawFrame.split(/\r?\n/)
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim())
    }
  }

  if (eventName === 'account_locked') {
    const rawData = dataLines.join('\n')
    let message: string | undefined
    try {
      const parsed = rawData ? JSON.parse(rawData) : null
      if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        message = parsed.message.trim()
      }
    } catch {
      // ignore malformed JSON
    }
    handleForceAccountLocked(message)
  }
}

const connectLoop = async () => {
  if (!isRunning) return
  const authStore = useAuthStore()
  if (!authStore.token || authStore.accountLockedModal.isOpen) {
    stopSessionEventStream()
    return
  }

  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller

  try {
    let response = await fetch(`${API_BASE}/auth/session-events`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${authStore.token}`,
      },
      signal: controller.signal,
    })

    // Access token hết hạn -> dùng chung single-flight refresh 1 lần duy nhất
    if (response.status === 401 && isRunning) {
      try {
        const refreshed = await refreshSessionSingleFlight()
        if (refreshed?.token && isRunning) {
          if (refreshed.user) {
            authStore.setAuth(refreshed.user, refreshed.token)
          } else {
            authStore.setToken(refreshed.token)
          }
          response = await fetch(`${API_BASE}/auth/session-events`, {
            method: 'GET',
            credentials: 'include',
            headers: {
              Accept: 'text/event-stream',
              Authorization: `Bearer ${refreshed.token}`,
            },
            signal: controller.signal,
          })
        }
      } catch (err: any) {
        if (err?.code === 'ACCOUNT_LOCKED') {
          handleForceAccountLocked(err.message)
          return
        }
        // Dừng ngay khi refresh trả 401/403 để không phát sinh thêm request lặp
        stopSessionEventStream()
        return
      }
    }

    if (response.status === 401) {
      stopSessionEventStream()
      return
    }

    if (response.status === 403) {
      const body = await response.json().catch(() => null)
      if (body?.code === 'ACCOUNT_LOCKED') {
        handleForceAccountLocked(body.message)
        return
      }
      // Không retry vô hạn khi không còn quyền truy cập
      stopSessionEventStream()
      return
    }

    if (response.status === 429) {
      const retryAfterHeader = Number(response.headers.get('Retry-After'))
      const waitMs =
        Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
          ? retryAfterHeader * 1000
          : RATE_LIMIT_MIN_DELAY_MS
      scheduleReconnect(waitMs)
      return
    }

    if (!response.ok || !response.body) {
      scheduleReconnect()
      return
    }

    // Kết nối thành công -> reset backoff
    reconnectAttempt = 0
    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (isRunning) {
      const { value, done } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ''

      for (const frame of frames) {
        if (frame.trim()) {
          processSseFrame(frame)
          if (!isRunning) {
            await reader.cancel().catch(() => {})
            return
          }
        }
      }
    }

    if (isRunning) {
      scheduleReconnect()
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || !isRunning) return
    scheduleReconnect()
  }
}

const handleOnlineOrVisible = () => {
  if (!isRunning) return
  if (typeof document !== 'undefined' && document.hidden) return
  if (reconnectTimer) {
    clearReconnectTimer()
    reconnectAttempt = 0
    void connectLoop()
  }
}

const ensureBrowserListeners = () => {
  if (listenersAttached || typeof window === 'undefined') return
  listenersAttached = true
  window.addEventListener('online', handleOnlineOrVisible)
  document.addEventListener('visibilitychange', handleOnlineOrVisible)
}

export const startSessionEventStream = () => {
  const authStore = useAuthStore()
  if (!authStore.token || authStore.accountLockedModal.isOpen) return
  ensureBrowserListeners()

  const nextUserId = authStore.user?.id ?? null
  if (isRunning && connectedUserId === nextUserId) return
  if (isRunning && connectedUserId !== nextUserId) {
    stopSessionEventStream()
  }

  isRunning = true
  connectedUserId = nextUserId
  reconnectAttempt = 0
  void connectLoop()
}
