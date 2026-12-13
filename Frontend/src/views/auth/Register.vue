<template>
  <div
    class="w-full max-w-[440px] bg-white lg:bg-transparent rounded-2xl lg:rounded-none p-5 sm:p-8 lg:p-0 shadow-sm lg:shadow-none border border-slate-200/80 lg:border-none"
  >
    <Teleport to="body">
      <ToastMessage
        v-model="isOpenToastMessage"
        type="success"
        label="Đăng ký thành công"
        content="Vui lòng đăng nhập lại!"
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
        Tạo tài khoản {{ currentRole === 'teacher' ? 'Giáo viên' : 'Học sinh' }}
      </h1>
      <p class="text-sm sm:text-base text-[#334155] mt-1.5 sm:mt-2">
        Hoàn tất thông tin để bắt đầu sử dụng hệ thống.
      </p>
      <div v-if="errorMessage" class="mt-4 p-3 text-sm text-red-600 bg-red-100 rounded-lg">
        {{ errorMessage }}
      </div>
      <form @submit.prevent="handleRegister" novalidate autocomplete="off" class="mt-5 sm:mt-6">
        <div class="flex flex-col items-start gap-1.5">
          <label for="fullName" class="font-semibold text-xs text-[#62738B] uppercase"
            >Họ và tên</label
          >
          <Input v-model="fullName" placeholder="Nguyễn Văn A" class="w-full"></Input>
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="email" class="font-semibold text-xs text-[#62738B] uppercase">Email</label>
          <Input v-model="email" type="email" placeholder="name@edu.vn" class="w-full"></Input>
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="password" class="font-semibold text-xs text-[#62738B] uppercase"
            >Mật khẩu</label
          >
          <Input
            v-model="password"
            placeholder="≥ 12 ký tự gồm chữ hoa, thường, số, ký tự đặc biệt"
            variant="password"
            type="password"
            class="w-full"
          ></Input>
          <PasswordStrengthMeter :password="password" :role="currentRole || 'student'" />
        </div>
        <div class="flex flex-col items-start gap-1.5 mt-3">
          <label for="confirmPassword" class="font-semibold text-xs text-[#62738B] uppercase"
            >Xác nhận mật khẩu</label
          >
          <Input
            v-model="confirmPassword"
            placeholder="••••••••••••"
            variant="password"
            type="password"
            class="w-full"
          ></Input>
        </div>

        <!-- Đồng ý Điều khoản & Chính sách bảo mật -->
        <div class="mt-4 flex items-start gap-2.5">
          <input
            id="register-accept-policy"
            v-model="acceptedPolicy"
            type="checkbox"
            class="mt-1 w-4 h-4 shrink-0 cursor-pointer accent-[#0369A1]"
          />
          <label for="register-accept-policy" class="text-xs sm:text-sm text-[#475569] leading-relaxed select-none cursor-pointer">
            Tôi đã đọc và đồng ý tuân thủ
            <button
              type="button"
              @click.stop.prevent="isTermsModalOpen = true"
              class="text-[#0369A1] font-semibold hover:underline cursor-pointer"
            >
              Điều khoản & Chính sách bảo mật
            </button>
            của hệ thống <span class="text-red-500">*</span>
          </label>
        </div>

        <TurnstileWidget
          ref="registerTurnstileRef"
          v-model="registerCaptchaToken"
          action="register"
          class="mt-4"
        />

        <button
          :disabled="isLoading || isGoogleLoading"
          class="flex items-center justify-center gap-1 w-full mt-5 py-3.5 rounded-xl text-white font-semibold bg-[#0369A1] hover:bg-[#005380] transition-colors duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          type="submit"
        >
          {{ isLoading ? 'Đang xử lý...' : 'Tạo tài khoản' }}
          <Icon :name="isLoading ? 'loading' : 'arrow-right'" color="white" size="22" />
        </button>

        <!-- Divider -->
        <div class="flex items-center gap-3 my-4">
          <div class="flex-1 h-px bg-gray-200"></div>
          <span class="text-xs text-gray-400 uppercase font-medium">hoặc</span>
          <div class="flex-1 h-px bg-gray-200"></div>
        </div>

        <!-- Google Sign-Up / Continue Button -->
        <button
          type="button"
          :disabled="isLoading || isGoogleLoading"
          @click="handleGoogleRegister"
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
          <span>{{ isGoogleLoading ? 'Đang kết nối Google...' : 'Tiếp tục với Google' }}</span>
        </button>
      </form>
      <div class="mt-5 flex justify-center items-center gap-2 text-sm">
        <span>Đã có tài khoản? </span>
        <router-link to="/auth/login" class="text-[#0369A1] font-semibold"
          >Đăng nhập ngay</router-link
        >
      </div>
      <div class="mt-5 text-[#9298a0] uppercase text-xs tracking-widest text-center">
        Nền tảng thi trực tuyến
      </div>
    </div>

    <!-- Popup Xác thực Email OTP khi đăng ký -->
    <EmailOtpModal
      v-model="isRegisterOtpModalOpen"
      v-model:otp="registerOtpCode"
      title="Xác thực Email đăng ký"
      desc="Nhập mã OTP 6 chữ số đã được gửi tới email của bạn để hoàn tất tạo tài khoản."
      acceptText="Xác nhận & Tạo tài khoản"
      :email="pendingRegister?.email || ''"
      :maskedEmail="pendingRegister?.maskedEmail || ''"
      :errorMessage="registerOtpError"
      :devOtp="registerDevOtp"
      :isSubmitting="isVerifyingRegisterOtp"
      :isResending="isResendingRegisterOtp"
      :cooldownTrigger="registerOtpCooldownTrigger"
      :cooldownSeconds="registerOtpCooldownSeconds"
      @submit="handleConfirmRegisterOtp"
      @resend="handleResendRegisterOtp"
      @cancel="pendingRegister = null"
    />

    <!-- Popup Xác thực 2FA nếu tài khoản Google đã tồn tại và có bật 2FA -->
    <Popup
      v-model="is2FAModalOpen"
      title="Xác thực 2 lớp (2FA)"
      desc="Tài khoản này đã kích hoạt Google Authenticator. Nhập mã 6 chữ số để tiếp tục."
      width="440px"
      icon="check-shield"
      :btnAcceptText="isVerifying2FA ? 'Đang xác thực...' : 'Xác nhận'"
      @accept="handleVerify2FA"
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
              @keyup.enter="handleVerify2FA"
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
      @agree="handleAgreeTerms"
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
import { validateEmailFormat, validateFullNameFormat } from '@/utils/inputValidation'
import { loadGoogleGsiScript } from '@/utils/googleGsi'
import { isTurnstileEnabled } from '@/utils/turnstile'
import { type Ref, inject, onMounted, ref, watch } from 'vue'
import {
  googleLoginApi,
  registerApi,
  resendRegisterOtpApi,
  sendRegisterOtpApi,
  verifyAdmin2FALoginApi,
} from '@/api/auth.api'
import { useAuthStore } from '@/stores/authStore'
import { useRouter } from 'vue-router'

const router = useRouter()
const authStore = useAuthStore()

const fullName = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const acceptedPolicy = ref(false)
const isTermsModalOpen = ref(false)
const isLoading = ref(false)
const isGoogleLoading = ref(false)
const errorMessage = ref('')
const registerCaptchaToken = ref('')
const registerTurnstileRef = ref<{ reset: () => void } | null>(null)
const currentRole = inject<Ref<'student' | 'teacher'>>('authrole')
const isOpenToastMessage = ref(false)
const is2FAModalOpen = ref(false)
const pending2FA = ref<{ tempToken: string; email: string } | null>(null)
const login2FACode = ref('')
const login2FAError = ref('')
const isVerifying2FA = ref(false)

const isRegisterOtpModalOpen = ref(false)
const pendingRegister = ref<{
  email: string
  maskedEmail: string
  password: string
  fullName: string
  role: string
  acceptedPolicy: boolean
  otpToken: string
} | null>(null)
const registerOtpCode = ref('')
const registerOtpError = ref('')
const registerDevOtp = ref('')
const isVerifyingRegisterOtp = ref(false)
const isResendingRegisterOtp = ref(false)
const registerOtpCooldownTrigger = ref(0)
const registerOtpCooldownSeconds = ref(45)

if (currentRole) {
  watch(currentRole, () => {
    fullName.value = ''
    email.value = ''
    password.value = ''
    confirmPassword.value = ''
    errorMessage.value = ''
    registerTurnstileRef.value?.reset()
  })
}

const handleAgreeTerms = () => {
  acceptedPolicy.value = true
  if (errorMessage.value.includes('Điều khoản')) {
    errorMessage.value = ''
  }
}

const handleRegister = async () => {
  const nameError = validateFullNameFormat(fullName.value)
  if (nameError) {
    errorMessage.value = nameError
    return
  }
  const emailError = validateEmailFormat(email.value)
  if (emailError) {
    errorMessage.value = emailError
    return
  }
  if (!acceptedPolicy.value) {
    errorMessage.value =
      'Vui lòng đọc và tích chọn đồng ý tuân thủ Điều khoản & Chính sách bảo mật trước khi đăng ký.'
    return
  }
  const pwdError = validatePasswordByRole(password.value, currentRole?.value || 'student')
  if (pwdError) {
    errorMessage.value = pwdError
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Mật khẩu xác nhận không khớp. Vui lòng nhập lại'
    return
  }
  if (isTurnstileEnabled && !registerCaptchaToken.value) {
    errorMessage.value = 'Vui lòng hoàn tất xác minh bảo mật (CAPTCHA) trước khi đăng ký.'
    return
  }
  isLoading.value = true
  errorMessage.value = ''

  try {
    const cleanEmail = email.value.trim().toLowerCase()
    const cleanFullName = fullName.value.trim()
    const targetRole = currentRole?.value || 'student'
    const res = await sendRegisterOtpApi(
      cleanEmail,
      password.value,
      cleanFullName,
      targetRole,
      registerCaptchaToken.value || undefined,
      acceptedPolicy.value,
    )
    pendingRegister.value = {
      email: res.email || cleanEmail,
      maskedEmail: res.maskedEmail || cleanEmail,
      password: password.value,
      fullName: cleanFullName,
      role: targetRole,
      acceptedPolicy: acceptedPolicy.value,
      otpToken: res.otpToken || '',
    }
    registerOtpCode.value = ''
    registerOtpError.value = ''
    registerDevOtp.value = res.devOtp || ''
    registerOtpCooldownSeconds.value = res.resendCooldownSeconds || 45
    registerOtpCooldownTrigger.value += 1
    isRegisterOtpModalOpen.value = true
    registerTurnstileRef.value?.reset()
  } catch (error: any) {
    errorMessage.value = error.message
    registerTurnstileRef.value?.reset()
  } finally {
    isLoading.value = false
  }
}

const handleConfirmRegisterOtp = async (otp: string) => {
  if (!pendingRegister.value || isVerifyingRegisterOtp.value) return
  if (!/^\d{6}$/.test(otp)) {
    registerOtpError.value = 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.'
    return
  }
  isVerifyingRegisterOtp.value = true
  registerOtpError.value = ''
  try {
    await registerApi(
      pendingRegister.value.email,
      pendingRegister.value.password,
      pendingRegister.value.fullName,
      pendingRegister.value.role,
      otp,
      pendingRegister.value.acceptedPolicy,
    )
    isRegisterOtpModalOpen.value = false
    pendingRegister.value = null
    isOpenToastMessage.value = true
    setTimeout(() => {
      router.push('/auth/login')
    }, 900)
  } catch (err: any) {
    registerOtpError.value = err.message || 'Mã OTP không chính xác hoặc đã hết hạn.'
  } finally {
    isVerifyingRegisterOtp.value = false
  }
}

const handleResendRegisterOtp = async () => {
  if (!pendingRegister.value?.otpToken || isResendingRegisterOtp.value) return
  isResendingRegisterOtp.value = true
  registerOtpError.value = ''
  try {
    const res = await resendRegisterOtpApi(pendingRegister.value.otpToken)
    registerDevOtp.value = res.devOtp || ''
    registerOtpCooldownSeconds.value = res.resendCooldownSeconds || 45
    registerOtpCooldownTrigger.value += 1
  } catch (err: any) {
    registerOtpError.value = err.message || 'Không thể gửi lại mã OTP.'
    if (err?.retryAfterSeconds) {
      registerOtpCooldownSeconds.value = err.retryAfterSeconds
      registerOtpCooldownTrigger.value += 1
    }
  } finally {
    isResendingRegisterOtp.value = false
  }
}

const handleGoogleRegister = async () => {
  errorMessage.value = ''
  if (!acceptedPolicy.value) {
    errorMessage.value =
      'Vui lòng đọc và tích chọn đồng ý tuân thủ Điều khoản & Chính sách bảo mật trước khi tiếp tục.'
    return
  }
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  if (!clientId) {
    errorMessage.value =
      'Chưa cấu hình VITE_GOOGLE_CLIENT_ID để sử dụng Tiếp tục với Google.'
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
            true,
          )
          if (data.requires2FA && data.tempToken) {
            pending2FA.value = { tempToken: data.tempToken, email: data.email || '' }
            login2FACode.value = ''
            login2FAError.value = ''
            is2FAModalOpen.value = true
            return
          }
          authStore.setAuth(data.user, data.token, true)
          if (data.user.role === 'teacher') {
            router.push('/teacher/dashboard')
          } else {
            router.push('/student/dashboard')
          }
        } catch (err: any) {
          errorMessage.value = err.message || 'Tiếp tục với Google thất bại'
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

const handleVerify2FA = async () => {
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
    is2FAModalOpen.value = false
    pending2FA.value = null
    authStore.setAuth(res.user, res.token, true)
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

onMounted(() => {
  if (import.meta.env.VITE_GOOGLE_CLIENT_ID) {
    loadGoogleGsiScript().catch(() => {})
  }
})
</script>
