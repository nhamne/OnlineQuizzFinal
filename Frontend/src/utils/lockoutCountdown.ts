import { computed, onUnmounted, ref } from 'vue'

export const formatLockoutDurationVi = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.ceil(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins > 0) {
    return `${mins} phút ${String(secs).padStart(2, '0')} giây`
  }
  return `${secs} giây`
}

export const extractRetryAfterSeconds = (error: any): number => {
  const explicit = Number(error?.retryAfterSeconds)
  if (Number.isFinite(explicit) && explicit > 0) {
    return Math.ceil(explicit)
  }

  const msg = typeof error?.message === 'string' ? error.message : ''
  const isLockoutError =
    error?.code === 'ACCOUNT_TEMP_LOCKED' ||
    error?.status === 429 ||
    /tạm thời bị khóa|tạm thời bị giới hạn/i.test(msg)

  if (!isLockoutError || !msg) return 0

  const minMatch = msg.match(/(\d+)\s*phút/i)
  const secMatch = msg.match(/(\d+)\s*giây/i)
  const mins = minMatch ? Number(minMatch[1]) || 0 : 0
  const secs = secMatch ? Number(secMatch[1]) || 0 : 0
  return mins * 60 + secs
}

/**
 * Composable đếm ngược thời gian khóa tạm đăng nhập theo thời gian thực (mỗi 1 giây),
 * neo theo Date.now() để chuyển tab / tắt màn hình điện thoại vẫn chính xác tuyệt đối.
 */
export const useLockoutCountdown = () => {
  const remainingSeconds = ref(0)
  const basePrefix = ref(
    'Tài khoản tạm thời bị khóa đăng nhập do nhập sai mật khẩu quá 5 lần.',
  )
  let deadlineMs = 0
  let lockedEmail = ''
  let timer: ReturnType<typeof setInterval> | null = null

  const stop = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    remainingSeconds.value = 0
    deadlineMs = 0
    lockedEmail = ''
  }

  const tick = () => {
    if (!deadlineMs) {
      stop()
      return
    }
    const next = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
    remainingSeconds.value = next
    if (next <= 0) {
      stop()
    }
  }

  const startFromError = (error: any, emailInput = ''): boolean => {
    const secs = extractRetryAfterSeconds(error)
    if (secs <= 0) return false

    const rawMsg = typeof error?.message === 'string' ? error.message.trim() : ''
    const splitMatch = rawMsg.match(/^(.*?)(?:Vui lòng thử lại sau|trong\s+\d+\s*phút)/i)
    if (splitMatch?.[1]?.trim()) {
      basePrefix.value = splitMatch[1].trim()
    } else if (/IP tạm thời bị giới hạn/i.test(rawMsg)) {
      basePrefix.value = 'Quá nhiều lần thử thất bại.'
    } else {
      basePrefix.value =
        'Tài khoản tạm thời bị khóa đăng nhập do nhập sai mật khẩu quá 5 lần.'
    }

    lockedEmail = emailInput.trim().toLowerCase()
    deadlineMs = Date.now() + secs * 1000
    remainingSeconds.value = secs

    if (timer) clearInterval(timer)
    timer = setInterval(tick, 1000)
    return true
  }

  const clearIfEmailChanged = (nextEmail: string) => {
    if (!remainingSeconds.value || !lockedEmail) return
    if (nextEmail.trim().toLowerCase() !== lockedEmail) {
      stop()
    }
  }

  const isLocked = computed(() => remainingSeconds.value > 0)

  const liveMessage = computed(() => {
    if (remainingSeconds.value <= 0) return ''
    return `${basePrefix.value} Vui lòng thử lại sau ${formatLockoutDurationVi(remainingSeconds.value)}.`
  })

  onUnmounted(() => {
    stop()
  })

  return {
    remainingSeconds,
    isLocked,
    liveMessage,
    startFromError,
    clearIfEmailChanged,
    stop,
  }
}
