<template>
  <div class="w-full max-w-2xl mx-auto pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <div class="bg-white rounded-3xl p-6 sm:p-8 shadow-lg border border-gray-100">
      <div class="flex items-center gap-3 pb-4 border-b border-gray-100">
        <div class="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="shield-quarter" size="22" />
        </div>
        <div>
          <h1 class="text-xl font-bold text-gray-900">Đổi mật khẩu</h1>
          <p class="text-xs sm:text-sm text-gray-500">Cập nhật mật khẩu mới để bảo vệ tài khoản của bạn</p>
        </div>
      </div>

      <div
        v-if="authStore.user?.passwordExpiredWarning"
        class="mt-5 p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3"
      >
        <div class="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
          <Icon name="alert" size="20" />
        </div>
        <div class="min-w-0">
          <div class="text-sm font-bold text-amber-900">
            Mật khẩu của bạn đã quá 90 ngày chưa thay đổi
          </div>
          <p class="text-xs sm:text-sm text-amber-800 mt-1 leading-relaxed">
            Theo chính sách bảo mật áp dụng cho cả Admin, Giáo viên và Học sinh, mật khẩu cần được thay đổi định kỳ mỗi 90 ngày và không được trùng với 5 mật khẩu gần nhất.
          </p>
        </div>
      </div>

      <div
        v-if="hasWeakPassword"
        class="mt-5 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3"
      >
        <div class="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
          <Icon name="warning" size="20" />
        </div>
        <div class="min-w-0">
          <div class="text-sm font-bold text-red-800">
            Gợi ý đổi mật khẩu theo quy chuẩn bảo mật mới
          </div>
          <p class="text-xs sm:text-sm text-red-700 mt-1 leading-relaxed">
            Mật khẩu hiện tại của tài khoản chưa đáp ứng quy chuẩn mật khẩu mạnh mới<span
              v-if="weakPasswordIssues.length > 0"
            >
              (đang thiếu: <strong>{{ weakPasswordIssues.join(', ') }}</strong>)</span
            >. Vui lòng cập nhật mật khẩu mạnh hơn ở bên dưới để bảo vệ tài khoản.
          </p>
        </div>
      </div>

      <div class="mt-6 flex flex-col gap-4">
        <div>
          <span class="text-sm font-medium text-gray-700">Mật khẩu hiện tại</span>
          <Input
            v-model="currentPassword"
            variant="password"
            type="password"
            placeholder="Nhập mật khẩu hiện tại"
          />
        </div>
        <div>
          <span class="text-sm font-medium text-gray-700">Mật khẩu mới</span>
          <Input
            v-model="newPassword"
            variant="password"
            type="password"
            placeholder="≥ 12 ký tự (hoa, thường, số, ký tự đặc biệt)"
          />
          <PasswordStrengthMeter :password="newPassword" :role="userRole" />
        </div>
        <div>
          <span class="text-sm font-medium text-gray-700">Xác nhận mật khẩu mới</span>
          <Input
            v-model="confirmPassword"
            variant="password"
            type="password"
            placeholder="Nhập lại mật khẩu mới"
          />
        </div>

        <div class="pt-2 flex justify-end">
          <Button variant="primary" icon="save" :disabled="isSaving" @click="handleChangePassword">
            {{ isSaving ? 'Đang gửi OTP...' : 'Cập nhật mật khẩu' }}
          </Button>
        </div>
      </div>
    </div>

    <!-- Popup Xác thực Email OTP khi đổi mật khẩu -->
    <EmailOtpModal
      v-model="isOtpModalOpen"
      v-model:otp="otpCode"
      title="Xác nhận đổi mật khẩu qua Email"
      desc="Nhập mã OTP 6 chữ số đã được gửi tới email của bạn để hoàn tất đổi mật khẩu."
      acceptText="Xác nhận đổi mật khẩu"
      :email="authStore.user?.email || ''"
      :maskedEmail="otpMaskedEmail"
      :errorMessage="otpError"
      :devOtp="otpDevHint"
      :isSubmitting="isVerifyingOtp"
      :isResending="isResendingOtp"
      :cooldownTrigger="otpCooldownTrigger"
      :cooldownSeconds="otpCooldownSeconds"
      @submit="handleConfirmPasswordOtp"
      @resend="handleResendPasswordOtp"
      @cancel="otpError = ''"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import PasswordStrengthMeter from '@/components/custom/PasswordStrengthMeter.vue'
import EmailOtpModal from '@/components/custom/EmailOtpModal.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { changePasswordApi, sendChangePasswordOtpApi } from '@/api/user.api'
import { useAuthStore } from '@/stores/authStore'
import { validatePasswordByRole } from '@/utils/passwordPolicy'

const authStore = useAuthStore()
const userRole = computed(() => authStore.user?.role || 'student')
const hasWeakPassword = computed(() => Boolean(authStore.user?.weakPasswordWarning))
const weakPasswordIssues = computed(() => authStore.user?.weakPasswordIssues || [])

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const isSaving = ref(false)
const isOtpModalOpen = ref(false)
const otpCode = ref('')
const otpMaskedEmail = ref('')
const otpError = ref('')
const otpDevHint = ref('')
const isVerifyingOtp = ref(false)
const isResendingOtp = ref(false)
const otpCooldownTrigger = ref(0)
const otpCooldownSeconds = ref(45)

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

const handleChangePassword = async () => {
  if (!currentPassword.value || !newPassword.value || !confirmPassword.value) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập đầy đủ các trường mật khẩu!')
    return
  }
  const pwdError = validatePasswordByRole(newPassword.value, userRole.value)
  if (pwdError) {
    showToast('warning', 'Mật khẩu chưa đạt yêu cầu', pwdError)
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    showToast('warning', 'Không khớp', 'Xác nhận mật khẩu mới không trùng khớp!')
    return
  }

  isSaving.value = true
  try {
    const res = await sendChangePasswordOtpApi(currentPassword.value, newPassword.value)
    otpCode.value = ''
    otpError.value = ''
    otpMaskedEmail.value = res.maskedEmail || authStore.user?.email || ''
    otpDevHint.value = res.devOtp || ''
    otpCooldownSeconds.value = res.resendCooldownSeconds || 45
    otpCooldownTrigger.value += 1
    isOtpModalOpen.value = true
    showToast('info', 'Đã gửi mã OTP', res.message || 'Vui lòng kiểm tra email để xác nhận đổi mật khẩu.')
  } catch (error: any) {
    showToast('error', 'Không thể gửi mã OTP', error.message || 'Không thể gửi mã xác nhận đổi mật khẩu')
  } finally {
    isSaving.value = false
  }
}

const handleConfirmPasswordOtp = async (otp: string) => {
  if (isVerifyingOtp.value) return
  if (!/^\d{6}$/.test(otp)) {
    otpError.value = 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.'
    return
  }
  isVerifyingOtp.value = true
  otpError.value = ''
  try {
    await changePasswordApi(currentPassword.value, newPassword.value, otp)
    isOtpModalOpen.value = false
    otpCode.value = ''
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    authStore.updateUser({
      password_changed_at: new Date().toISOString(),
      daysSincePasswordChange: 0,
      passwordExpiredWarning: false,
      weakPasswordWarning: false,
      weakPasswordIssues: [],
    })
    showToast('success', 'Thành công', 'Xác thực OTP và đổi mật khẩu thành công!')
  } catch (error: any) {
    otpError.value = error.message || 'Mã OTP không chính xác hoặc đã hết hạn.'
  } finally {
    isVerifyingOtp.value = false
  }
}

const handleResendPasswordOtp = async () => {
  if (isResendingOtp.value) return
  isResendingOtp.value = true
  otpError.value = ''
  try {
    const res = await sendChangePasswordOtpApi(currentPassword.value, newPassword.value)
    otpMaskedEmail.value = res.maskedEmail || authStore.user?.email || ''
    otpDevHint.value = res.devOtp || ''
    otpCooldownSeconds.value = res.resendCooldownSeconds || 45
    otpCooldownTrigger.value += 1
    showToast('info', 'Đã gửi lại mã OTP', res.message || 'Vui lòng kiểm tra email của bạn.')
  } catch (error: any) {
    otpError.value = error.message || 'Không thể gửi lại mã OTP.'
  } finally {
    isResendingOtp.value = false
  }
}
</script>
