const CONSOLE_PRINT_COOLDOWN_MS = 10_000

let lastPrintedAt = 0

/**
 * In cảnh báo chống tấn công Self-XSS chuẩn (tương tự Facebook / Discord)
 * ngay trong DevTools Console.
 */
export const printSelfXssConsoleWarning = (force = false) => {
  if (typeof window === 'undefined' || typeof console === 'undefined') return

  const now = Date.now()
  if (!force && now - lastPrintedAt < CONSOLE_PRINT_COOLDOWN_MS) return
  lastPrintedAt = now

  try {
    console.log(
      '%cDỪNG LẠI!',
      'color: #dc2626; font-size: 46px; font-weight: 900; -webkit-text-stroke: 1.5px #7f1d1d; text-shadow: 0 2px 6px rgba(220,38,38,0.28);',
    )
    console.log(
      '%cCẢNH BÁO BẢO MẬT SELF-XSS — ONLINEQUIZZ',
      'color: #b91c1c; font-size: 16px; font-weight: 800; background: #fef2f2; padding: 6px 12px; border: 1.5px solid #fca5a5; border-radius: 8px;',
    )
    console.log(
      '%cĐây là tính năng trình duyệt dành cho nhà phát triển.\n' +
        'Nếu ai đó yêu cầu bạn sao chép và dán bất kỳ đoạn mã nào vào đây để "hack điểm", "xem đáp án" hoặc mở khóa tính năng ẩn, đó là hành vi LỪA ĐẢO (Self-XSS).\n' +
        'Việc dán mã lạ tại đây có thể khiến kẻ gian chiếm quyền điều khiển phiên đăng nhập và dữ liệu tài khoản OnlineQuizz của bạn!',
      'color: #1e293b; font-size: 14px; font-weight: 600; line-height: 1.6;',
    )
    console.log(
      '%c👉 Tuyệt đối KHÔNG dán hoặc chạy mã không rõ nguồn gốc tại bảng điều khiển này.\n' +
        '👉 Xem thêm tại: https://en.wikipedia.org/wiki/Self-XSS',
      'color: #0369a1; font-size: 13px; font-weight: 600; line-height: 1.6;',
    )
  } catch {
    // Ignore console restriction
  }
}

export const isDevToolsShortcut = (e: KeyboardEvent): boolean => {
  const key = (e.key || '').toUpperCase()
  const isF12 = key === 'F12' || e.keyCode === 123
  const isCtrlShiftDevTools =
    e.ctrlKey && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')
  const isMacOptionDevTools =
    e.metaKey && e.altKey && (key === 'I' || key === 'J' || key === 'C')

  return isF12 || isCtrlShiftDevTools || isMacOptionDevTools
}
