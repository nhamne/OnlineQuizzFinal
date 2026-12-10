<template>
  <div
    class="relative w-full min-h-dvh overflow-x-hidden overflow-y-auto bg-[#edf4fc] flex items-center justify-center lg:justify-end px-4 py-8 sm:px-6 md:px-10 lg:px-12 xl:pr-[9%] 2xl:pr-[13%]"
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

    <!-- Background Illustration: luôn đặt minh họa gọn phía trái ở Desktop, làm dịu nền ở Mobile/Tablet -->
    <img
      :src="bgAdminLogin"
      alt="Admin background"
      class="pointer-events-none select-none fixed inset-0 w-full h-full object-cover object-center"
    />
    <div
      class="pointer-events-none fixed inset-0 bg-[#edf4fc]/80 backdrop-blur-[2px] lg:hidden"
    ></div>

    <!-- Step 1: Email + Password -->
    <form
      v-if="!pending2FA"
      @submit.prevent="handleAdminLogin"
      novalidate
      class="relative z-10 w-full max-w-[430px] xl:max-w-[460px] bg-white/95 backdrop-blur-md rounded-2xl p-6 sm:p-8 flex flex-col justify-center shadow-[0_20px_50px_rgba(15,23,42,0.10)] border border-white/80"
    >
      <div class="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-3">
        <Icon name="check-shield" size="15" />
        <span>Cổng Quản trị Hệ thống</span>
      </div>

      <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
        Đăng nhập quản trị
      </h1>
      <p class="text-xs sm:text-sm font-normal mt-1.5 mb-5 sm:mb-6 text-slate-500">
        Nhập email và mật khẩu quản trị viên để tiếp tục.
      </p>

      <div
        v-if="lockout.isLocked.value"
        class="mb-4 p-3 text-xs sm:text-sm text-red-700 bg-red-100 border border-red-200 rounded-xl font-medium tabular-nums"
      >
        {{ lockout.liveMessage.value }}
      </div>

      <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5">
          <label class="text-sm font-semibold text-slate-700">Email</label>
          <Input type="email" placeholder="Nhập email quản trị" v-model="email" class="w-full" />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-sm font-semibold text-slate-700">Mật khẩu</label>
          <Input
            placeholder="Nhập mật khẩu"
            v-model="password"
            variant="password"
            type="password"
            class="w-full"
          />
        </div>
      </div>

      <TurnstileWidget
        ref="adminTurnstileRef"
        v-model="adminCaptchaToken"
        action="admin_login"
        class="mt-4"
      />

      <Button
        type="submit"
        :disabled="isSubmitting || lockout.isLocked.value"
        class="mt-5 sm:mt-6 w-full"
      >
        {{ isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập' }}
      </Button>
    </form>

    <!-- Step 2: 2FA TOTP Verification -->
    <form
      v-else
      @submit.prevent="handleVerify2FA"
      class="relative z-10 w-full max-w-[430px] xl:max-w-[460px] bg-white/95 backdrop-blur-md rounded-2xl p-6 sm:p-8 flex flex-col justify-center shadow-[0_20px_50px_rgba(15,23,42,0.10)] border border-white/80 gap-4"
    >
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Icon name="check-shield" size="24" />
        </div>
        <div class="min-w-0">
          <div class="text-lg sm:text-xl font-bold text-slate-900">Xác thực 2 lớp (2FA)</div>
          <div class="text-xs text-slate-500 truncate">{{ pending2FA.email }}</div>
        </div>
      </div>

      <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
        Mở ứng dụng <strong>Google Authenticator</strong> và nhập mã gồm 6 chữ số để hoàn tất đăng nhập quản trị.
      </p>

      <div>
        <label class="text-xs font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
          Mã xác thực 6 chữ số
        </label>
        <input
          v-model="otpCode"
          type="text"
          inputmode="numeric"
          maxlength="6"
          autocomplete="one-time-code"
          placeholder="000000"
          class="w-full px-3 sm:px-4 py-3 text-center text-xl sm:text-2xl font-bold tracking-[0.35em] sm:tracking-[0.45em] border border-slate-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
        />
      </div>

      <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 mt-2">
        <Button
          type="button"
          variant="secondary"
          class="w-full sm:flex-1"
          @click="cancel2FA"
        >
          Quay lại
        </Button>
        <Button
          type="submit"
          variant="primary"
          :disabled="isSubmitting || otpCode.trim().length !== 6"
          class="w-full sm:flex-1"
        >
          {{ isSubmitting ? 'Đang xác thực...' : 'Xác nhận' }}
        </Button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import bgAdminLogin from '@/assets/images/bg-admin-login-2.png'
import Input from '@/components/custom/Input.vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import TurnstileWidget from '@/components/custom/TurnstileWidget.vue'
import { isTurnstileEnabled } from '@/utils/turnstile'
import { validateEmailFormat } from '@/utils/inputValidation'
import { useLockoutCountdown } from '@/utils/lockoutCountdown'
import { loginApi, logoutApi, verifyAdmin2FALoginApi } from '@/api/auth.api'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const otpCode = ref('')
const pending2FA = ref<{ tempToken: string; email: string } | null>(null)
const isSubmitting = ref(false)
const adminCaptchaToken = ref('')
const adminTurnstileRef = ref<{ reset: () => void } | null>(null)
const lockout = useLockoutCountdown()

watch(email, (nextEmail) => {
  lockout.clearIfEmailChanged(nextEmail)
})

const toastState = ref({
  isOpen: false,
  type: 'error' as 'info' | 'success' | 'warning' | 'error',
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

const cancel2FA = () => {
  pending2FA.value = null
  otpCode.value = ''
  adminCaptchaToken.value = ''
}

const handleAdminLogin = async () => {
  if (lockout.isLocked.value) return
  const emailError = validateEmailFormat(email.value)
  if (emailError) {
    showToast('warning', 'Email không hợp lệ', emailError)
    return
  }
  if (!password.value) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập đầy đủ email và mật khẩu!')
    return
  }
  if (isTurnstileEnabled && !adminCaptchaToken.value) {
    showToast('warning', 'Thiếu xác minh bảo mật', 'Vui lòng hoàn tất xác minh CAPTCHA trước khi đăng nhập!')
    return
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    const result = await loginApi(
      email.value.trim(),
      password.value,
      true,
      adminCaptchaToken.value || undefined,
    )
    if (result.requires2FA && result.tempToken) {
      pending2FA.value = { tempToken: result.tempToken, email: result.email || email.value.trim() }
      otpCode.value = ''
      showToast('info', 'Yêu cầu xác thực 2FA', 'Vui lòng nhập mã 6 chữ số từ Google Authenticator.')
      return
    }

    const user = result.user
    if (!user || user.role !== 'admin') {
      try {
        await logoutApi()
      } catch {
        // ignore
      }
      authStore.reset()
      showToast('error', 'Không có quyền truy cập', 'Tài khoản này không phải quản trị viên!')
      return
    }
    authStore.setAuth(user, result.token, true)
    if (user.require2FASetup && !user.two_factor_enabled) {
      router.push('/admin/profile?tab=security&force2fa=1')
    } else {
      router.push('/admin/dashboard')
    }
  } catch (error: any) {
    if (!lockout.startFromError(error, email.value)) {
      showToast('error', 'Đăng nhập thất bại', error.message || 'Email hoặc mật khẩu không đúng')
    }
    adminTurnstileRef.value?.reset()
  } finally {
    isSubmitting.value = false
  }
}

const handleVerify2FA = async () => {
  if (!pending2FA.value) return
  const cleanCode = otpCode.value.replace(/\s+/g, '')
  if (!/^\d{6}$/.test(cleanCode)) {
    showToast('warning', 'Mã không hợp lệ', 'Vui lòng nhập đủ 6 chữ số.')
    return
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    const result = await verifyAdmin2FALoginApi(pending2FA.value.tempToken, cleanCode)
    authStore.setAuth(result.user, result.token, true)
    router.push('/admin/dashboard')
  } catch (error: any) {
    showToast('error', 'Xác thực thất bại', error.message || 'Mã 2FA không chính xác')
  } finally {
    isSubmitting.value = false
  }
}
</script>
