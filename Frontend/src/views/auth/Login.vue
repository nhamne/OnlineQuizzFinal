<template>
  <div
    class="w-full max-w-[440px] bg-white lg:bg-transparent rounded-2xl lg:rounded-none p-5 sm:p-8 lg:p-0 shadow-sm lg:shadow-none border border-slate-200/80 lg:border-none"
  >
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <div class="relative flex items-center bg-[#F1F5F9] rounded-2xl">
      <div
        class="absolute mx-1 w-[calc(50%-4px)] h-[calc(100%-8px)] rounded-2xl bg-white shadow transition-transform duration-300 ease-out"
        :class="currentRole === 'teacher' ? 'translate-x-full' : 'translate-x-0'"
      ></div>
      <button
        type="button"
        class="text-sm sm:text-base py-2.5 sm:py-3 flex items-center w-1/2 justify-center z-10 font-semibold cursor-pointer"
        @click="currentRole = 'student'"
        :class="currentRole === 'student' ? 'text-[#0369A1]' : 'text-[#536D91]'"
      >
        Học sinh
      </button>
      <button
        type="button"
        class="text-sm sm:text-base py-2.5 sm:py-3 flex items-center w-1/2 justify-center z-10 font-semibold cursor-pointer"
        @click="currentRole = 'teacher'"
        :class="currentRole === 'teacher' ? 'text-[#0369A1]' : 'text-[#536D91]'"
      >
        Giáo viên
      </button>
    </div>

    <div class="w-full">
      <h1 class="mt-6 sm:mt-8 font-semibold text-2xl sm:text-3xl text-[#001e2f]">
        {{ currentRole === 'teacher' ? 'Giáo viên' : 'Học sinh' }} đăng nhập
      </h1>
      <p class="text-sm sm:text-base text-[#334155] mt-1.5 sm:mt-2">
        Đăng nhập để tiếp tục làm việc của bạn
      </p>

      <!-- Thông báo khóa tạm đếm ngược real-time hoặc lỗi thông thường -->
      <div
        v-if="lockout.isLocked.value"
        class="mt-4 p-3 text-sm text-red-700 bg-red-100 border border-red-200 rounded-lg font-medium tabular-nums"
      >
        {{ lockout.liveMessage.value }}
      </div>
      <div v-else-if="errorMessage" class="mt-4 p-3 text-sm text-red-600 bg-red-100 rounded-lg">
        {{ errorMessage }}
      </div>

      <form @submit.prevent="handleLogin" novalidate autocomplete="off" class="mt-6">
        <div class="flex flex-col items-start gap-2">
          <Input v-model="email" type="email" placeholder="name@edu.vn" class="w-full"></Input>
        </div>
        <div class="flex flex-col items-start gap-2 mt-2">
          <Input
            v-model="password"
            placeholder="Mật khẩu"
            variant="password"
            type="password"
            class="w-full"
          ></Input>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 mt-4">
          <label for="remember" class="flex items-center gap-2 cursor-pointer select-none">
            <input
              v-model="rememberMe"
              type="checkbox"
              name="remember"
              id="remember"
              class="cursor-pointer accent-[#0369A1]"
            />
            <span class="text-sm text-[#62738b]">Ghi nhớ đăng nhập</span>
          </label>
          <button
            type="button"
            @click="openForgotModal"
            class="text-[#0369A1] font-medium text-sm hover:underline cursor-pointer"
          >
            Quên mật khẩu?
          </button>
        </div>

        <TurnstileWidget
          ref="loginTurnstileRef"
          v-model="loginCaptchaToken"
          action="login"
          class="mt-4"
        />

        <button
          :disabled="isLoading || isGoogleLoading || lockout.isLocked.value"
          class="flex items-center justify-center gap-1 w-full mt-5 py-3.5 rounded-xl text-white font-semibold bg-[#0369A1] hover:bg-[#005380] transition-colors duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          type="submit"
        >
          <span v-if="isLoading">Đang xử lý</span>
          <span v-else>Đăng nhập</span>
          <Icon :name="isLoading ? 'loading' : 'arrow-right'" color="white" size="22" />
        </button>

        <!-- Divider -->
        <div class="flex items-center gap-3 my-4">
          <div class="flex-1 h-px bg-gray-200"></div>
          <span class="text-xs text-gray-400 uppercase font-medium">hoặc</span>
          <div class="flex-1 h-px bg-gray-200"></div>
        </div>

        <!-- Google Login Button -->
        <button
          type="button"
          :disabled="isLoading || isGoogleLoading"
          @click="handleGoogleLogin"
          class="w-full py-3 px-4 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-sm flex items-center justify-center gap-3 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
        >
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          <span>{{ isGoogleLoading ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google' }}</span>
        </button>
      </form>

      <div class="mt-5 flex justify-center items-center gap-2 text-sm">
        <span>Chưa có tài khoản? </span>
        <router-link to="/auth/register" class="text-[#0369A1] font-semibold">
          Đăng ký ngay
        </router-link>
      </div>

      <p class="mt-3.5 text-center text-xs text-[#64748B] leading-relaxed">
        Bằng việc đăng nhập, bạn đồng ý tuân thủ
        <button
          type="button"
          @click="isTermsModalOpen = true"
          class="text-[#0369A1] font-medium hover:underline cursor-pointer"
        >
          Điều khoản & Chính sách bảo mật
        </button>
        của hệ thống.
      </p>

      <div class="mt-5 text-[#9298a0] uppercase text-xs tracking-widest text-center">
        Nền tảng thi trực tuyến
      </div>
    </div>

    <!-- Modal Quên mật khẩu (2 bước: Gửi OTP -> Đặt lại mật khẩu) -->
    <Popup
      v-model="isForgotModalOpen"
      :title="forgotStep === 1 ? 'Quên mật khẩu' : 'Đặt lại mật khẩu mới'"
      :desc="
        forgotStep === 1
          ? 'Nhập email tài khoản để nhận mã xác nhận OTP (hiệu lực 10 phút)'
          : `Nhập mã OTP đã gửi tới ${forgotEmail} và mật khẩu mới`
      "
      width="460px"
      icon="key"
      :btnAcceptText="
        isForgotLoading
          ? 'Đang xử lý...'
          : forgotStep === 1
            ? 'Gửi mã xác nhận'
            : 'Đặt lại mật khẩu'
      "
      @accept="handleForgotSubmit"
    >
      <template #custom-body>
        <div class="p-5 sm:p-6 space-y-4">
          <div v-if="forgotError" class="p-3 text-xs sm:text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl">
            {{ forgotError }}
          </div>

          <div
            v-if="forgotStep === 2 && devOtpHint"
            class="p-3 text-xs bg-blue-50 border border-blue-200 text-blue-800 rounded-xl"
          >
            <strong>Mã OTP (môi trường dev):</strong>
            <span class="font-mono font-bold text-sm ml-1 select-all">{{ devOtpHint }}</span>
          </div>

          <template v-if="forgotStep === 1">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1">
                Email đăng ký <span class="text-red-500">*</span>
              </label>
              <Input v-model="forgotEmail" type="email" placeholder="name@edu.vn" class="w-full" />
            </div>
            <TurnstileWidget
              v-if="isForgotModalOpen"
              ref="forgotTurnstileRef"
              v-model="forgotCaptchaToken"
              action="forgot_password"
            />
          </template>

          <template v-else>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700">
                  Mã OTP (6 chữ số) <span class="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  @click="forgotStep = 1"
                  class="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Đổi email / Gửi lại
                </button>
              </div>
              <Input v-model="forgotOtp" placeholder="Nhập 6 chữ số OTP" class="w-full" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1">
                Mật khẩu mới <span class="text-red-500">*</span>
              </label>
              <Input
                v-model="forgotNewPassword"
                variant="password"
                type="password"
                placeholder="≥ 12 ký tự gồm chữ hoa, thường, số, ký tự đặc biệt"
                class="w-full"
              />
              <PasswordStrengthMeter :password="forgotNewPassword" :role="currentRole || 'student'" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1">
                Xác nhận mật khẩu mới <span class="text-red-500">*</span>
              </label>
              <Input
                v-model="forgotConfirmPassword"
                variant="password"
                type="password"
                placeholder="Nhập lại mật khẩu mới"
                class="w-full"
              />
            </div>
          </template>
        </div>
      </template>
    </Popup>
    <!-- Popup Xác thực Email OTP khi đăng nhập -->
    <EmailOtpModal
      v-model="isEmailOtpModalOpen"
      v-model:otp="loginEmailOtpCode"
      title="Xác thực đăng nhập qua Email"
      desc="Nhập mã OTP 6 chữ số đã được gửi tới email của bạn để hoàn tất đăng nhập."
      acceptText="Xác nhận đăng nhập"
      :email="pendingEmailOtp?.email || ''"
      :maskedEmail="pendingEmailOtp?.maskedEmail || ''"
      :errorMessage="loginEmailOtpError"
      :devOtp="loginEmailDevOtp"
      :isSubmitting="isVerifyingEmailOtp"
      :isResending="isResendingEmailOtp"
      :cooldownTrigger="loginOtpCooldownTrigger"
      :cooldownSeconds="loginOtpCooldownSeconds"
      @submit="handleVerifyLoginEmailOtp"
      @resend="handleResendLoginEmailOtp"
      @cancel="pendingEmailOtp = null"
    />

    <!-- Popup Xác thực 2 lớp (2FA) cho tài khoản Giáo viên đã bật 2FA -->
    <Popup
      v-model="is2FAModalOpen"
      title="Xác thực 2 lớp (2FA)"
      desc="Mở ứng dụng Google Authenticator và nhập mã 6 chữ số để hoàn tất đăng nhập."
      width="440px"
      icon="check-shield"
      :btnAcceptText="isVerifying2FA ? 'Đang xác thực...' : 'Xác nhận'"
      @accept="handleVerifyTeacher2FA"
      @cancel="pending2FA = null"
    >
      <template #custom-body>
        <div class="p-5 sm:p-6 space-y-4">
          <div class="text-xs text-gray-500">
            Tài khoản: <strong class="text-gray-800">{{ pending2FA?.email }}</strong>
          </div>
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
              Mã xác thực 6 chữ số <span class="text-red-500">*</span>
            </label>
            <input
              v-model="login2FACode"
              type="text"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
              placeholder="000000"
              class="w-full px-4 py-3 text-center text-2xl font-bold tracking-[0.45em] border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
              @keyup.enter="handleVerifyTeacher2FA"
            />
          </div>
          <p v-if="login2FAError" class="text-xs font-medium text-red-600">
            {{ login2FAError }}
          </p>
        </div>
      </template>
    </Popup>

    <!-- Popup Điều khoản & Chính sách bảo mật -->
    <TermsPolicyModal
      v-model="isTermsModalOpen"
      readonly
    />
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import PasswordStrengthMeter from '@/components/custom/PasswordStrengthMeter.vue'
import EmailOtpModal from '@/components/custom/EmailOtpModal.vue'
import Popup from '@/components/custom/Popup.vue'
import TermsPolicyModal from '@/components/custom/TermsPolicyModal.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import TurnstileWidget from '@/components/custom/TurnstileWidget.vue'
import { validatePasswordByRole } from '@/utils/passwordPolicy'
import { validateEmailFormat } from '@/utils/inputValidation'
import { loadGoogleGsiScript } from '@/utils/googleGsi'
import { isTurnstileEnabled } from '@/utils/turnstile'
import { useLockoutCountdown } from '@/utils/lockoutCountdown'
import { type Ref, inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  forgotPasswordApi,
  googleLoginApi,
  loginApi,
  resendLoginEmailOtpApi,
  resetPasswordApi,
  verifyAdmin2FALoginApi,
  verifyLoginEmailOtpApi,
} from '@/api/auth.api'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const authStore = useAuthStore()

const savedRememberedEmail = localStorage.getItem('remembered_email') || ''
const email = ref(savedRememberedEmail)
const password = ref('')
const rememberMe = ref(Boolean(savedRememberedEmail))
const isTermsModalOpen = ref(false)

const errorMessage = ref('')
const lockout = useLockoutCountdown()
const isLoading = ref(false)
const isGoogleLoading = ref(false)
const loginCaptchaToken = ref('')
const loginTurnstileRef = ref<{ reset: () => void } | null>(null)
const is2FAModalOpen = ref(false)
const pending2FA = ref<{ tempToken: string; email: string } | null>(null)
const login2FACode = ref('')
const login2FAError = ref('')
const isVerifying2FA = ref(false)

const isEmailOtpModalOpen = ref(false)
const pendingEmailOtp = ref<{ tempToken: string; email: string; maskedEmail: string } | null>(null)
const loginEmailOtpCode = ref('')
const loginEmailOtpError = ref('')
const loginEmailDevOtp = ref('')
const isVerifyingEmailOtp = ref(false)
const isResendingEmailOtp = ref(false)
const loginOtpCooldownTrigger = ref(0)
const loginOtpCooldownSeconds = ref(45)

const toastState = ref({
  isOpen: false,
  type: 'success' as 'info' | 'success' | 'warning' | 'error',
  label: '',
  content: '',
})

const showToast = (
  type: 'info' | 'success' | 'warning' | 'error',
  label: string,
  content: string,
) => {
  toastState.value = { isOpen: true, type, label, content }
}

const currentRole = inject<Ref<'student' | 'teacher'>>('authrole')

watch(email, (nextEmail) => {
  lockout.clearIfEmailChanged(nextEmail)
})

if (currentRole) {
  watch(currentRole, () => {
    email.value = ''
    password.value = ''
    errorMessage.value = ''
    lockout.stop()
    loginTurnstileRef.value?.reset()
  })
}

const handleLogin = async () => {
  if (lockout.isLocked.value) return
  errorMessage.value = ''
  const emailError = validateEmailFormat(email.value)
  if (emailError) {
    errorMessage.value = emailError
    return
  }
  if (!password.value) {
    errorMessage.value = 'Vui lòng nhập mật khẩu.'
    return
  }
  if (isTurnstileEnabled && !loginCaptchaToken.value) {
    errorMessage.value = 'Vui lòng hoàn tất xác minh bảo mật (CAPTCHA) trước khi đăng nhập.'
    return
  }

  isLoading.value = true
  try {
    const data = await loginApi(
      email.value,
      password.value,
      rememberMe.value,
      loginCaptchaToken.value || undefined,
    )

    if (data.requires2FA && data.tempToken) {
      if (currentRole && data.role && data.role !== currentRole.value) {
        const roleName =
          data.role === 'teacher' ? 'Giáo viên' : data.role === 'admin' ? 'Quản trị viên' : 'Học sinh'
        throw new Error(`Tài khoản này là của ${roleName}. Vui lòng chuyển đúng tab`)
      }
      pending2FA.value = { tempToken: data.tempToken, email: data.email || email.value }
      login2FACode.value = ''
      login2FAError.value = ''
      is2FAModalOpen.value = true
      loginTurnstileRef.value?.reset()
      return
    }

    if (data.requiresEmailOtp && data.tempToken) {
      if (currentRole && data.role && data.role !== currentRole.value) {
        const roleName =
          data.role === 'teacher' ? 'Giáo viên' : data.role === 'admin' ? 'Quản trị viên' : 'Học sinh'
        throw new Error(`Tài khoản này là của ${roleName}. Vui lòng chuyển đúng tab`)
      }
      pendingEmailOtp.value = {
        tempToken: data.tempToken,
        email: data.email || email.value.trim(),
        maskedEmail: data.maskedEmail || data.email || email.value.trim(),
      }
      loginEmailOtpCode.value = ''
      loginEmailOtpError.value = ''
      loginEmailDevOtp.value = data.devOtp || ''
      loginOtpCooldownSeconds.value = data.resendCooldownSeconds || 45
      loginOtpCooldownTrigger.value += 1
      isEmailOtpModalOpen.value = true
      loginTurnstileRef.value?.reset()
      showToast('info', 'Đã gửi mã OTP', data.message || 'Vui lòng kiểm tra email để lấy mã OTP.')
      return
    }

    if (currentRole && data.user.role !== currentRole.value) {
      const roleName =
        data.user.role === 'teacher'
          ? 'Giáo viên'
          : data.user.role === 'admin'
            ? 'Quản trị viên'
            : 'Học sinh'
      throw new Error(`Tài khoản này là của ${roleName}. Vui lòng chuyển đúng tab`)
    }
    if (rememberMe.value) {
      localStorage.setItem('remembered_email', email.value)
    } else {
      localStorage.removeItem('remembered_email')
    }
    authStore.setAuth(data.user, data.token, rememberMe.value)
    lockout.stop()
    if (data.user.role === 'teacher') {
      router.push('/teacher/dashboard')
    } else if (data.user.role === 'student') {
      router.push('/student/dashboard')
    }
  } catch (error: any) {
    if (!lockout.startFromError(error, email.value)) {
      errorMessage.value = error.message
    }
    loginTurnstileRef.value?.reset()
  } finally {
    isLoading.value = false
  }
}

const handleVerifyLoginEmailOtp = async (otp: string) => {
  if (!pendingEmailOtp.value || isVerifyingEmailOtp.value) return
  if (!/^\d{6}$/.test(otp)) {
    loginEmailOtpError.value = 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.'
    return
  }
  isVerifyingEmailOtp.value = true
  loginEmailOtpError.value = ''
  try {
    const res = await verifyLoginEmailOtpApi(pendingEmailOtp.value.tempToken, otp)
    const emailToRemember = pendingEmailOtp.value.email || email.value
    if (rememberMe.value && emailToRemember) {
      localStorage.setItem('remembered_email', emailToRemember)
    } else {
      localStorage.removeItem('remembered_email')
    }
    isEmailOtpModalOpen.value = false
    pendingEmailOtp.value = null
    authStore.setAuth(res.user, res.token, rememberMe.value)
    lockout.stop()
    if (res.user.role === 'teacher') {
      router.push('/teacher/dashboard')
    } else if (res.user.role === 'admin') {
      router.push('/admin/dashboard')
    } else {
      router.push('/student/dashboard')
    }
  } catch (err: any) {
    loginEmailOtpError.value = err.message || 'Mã OTP không chính xác hoặc đã hết hạn.'
  } finally {
    isVerifyingEmailOtp.value = false
  }
}

const handleResendLoginEmailOtp = async () => {
  if (!pendingEmailOtp.value?.tempToken || isResendingEmailOtp.value) return
  isResendingEmailOtp.value = true
  loginEmailOtpError.value = ''
  try {
    const res = await resendLoginEmailOtpApi(pendingEmailOtp.value.tempToken)
    loginEmailDevOtp.value = res.devOtp || ''
    loginOtpCooldownSeconds.value = res.resendCooldownSeconds || 45
    loginOtpCooldownTrigger.value += 1
    showToast('info', 'Đã gửi lại mã OTP', res.message || 'Vui lòng kiểm tra hộp thư của bạn.')
  } catch (err: any) {
    loginEmailOtpError.value = err.message || 'Không thể gửi lại mã OTP.'
    if (err?.retryAfterSeconds) {
      loginOtpCooldownSeconds.value = err.retryAfterSeconds
      loginOtpCooldownTrigger.value += 1
    }
  } finally {
    isResendingEmailOtp.value = false
  }
}

const handleVerifyTeacher2FA = async () => {
  if (!pending2FA.value || isVerifying2FA.value) return
  const cleanCode = login2FACode.value.replace(/\s+/g, '')
  if (!/^\d{6}$/.test(cleanCode)) {
    login2FAError.value = 'Vui lòng nhập đủ mã 6 chữ số.'
    return
  }
  isVerifying2FA.value = true
  login2FAError.value = ''
  try {
    const res = await verifyAdmin2FALoginApi(pending2FA.value.tempToken, cleanCode)
    const emailToRemember = pending2FA.value.email || email.value
    if (rememberMe.value && emailToRemember) {
      localStorage.setItem('remembered_email', emailToRemember)
    } else {
      localStorage.removeItem('remembered_email')
    }
    is2FAModalOpen.value = false
    pending2FA.value = null
    authStore.setAuth(res.user, res.token, rememberMe.value)
    if (res.user.role === 'teacher') {
      router.push('/teacher/dashboard')
    } else if (res.user.role === 'admin') {
      router.push('/admin/dashboard')
    } else {
      router.push('/student/dashboard')
    }
  } catch (err: any) {
    login2FAError.value = err.message || 'Mã xác thực 2FA không chính xác'
  } finally {
    isVerifying2FA.value = false
  }
}

const handleGoogleLogin = async () => {
  errorMessage.value = ''
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  if (!clientId) {
    errorMessage.value =
      'Chưa cấu hình VITE_GOOGLE_CLIENT_ID trong file Frontend/.env để sử dụng Đăng nhập bằng Google.'
    return
  }

  isGoogleLoading.value = true
  try {
    const googleObj = (window as any).google?.accounts?.oauth2
      ? (window as any).google
      : await loadGoogleGsiScript()
    if (!googleObj?.accounts?.oauth2) {
      throw new Error(
        'Thư viện Google Sign-In chưa tải xong. Vui lòng kiểm tra kết nối mạng và thử lại.',
      )
    }

    const tokenClient = googleObj.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: async (tokenResponse: any) => {
        if (tokenResponse?.error || !tokenResponse?.access_token) {
          isGoogleLoading.value = false
          if (tokenResponse?.error !== 'access_denied') {
            errorMessage.value = 'Xác thực Google không thành công. Vui lòng thử lại.'
          }
          return
        }
        try {
          const data = await googleLoginApi(
            tokenResponse.access_token,
            currentRole?.value || 'student',
            rememberMe.value,
          )
          if (data.requires2FA && data.tempToken) {
            pending2FA.value = { tempToken: data.tempToken, email: data.email || '' }
            login2FACode.value = ''
            login2FAError.value = ''
            is2FAModalOpen.value = true
            return
          }
          authStore.setAuth(data.user, data.token, rememberMe.value)
          if (data.user.role === 'teacher') {
            router.push('/teacher/dashboard')
          } else if (data.user.role === 'student') {
            router.push('/student/dashboard')
          }
        } catch (err: any) {
          errorMessage.value = err.message || 'Đăng nhập bằng Google thất bại'
        } finally {
          isGoogleLoading.value = false
        }
      },
      error_callback: () => {
        isGoogleLoading.value = false
      },
    })
    tokenClient.requestAccessToken({ prompt: 'select_account' })
  } catch (err: any) {
    isGoogleLoading.value = false
    errorMessage.value = err?.message || 'Không thể mở cửa sổ đăng nhập Google'
  }
}

// Forgot Password Modal State
const isForgotModalOpen = ref(false)
const forgotStep = ref<1 | 2>(1)
const forgotEmail = ref('')
const forgotOtp = ref('')
const forgotNewPassword = ref('')
const forgotConfirmPassword = ref('')
const forgotError = ref('')
const devOtpHint = ref('')
const isForgotLoading = ref(false)
const forgotCaptchaToken = ref('')
const forgotTurnstileRef = ref<{ reset: () => void } | null>(null)

const openForgotModal = () => {
  forgotStep.value = 1
  forgotEmail.value = email.value.trim()
  forgotOtp.value = ''
  forgotNewPassword.value = ''
  forgotConfirmPassword.value = ''
  forgotError.value = ''
  devOtpHint.value = ''
  forgotCaptchaToken.value = ''
  isForgotModalOpen.value = true
}

const handleForgotSubmit = async () => {
  forgotError.value = ''
  if (isForgotLoading.value) return

  if (forgotStep.value === 1) {
    const forgotEmailError = validateEmailFormat(forgotEmail.value)
    if (forgotEmailError) {
      forgotError.value = forgotEmailError
      return
    }
    if (isTurnstileEnabled && !forgotCaptchaToken.value) {
      forgotError.value = 'Vui lòng hoàn tất xác minh bảo mật (CAPTCHA) trước khi gửi mã OTP.'
      return
    }
    isForgotLoading.value = true
    try {
      const res = await forgotPasswordApi(
        forgotEmail.value.trim(),
        forgotCaptchaToken.value || undefined,
      )
      devOtpHint.value = res.devOtp || ''
      forgotCaptchaToken.value = ''
      forgotStep.value = 2
      showToast('info', 'Đã gửi mã OTP', res.message || 'Vui lòng kiểm tra mã OTP để đặt lại mật khẩu.')
    } catch (err: any) {
      forgotError.value = err.message || 'Không thể gửi mã xác nhận'
      forgotTurnstileRef.value?.reset()
    } finally {
      isForgotLoading.value = false
    }
  } else {
    if (!forgotOtp.value.trim() || !forgotNewPassword.value || !forgotConfirmPassword.value) {
      forgotError.value = 'Vui lòng nhập đầy đủ mã OTP và mật khẩu mới!'
      return
    }
    const pwdError = validatePasswordByRole(forgotNewPassword.value, currentRole?.value || 'student')
    if (pwdError) {
      forgotError.value = pwdError
      return
    }
    if (forgotNewPassword.value !== forgotConfirmPassword.value) {
      forgotError.value = 'Mật khẩu xác nhận không trùng khớp!'
      return
    }

    isForgotLoading.value = true
    try {
      const res = await resetPasswordApi(
        forgotEmail.value.trim(),
        forgotOtp.value.trim(),
        forgotNewPassword.value,
      )
      isForgotModalOpen.value = false
      email.value = forgotEmail.value.trim()
      password.value = ''
      showToast('success', 'Thành công', res.message || 'Đặt lại mật khẩu thành công!')
    } catch (err: any) {
      forgotError.value = err.message || 'Đặt lại mật khẩu thất bại'
    } finally {
      isForgotLoading.value = false
    }
  }
}
onMounted(() => {
  if (import.meta.env.VITE_GOOGLE_CLIENT_ID) {
    loadGoogleGsiScript().catch(() => {})
  }
})
</script>
