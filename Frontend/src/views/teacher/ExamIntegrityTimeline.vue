<template>
  <div class="w-full h-full flex flex-col gap-5 pb-12">
    <!-- Top Header -->
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2 text-xs text-gray-500 font-medium mb-1">
          <router-link
            :to="`/teacher/session-manage/${sessionId}`"
            class="hover:text-primary transition-colors"
          >
            Theo dõi ca thi
          </router-link>
          <span>/</span>
          <span class="text-gray-700 font-semibold truncate">
            {{ overview?.session.name || 'Toàn vẹn bài thi' }}
          </span>
        </div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">
          Toàn vẹn bài thi
        </h1>
        <p v-if="overview" class="text-xs sm:text-sm text-gray-500 mt-0.5 truncate">
          {{ overview.session.examName }}
          <span v-if="overview.session.classNames"> • {{ overview.session.classNames }}</span>
          <span> • {{ overview.session.duration }} phút</span>
        </p>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Button variant="secondary" icon="reload" @click="refreshAll">Tải lại</Button>
        <Button variant="outline" @click="router.push(`/teacher/session-manage/${sessionId}`)">
          Về ca thi
        </Button>
      </div>
    </div>

    <!-- Loading / Error -->
    <div v-if="isLoadingOverview" class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400">
      Đang tải nhật ký phiên thi...
    </div>

    <div
      v-else-if="overviewError"
      class="bg-white rounded-2xl border border-red-200 p-10 text-center flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ overviewError }}</p>
      <Button variant="secondary" @click="refreshAll">Thử lại</Button>
    </div>

    <template v-else-if="overview">
      <!-- KPI Summary Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Độ tin cậy TB</span>
            <Icon name="check-shield" size="18" class="text-primary" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-primary tabular-nums">
            {{ overview.summary.avgIntegrityScore }}<span class="text-sm font-semibold text-gray-400">/100</span>
          </span>
          <span class="text-xs text-gray-400">{{ overview.summary.totalParticipants }} lượt làm bài</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Nguy cơ cao</span>
            <Icon name="warning" size="18" class="text-red-500" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-red-600 tabular-nums">
            {{ overview.summary.highRiskCount }}
          </span>
          <span class="text-xs text-gray-400">Cần kiểm tra ngay</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Cần xem xét</span>
            <Icon name="alert" size="18" class="text-amber-500" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-amber-600 tabular-nums">
            {{ overview.summary.warningCount }}
          </span>
          <span class="text-xs text-gray-400">Có dấu hiệu bất thường</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Bình thường</span>
            <Icon name="check-circle" size="18" class="text-emerald-500" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums">
            {{ overview.summary.normalCount }}
          </span>
          <span class="text-xs text-gray-400">Phiên thi ổn định</span>
        </div>
      </div>

      <!-- Empty State -->
      <div
        v-if="overview.participants.length === 0"
        class="bg-white rounded-2xl border border-gray-200 p-12 text-center flex flex-col items-center gap-2 text-gray-400"
      >
        <Icon name="history" size="34" class="text-gray-300" />
        <p class="text-sm font-semibold text-gray-700">Chưa có lượt làm bài nào trong ca thi này</p>
      </div>

      <!-- Master-Detail Split Workspace -->
      <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Left: Participant List -->
        <div class="lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden flex flex-col">
          <div class="p-4 border-b border-gray-100 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-gray-900">Danh sách thí sinh</h2>
              <span class="text-xs text-gray-500">{{ filteredParticipants.length }} lượt</span>
            </div>

            <Search
              v-model="searchKeyword"
              placeholder="Tìm tên, email..."
              custom-class="mt-0 h-[38px]"
            />

            <div class="flex items-center gap-1.5">
              <button
                v-for="tab in riskFilterTabs"
                :key="tab.key"
                type="button"
                @click="riskFilter = tab.key"
                :class="
                  riskFilter === tab.key
                    ? 'bg-primary text-white font-semibold'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 font-medium'
                "
                class="flex-1 py-1.5 px-2 rounded-lg text-xs transition-colors cursor-pointer"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <div class="divide-y divide-gray-100 max-h-[600px] overflow-y-auto custom-scrollbar">
            <div
              v-if="filteredParticipants.length === 0"
              class="py-10 text-center text-xs text-gray-400"
            >
              Không tìm thấy thí sinh phù hợp.
            </div>
            <button
              v-for="item in filteredParticipants"
              :key="item.participantId"
              type="button"
              @click="selectParticipant(item.participantId)"
              :class="
                selectedParticipantId === item.participantId
                  ? 'bg-primary/5 border-l-3 border-l-primary'
                  : 'hover:bg-gray-50 border-l-3 border-l-transparent'
              "
              class="w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-semibold text-gray-900 truncate">{{ item.studentName }}</span>
                  <span
                    v-if="item.attemptNumber > 1"
                    class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 shrink-0"
                  >
                    Lần {{ item.attemptNumber }}
                  </span>
                </div>
                <div class="text-xs text-gray-500 truncate mt-0.5">
                  {{ item.status }}
                  <span v-if="item.score !== null"> • {{ item.score }}đ</span>
                  <span v-if="item.counts.violations > 0" class="text-red-600 font-semibold">
                    • {{ item.counts.violations }} vi phạm
                  </span>
                </div>
              </div>

              <span
                class="px-2 py-0.5 rounded-md text-xs font-bold tabular-nums shrink-0 border"
                :class="getRiskBadgeClass(item.riskLevel)"
              >
                {{ item.integrityScore }}%
              </span>
            </button>
          </div>
        </div>

        <!-- Right: Selected Participant Timeline -->
        <div class="lg:col-span-8 flex flex-col gap-4">
          <div
            v-if="isLoadingTimeline"
            class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400"
          >
            Đang tải chi tiết dòng thời gian...
          </div>

          <div
            v-else-if="timelineError"
            class="bg-white rounded-2xl border border-red-200 p-8 text-center text-sm text-red-600"
          >
            {{ timelineError }}
          </div>

          <template v-else-if="timeline">
            <!-- Student Summary Card -->
            <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="text-lg font-bold text-gray-900 truncate">
                      {{ timeline.participant.studentName }}
                    </h2>
                    <span
                      class="px-2.5 py-0.5 rounded-full text-xs font-semibold border"
                      :class="getRiskBadgeClass(timeline.integrity.riskLevel)"
                    >
                      {{ timeline.integrity.riskLabel }} • {{ timeline.integrity.score }}/100
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span>{{ timeline.participant.studentEmail }}</span>
                    <span>•</span>
                    <span>{{ timeline.participant.status }}</span>
                    <span v-if="timeline.participant.score !== null">
                      • Điểm: <strong class="text-primary">{{ timeline.participant.score }}/10</strong>
                    </span>
                    <span>• Thời gian: <strong class="text-gray-700">{{ timeline.participant.durationLabel }}</strong></span>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <Button
                    v-if="timeline.participant.studentId"
                    variant="secondary"
                    icon="chart-trend"
                    @click="router.push(`/teacher/students/${timeline.participant.studentId}/knowledge-map`)"
                  >
                    Bản đồ năng lực
                  </Button>
                </div>
              </div>

              <!-- Quick Counters & Anomaly Tags -->
              <div class="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                  <template v-if="timeline.integrity.anomalies.length > 0">
                    <span
                      v-for="a in timeline.integrity.anomalies"
                      :key="a.code"
                      class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border"
                      :class="
                        a.severity === 'danger'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : a.severity === 'warning'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                      "
                    >
                      <Icon name="warning" size="13" />
                      {{ a.label }}
                    </span>
                  </template>
                  <span
                    v-else
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                  >
                    <Icon name="check-circle" size="13" />
                    Không phát hiện bất thường
                  </span>
                </div>

                <div class="flex flex-wrap items-center gap-3 text-xs text-gray-500 tabular-nums">
                  <span>Đổi đáp án: <strong class="text-gray-800">{{ timeline.integrity.counts.answerChanges ?? 0 }}</strong></span>
                  <span>Lưu nháp: <strong class="text-gray-800">{{ timeline.integrity.counts.saves }}</strong></span>
                  <span>Mất mạng: <strong class="text-gray-800">{{ timeline.integrity.counts.disconnects }}</strong></span>
                  <span>Vi phạm: <strong :class="timeline.integrity.counts.violations > 0 ? 'text-red-600' : 'text-gray-800'">{{ timeline.integrity.counts.violations }}</strong></span>
                </div>
              </div>
            </div>

            <!-- Chronological Event Timeline -->
            <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                <div class="flex items-center gap-2">
                  <Icon name="history" size="18" class="text-primary" />
                  <h3 class="text-base font-bold text-gray-900">Diễn biến phiên thi</h3>
                  <span class="text-xs text-gray-400">({{ filteredEvents.length }})</span>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    v-for="cat in eventCategoryTabs"
                    :key="cat.key"
                    type="button"
                    @click="eventCategoryFilter = cat.key"
                    :class="
                      eventCategoryFilter === cat.key
                        ? 'bg-primary text-white font-semibold'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 font-medium'
                    "
                    class="px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer"
                  >
                    {{ cat.label }}<span v-if="cat.key === 'answer' && (timeline.integrity.counts.answers ?? 0) > 0" class="ml-1 opacity-80">({{ timeline.integrity.counts.answers }})</span>
                  </button>
                </div>
              </div>

              <div
                v-if="eventCategoryFilter === 'all' && hiddenAnswerSelectCount > 0"
                class="mt-3 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600 flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  {{
                    showAllAnswerClicks
                      ? `Đang hiện đủ ${hiddenAnswerSelectCount} lượt chọn đáp án trong dòng thời gian.`
                      : `Đang ẩn ${hiddenAnswerSelectCount} lượt chọn đáp án thường (giữ lại các lần đổi đáp án).`
                  }}
                </span>
                <button
                  type="button"
                  @click="showAllAnswerClicks = !showAllAnswerClicks"
                  class="font-semibold text-primary hover:underline cursor-pointer shrink-0"
                >
                  {{ showAllAnswerClicks ? 'Thu gọn' : 'Hiện tất cả' }}
                </button>
              </div>

              <div
                v-if="timeline.isSyntheticFallback"
                class="mt-3 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-500 flex items-center gap-2"
              >
                <Icon name="info-circle" size="14" class="text-gray-400 shrink-0" />
                <span>Phiên thi cũ — hiển thị các mốc chính từ hệ thống.</span>
              </div>

              <div v-if="filteredEvents.length === 0" class="py-10 text-center text-sm text-gray-400">
                Không có sự kiện thuộc bộ lọc này.
              </div>

              <div v-else class="mt-5 relative">
                <div
                  v-for="(ev, idx) in filteredEvents"
                  :key="ev.id"
                  class="relative flex gap-3 sm:gap-4 pb-5 last:pb-0"
                >
                  <!-- Vertical connector line -->
                  <div
                    v-if="idx < filteredEvents.length - 1"
                    class="absolute left-[91px] sm:left-[103px] top-5 bottom-0 w-px bg-gray-200"
                  ></div>

                  <!-- Timestamp + Relative Offset -->
                  <div class="w-20 sm:w-23 shrink-0 text-right pt-0.5">
                    <div class="text-xs font-semibold text-gray-800 tabular-nums">
                      {{ formatTime(ev.timestamp) }}
                    </div>
                    <div class="text-[11px] text-gray-400 font-mono tabular-nums">
                      {{ ev.offsetLabel }}
                    </div>
                  </div>

                  <!-- Node Dot -->
                  <div class="relative z-10 flex items-start pt-1 shrink-0">
                    <span
                      class="w-3 h-3 rounded-full ring-4"
                      :class="getEventDotClass(ev.severity)"
                    ></span>
                  </div>

                  <!-- Event Content -->
                  <div
                    class="flex-1 min-w-0 rounded-xl border px-3.5 py-2.5"
                    :class="getEventCardClass(ev.severity)"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-sm font-semibold text-gray-900">{{ ev.title }}</span>
                      <span
                        class="text-[11px] font-semibold px-2 py-0.5 rounded-md"
                        :class="getCategoryBadgeClass(ev.category, ev.eventType)"
                      >
                        {{ getCategoryLabel(ev.category, ev.eventType) }}
                      </span>
                    </div>
                    <p v-if="ev.detail" class="text-xs text-gray-600 mt-0.5">
                      {{ ev.detail }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import {
  getParticipantIntegrityApi,
  getSessionIntegrityApi,
  type ParticipantIntegrityTimelineDto,
  type SessionIntegrityOverviewDto,
} from '@/api/session.api'

const route = useRoute()
const router = useRouter()

const sessionId = computed(() => Number(route.params.id))
const routeParticipantId = computed(() =>
  route.params.participantId ? Number(route.params.participantId) : null,
)

const overview = ref<SessionIntegrityOverviewDto | null>(null)
const isLoadingOverview = ref(true)
const overviewError = ref('')

const selectedParticipantId = ref<number | null>(null)
const timeline = ref<ParticipantIntegrityTimelineDto | null>(null)
const isLoadingTimeline = ref(false)
const timelineError = ref('')

const searchKeyword = ref('')
const riskFilter = ref<'all' | 'flagged' | 'normal'>('all')
const eventCategoryFilter = ref<'all' | 'anomaly' | 'answer' | 'network' | 'lifecycle'>('all')
const showAllAnswerClicks = ref(false)

const riskFilterTabs = [
  { key: 'all' as const, label: 'Tất cả' },
  { key: 'flagged' as const, label: 'Bất thường' },
  { key: 'normal' as const, label: 'Bình thường' },
]

const eventCategoryTabs = [
  { key: 'all' as const, label: 'Tất cả' },
  { key: 'anomaly' as const, label: 'Bất thường' },
  { key: 'answer' as const, label: 'Trả lời' },
  { key: 'network' as const, label: 'Kết nối' },
  { key: 'lifecycle' as const, label: 'Phiên thi' },
]

const filteredParticipants = computed(() => {
  const list = overview.value?.participants || []
  const kw = searchKeyword.value.trim().toLowerCase()
  return list.filter((p) => {
    if (riskFilter.value === 'flagged' && p.riskLevel === 'normal') return false
    if (riskFilter.value === 'normal' && p.riskLevel !== 'normal') return false
    if (!kw) return true
    return (
      p.studentName.toLowerCase().includes(kw) ||
      p.studentEmail.toLowerCase().includes(kw)
    )
  })
})

const hiddenAnswerSelectCount = computed(
  () => (timeline.value?.events || []).filter((e) => e.eventType === 'answer_selected').length,
)

const filteredEvents = computed(() => {
  const events = timeline.value?.events || []
  if (eventCategoryFilter.value === 'all') {
    if (showAllAnswerClicks.value) return events
    return events.filter((e) => e.eventType !== 'answer_selected')
  }
  if (eventCategoryFilter.value === 'anomaly') {
    return events.filter((e) => e.category === 'anomaly' || e.severity === 'danger')
  }
  if (eventCategoryFilter.value === 'lifecycle') {
    return events.filter((e) => e.category === 'lifecycle' || e.category === 'save' || e.category === 'teacher')
  }
  return events.filter((e) => e.category === eventCategoryFilter.value)
})

const fetchTimeline = async (pid: number) => {
  isLoadingTimeline.value = true
  timelineError.value = ''
  try {
    timeline.value = await getParticipantIntegrityApi(sessionId.value, pid)
  } catch (err: any) {
    timelineError.value = err.message || 'Không thể tải dòng thời gian bài thi'
  } finally {
    isLoadingTimeline.value = false
  }
}

const fetchOverview = async () => {
  if (!Number.isInteger(sessionId.value) || sessionId.value <= 0) {
    overviewError.value = 'Mã ca thi không hợp lệ'
    isLoadingOverview.value = false
    return
  }

  isLoadingOverview.value = true
  overviewError.value = ''
  try {
    const data = await getSessionIntegrityApi(sessionId.value)
    overview.value = data

    const list = data.participants || []
    if (list.length === 0) {
      selectedParticipantId.value = null
      timeline.value = null
      return
    }

    const requested = routeParticipantId.value
    const target =
      (requested && list.find((p) => p.participantId === requested)) ||
      (selectedParticipantId.value && list.find((p) => p.participantId === selectedParticipantId.value)) ||
      list[0]

    if (target) {
      selectedParticipantId.value = target.participantId
      await fetchTimeline(target.participantId)
    }
  } catch (err: any) {
    overviewError.value = err.message || 'Không thể tải dữ liệu toàn vẹn ca thi'
  } finally {
    isLoadingOverview.value = false
  }
}

const selectParticipant = (pid: number) => {
  if (selectedParticipantId.value === pid && timeline.value) return
  selectedParticipantId.value = pid
  eventCategoryFilter.value = 'all'
  fetchTimeline(pid)
}

const refreshAll = () => {
  fetchOverview()
}

const formatTime = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--:--'
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const getRiskBadgeClass = (risk: 'normal' | 'warning' | 'high') => {
  if (risk === 'high') return 'bg-red-50 text-red-700 border-red-200'
  if (risk === 'warning') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-emerald-50 text-emerald-700 border-emerald-200'
}

const getEventDotClass = (severity: 'info' | 'success' | 'warning' | 'danger') => {
  if (severity === 'danger') return 'bg-red-500 ring-red-100'
  if (severity === 'warning') return 'bg-amber-500 ring-amber-100'
  if (severity === 'success') return 'bg-emerald-500 ring-emerald-100'
  return 'bg-primary ring-sky-100'
}

const getEventCardClass = (severity: 'info' | 'success' | 'warning' | 'danger') => {
  if (severity === 'danger') return 'border-red-200/80 bg-red-50/40'
  if (severity === 'warning') return 'border-amber-200/80 bg-amber-50/40'
  if (severity === 'success') return 'border-emerald-200/80 bg-emerald-50/30'
  return 'border-gray-200/80 bg-gray-50/50'
}

const getCategoryBadgeClass = (category: string, eventType?: string) => {
  if (category === 'anomaly') return 'bg-red-100 text-red-700'
  if (category === 'network') return 'bg-amber-100 text-amber-700'
  if (category === 'answer') {
    return eventType === 'answer_changed'
      ? 'bg-amber-100 text-amber-800'
      : 'bg-sky-100 text-sky-700'
  }
  if (category === 'save') return 'bg-sky-100 text-sky-700'
  if (category === 'teacher') return 'bg-purple-100 text-purple-700'
  return 'bg-gray-200/70 text-gray-700'
}

const getCategoryLabel = (category: string, eventType?: string) => {
  if (category === 'anomaly') return 'Bất thường'
  if (category === 'network') return 'Kết nối'
  if (category === 'answer') return eventType === 'answer_changed' ? 'Đổi đáp án' : 'Chọn đáp án'
  if (category === 'save') return 'Lưu bài'
  if (category === 'teacher') return 'Giám thị'
  return 'Phiên thi'
}

onMounted(fetchOverview)
watch(sessionId, fetchOverview)
</script>
