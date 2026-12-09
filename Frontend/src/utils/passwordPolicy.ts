export interface PasswordCheckRule {
  key: string
  label: string
  passed: boolean
}

export const getPasswordPolicyRules = (password: string, role = 'student'): PasswordCheckRule[] => {
  const pwd = String(password || '')
  const minLen = role === 'admin' ? 12 : 8
  return [
    { key: 'len', label: `≥ ${minLen} ký tự`, passed: pwd.length >= minLen },
    { key: 'upper', label: 'Chữ hoa (A-Z)', passed: /[A-Z]/.test(pwd) },
    { key: 'lower', label: 'Chữ thường (a-z)', passed: /[a-z]/.test(pwd) },
    { key: 'digit', label: 'Chữ số (0-9)', passed: /\d/.test(pwd) },
    { key: 'special', label: 'Ký tự đặc biệt', passed: /[^A-Za-z0-9]/.test(pwd) },
  ]
}

export const validatePasswordByRole = (password: string, role = 'student'): string | null => {
  const rules = getPasswordPolicyRules(password, role)
  const failed = rules.filter((r) => !r.passed).map((r) => r.label.toLowerCase())
  if (failed.length === 0) return null
  return role === 'admin'
    ? `Mật khẩu quản trị cần: ${failed.join(', ')}.`
    : `Mật khẩu cần: ${failed.join(', ')}.`
}
