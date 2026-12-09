const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export const TURNSTILE_SITE_KEY = (
  import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
).trim()

export const isTurnstileEnabled = Boolean(TURNSTILE_SITE_KEY)

export interface TurnstileRenderOptions {
  sitekey: string
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'compact' | 'flexible'
  language?: string
  action?: string
  callback?: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
  'timeout-callback'?: () => void
}

export interface TurnstileGlobal {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

let loadPromise: Promise<TurnstileGlobal> | null = null

export const loadTurnstileScript = (): Promise<TurnstileGlobal> => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Trình duyệt không khả dụng'))
  }

  const existingTurnstile = (window as any).turnstile as TurnstileGlobal | undefined
  if (existingTurnstile?.render) {
    return Promise.resolve(existingTurnstile)
  }

  if (loadPromise) {
    return loadPromise
  }

  loadPromise = new Promise<TurnstileGlobal>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-cf-turnstile="true"]',
    )

    const waitForGlobal = () => {
      const started = Date.now()
      const timer = setInterval(() => {
        const api = (window as any).turnstile as TurnstileGlobal | undefined
        if (api?.render) {
          clearInterval(timer)
          resolve(api)
        } else if (Date.now() - started > 8000) {
          clearInterval(timer)
          loadPromise = null
          reject(new Error('Không thể khởi tạo Cloudflare Turnstile'))
        }
      }, 60)
    }

    if (existingScript) {
      waitForGlobal()
      return
    }

    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.dataset.cfTurnstile = 'true'
    script.onload = () => waitForGlobal()
    script.onerror = () => {
      loadPromise = null
      reject(new Error('Không thể tải tiện ích xác minh bảo mật Cloudflare Turnstile'))
    }
    document.head.appendChild(script)
  })

  return loadPromise
}
