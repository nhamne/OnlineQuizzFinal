<template>
  <Teleport to="body">
    <div
      v-if="authStore.accountLockedModal.isOpen"
      class="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="account-locked-title"
      aria-describedby="account-locked-desc"
    >
      <div
        class="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] px-6 py-7 text-center relative overflow-hidden border border-red-100"
      >
        <div class="mx-auto mb-5 w-28 h-28 relative flex items-center justify-center">
          <div class="absolute inset-0 rounded-full bg-red-50 animate-ping opacity-60"></div>
          <div class="absolute w-22 h-22 rounded-full bg-red-100"></div>
          <div class="relative z-10 w-16 h-16 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
            <Icon name="lock" size="30" color="white" />
          </div>
        </div>

        <h3 id="account-locked-title" class="text-lg font-bold text-gray-900 mb-2">
          Tài khoản của bạn đã bị khóa
        </h3>

        <p id="account-locked-desc" class="text-sm text-gray-600 leading-relaxed mb-4">
          {{ authStore.accountLockedModal.message }}
        </p>

        <div
          class="mb-5 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm font-medium text-red-700"
        >
          Hệ thống sẽ tự động đăng xuất sau
          <span class="font-bold text-red-800">{{ countdown }}</span>
          giây...
        </div>

        <Button
          variant="danger"
          customClass="w-full justify-center py-2.5 font-semibold"
          @click="finishLogout"
        >
          Đăng xuất ngay
        </Button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import { useAuthStore } from '@/stores/authStore'

const COUNTDOWN_SECONDS = 5

const authStore = useAuthStore()
const router = useRouter()
const countdown = ref(COUNTDOWN_SECONDS)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const clearTimer = () => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

const finishLogout = () => {
  clearTimer()
  const redirectPath = authStore.accountLockedModal.redirectPath || '/auth/login'
  authStore.closeAccountLockedModal()
  authStore.reset()
  if (router.currentRoute.value.path !== redirectPath) {
    void router.replace(redirectPath)
  }
}

watch(
  () => authStore.accountLockedModal.isOpen,
  (isOpen) => {
    clearTimer()
    if (!isOpen) return

    countdown.value = COUNTDOWN_SECONDS
    countdownTimer = setInterval(() => {
      countdown.value -= 1
      if (countdown.value <= 0) {
        finishLogout()
      }
    }, 1000)
  },
  { immediate: true },
)

onUnmounted(() => {
  clearTimer()
})
</script>
