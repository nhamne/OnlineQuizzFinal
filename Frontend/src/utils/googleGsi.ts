let googleGsiPromise: Promise<any> | null = null

/**
 * Nạp động Google Identity Services SDK chỉ khi người dùng cần đăng nhập Google
 * (tránh nhúng script bên thứ 3 trên toàn bộ ứng dụng và trang Admin Login).
 */
export const loadGoogleGsiScript = (): Promise<any> => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Không hỗ trợ ngoài trình duyệt'))
  }

  const existingGoogle = (window as any).google
  if (existingGoogle?.accounts?.oauth2) {
    return Promise.resolve(existingGoogle)
  }

  if (googleGsiPromise) {
    return googleGsiPromise
  }

  googleGsiPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-google-gsi="true"]',
    )
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve((window as any).google), { once: true })
      existingScript.addEventListener(
        'error',
        () => {
          googleGsiPromise = null
          reject(new Error('Không thể tải thư viện Google Sign-In. Vui lòng kiểm tra kết nối mạng.'))
        },
        { once: true },
      )
      return
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.dataset.googleGsi = 'true'
    script.onload = () => {
      const g = (window as any).google
      if (g?.accounts?.oauth2) {
        resolve(g)
      } else {
        googleGsiPromise = null
        reject(new Error('Thư viện Google Sign-In khởi tạo không thành công.'))
      }
    }
    script.onerror = () => {
      googleGsiPromise = null
      script.remove()
      reject(new Error('Không thể tải thư viện Google Sign-In. Vui lòng kiểm tra kết nối mạng.'))
    }
    document.head.appendChild(script)
  })

  return googleGsiPromise
}
