<template>
  <Popup
    v-model="isOpen"
    :title="title"
    :desc="desc"
    width="450px"
    icon="mail"
    :btnAcceptText="isSubmitting ? 'Đang xác thực...' : acceptText"
    btnCancelText="Hủy"
    @accept="handleSubmit"
    @cancel="handleCancel"
  >
    <template #custom-body>
      <div class="p-5 sm:p-6 space-y-4">
        <div class="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200/80 text-xs sm:text-sm text-blue-900 leading-relaxed">
          <div>
            Mã xác thực 6 chữ số đã được gửi tới email:
            <strong class="font-semibold text-blue-950">{{ maskedEmail || email }}</strong>
          </div>
          <div class="text-[11px] sm:text-xs text-blue-700/90 mt-1">
            Mã có hiệu lực trong <strong>5 phút</strong>. Nếu chưa thấy, vui lòng kiểm tra cả thư mục <em>Thư rác (Spam)</em>.
          </div>
        </div>

        <div
          v-if="devOtp"
          class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800"
        >
          Chế độ phát triển (local): Mã OTP của bạn là
          <strong class="font-mono text-sm tracking-widest">{{ devOtp }}</strong>
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
            Nhập mã OTP 6 chữ số <span class="text-red-500">*</span>
          </label>
          <input
            ref="otpInputRef"
            :value="otpCode"
            @input="onOtpInput"
            type="text"
            inputmode="numeric"
            maxlength="6"
            autocomplete="one-time-code"
            placeholder="000000"
            class="w-full px-4 py-3 text-center text-2xl font-bold tracking-[0.45em] border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 tabular-nums"
            @keyup.enter="handleSubmit"
          />
        </div>

        <p v-if="errorMessage" class="text-xs font-medium text-red-600">
          {{ errorMessage }}
        </p>

        <div class="flex items-center justify-between gap-2 pt-1 text-xs text-gray-500">
          <span>Chưa nhận được mã?</span>
          <button
            type="button"
            :disabled="cooldownLeft > 0 || isResending || isSubmitting"
            @click="emit('resend')"
            class="font-semibold text-primary hover:underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
          >
            <template v-if="isResending">Đang gửi lại...</template>
            <template v-else-if="cooldownLeft > 0">Gửi lại mã sau {{ cooldownLeft }}s</template>
            <template v-else>Gửi lại mã OTP</template>
          </button>
        </div>
      </div>
    </template>
  </Popup>
</template>

<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import Popup from './Popup.vue'

const isOpen = defineModel<boolean>({ default: false })
const otpCode = defineModel<string>('otp', { default: '' })

const props = withDefaults(
  defineProps<{
    title?: string
    desc?: string
    acceptText?: string
    email?: string
    maskedEmail?: string
    errorMessage?: string
    devOtp?: string
    isSubmitting?: boolean
    isResending?: boolean
    cooldownTrigger?: number
    cooldownSeconds?: number
  }>(),
  {
    title: 'Xác thực Email (OTP)',
    desc: 'Nhập mã xác thực 6 chữ số được gửi tới địa chỉ email của bạn.',
    acceptText: 'Xác nhận',
    email: '',
    maskedEmail: '',
    errorMessage: '',
    devOtp: '',
    isSubmitting: false,
    isResending: false,
    cooldownTrigger: 0,
    cooldownSeconds: 45,
  },
)

const emit = defineEmits<{
  (e: 'submit', otp: string): void
  (e: 'resend'): void
  (e: 'cancel'): void
}>()

const otpInputRef = ref<HTMLInputElement | null>(null)
const cooldownLeft = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const stopTimer = () => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

const startCooldown = (seconds: number) => {
  stopTimer()
  cooldownLeft.value = Math.max(0, Math.ceil(seconds))
  if (cooldownLeft.value <= 0) return
  timer = setInterval(() => {
    if (cooldownLeft.value <= 1) {
      cooldownLeft.value = 0
      stopTimer()
    } else {
      cooldownLeft.value -= 1
    }
  }, 1000)
}

watch(
  () => [isOpen.value, props.cooldownTrigger],
  ([open]) => {
    if (open) {
      startCooldown(props.cooldownSeconds)
      nextTick(() => {
        otpInputRef.value?.focus()
      })
    } else {
      stopTimer()
    }
  },
)

const onOtpInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  const digits = target.value.replace(/\D/g, '').slice(0, 6)
  otpCode.value = digits
  target.value = digits
}

const handleSubmit = () => {
  if (props.isSubmitting) return
  emit('submit', otpCode.value.trim())
}

const handleCancel = () => {
  isOpen.value = false
  emit('cancel')
}

onUnmounted(() => {
  stopTimer()
})
</script>
