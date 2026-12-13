<template>
  <div class="w-full min-h-screen bg-[#f5f6fb] flex flex-col">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Header -->
    <div class="sticky top-0 z-30 bg-white border-b border-gray-200 px-4 sm:px-8 py-3.5 shadow-xs">
      <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-lg sm:text-xl font-bold text-gray-900 truncate">
              {{ examData?.examTitle || 'Đang tải bài thi...' }}
            </h1>
            <span
              v-if="examData?.variantCode"
              class="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0"
            >
              Mã đề: {{ examData.variantCode }}
            </span>
          </div>
          <p v-if="examData" class="text-xs sm:text-sm text-gray-500 truncate">
            {{ examData.className }} • {{ examData.studentName }}
          </p>
        </div>

        <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
          <!-- Auto-save / Network status badge -->
          <div
            v-if="examData"
            :class="{
              'bg-emerald-50 text-emerald-700 border-emerald-200': autoSaveStatus === 'saved',
              'bg-blue-50 text-blue-700 border-blue-200': autoSaveStatus === 'saving',
              'bg-amber-50 text-amber-700 border-amber-300': autoSaveStatus === 'offline',
            }"
            class="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
            :title="autoSaveDetail"
          >
            <span
              class="w-2 h-2 rounded-full"
              :class="{
                'bg-emerald-500': autoSaveStatus === 'saved',
                'bg-blue-500 animate-pulse': autoSaveStatus === 'saving',
                'bg-amber-500 animate-pulse': autoSaveStatus === 'offline',
              }"
            ></span>
            <span>{{ autoSaveLabel }}</span>
          </div>

          <div
            v-if="examData"
            class="px-3.5 py-2 rounded-xl font-mono font-bold text-sm sm:text-base flex items-center gap-2 border select-none pointer-events-none"
            :class="
              remainingSeconds <= 300
                ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                : 'bg-blue-50 text-primary border-blue-200'
            "
            title="Thời gian đếm ngược đồng bộ theo giờ máy chủ"
          >
            <Icon name="clock" size="18" />
            <span>{{ formattedCountdown }}</span>
            <span
              v-if="remainingSeconds > 0 && remainingSeconds <= 300"
              class="hidden sm:inline font-sans text-[11px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-red-600 text-white"
            >
              Còn dưới 5 phút
            </span>
          </div>

          <span
            v-if="violationCount > 0"
            class="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-50 text-red-600 border border-red-200"
          >
            Vi phạm: {{ violationCount }} / 3
          </span>
        </div>
      </div>
    </div>

    <!-- Loading / Error -->
    <div v-if="isLoading" class="flex-1 flex items-center justify-center p-10 text-gray-500 text-sm">
      Đang khởi tạo phòng thi...
    </div>

    <div
      v-else-if="loadError"
      class="flex-1 flex flex-col items-center justify-center gap-4 p-10 text-center"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/student/my-sessions')">
        Quay lại danh sách ca thi
      </Button>
    </div>

    <!-- Main 2-Column Exam Content -->
    <div
      v-else-if="examData"
      class="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start pb-24 lg:pb-10"
    >
      <!-- Left: Questions List -->
      <div class="flex flex-col gap-5 min-w-0">
        <div
          v-for="(item, index) in questionList"
          :key="item.id"
          :id="`question-${item.id}`"
          class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-5 sm:p-6 flex flex-col gap-4 scroll-mt-24"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm sm:text-base text-primary">
              Câu {{ index + 1 }} / {{ questionList.length }}
              <span class="text-xs font-normal text-gray-400 ml-1">({{ item.points }} điểm)</span>
            </span>
            <button
              type="button"
              @click="toggleFlagQuestion(item)"
              :class="
                item.isFlag
                  ? 'bg-amber-100 text-amber-700 border-amber-300'
                  : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
              "
              class="px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Icon name="flag" size="14" />
              <span>{{ item.isFlag ? 'Bỏ đánh dấu' : 'Đánh dấu' }}</span>
            </button>
          </div>

          <div class="text-sm sm:text-base font-semibold text-gray-900 leading-relaxed whitespace-pre-line">
            {{ item.content }}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              v-for="(ans, aIdx) in item.answers"
              :key="ans.id"
              type="button"
              @click="selectAnswer(item.id, ans.id)"
              :class="
                userAnswer[item.id] === ans.id
                  ? 'border-primary bg-primary/8 text-primary font-semibold shadow-2xs'
                  : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              "
              class="p-3.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer"
            >
              <span
                :class="
                  userAnswer[item.id] === ans.id
                    ? 'bg-primary text-white'
                    : 'bg-gray-100 text-gray-600'
                "
                class="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0"
              >
                {{ labelArray[aIdx] || aIdx + 1 }}
              </span>
              <span class="text-xs sm:text-sm break-words">{{ ans.content }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right Sidebar (Desktop) -->
      <div class="hidden lg:flex flex-col sticky top-24 self-start max-h-[calc(100vh-7.5rem)]">
        <div
          class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col gap-4 max-h-[calc(100vh-7.5rem)] overflow-hidden"
        >
          <div class="shrink-0 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div class="font-bold text-base text-gray-900">Danh sách câu hỏi</div>
              <span class="text-xs font-semibold text-gray-500">
                {{ countAnswered }}/{{ questionList.length }}
              </span>
            </div>
            <div class="grid grid-cols-3 gap-2 text-center text-xs">
              <div class="p-2 rounded-xl bg-emerald-50 text-emerald-700 font-semibold">
                <div>{{ countAnswered }}</div>
                <div class="text-[11px] font-normal">Đã làm</div>
              </div>
              <div class="p-2 rounded-xl bg-amber-50 text-amber-700 font-semibold">
                <div>{{ countFlagged }}</div>
                <div class="text-[11px] font-normal">Đánh dấu</div>
              </div>
              <div class="p-2 rounded-xl bg-gray-100 text-gray-600 font-semibold">
                <div>{{ countUnanswered }}</div>
                <div class="text-[11px] font-normal">Chưa làm</div>
              </div>
            </div>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
            <div class="grid grid-cols-5 gap-2">
              <button
                v-for="(q, idx) in questionList"
                :key="q.id"
                type="button"
                @click="scrollToQuestion(q.id)"
                :class="
                  q.isFlag
                    ? 'bg-amber-400 text-white border-amber-500'
                    : userAnswer[q.id]
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-primary'
                "
                class="aspect-square rounded-xl border text-xs font-bold flex items-center justify-center cursor-pointer transition-all"
              >
                {{ idx + 1 }}
              </button>
            </div>
          </div>

          <div class="shrink-0 pt-3 border-t border-gray-100">
            <Button
              variant="primary"
              icon="send"
              :disabled="isSubmitting"
              customClass="w-full h-11 font-bold"
              @click="isOpenSubmitConfirm = true"
            >
              {{ isSubmitting ? 'Đang nộp bài...' : 'Nộp bài thi' }}
            </Button>
          </div>
        </div>
      </div>
    </div>

    <!-- Mobile Fixed Submit Bar -->
    <div
      v-if="examData"
      class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 px-4 py-3 flex items-center justify-between gap-3 shadow-lg"
    >
      <div class="text-xs font-semibold text-gray-700">
        Đã làm: <span class="text-primary font-bold">{{ countAnswered }}/{{ questionList.length }}</span> câu
      </div>
      <Button
        variant="primary"
        icon="send"
        :disabled="isSubmitting"
        @click="isOpenSubmitConfirm = true"
      >
        Nộp bài thi
      </Button>
    </div>

    <!-- Submit Confirm Popup -->
    <PopupConfirm
      v-model="isOpenSubmitConfirm"
      variant="warning"
      title="Xác nhận nộp bài"
      :message="
        countUnanswered > 0
          ? `Bạn còn ${countUnanswered} câu chưa trả lời. Bạn có chắc chắn muốn nộp bài ngay bây giờ không?`
          : 'Bạn đã hoàn thành tất cả câu hỏi. Xác nhận nộp bài thi?'
      "
      @confirm="handleSubmitExam('manual')"
    />

    <!-- Split-Screen Warning Overlay -->
    <Teleport to="body">
      <div
        v-if="isSplitScreenWarning && examData && !isSubmitting"
        class="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-red-200 text-center flex flex-col items-center gap-4">
          <div class="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
            <Icon name="alert-triangle" size="28" />
          </div>
          <h3 class="text-lg font-bold text-gray-900">Phát hiện thu nhỏ / chia đôi màn hình</h3>
          <p class="text-sm text-gray-600 leading-relaxed">
            Hệ thống không cho phép chia đôi màn hình hoặc thu nhỏ cửa sổ khi làm bài thi.
            Vui lòng phóng to cửa sổ trình duyệt để tiếp tục làm bài.
            <span class="block mt-1 font-semibold text-red-600">
              Số lần vi phạm hiện tại: {{ violationCount }} / 3 (quá 3 lần sẽ tự động nộp bài).
            </span>
          </p>
          <Button variant="primary" customClass="w-full h-10 font-bold" @click="requestFullScreenMode">
            Mở toàn màn hình để tiếp tục
          </Button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import Button from '@/components/custom/Button.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  consumePrefetchedExamStart,
  logStudentIntegrityEventsApi,
  recordStudentViolationApi,
  saveStudentAnswerApi,
  startStudentSessionApi,
  submitStudentExamApi,
  syncStudentAnswersApi,
  type StudentIntegrityEventPayload,
  type StudentTakeExamDataDto,
} from '@/api/student.api'

const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const isSubmitting = ref(false)
const loadError = ref('')
const isOpenSubmitConfirm = ref(false)

const examData = ref<StudentTakeExamDataDto | null>(null)
const questionList = ref<
  {
    id: number
    content: string
    points: number
    isFlag: boolean
    answers: { id: number; content: string }[]
  }[]
>([])
const userAnswer = ref<Record<number, number>>({})
const remainingSeconds = ref(0)
const violationCount = ref(0)
const labelArray = ['A', 'B', 'C', 'D']

const toastState = ref({
  isOpen: false,
  type: 'warning' as 'info' | 'success' | 'warning' | 'error',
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

const countAnswered = computed(
  () => questionList.value.filter((q) => Boolean(userAnswer.value[q.id])).length,
)
const countFlagged = computed(() => questionList.value.filter((q) => q.isFlag).length)
const countUnanswered = computed(() => questionList.value.length - countAnswered.value)

const formattedCountdown = computed(() => {
  const total = Math.max(0, remainingSeconds.value)
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
})

let timerInterval: ReturnType<typeof setInterval> | null = null
let syncInterval: ReturnType<typeof setInterval> | null = null
const MAX_VIOLATIONS = 3
const isSplitScreenWarning = ref(false)
let lastViolationAt = 0
let resizeCheckTimeout: ReturnType<typeof setTimeout> | null = null

// Server-authoritative monotonic countdown anchor (immune to local OS clock tampering)
let serverAnchorRemainingSec = 0
let serverAnchorPerfMs = 0

const anchorServerTimer = (serverRemainingSec: number) => {
  serverAnchorRemainingSec = Math.max(0, Math.floor(serverRemainingSec))
  serverAnchorPerfMs = performance.now()
  remainingSeconds.value = serverAnchorRemainingSec
}

const recomputeCountdownFromAnchor = () => {
  const elapsedSec = Math.floor((performance.now() - serverAnchorPerfMs) / 1000)
  remainingSeconds.value = Math.max(0, serverAnchorRemainingSec - elapsedSec)
}

// Auto-save & LocalStorage Draft state
type AutoSaveStatus = 'saved' | 'saving' | 'offline'
const autoSaveStatus = ref<AutoSaveStatus>('saved')
const lastSavedTimeText = ref('')
const unsyncedQuestionIds = ref<Set<number>>(new Set())

const autoSaveLabel = computed(() => {
  if (autoSaveStatus.value === 'saving') return 'Đang lưu nháp...'
  if (autoSaveStatus.value === 'offline') return 'Mất kết nối • Đã lưu tạm trên máy'
  return lastSavedTimeText.value ? `Đã lưu lúc ${lastSavedTimeText.value}` : 'Tự động lưu đang bật'
})

const autoSaveDetail = computed(() => {
  if (autoSaveStatus.value === 'offline') {
    return 'Đáp án đã được lưu an toàn trong máy. Hệ thống sẽ tự động gửi lên máy chủ khi có mạng trở lại.'
  }
  return 'Mọi đáp án bạn chọn đều tự động lưu vào trình duyệt và đồng bộ ngầm lên máy chủ.'
})

interface LocalExamDraft {
  participantId: number
  sessionId: number
  answers: Record<number, number>
  flaggedIds: number[]
  updatedAt: number
}

const getDraftStorageKey = (sessionId: number, participantId: number) =>
  `onlinequizz_exam_draft_${sessionId}_${participantId}`

const readLocalDraft = (sessionId: number, participantId: number): LocalExamDraft | null => {
  try {
    const raw = localStorage.getItem(getDraftStorageKey(sessionId, participantId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.participantId === participantId && parsed.sessionId === sessionId) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

const persistLocalDraft = () => {
  if (!examData.value) return
  const draft: LocalExamDraft = {
    participantId: examData.value.participantId,
    sessionId: examData.value.sessionId,
    answers: { ...userAnswer.value },
    flaggedIds: questionList.value.filter((q) => q.isFlag).map((q) => q.id),
    updatedAt: Date.now(),
  }
  try {
    localStorage.setItem(
      getDraftStorageKey(examData.value.sessionId, examData.value.participantId),
      JSON.stringify(draft),
    )
  } catch {
    // Ignore storage quota errors
  }
}

const clearLocalDraft = () => {
  if (!examData.value) return
  try {
    localStorage.removeItem(
      getDraftStorageKey(examData.value.sessionId, examData.value.participantId),
    )
  } catch {
    // ignore
  }
}

const formatNowTime = () =>
  new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

const syncAnswersWithServer = async (showReconnectToast = false) => {
  if (!examData.value || isSubmitting.value) return

  const answersToSync =
    unsyncedQuestionIds.value.size > 0
      ? Array.from(unsyncedQuestionIds.value)
          .filter((qid) => Number(userAnswer.value[qid]) > 0)
          .map((qid) => ({ questionId: qid, answerId: Number(userAnswer.value[qid]) }))
      : Object.entries(userAnswer.value)
          .filter(([, aid]) => Number(aid) > 0)
          .map(([qid, aid]) => ({ questionId: Number(qid), answerId: Number(aid) }))

  if (!navigator.onLine) {
    autoSaveStatus.value = 'offline'
    return
  }

  autoSaveStatus.value = 'saving'
  try {
    const res = await syncStudentAnswersApi(examData.value.participantId, answersToSync)

    if (!res.synced && res.status && res.status !== 'in_progress') {
      clearLocalDraft()
      showToast(
        'error',
        'Phiên thi đã kết thúc',
        res.status === 'suspened'
          ? 'Bài thi của bạn đã bị giám thị đình chỉ.'
          : 'Bài thi của bạn đã được nộp trên hệ thống.',
      )
      router.replace('/student/my-sessions')
      return
    }

    unsyncedQuestionIds.value.clear()
    anchorServerTimer(res.remainingSeconds)
    autoSaveStatus.value = 'saved'
    lastSavedTimeText.value = formatNowTime()

    if (showReconnectToast) {
      showToast(
        'success',
        'Đã kết nối lại',
        'Toàn bộ đáp án nháp và thời gian làm bài đã được đồng bộ với máy chủ.',
      )
    }

    if (res.remainingSeconds <= 0 && !isSubmitting.value) {
      handleSubmitExam('timeout')
    }
  } catch {
    autoSaveStatus.value = 'offline'
  }
}

const pendingIntegrityEvents = ref<StudentIntegrityEventPayload[]>([])
let offlineStartedAtMs: number | null = null

const flushIntegrityEvents = async () => {
  if (!examData.value || !navigator.onLine || pendingIntegrityEvents.value.length === 0) return
  const batch = [...pendingIntegrityEvents.value]
  pendingIntegrityEvents.value = []
  try {
    await logStudentIntegrityEventsApi(examData.value.participantId, batch)
  } catch {
    pendingIntegrityEvents.value = [...batch, ...pendingIntegrityEvents.value].slice(0, 30)
  }
}

const queueIntegrityEvent = (event: StudentIntegrityEventPayload) => {
  pendingIntegrityEvents.value.push({
    ...event,
    clientTimestamp: event.clientTimestamp || new Date().toISOString(),
  })
  if (navigator.onLine) {
    flushIntegrityEvents()
  }
}

const handleNetworkOnline = () => {
  const offlineDurationSec =
    offlineStartedAtMs !== null ? Math.max(1, Math.round((Date.now() - offlineStartedAtMs) / 1000)) : null
  offlineStartedAtMs = null

  queueIntegrityEvent({
    eventType: 'network_online',
    title: 'Kết nối lại mạng',
    detail: offlineDurationSec
      ? `Khôi phục mạng sau ${offlineDurationSec} giây gián đoạn`
      : 'Đã kết nối lại mạng và đồng bộ đáp án',
    metadata: offlineDurationSec ? { offlineDurationSec } : undefined,
  })
  syncAnswersWithServer(true)
}

const handleNetworkOffline = () => {
  autoSaveStatus.value = 'offline'
  if (offlineStartedAtMs === null) {
    offlineStartedAtMs = Date.now()
  }
  queueIntegrityEvent({
    eventType: 'network_offline',
    title: 'Mất kết nối mạng',
    detail: 'Trình duyệt mất kết nối, bài làm tạm lưu trên máy',
  })
  showToast(
    'warning',
    'Mất kết nối mạng',
    'Đáp án của bạn vẫn đang được lưu tạm trên máy và sẽ tự đồng bộ khi có mạng lại.',
  )
}

const handleBeforeUnload = (e: BeforeUnloadEvent) => {
  if (examData.value && !isSubmitting.value) {
    persistLocalDraft()
    e.preventDefault()
    e.returnValue = ''
  }
}

const isSplitScreen = () => {
  // Chỉ áp dụng kiểm tra chia đôi / thu nhỏ cửa sổ trên màn hình desktop (> 768px)
  if (window.screen.availWidth <= 768) return false
  const widthRatio = window.outerWidth / window.screen.availWidth
  const heightRatio = window.outerHeight / window.screen.availHeight
  return widthRatio < 0.78 || heightRatio < 0.75
}

const requestFullScreenMode = async () => {
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
    }
  } catch {
    // Người dùng có thể tự phóng to cửa sổ trình duyệt
  } finally {
    isSplitScreenWarning.value = isSplitScreen()
  }
}

const triggerViolation = async (
  reason: string,
  eventType: 'tab_switch' | 'window_blur' | 'split_screen' | 'violation' = 'violation',
) => {
  if (!examData.value || isSubmitting.value) return
  const now = Date.now()
  // Tránh đếm trùng nhiều sự kiện (visibilitychange + blur) xảy ra cùng lúc
  if (now - lastViolationAt < 1500) return
  lastViolationAt = now

  try {
    const res = await recordStudentViolationApi(examData.value.participantId, {
      eventType,
      reason,
    })
    violationCount.value = res.violationCount

    if (res.violationCount > MAX_VIOLATIONS) {
      showToast(
        'error',
        'Tự động nộp bài',
        `Bạn đã vi phạm quá ${MAX_VIOLATIONS} lần (${reason}). Hệ thống đang tự động nộp bài thi!`,
      )
      await handleSubmitExam('max_violations')
      return
    }

    const remainingWarnings = MAX_VIOLATIONS - res.violationCount
    const warningNote =
      remainingWarnings === 0
        ? 'Cảnh báo cuối cùng: nếu vi phạm thêm 1 lần nữa, hệ thống sẽ tự động nộp bài!'
        : `Nếu vi phạm quá ${MAX_VIOLATIONS} lần, hệ thống sẽ tự động nộp bài.`

    showToast(
      'warning',
      `Cảnh báo vi phạm (${res.violationCount}/${MAX_VIOLATIONS})`,
      `${reason}. ${warningNote}`,
    )
  } catch {
    // ignore
  }
}

let examReadyAt = 0
let blurCheckTimeout: ReturnType<typeof setTimeout> | null = null

const handleVisibilityChange = () => {
  if (document.hidden) {
    if (blurCheckTimeout) {
      clearTimeout(blurCheckTimeout)
      blurCheckTimeout = null
    }
    triggerViolation('Bạn vừa chuyển sang tab hoặc ẩn màn hình thi', 'tab_switch')
  }
}

const handleWindowBlur = () => {
  if (document.hidden || isOpenSubmitConfirm.value) return
  // Bỏ qua các thông báo hệ thống của trình duyệt xuất hiện trong 3 giây đầu lúc mới vào phòng thi
  if (examReadyAt > 0 && Date.now() - examReadyAt < 3000) return

  if (blurCheckTimeout) clearTimeout(blurCheckTimeout)
  blurCheckTimeout = setTimeout(() => {
    blurCheckTimeout = null
    if (!document.hidden && !document.hasFocus() && !isOpenSubmitConfirm.value) {
      triggerViolation('Bạn vừa rời khỏi cửa sổ làm bài thi', 'window_blur')
    }
  }, 250)
}

const handleWindowResize = () => {
  if (resizeCheckTimeout) clearTimeout(resizeCheckTimeout)
  resizeCheckTimeout = setTimeout(() => {
    const split = isSplitScreen()
    isSplitScreenWarning.value = split
    if (split) {
      triggerViolation('Phát hiện thu nhỏ hoặc chia đôi màn hình', 'split_screen')
    }
  }, 300)
}

const handleBlockDevToolsKeys = (e: KeyboardEvent) => {
  const key = e.key.toUpperCase()
  const isF12 = e.key === 'F12' || e.keyCode === 123
  const isInspectShortcut =
    (e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(key)) ||
    (e.metaKey && e.altKey && ['I', 'J', 'C'].includes(key))
  const isViewSource = (e.ctrlKey || e.metaKey) && key === 'U'

  if (isF12 || isInspectShortcut || isViewSource) {
    e.preventDefault()
    e.stopPropagation()
    queueIntegrityEvent({
      eventType: 'devtools_blocked',
      title: 'Chặn mở công cụ nhà phát triển',
      detail: `Phát hiện phím tắt bị cấm (${isF12 ? 'F12' : isViewSource ? 'Ctrl+U' : `Ctrl+Shift+${key}`})`,
    })
    showToast('warning', 'Thao tác bị chặn', 'Không được phép mở công cụ nhà phát triển (F12) khi đang làm bài thi.')
  }
}

const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
}

onMounted(async () => {
  const sessionId = Number(route.params.id)
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    loadError.value = 'Mã ca thi không hợp lệ'
    isLoading.value = false
    return
  }

  try {
    const data = consumePrefetchedExamStart(sessionId) ?? (await startStudentSessionApi(sessionId))
    examData.value = data

    // Khôi phục bản nháp local (nếu học sinh vừa F5 hoặc rớt mạng trước khi kịp gửi lên server)
    const localDraft = readLocalDraft(data.sessionId, data.participantId)
    const serverAnswers = data.savedAnswers || {}
    const mergedAnswers: Record<number, number> = { ...serverAnswers }
    const pendingSyncIds: number[] = []

    if (localDraft?.answers) {
      for (const [qidStr, aidVal] of Object.entries(localDraft.answers)) {
        const qid = Number(qidStr)
        const aid = Number(aidVal)
        if (qid > 0 && aid > 0) {
          mergedAnswers[qid] = aid
          if (serverAnswers[qid] !== aid) {
            pendingSyncIds.push(qid)
          }
        }
      }
    }

    const flaggedSet = new Set(localDraft?.flaggedIds || [])
    questionList.value = data.questions.map((q) => ({
      ...q,
      isFlag: flaggedSet.has(q.id),
    }))
    userAnswer.value = mergedAnswers
    violationCount.value = data.violationCount
    anchorServerTimer(data.remainingSeconds)
    persistLocalDraft()

    if (Object.keys(mergedAnswers).length > 0 && localDraft) {
      showToast(
        'info',
        'Đã khôi phục bài làm',
        `Hệ thống đã giữ nguyên ${Object.keys(mergedAnswers).length} đáp án và thời gian chuẩn từ máy chủ.`,
      )
    }

    if (data.violationCount > MAX_VIOLATIONS || data.remainingSeconds <= 0) {
      await handleSubmitExam(data.violationCount > MAX_VIOLATIONS ? 'max_violations' : 'timeout')
      return
    }

    if (pendingSyncIds.length > 0) {
      pendingSyncIds.forEach((qid) => unsyncedQuestionIds.value.add(qid))
      await syncAnswersWithServer(false)
    } else {
      lastSavedTimeText.value = formatNowTime()
      autoSaveStatus.value = navigator.onLine ? 'saved' : 'offline'
    }

    isSplitScreenWarning.value = isSplitScreen()
    examReadyAt = Date.now()

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('resize', handleWindowResize)
    window.addEventListener('keydown', handleBlockDevToolsKeys, true)
    document.addEventListener('contextmenu', handleContextMenu)
    window.addEventListener('online', handleNetworkOnline)
    window.addEventListener('offline', handleNetworkOffline)
    window.addEventListener('beforeunload', handleBeforeUnload)

    // Đếm ngược dùng monotonic performance.now() neo theo giờ Server (tránh gian lận chỉnh giờ máy tính)
    timerInterval = setInterval(() => {
      recomputeCountdownFromAnchor()
      if (remainingSeconds.value <= 0 && !isSubmitting.value) {
        handleSubmitExam('timeout')
      }
    }, 500)

    // Đồng bộ ngầm đáp án & kiểm tra lại giờ chuẩn Server theo chu kỳ 20–25 giây có độ trễ ngẫu nhiên (Jitter)
    // để tránh 100 thí sinh bắn request đồng loạt cùng 1 giây (Thundering Herd)
    const scheduleNextSync = () => {
      const jitterMs = 20000 + Math.floor(Math.random() * 5000)
      syncInterval = setTimeout(async () => {
        await syncAnswersWithServer(false)
        if (!isSubmitting.value && examData.value) {
          scheduleNextSync()
        }
      }, jitterMs)
    }
    scheduleNextSync()
  } catch (error: any) {
    loadError.value = error.message || 'Không thể khởi tạo bài thi'
  } finally {
    isLoading.value = false
  }
})

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval)
  if (syncInterval) clearTimeout(syncInterval)
  if (resizeCheckTimeout) clearTimeout(resizeCheckTimeout)
  if (blurCheckTimeout) clearTimeout(blurCheckTimeout)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('blur', handleWindowBlur)
  window.removeEventListener('resize', handleWindowResize)
  window.removeEventListener('keydown', handleBlockDevToolsKeys, true)
  document.removeEventListener('contextmenu', handleContextMenu)
  window.removeEventListener('online', handleNetworkOnline)
  window.removeEventListener('offline', handleNetworkOffline)
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

const toggleFlagQuestion = (item: { isFlag: boolean }) => {
  item.isFlag = !item.isFlag
  persistLocalDraft()
}

const selectAnswer = async (questionId: number, answerId: number) => {
  userAnswer.value[questionId] = answerId
  // 1. Lưu ngay lập tức vào localStorage để chống mất bài khi F5/rớt mạng
  persistLocalDraft()

  if (!examData.value) return
  if (!navigator.onLine) {
    unsyncedQuestionIds.value.add(questionId)
    autoSaveStatus.value = 'offline'
    return
  }

  // 2. Gửi ngầm lên Server ngay khi học sinh chọn
  autoSaveStatus.value = 'saving'
  try {
    await saveStudentAnswerApi(examData.value.participantId, questionId, answerId)
    unsyncedQuestionIds.value.delete(questionId)
    autoSaveStatus.value = unsyncedQuestionIds.value.size > 0 ? 'offline' : 'saved'
    lastSavedTimeText.value = formatNowTime()
  } catch {
    unsyncedQuestionIds.value.add(questionId)
    autoSaveStatus.value = 'offline'
  }
}

const scrollToQuestion = (questionId: number) => {
  const el = document.getElementById(`question-${questionId}`)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const handleSubmitExam = async (
  submitReason: 'manual' | 'timeout' | 'max_violations' = 'manual',
) => {
  if (!examData.value || isSubmitting.value) return
  isSubmitting.value = true
  if (timerInterval) clearInterval(timerInterval)
  if (syncInterval) clearTimeout(syncInterval)

  try {
    // Khi hết giờ hàng loạt, rải nhẹ độ trễ ngẫu nhiên 0–2.5 giây (Jitter) để tránh 100 thí sinh nộp bài dồn 1 tích tắc
    if (submitReason === 'timeout') {
      const timeoutJitterMs = Math.floor(Math.random() * 2500)
      await new Promise((resolve) => setTimeout(resolve, timeoutJitterMs))
    }

    await flushIntegrityEvents()
    const finalAnswers = Object.entries(userAnswer.value)
      .filter(([, aid]) => Number(aid) > 0)
      .map(([qid, aid]) => ({ questionId: Number(qid), answerId: Number(aid) }))

    // Tự động thử lại tối đa 3 lần khi gặp lỗi nghẽn mạng / 5xx nhất thời lúc cao điểm phòng thi
    let res: { participantId: number; score: number } | null = null
    let lastError: any = null
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        res = await submitStudentExamApi(examData.value.participantId, finalAnswers, submitReason)
        break
      } catch (err: any) {
        lastError = err
        const msg = String(err?.message || '')
        const isTransient =
          !navigator.onLine ||
          /Failed to fetch|NetworkError|502|503|504|429|timeout/i.test(msg)
        if (!isTransient || attempt === 3) {
          throw err
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000 + Math.floor(Math.random() * 500)))
      }
    }

    if (!res) throw lastError || new Error('Không thể nộp bài thi')
    clearLocalDraft()
    router.replace(`/student/results/${res.participantId}`)
  } catch (error: any) {
    isSubmitting.value = false
    showToast('error', 'Nộp bài thất bại', error.message || 'Vui lòng thử lại')
  }
}
</script>
