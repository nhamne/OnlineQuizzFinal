<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-250 ease-out"
      enter-from-class="opacity-0 -translate-y-4 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 -translate-y-4 scale-95"
    >
      <div
        v-if="isVisible"
        role="alertdialog"
        aria-live="assertive"
        aria-label="Cảnh báo bảo mật Self-XSS"
        class="fixed top-4 left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-2rem)] max-w-xl rounded-2xl bg-white border-2 border-red-500 shadow-[0_20px_50px_rgba(220,38,38,0.22)] overflow-hidden"
      >
        <div class="bg-red-600 px-4 py-2.5 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 text-white font-bold text-sm">
            <span
              class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/20 text-white text-xs font-extrabold"
            >
              !
            </span>
            <span>DỪNG LẠI! CẢNH BÁO TẤN CÔNG SELF-XSS</span>
          </div>
          <button
            type="button"
            @click="dismiss"
            aria-label="Đóng cảnh báo"
            class="text-white/85 hover:text-white text-lg leading-none px-1 cursor-pointer"
          >
            &times;
          </button>
        </div>

        <div class="p-4 sm:p-5 bg-red-50/40">
          <p class="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
            Bạn vừa mở <strong>Công cụ dành cho nhà phát triển (F12 / DevTools)</strong>. Nếu có
            người bảo bạn sao chép và dán mã vào mục <strong>Console</strong> để "xem đáp án",
            "tăng điểm" hoặc mở tính năng ẩn, đó là <strong>lừa đảo Self-XSS</strong> nhằm chiếm
            đoạt tài khoản của bạn.
          </p>
          <p class="mt-2 text-xs text-red-700 font-semibold">
            Tuyệt đối KHÔNG dán hoặc chạy bất kỳ đoạn mã lạ nào trong trình duyệt!
          </p>
          <div class="mt-3.5 flex items-center justify-end">
            <button
              type="button"
              @click="dismiss"
              class="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
            >
              Tôi đã hiểu
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { isDevToolsShortcut, printSelfXssConsoleWarning } from '@/utils/selfXssGuard'

const route = useRoute()
const isVisible = ref(false)

let hideTimer: ReturnType<typeof setTimeout> | null = null
let resizeCheckTimer: ReturnType<typeof setTimeout> | null = null
let wasDevToolsOpen = false

const DEVTOOLS_DIMENSION_THRESHOLD = 160
const AUTO_HIDE_MS = 10_000

const isExamTakingRoute = () => route.path.includes('/take-exam')

const dismiss = () => {
  isVisible.value = false
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

const triggerWarning = (forceConsole = false) => {
  printSelfXssConsoleWarning(forceConsole)
  if (isExamTakingRoute()) return

  isVisible.value = true
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    isVisible.value = false
    hideTimer = null
  }, AUTO_HIDE_MS)
}

const handleKeydown = (e: KeyboardEvent) => {
  if (!isDevToolsShortcut(e)) return
  // Trong trang làm bài thi (TakeExam.vue) đã có cơ chế chặn F12 riêng
  if (e.defaultPrevented || isExamTakingRoute()) return
  triggerWarning(true)
}

const checkDockedDevToolsOpen = () => {
  if (typeof window === 'undefined') return
  const widthDiff = window.outerWidth - window.innerWidth
  const heightDiff = window.outerHeight - window.innerHeight
  const isOpenNow =
    widthDiff > DEVTOOLS_DIMENSION_THRESHOLD || heightDiff > DEVTOOLS_DIMENSION_THRESHOLD

  if (isOpenNow && !wasDevToolsOpen) {
    triggerWarning(false)
  }
  wasDevToolsOpen = isOpenNow
}

const handleResize = () => {
  if (resizeCheckTimer) clearTimeout(resizeCheckTimer)
  resizeCheckTimer = setTimeout(checkDockedDevToolsOpen, 250)
}

onMounted(() => {
  printSelfXssConsoleWarning(true)

  // Khởi tạo trạng thái hiện tại để không báo giả nếu DevTools đã mở sẵn từ trước khi tải trang
  const widthDiff = window.outerWidth - window.innerWidth
  const heightDiff = window.outerHeight - window.innerHeight
  wasDevToolsOpen =
    widthDiff > DEVTOOLS_DIMENSION_THRESHOLD || heightDiff > DEVTOOLS_DIMENSION_THRESHOLD

  window.addEventListener('keydown', handleKeydown, false)
  window.addEventListener('resize', handleResize, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, false)
  window.removeEventListener('resize', handleResize)
  if (hideTimer) clearTimeout(hideTimer)
  if (resizeCheckTimer) clearTimeout(resizeCheckTimer)
})
</script>
