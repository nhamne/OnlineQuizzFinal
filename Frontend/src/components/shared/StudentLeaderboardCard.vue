<template>
  <div class="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden no-print">
    <!-- Header -->
    <div
      class="px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-amber-50/70 via-white to-sky-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div
          class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0"
        >
          <Icon name="star" size="21" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base sm:text-lg font-bold text-gray-900">Bảng xếp hạng học sinh</h2>
            <span
              v-if="data?.currentUserRank"
              class="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold"
            >
              Hạng của bạn: #{{ data.currentUserRank.rank }} / {{ data.totalRankedStudents }}
            </span>
          </div>
          <p class="text-xs text-gray-500 truncate mt-0.5">
            {{ data?.scopeLabel || 'Xếp hạng theo điểm số, số bài hoàn thành và thành tích tuần/tháng' }}
          </p>
        </div>
      </div>

      <!-- Tiêu chí sắp xếp: Theo điểm số / Theo số bài hoàn thành -->
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex p-1 rounded-xl bg-gray-100 border border-gray-200/80">
          <button
            type="button"
            @click="selectedSort = 'score'"
            :class="
              selectedSort === 'score'
                ? 'bg-white text-primary shadow-xs font-bold'
                : 'text-gray-600 hover:text-gray-900 font-medium'
            "
            class="px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap"
          >
            Theo điểm số
          </button>
          <button
            type="button"
            @click="selectedSort = 'completed'"
            :class="
              selectedSort === 'completed'
                ? 'bg-white text-primary shadow-xs font-bold'
                : 'text-gray-600 hover:text-gray-900 font-medium'
            "
            class="px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer whitespace-nowrap"
          >
            Theo số bài hoàn thành
          </button>
        </div>

        <button
          type="button"
          @click="fetchLeaderboard"
          class="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors cursor-pointer"
          title="Làm mới bảng xếp hạng"
        >
          <Icon name="reload" size="16" />
        </button>
      </div>
    </div>

    <!-- Bộ lọc thời gian + Thống kê nhanh theo Tuần & Tháng -->
    <div class="px-5 py-3.5 border-b border-gray-100 bg-slate-50/50 flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="tab in periodTabs"
            :key="tab.key"
            type="button"
            @click="selectedPeriod = tab.key"
            :class="
              selectedPeriod === tab.key
                ? 'bg-primary text-white font-bold shadow-xs'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 font-medium'
            "
            class="px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer"
          >
            {{ tab.label }}
          </button>
        </div>

        <div v-if="data" class="text-xs text-gray-500 font-medium">
          <strong class="text-gray-800">{{ data.totalRankedStudents }}</strong> học sinh •
          <strong class="text-gray-800">{{ data.totalSubmissions }}</strong> lượt hoàn thành
        </div>
      </div>

      <!-- Thống kê thành tích theo Tuần & Tháng -->
      <div v-if="data" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          @click="selectedPeriod = 'week'"
          :class="
            selectedPeriod === 'week'
              ? 'border-primary/50 bg-blue-50/50 ring-1 ring-primary/20'
              : 'border-gray-200 bg-white hover:border-gray-300'
          "
          class="text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3"
        >
          <div class="min-w-0">
            <div class="text-[11px] font-bold uppercase tracking-wider text-sky-700">
              Thành tích {{ data.periodSummary.week.label }}
            </div>
            <div class="text-xs text-gray-600 mt-1">
              <template v-if="role === 'student' && data.periodSummary.week.myStats">
                Bạn: <strong class="text-primary">#{{ data.periodSummary.week.myStats.rank }}</strong> •
                <strong>{{ data.periodSummary.week.myStats.avgScore }}đ</strong> TB •
                <strong>{{ data.periodSummary.week.myStats.completedExams }}</strong> bài
              </template>
              <template v-else-if="data.periodSummary.week.topStudent">
                Dẫn đầu: <strong class="text-gray-900">{{ data.periodSummary.week.topStudent.name }}</strong>
                ({{ data.periodSummary.week.topStudent.avgScore }}đ •
                {{ data.periodSummary.week.topStudent.completedExams }} bài)
              </template>
              <template v-else>Chưa có bài nộp trong tuần này</template>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-extrabold text-gray-900 tabular-nums">
              {{ data.periodSummary.week.totalSubmissions }}
            </div>
            <div class="text-[10px] text-gray-500">lượt thi</div>
          </div>
        </button>

        <button
          type="button"
          @click="selectedPeriod = 'month'"
          :class="
            selectedPeriod === 'month'
              ? 'border-primary/50 bg-blue-50/50 ring-1 ring-primary/20'
              : 'border-gray-200 bg-white hover:border-gray-300'
          "
          class="text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3"
        >
          <div class="min-w-0">
            <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Thành tích {{ data.periodSummary.month.label }}
            </div>
            <div class="text-xs text-gray-600 mt-1">
              <template v-if="role === 'student' && data.periodSummary.month.myStats">
                Bạn: <strong class="text-primary">#{{ data.periodSummary.month.myStats.rank }}</strong> •
                <strong>{{ data.periodSummary.month.myStats.avgScore }}đ</strong> TB •
                <strong>{{ data.periodSummary.month.myStats.completedExams }}</strong> bài
              </template>
              <template v-else-if="data.periodSummary.month.topStudent">
                Dẫn đầu: <strong class="text-gray-900">{{ data.periodSummary.month.topStudent.name }}</strong>
                ({{ data.periodSummary.month.topStudent.avgScore }}đ •
                {{ data.periodSummary.month.topStudent.completedExams }} bài)
              </template>
              <template v-else>Chưa có bài nộp trong tháng này</template>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-extrabold text-gray-900 tabular-nums">
              {{ data.periodSummary.month.totalSubmissions }}
            </div>
            <div class="text-[10px] text-gray-500">lượt thi</div>
          </div>
        </button>
      </div>
    </div>

    <!-- Nội dung Bảng xếp hạng -->
    <div v-if="isLoading" class="py-10 text-center text-sm text-gray-400">
      Đang tải bảng xếp hạng...
    </div>

    <div v-else-if="errorMsg" class="py-8 px-5 text-center text-xs sm:text-sm text-red-600">
      {{ errorMsg }}
    </div>

    <div
      v-else-if="!data || data.leaderboard.length === 0"
      class="py-10 px-5 text-center text-sm text-gray-400"
    >
      Chưa có học sinh nào hoàn thành bài thi trong khoảng thời gian này.
    </div>

    <div v-else class="p-4 sm:p-5 flex flex-col gap-4">
      <!-- Top 3 Podium -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          v-for="item in topThree"
          :key="item.studentId"
          class="rounded-2xl border p-3.5 flex items-center gap-3 transition-all"
          :class="podiumCardClass(item.rank, item.isCurrentUser)"
        >
          <div
            class="w-9 h-9 rounded-xl font-extrabold text-sm flex items-center justify-center shrink-0"
            :class="rankBadgeClass(item.rank)"
          >
            #{{ item.rank }}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="font-bold text-sm text-gray-900 truncate">{{ item.name }}</span>
              <span
                v-if="item.isCurrentUser"
                class="px-1.5 py-0.5 rounded bg-primary text-white text-[10px] font-bold shrink-0"
              >
                Bạn
              </span>
            </div>
            <div class="text-xs text-gray-600 mt-0.5">
              <template v-if="selectedSort === 'completed'">
                <strong class="text-primary">{{ item.completedExams }} bài</strong> • TB
                <strong>{{ item.avgScore }}</strong>/10
              </template>
              <template v-else>
                <strong class="text-primary">{{ item.displayScore }}/10</strong> •
                {{ item.completedExams }} bài
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- Bảng chi tiết -->
      <div class="overflow-x-auto border border-gray-200 rounded-xl">
        <table class="w-full min-w-[540px] text-left text-xs sm:text-sm">
          <thead class="bg-gray-50 text-[11px] uppercase text-gray-500 border-b border-gray-200">
            <tr class="[&>th]:px-3.5 [&>th]:py-2.5 whitespace-nowrap">
              <th class="w-16 text-center">Hạng</th>
              <th>Học sinh</th>
              <th class="text-center">
                {{ selectedPeriod === 'session' ? 'Điểm cao nhất' : 'Điểm trung bình' }}
              </th>
              <th class="text-center">Số bài hoàn thành</th>
              <th class="text-center">
                {{ selectedPeriod === 'session' ? 'Thời gian làm' : 'Tổng điểm tích lũy' }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr
              v-for="row in displayedRows"
              :key="row.studentId"
              :class="row.isCurrentUser ? 'bg-primary/5 font-semibold' : 'hover:bg-slate-50/70'"
            >
              <td class="px-3.5 py-2.5 text-center">
                <span
                  class="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-lg text-xs font-extrabold"
                  :class="rankBadgeClass(row.rank)"
                >
                  {{ row.rank }}
                </span>
              </td>
              <td class="px-3.5 py-2.5">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div
                    class="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden"
                  >
                    <img
                      v-if="row.avatarUrl"
                      :src="resolveMediaUrl(row.avatarUrl)"
                      :alt="row.name"
                      referrerpolicy="no-referrer"
                      class="w-full h-full object-cover"
                    />
                    <span v-else>{{ getInitials(row.name) }}</span>
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="font-semibold text-gray-900 truncate">{{ row.name }}</span>
                      <span
                        v-if="row.isCurrentUser"
                        class="px-1.5 py-0.5 rounded bg-primary text-white text-[10px] font-bold shrink-0"
                      >
                        Bạn
                      </span>
                    </div>
                    <div v-if="row.email" class="text-[11px] text-gray-400 truncate">
                      {{ row.email }}
                    </div>
                  </div>
                </div>
              </td>
              <td class="px-3.5 py-2.5 text-center tabular-nums">
                <span
                  class="font-extrabold"
                  :class="
                    row.displayScore >= 8
                      ? 'text-emerald-600'
                      : row.displayScore >= 5
                        ? 'text-amber-600'
                        : 'text-red-600'
                  "
                >
                  {{ row.displayScore }}
                </span>
                <span class="text-gray-400 text-[11px]">/10</span>
              </td>
              <td class="px-3.5 py-2.5 text-center tabular-nums">
                <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-primary font-bold text-xs">
                  {{ row.completedExams }} bài
                </span>
              </td>
              <td class="px-3.5 py-2.5 text-center text-gray-600 tabular-nums">
                <template v-if="selectedPeriod === 'session'">
                  {{ row.avgDurationMinutes !== null ? `${row.avgDurationMinutes} phút` : '--' }}
                </template>
                <template v-else>
                  <strong>{{ row.totalScore }}</strong> điểm
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        v-if="data.leaderboard.length > maxPreviewRows"
        class="flex justify-center"
      >
        <button
          type="button"
          @click="isExpanded = !isExpanded"
          class="text-xs font-semibold text-primary hover:underline cursor-pointer"
        >
          {{
            isExpanded
              ? 'Thu gọn danh sách'
              : `Xem thêm (${data.leaderboard.length - maxPreviewRows} học sinh khác)`
          }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Icon from '@/components/custom/Icon.vue'
import { resolveMediaUrl } from '@/api/user.api'
import {
  getLeaderboardApi,
  type LeaderboardPeriod,
  type LeaderboardResponseDto,
  type LeaderboardSortBy,
} from '@/api/leaderboard.api'

const props = withDefaults(
  defineProps<{
    role: 'student' | 'teacher'
    sessionId?: number | null
    defaultPeriod?: LeaderboardPeriod
    maxPreviewRows?: number
  }>(),
  {
    sessionId: null,
    defaultPeriod: 'session',
    maxPreviewRows: 10,
  },
)

const selectedPeriod = ref<LeaderboardPeriod>(
  props.defaultPeriod === 'session' && !props.sessionId ? 'week' : props.defaultPeriod,
)
const selectedSort = ref<LeaderboardSortBy>('score')
const isLoading = ref(true)
const errorMsg = ref('')
const data = ref<LeaderboardResponseDto | null>(null)
const isExpanded = ref(false)

const periodTabs = computed(() => {
  const tabs: { key: LeaderboardPeriod; label: string }[] = []
  if (props.sessionId) {
    tabs.push({ key: 'session', label: 'Ca thi này' })
  }
  tabs.push(
    { key: 'week', label: 'Tuần này' },
    { key: 'month', label: 'Tháng này' },
    { key: 'all', label: 'Tất cả' },
  )
  return tabs
})

const topThree = computed(() => (data.value?.leaderboard || []).slice(0, 3))

const displayedRows = computed(() => {
  const rows = data.value?.leaderboard || []
  if (isExpanded.value || rows.length <= props.maxPreviewRows) return rows
  const sliced = rows.slice(0, props.maxPreviewRows)
  const me = data.value?.currentUserRank
  if (me && !sliced.some((r) => r.studentId === me.studentId)) {
    return [...sliced, me]
  }
  return sliced
})

const fetchLeaderboard = async () => {
  isLoading.value = true
  errorMsg.value = ''
  try {
    data.value = await getLeaderboardApi(props.role, {
      period: selectedPeriod.value,
      sortBy: selectedSort.value,
      sessionId: props.sessionId || undefined,
    })
  } catch (err: any) {
    errorMsg.value = err.message || 'Không thể tải bảng xếp hạng học sinh'
  } finally {
    isLoading.value = false
  }
}

const getInitials = (name: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'HS'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase()
}

const rankBadgeClass = (rank: number) => {
  if (rank === 1) return 'bg-amber-400 text-white shadow-xs'
  if (rank === 2) return 'bg-slate-400 text-white shadow-xs'
  if (rank === 3) return 'bg-orange-400 text-white shadow-xs'
  return 'bg-gray-100 text-gray-700'
}

const podiumCardClass = (rank: number, isMe: boolean) => {
  if (isMe) return 'border-primary/40 bg-primary/5'
  if (rank === 1) return 'border-amber-200 bg-amber-50/60'
  if (rank === 2) return 'border-slate-200 bg-slate-50/70'
  if (rank === 3) return 'border-orange-200 bg-orange-50/50'
  return 'border-gray-200 bg-white'
}

watch([selectedPeriod, selectedSort, () => props.sessionId], () => {
  isExpanded.value = false
  fetchLeaderboard()
})

onMounted(fetchLeaderboard)
</script>
