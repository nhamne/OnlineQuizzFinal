<template>
  <div class="w-full h-full pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <div v-if="isLoading" class="bg-white rounded-3xl shadow-sm p-12 text-center text-sm text-gray-400">
      Đang tải thông tin tài khoản...
    </div>

    <template v-else>
      <div class="w-full shadow-lg rounded-3xl overflow-hidden bg-white">
        <!-- Cover Image -->
        <div
          class="relative w-full h-36 sm:h-44 bg-gradient-to-r from-primary via-secondary to-sky-500 overflow-hidden group"
        >
          <img
            v-if="resolvedCoverUrl"
            :src="resolvedCoverUrl"
            alt="Ảnh bìa"
            class="w-full h-full object-cover"
          />
          <div class="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2 z-10">
            <button
              type="button"
              @click="openMediaModal('cover')"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 text-white text-xs sm:text-sm font-semibold backdrop-blur-xs transition-colors cursor-pointer"
            >
              <Icon name="edit" size="16" color="white" />
              <span>Đổi ảnh bìa</span>
            </button>
          </div>
        </div>

        <div class="w-full px-5 sm:px-8 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div class="flex items-start gap-4 relative z-10">
            <!-- Avatar -->
            <div class="relative shrink-0 -mt-12 sm:-mt-14">
              <div
                @click="openAvatarPreview"
                :title="resolvedAvatarUrl ? 'Nhấn để xem ảnh đại diện' : ''"
                :class="resolvedAvatarUrl ? 'cursor-pointer' : 'cursor-default'"
                class="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white bg-primary text-white text-2xl sm:text-3xl font-bold flex items-center justify-center shadow-md overflow-hidden select-none relative"
              >
                <img
                  v-if="resolvedAvatarUrl"
                  :src="resolvedAvatarUrl"
                  alt="Ảnh đại diện"
                  referrerpolicy="no-referrer"
                  class="w-full h-full object-cover"
                />
                <span v-else>{{ userInitials }}</span>
              </div>
              <button
                type="button"
                @click.stop="openMediaModal('avatar')"
                title="Đổi ảnh đại diện"
                aria-label="Đổi ảnh đại diện"
                class="absolute bottom-0 right-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white border border-gray-200 shadow-md flex items-center justify-center text-gray-700 hover:text-primary hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Icon name="edit" size="16" />
              </button>
            </div>
            <div class="flex flex-col pt-3 sm:pt-4 pb-1">
              <div class="text-xl sm:text-2xl font-bold text-black/85">{{ displayFullName }}</div>
              <div class="text-sm font-medium text-gray-500">{{ roleLabel }} • {{ email }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Lightbox xem phóng to ảnh đại diện -->
      <Teleport to="body">
        <div
          v-if="isAvatarPreviewOpen && resolvedAvatarUrl"
          @click.self="isAvatarPreviewOpen = false"
          class="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <button
            type="button"
            @click="isAvatarPreviewOpen = false"
            aria-label="Đóng xem ảnh"
            class="fixed top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <Icon name="x" size="22" color="white" />
          </button>
          <div class="flex flex-col items-center gap-3 max-w-[92vw] max-h-[88vh]">
            <img
              :src="resolvedAvatarUrl"
              :alt="`Ảnh đại diện của ${displayFullName}`"
              referrerpolicy="no-referrer"
              class="max-w-[90vw] max-h-[78vh] w-auto h-auto rounded-2xl shadow-2xl object-contain bg-black/20"
            />
            <span class="text-sm font-medium text-white/90">{{ displayFullName }}</span>
          </div>
        </div>
      </Teleport>

      <!-- Popup tải & chỉnh sửa ảnh đại diện / ảnh bìa kiểu Zalo -->
      <ImageCropModal
        v-model="isMediaModalOpen"
        :mode="mediaModalMode"
        :currentImageUrl="mediaModalMode === 'cover' ? resolvedCoverUrl : resolvedAvatarUrl"
        :isSubmitting="isUploadingMedia"
        @save="handleSaveCroppedMedia"
        @remove="handleRemoveMedia(mediaModalMode)"
      />

      <TermsPolicyModal v-model="isTermsModalOpen" readonly />

      <!-- Tab -->
      <div class="w-full flex gap-3 sm:gap-4 mt-8">
        <button
          type="button"
          class="flex items-center gap-2 py-2.5 px-5 rounded-xl font-medium transition-all duration-200 cursor-pointer"
          :class="
            activeTab === 'personal'
              ? 'bg-primary text-white shadow-md'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
          "
          @click="activeTab = 'personal'"
        >
          <Icon name="user-line" size="20" />
          <span>Thông tin cá nhân</span>
        </button>
        <button
          type="button"
          class="relative flex items-center gap-2 py-2.5 px-5 rounded-xl font-medium transition-all duration-200 cursor-pointer"
          :class="
            activeTab === 'security'
              ? 'bg-primary text-white shadow-md'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
          "
          @click="activeTab = 'security'"
        >
          <Icon name="shield-quarter" size="20" />
          <span>Bảo mật</span>
          <span
            v-if="hasWeakPassword || hasExpiredAdminPassword"
            class="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white animate-pulse"
            title="Có khuyến nghị bảo mật mật khẩu cần chú ý"
          ></span>
        </button>
      </div>

      <!-- Tab Thông tin cá nhân -->
      <div
        v-if="activeTab === 'personal'"
        class="mt-6 w-full bg-white rounded-3xl p-6 sm:p-8 shadow-lg border border-gray-100"
      >
        <div class="flex items-center gap-2 text-lg sm:text-xl font-semibold text-black/80">
          <Icon name="user-id-card" size="24" />
          <span>Thông tin cá nhân</span>
        </div>
        <div class="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <span class="text-sm font-medium text-gray-700">Họ và tên đệm</span>
            <Input v-model="lastName" placeholder="VD: Nguyễn Văn" />
          </div>
          <div>
            <span class="text-sm font-medium text-gray-700">Tên <span class="text-red-500">*</span></span>
            <Input v-model="firstName" variant="required" placeholder="VD: An" />
          </div>
          <div>
            <span class="text-sm font-medium text-gray-700">Ngày sinh</span>
            <DatePicker
              v-model="dateOfBirth"
              placeholder="Chọn ngày sinh"
              :enableTimePicker="false"
            />
          </div>
          <div>
            <span class="text-sm font-medium text-gray-700">Giới tính</span>
            <DropdownFilter v-model="gender" :list="genderList" />
          </div>
          <div>
            <span class="text-sm font-medium text-gray-700">Số điện thoại</span>
            <Input v-model="phoneNumber" type="tel" placeholder="VD: 0912345678" />
          </div>
          <div>
            <span class="text-sm font-medium text-gray-700">Email <span class="text-red-500">*</span></span>
            <Input v-model="email" type="email" variant="required" placeholder="email@example.com" />
          </div>
        </div>
        <div class="mt-6 pt-5 border-t border-gray-100 flex justify-end">
          <Button
            variant="primary"
            icon="save"
            :disabled="isSaving"
            customClass="w-full sm:w-auto justify-center"
            @click="handleSubmit"
          >
            {{ isSaving ? 'Đang lưu...' : 'Lưu thay đổi' }}
          </Button>
        </div>
      </div>

      <!-- Tab Bảo mật -->
      <div v-if="activeTab === 'security'" class="mt-6 flex flex-col gap-6">
        <!-- Đổi mật khẩu -->
        <div class="w-full bg-white rounded-3xl p-6 sm:p-8 shadow-lg border border-gray-100">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-lg sm:text-xl font-semibold text-black/80">
              <Icon name="shield-quarter" size="24" />
              <span>Đổi mật khẩu</span>
            </div>
            <button
              type="button"
              @click="isTermsModalOpen = true"
              class="text-xs sm:text-sm font-semibold text-primary hover:underline cursor-pointer"
            >
              Xem Điều khoản & Chính sách bảo mật
            </button>
          </div>

          <!-- Cảnh báo đổi mật khẩu định kỳ 90 ngày (áp dụng cho cả Admin, Giáo viên & Học sinh) -->
          <div
            v-if="hasExpiredAdminPassword"
            class="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-3"
          >
            <div class="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
              <Icon name="alert" size="20" />
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-amber-900">
                Mật khẩu của bạn đã quá 90 ngày chưa thay đổi
              </div>
              <p class="text-xs sm:text-sm text-amber-800 mt-1 leading-relaxed">
                Lần đổi mật khẩu gần nhất cách đây <strong>{{ authStore.user?.daysSincePasswordChange ?? 90 }} ngày</strong>. Theo chính sách bảo mật áp dụng cho tất cả tài khoản (Admin, Giáo viên, Học sinh), vui lòng đổi mật khẩu mạnh mới (không trùng 5 mật khẩu gần nhất).
              </p>
            </div>
          </div>

          <!-- Gợi ý đổi mật khẩu cho các tài khoản cũ chưa đạt quy chuẩn mật khẩu mạnh -->
          <div
            v-if="hasWeakPassword"
            class="mt-4 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3"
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
                >. Vui lòng đổi sang mật khẩu mới ở bên dưới để tăng cường bảo vệ tài khoản của bạn.
              </p>
            </div>
          </div>

          <p class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 mt-3">
            Chính sách bảo mật: mật khẩu mới tối thiểu 12 ký tự (chữ in hoa, chữ thường, chữ số và ký tự đặc biệt), không trùng 5 mật khẩu gần nhất và yêu cầu thay đổi định kỳ mỗi 90 ngày cho tất cả tài khoản.
          </p>
          <div class="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div class="sm:col-span-2">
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
              <PasswordStrengthMeter :password="newPassword" :role="role" />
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
          </div>
          <div class="mt-6 pt-5 border-t border-gray-100 flex justify-end">
            <Button
              variant="primary"
              icon="save"
              :disabled="isSaving"
              customClass="w-full sm:w-auto justify-center"
              @click="handleSubmit"
            >
              {{ isSaving ? 'Đang lưu...' : 'Đổi mật khẩu' }}
            </Button>
          </div>
        </div>

        <!-- Bảo mật 2 lớp (2FA) dành cho Quản trị viên & tùy chọn cho Giáo viên -->
        <div
          v-if="canUse2FA"
          class="w-full bg-white rounded-3xl p-6 sm:p-8 shadow-lg border border-gray-100 flex flex-col gap-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <Icon name="check-shield" size="24" class="text-primary" />
              <div>
                <div class="text-lg font-semibold text-gray-900">Xác thực 2 lớp (2FA)</div>
                <p class="text-xs text-gray-500">
                  {{
                    role === 'admin'
                      ? 'Bảo vệ tài khoản quản trị bằng Google Authenticator (TOTP).'
                      : 'Tùy chọn bảo vệ tài khoản giáo viên và ngân hàng đề thi bằng Google Authenticator.'
                  }}
                </p>
              </div>
            </div>
            <span
              class="px-3 py-1 rounded-full text-xs font-bold border"
              :class="
                twoFactorEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-600 border-gray-200'
              "
            >
              {{ twoFactorEnabled ? 'Đang bật 2FA' : 'Chưa bật' }}
            </span>
          </div>

          <div
            v-if="isForce2FARequired && !twoFactorEnabled"
            class="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium"
          >
            Hệ thống đang bật chính sách bắt buộc 2FA cho Quản trị viên. Vui lòng quét mã QR và kích hoạt 2FA bên dưới để mở khóa toàn bộ chức năng quản trị.
          </div>

          <!-- Trạng thái chưa bật -->
          <div v-if="!twoFactorEnabled && !twoFactorSetupData" class="pt-2">
            <Button variant="primary" icon="check-shield" :disabled="isProcessing2FA" @click="handleStartSetup2FA">
              {{ isProcessing2FA ? 'Đang tạo mã QR...' : 'Thiết lập 2FA bằng QR' }}
            </Button>
          </div>

          <!-- Bước quét QR & xác nhận bật -->
          <div
            v-if="!twoFactorEnabled && twoFactorSetupData"
            class="p-4 sm:p-5 rounded-2xl bg-gray-50 border border-gray-200 flex flex-col sm:flex-row gap-5 items-center"
          >
            <img
              :src="twoFactorSetupData.qrCodeDataUrl"
              alt="QR Code 2FA"
              class="w-44 h-44 rounded-xl border border-gray-200 bg-white p-2 shrink-0"
            />
            <div class="flex-1 min-w-0 space-y-3 w-full">
              <div class="text-xs sm:text-sm text-gray-700">
                1. Quét mã QR bằng <strong>Google Authenticator</strong> hoặc nhập khóa thủ công:
              </div>
              <div class="px-3 py-2 rounded-lg bg-white border border-gray-200 font-mono text-xs text-gray-800 break-all select-all">
                {{ twoFactorSetupData.secret }}
              </div>
              <div class="text-xs sm:text-sm text-gray-700">
                2. Nhập mã 6 chữ số hiển thị trên ứng dụng để kích hoạt:
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <input
                  v-model="twoFactorCode"
                  type="text"
                  inputmode="numeric"
                  maxlength="6"
                  placeholder="Nhập mã 6 số"
                  class="w-40 px-3 py-2 text-center font-bold tracking-widest border border-gray-300 rounded-xl bg-white outline-none focus:border-primary"
                />
                <Button variant="primary" :disabled="isProcessing2FA" @click="handleEnable2FA">
                  Kích hoạt 2FA
                </Button>
                <Button variant="secondary" @click="twoFactorSetupData = null">Hủy</Button>
              </div>
            </div>
          </div>

          <!-- Trạng thái đang bật -> Form tắt an toàn -->
          <div v-if="twoFactorEnabled" class="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
            <div class="text-xs text-gray-600 font-medium">
              Để tắt 2FA, nhập mật khẩu hiện tại và mã 6 chữ số từ ứng dụng Authenticator:
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Input
                v-model="disable2FAPassword"
                variant="password"
                type="password"
                placeholder="Mật khẩu hiện tại"
              />
              <input
                v-model="disable2FACode"
                type="text"
                inputmode="numeric"
                maxlength="6"
                placeholder="Mã 6 chữ số"
                class="h-[42px] px-3 text-center font-bold tracking-widest border border-gray-300 rounded-xl bg-white outline-none focus:border-primary"
              />
              <Button variant="outline" :disabled="isProcessing2FA" @click="handleDisable2FA">
                Tắt 2FA
              </Button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Popup Xác thực Email OTP khi đổi mật khẩu -->
    <EmailOtpModal
      v-model="isPasswordOtpModalOpen"
      v-model:otp="passwordOtpCode"
      title="Xác nhận đổi mật khẩu qua Email"
      desc="Nhập mã OTP 6 chữ số đã được gửi tới email của bạn để hoàn tất đổi mật khẩu."
      acceptText="Xác nhận đổi mật khẩu"
      :email="email"
      :maskedEmail="passwordOtpMaskedEmail"
      :errorMessage="passwordOtpError"
      :devOtp="passwordOtpDevHint"
      :isSubmitting="isConfirmingPasswordOtp"
      :isResending="isResendingPasswordOtp"
      :cooldownTrigger="passwordOtpCooldownTrigger"
      :cooldownSeconds="passwordOtpCooldownSeconds"
      @submit="handleConfirmPasswordOtp"
      @resend="handleResendPasswordOtp"
      @cancel="passwordOtpError = ''"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import DatePicker from '@/components/custom/DatePicker.vue'
import PasswordStrengthMeter from '@/components/custom/PasswordStrengthMeter.vue'
import EmailOtpModal from '@/components/custom/EmailOtpModal.vue'
import TermsPolicyModal from '@/components/custom/TermsPolicyModal.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { validatePasswordByRole } from '@/utils/passwordPolicy'
import {
  validateEmailFormat,
  validateNamePartFormat,
  validateVNPhoneFormat,
} from '@/utils/inputValidation'
import ImageCropModal from '@/components/custom/ImageCropModal.vue'
import { useAuthStore } from '@/stores/authStore'
import {
  changePasswordApi,
  disableMy2FAApi,
  enableMy2FAApi,
  getMy2FAStatusApi,
  getProfileApi,
  resolveMediaUrl,
  sendChangePasswordOtpApi,
  setupMy2FAApi,
  updateMyMediaApi,
  updateProfileApi,
} from '@/api/user.api'

const route = useRoute()
const authStore = useAuthStore()
const activeTab = ref<'personal' | 'security'>(
  route.query.tab === 'security' ? 'security' : 'personal',
)
const isForce2FARequired = computed(
  () =>
    role.value === 'admin' &&
    (route.query.force2fa === '1' || Boolean(authStore.user?.require2FASetup)),
)

watch(
  () => route.query.tab,
  (tab) => {
    if (tab === 'security') activeTab.value = 'security'
    else if (tab === 'personal') activeTab.value = 'personal'
  },
)
const isLoading = ref(true)
const isSaving = ref(false)
const isUploadingMedia = ref(false)
const isMediaModalOpen = ref(false)
const isAvatarPreviewOpen = ref(false)
const mediaModalMode = ref<'avatar' | 'cover'>('avatar')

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

const firstName = ref('')
const lastName = ref('')
const dateOfBirth = ref<Date | string | null>(null)
const gender = ref('male')
const phoneNumber = ref('')
const email = ref('')
const role = ref(authStore.user?.role || 'student')
const avatarUrl = ref<string | null>(authStore.user?.avatar_url || null)
const coverUrl = ref<string | null>(authStore.user?.cover_url || null)

const resolvedAvatarUrl = computed(() => resolveMediaUrl(avatarUrl.value))
const resolvedCoverUrl = computed(() => resolveMediaUrl(coverUrl.value))

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const isTermsModalOpen = ref(false)

// 2FA state (Admin & optional Teacher)
const canUse2FA = computed(() => role.value === 'admin' || role.value === 'teacher')
const hasWeakPassword = computed(() => Boolean(authStore.user?.weakPasswordWarning))
const weakPasswordIssues = computed(() => authStore.user?.weakPasswordIssues || [])
const hasExpiredAdminPassword = computed(() => Boolean(authStore.user?.passwordExpiredWarning))
const twoFactorEnabled = ref(false)
const twoFactorSetupData = ref<{ secret: string; qrCodeDataUrl: string } | null>(null)
const twoFactorCode = ref('')
const disable2FAPassword = ref('')
const disable2FACode = ref('')
const isProcessing2FA = ref(false)

const fetch2FAStatusIfAdmin = async () => {
  if (!canUse2FA.value) return
  try {
    const res = await getMy2FAStatusApi()
    twoFactorEnabled.value = Boolean(res.enabled)
  } catch {
    // ignore
  }
}

const handleStartSetup2FA = async () => {
  isProcessing2FA.value = true
  try {
    const res = await setupMy2FAApi()
    twoFactorSetupData.value = { secret: res.secret, qrCodeDataUrl: res.qrCodeDataUrl }
    twoFactorCode.value = ''
  } catch (err: any) {
    showToast('error', 'Lỗi thiết lập 2FA', err.message || 'Không thể tạo mã QR')
  } finally {
    isProcessing2FA.value = false
  }
}

const handleEnable2FA = async () => {
  isProcessing2FA.value = true
  try {
    await enableMy2FAApi(twoFactorCode.value)
    twoFactorEnabled.value = true
    twoFactorSetupData.value = null
    twoFactorCode.value = ''
    authStore.updateUser({
      two_factor_enabled: true,
      require2FASetup: false,
    })
    showToast('success', 'Đã bật 2FA', 'Tài khoản của bạn đã được bảo vệ bởi Google Authenticator.')
  } catch (err: any) {
    showToast('error', 'Kích hoạt thất bại', err.message || 'Mã xác thực không đúng')
  } finally {
    isProcessing2FA.value = false
  }
}

const handleDisable2FA = async () => {
  isProcessing2FA.value = true
  try {
    await disableMy2FAApi(disable2FAPassword.value, disable2FACode.value)
    twoFactorEnabled.value = false
    disable2FAPassword.value = ''
    disable2FACode.value = ''
    authStore.updateUser({
      two_factor_enabled: false,
    })
    showToast('info', 'Đã tắt 2FA', 'Xác thực 2 lớp cho tài khoản đã được tắt.')
  } catch (err: any) {
    showToast('error', 'Không thể tắt 2FA', err.message || 'Kiểm tra lại mật khẩu và mã 6 số')
  } finally {
    isProcessing2FA.value = false
  }
}

const genderList = [
  { key: 'male', name: 'Nam' },
  { key: 'female', name: 'Nữ' },
  { key: 'other', name: 'Khác' },
]

const displayFullName = computed(() => {
  const full = [lastName.value, firstName.value].filter(Boolean).join(' ').trim()
  return full || email.value || 'Người dùng'
})

const userInitials = computed(() => {
  const parts = displayFullName.value.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase()
})

const roleLabel = computed(() => {
  if (role.value === 'admin') return 'Quản trị viên'
  if (role.value === 'teacher') return 'Giáo viên'
  return 'Học sinh'
})

const fetchProfile = async () => {
  isLoading.value = true
  try {
    const profile = await getProfileApi()
    firstName.value = profile.first_name || ''
    lastName.value = profile.last_name || ''
    email.value = profile.email || ''
    phoneNumber.value = profile.phone || ''
    gender.value = profile.gender || 'male'
    dateOfBirth.value = profile.birthday ? new Date(profile.birthday) : null
    role.value = profile.role || authStore.user?.role || 'student'
    avatarUrl.value = profile.avatar_url || null
    coverUrl.value = profile.cover_url || null
    authStore.updateUser({
      first_name: profile.first_name,
      last_name: profile.last_name,
      email: profile.email,
      avatar_url: profile.avatar_url,
      cover_url: profile.cover_url,
      two_factor_enabled: profile.two_factor_enabled,
      password_changed_at: profile.password_changed_at,
      daysSincePasswordChange: profile.daysSincePasswordChange,
      passwordExpiredWarning: profile.passwordExpiredWarning,
      require2FASetup: profile.require2FASetup,
      ...(typeof profile.weakPasswordWarning === 'boolean'
        ? {
            weakPasswordWarning: profile.weakPasswordWarning,
            weakPasswordIssues: profile.weakPasswordIssues || [],
          }
        : {}),
    })
    await fetch2FAStatusIfAdmin()
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải thông tin cá nhân')
  } finally {
    isLoading.value = false
  }
}

const handlePreviewKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && isAvatarPreviewOpen.value) {
    isAvatarPreviewOpen.value = false
  }
}

onMounted(() => {
  fetchProfile()
  window.addEventListener('keydown', handlePreviewKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handlePreviewKeydown)
})

const openAvatarPreview = () => {
  if (!resolvedAvatarUrl.value) return
  isAvatarPreviewOpen.value = true
}

const openMediaModal = (mode: 'avatar' | 'cover') => {
  mediaModalMode.value = mode
  isMediaModalOpen.value = true
}

const handleSaveCroppedMedia = async (croppedDataUrl: string) => {
  const mode = mediaModalMode.value
  isUploadingMedia.value = true
  try {
    const updated = await updateMyMediaApi(mode, croppedDataUrl)
    avatarUrl.value = updated.avatar_url || null
    coverUrl.value = updated.cover_url || null
    authStore.updateUser({
      avatar_url: updated.avatar_url,
      cover_url: updated.cover_url,
    })
    isMediaModalOpen.value = false
    showToast(
      'success',
      'Thành công',
      mode === 'cover' ? 'Đã cập nhật ảnh bìa!' : 'Đã cập nhật ảnh đại diện!',
    )
  } catch (error: any) {
    showToast('error', 'Tải ảnh thất bại', error.message || 'Không thể cập nhật ảnh')
  } finally {
    isUploadingMedia.value = false
  }
}

const handleRemoveMedia = async (type: 'avatar' | 'cover') => {
  isUploadingMedia.value = true
  try {
    const updated = await updateMyMediaApi(type, null)
    avatarUrl.value = updated.avatar_url || null
    coverUrl.value = updated.cover_url || null
    authStore.updateUser({
      avatar_url: updated.avatar_url,
      cover_url: updated.cover_url,
    })
    isMediaModalOpen.value = false
    showToast(
      'success',
      'Đã xóa ảnh',
      type === 'cover' ? 'Đã đưa ảnh bìa về mặc định.' : 'Đã xóa ảnh đại diện.',
    )
  } catch (error: any) {
    showToast('error', 'Thao tác thất bại', error.message || 'Không thể xóa ảnh')
  } finally {
    isUploadingMedia.value = false
  }
}

const handleSubmit = async () => {
  if (activeTab.value === 'personal') {
    const lastNameError = validateNamePartFormat(lastName.value, 'Họ và tên đệm', false)
    if (lastNameError) {
      showToast('warning', 'Họ và tên đệm không hợp lệ', lastNameError)
      return
    }
    const firstNameError = validateNamePartFormat(firstName.value, 'Tên', true)
    if (firstNameError) {
      showToast('warning', 'Tên không hợp lệ', firstNameError)
      return
    }
    const emailError = validateEmailFormat(email.value)
    if (emailError) {
      showToast('warning', 'Email không hợp lệ', emailError)
      return
    }
    const phoneError = validateVNPhoneFormat(phoneNumber.value)
    if (phoneError) {
      showToast('warning', 'Số điện thoại không hợp lệ', phoneError)
      return
    }
    isSaving.value = true
    try {
      const birthdayStr = dateOfBirth.value
        ? new Date(dateOfBirth.value).toISOString().slice(0, 10)
        : null
      const updated = await updateProfileApi({
        first_name: firstName.value.trim(),
        last_name: lastName.value.trim(),
        email: email.value.trim(),
        phone: phoneNumber.value.trim(),
        birthday: birthdayStr,
        gender: gender.value,
      })
      authStore.updateUser({
        first_name: updated.first_name,
        last_name: updated.last_name,
        email: updated.email,
      })
      showToast('success', 'Thành công', 'Đã cập nhật thông tin cá nhân!')
    } catch (error: any) {
      showToast('error', 'Cập nhật thất bại', error.message || 'Không thể cập nhật thông tin')
    } finally {
      isSaving.value = false
    }
  } else {
    if (!currentPassword.value || !newPassword.value || !confirmPassword.value) {
      showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập đầy đủ các trường mật khẩu!')
      return
    }
    const pwdError = validatePasswordByRole(newPassword.value, role.value)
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
      passwordOtpCode.value = ''
      passwordOtpError.value = ''
      passwordOtpMaskedEmail.value = res.maskedEmail || email.value
      passwordOtpDevHint.value = res.devOtp || ''
      passwordOtpCooldownSeconds.value = res.resendCooldownSeconds || 45
      passwordOtpCooldownTrigger.value += 1
      isPasswordOtpModalOpen.value = true
      showToast('info', 'Đã gửi mã OTP', res.message || 'Vui lòng kiểm tra email để xác nhận đổi mật khẩu.')
    } catch (error: any) {
      showToast('error', 'Không thể gửi mã OTP', error.message || 'Không thể gửi mã xác nhận đổi mật khẩu')
    } finally {
      isSaving.value = false
    }
  }
}

const isPasswordOtpModalOpen = ref(false)
const passwordOtpCode = ref('')
const passwordOtpMaskedEmail = ref('')
const passwordOtpError = ref('')
const passwordOtpDevHint = ref('')
const isConfirmingPasswordOtp = ref(false)
const isResendingPasswordOtp = ref(false)
const passwordOtpCooldownTrigger = ref(0)
const passwordOtpCooldownSeconds = ref(45)

const handleConfirmPasswordOtp = async (otp: string) => {
  if (isConfirmingPasswordOtp.value) return
  if (!/^\d{6}$/.test(otp)) {
    passwordOtpError.value = 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.'
    return
  }
  isConfirmingPasswordOtp.value = true
  passwordOtpError.value = ''
  try {
    await changePasswordApi(currentPassword.value, newPassword.value, otp)
    isPasswordOtpModalOpen.value = false
    passwordOtpCode.value = ''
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
    passwordOtpError.value = error.message || 'Mã OTP không chính xác hoặc đã hết hạn.'
  } finally {
    isConfirmingPasswordOtp.value = false
  }
}

const handleResendPasswordOtp = async () => {
  if (isResendingPasswordOtp.value) return
  isResendingPasswordOtp.value = true
  passwordOtpError.value = ''
  try {
    const res = await sendChangePasswordOtpApi(currentPassword.value, newPassword.value)
    passwordOtpMaskedEmail.value = res.maskedEmail || email.value
    passwordOtpDevHint.value = res.devOtp || ''
    passwordOtpCooldownSeconds.value = res.resendCooldownSeconds || 45
    passwordOtpCooldownTrigger.value += 1
    showToast('info', 'Đã gửi lại mã OTP', res.message || 'Vui lòng kiểm tra email của bạn.')
  } catch (error: any) {
    passwordOtpError.value = error.message || 'Không thể gửi lại mã OTP.'
  } finally {
    isResendingPasswordOtp.value = false
  }
}
</script>
