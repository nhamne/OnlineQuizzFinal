<template>
  <div class="w-full h-full flex flex-col gap-5 sm:gap-6 pb-12">
    <!-- Loading / Error -->
    <div v-if="isLoading" class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400">
      Đang tải bản đồ năng lực...
    </div>

    <div
      v-else-if="errorMsg"
      class="bg-white rounded-2xl border border-red-200 p-10 text-center flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ errorMsg }}</p>
      <Button variant="secondary" @click="$emit('refresh')">Thử lại</Button>
    </div>

    <template v-else-if="data">
      <!-- Clean Diagnostic Summary Card (consistent with ResultDetail & Reports) -->
      <div
        class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div class="space-y-2 min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-lg sm:text-xl font-bold text-gray-900 truncate">
              {{ data.student.name }}
            </h2>
            <span
              class="px-2.5 py-0.5 rounded-full text-xs font-semibold border"
              :class="rankBadgeClass"
            >
              {{ data.overview.rank.label }}
            </span>
            <span v-if="isTeacherView && data.student.email" class="text-xs text-gray-400 truncate">
              {{ data.student.email }}
            </span>
          </div>

          <div class="flex items-start gap-2 text-xs sm:text-sm text-gray-600 bg-primary/5 border border-primary/15 rounded-xl px-3.5 py-2.5">
            <Icon name="magic" size="16" class="text-primary shrink-0 mt-0.5" />
            <p class="leading-relaxed">{{ data.aiInsights.summary }}</p>
          </div>
        </div>

        <div class="px-5 py-3.5 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center gap-5 shrink-0">
          <div class="text-center">
            <div class="text-[11px] font-semibold uppercase text-gray-500">Điểm TB</div>
            <div class="text-2xl font-extrabold text-primary tabular-nums">
              {{ data.overview.avgScore }}<span class="text-xs font-semibold text-gray-400">/10</span>
            </div>
          </div>
          <div class="w-px h-9 bg-primary/20"></div>
          <div class="text-center">
            <div class="text-[11px] font-semibold uppercase text-gray-500">Chính xác</div>
            <div class="text-2xl font-extrabold text-gray-900 tabular-nums">
              {{ data.overview.overallAccuracy }}%
            </div>
          </div>
        </div>
      </div>

      <!-- KPI Summary Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Lượt thi đã nộp</span>
            <Icon name="calendar-check" size="18" class="text-primary" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-primary tabular-nums">
            {{ data.overview.totalExams }}
          </span>
          <span class="text-xs text-gray-400">{{ data.overview.totalQuestions }} câu hỏi</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Câu đúng</span>
            <Icon name="chart-trend" size="18" class="text-sky-600" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-sky-600 tabular-nums">
            {{ data.overview.totalCorrect }}<span class="text-sm font-semibold text-gray-400">/{{ data.overview.totalQuestions }}</span>
          </span>
          <span class="text-xs text-gray-400">Tỉ lệ {{ data.overview.overallAccuracy }}%</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Chương thành thạo</span>
            <Icon name="check-circle" size="18" class="text-emerald-500" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-emerald-600 tabular-nums">
            {{ data.overview.strongChapterCount }}
          </span>
          <span class="text-xs text-gray-400">Đạt &ge; 80%</span>
        </div>

        <div class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase text-gray-500">Cần ôn tập</span>
            <Icon name="warning" size="18" class="text-red-500" />
          </div>
          <span class="text-2xl sm:text-3xl font-extrabold text-red-600 tabular-nums">
            {{ data.overview.weakChapterCount }}
          </span>
          <span class="text-xs text-gray-400">Dưới 50%</span>
        </div>
      </div>

      <!-- Empty State -->
      <div
        v-if="data.overview.totalExams === 0"
        class="bg-white rounded-2xl border border-gray-200 p-10 text-center flex flex-col items-center gap-2 text-gray-500"
      >
        <Icon name="chart" size="34" class="text-gray-300" />
        <p class="text-sm font-semibold text-gray-700">Chưa có dữ liệu bài thi</p>
        <p class="text-xs text-gray-400">
          {{ isTeacherView ? 'Học sinh chưa nộp bài trong ca thi của bạn.' : 'Hoàn thành ít nhất 1 ca thi để xem phân tích.' }}
        </p>
      </div>

      <template v-else>
        <!-- Row 1: Bloom Radar Chart + Chapter Mastery Bar Chart -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <!-- Bloom Taxonomy Radar -->
          <div class="lg:col-span-5 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h3 class="text-base font-bold text-gray-900">Mức độ Bloom</h3>
              <span class="text-xs text-gray-400">4 bậc tư duy</span>
            </div>

            <apexchart
              type="radar"
              height="255"
              :options="bloomRadarOptions"
              :series="bloomRadarSeries"
            />

            <div class="grid grid-cols-2 gap-2.5 pt-2 border-t border-gray-100">
              <div
                v-for="b in data.bloomLevels"
                :key="b.key"
                class="p-2.5 rounded-xl bg-gray-50 border border-gray-100 flex flex-col gap-1"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="font-semibold text-gray-800">{{ b.bloom }}</span>
                  <span
                    class="font-bold tabular-nums"
                    :class="{
                      'text-emerald-600': b.status === 'strong',
                      'text-amber-600': b.status === 'moderate',
                      'text-red-600': b.status === 'weak',
                      'text-gray-400': b.status === 'nodata',
                    }"
                  >
                    {{ b.total > 0 ? `${b.accuracy}%` : '-' }}
                  </span>
                </div>
                <div class="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    class="h-full rounded-full"
                    :class="{
                      'bg-emerald-500': b.status === 'strong',
                      'bg-amber-500': b.status === 'moderate',
                      'bg-red-500': b.status === 'weak',
                      'bg-gray-300': b.status === 'nodata',
                    }"
                    :style="{ width: `${b.accuracy}%` }"
                  ></div>
                </div>
                <span class="text-[11px] text-gray-500 tabular-nums">
                  {{ b.total > 0 ? `${b.correct}/${b.total} câu` : 'Chưa có dữ liệu' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Chapter / Topic Mastery Horizontal Bar Chart -->
          <div class="lg:col-span-7 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-base font-bold text-gray-900">Năng lực theo chương</h3>
              <div class="flex items-center gap-2.5 text-[11px] font-semibold">
                <span class="inline-flex items-center gap-1 text-red-600">
                  <span class="w-2 h-2 rounded-full bg-red-500"></span>&lt;50%
                </span>
                <span class="inline-flex items-center gap-1 text-amber-600">
                  <span class="w-2 h-2 rounded-full bg-amber-500"></span>50–79%
                </span>
                <span class="inline-flex items-center gap-1 text-emerald-600">
                  <span class="w-2 h-2 rounded-full bg-emerald-500"></span>&ge;80%
                </span>
              </div>
            </div>

            <div v-if="data.chapters.length === 0" class="py-16 text-center text-sm text-gray-400">
              Chưa có dữ liệu theo chương.
            </div>
            <apexchart
              v-else
              type="bar"
              :height="Math.max(255, data.chapters.length * 42)"
              :options="chapterBarOptions"
              :series="chapterBarSeries"
            />
          </div>
        </div>

        <!-- Row 2: Strengths vs Knowledge Gaps -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <!-- Điểm mạnh -->
          <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <Icon name="check-circle" size="18" class="text-emerald-600" />
                <h3 class="text-base font-bold text-gray-900">Điểm mạnh</h3>
              </div>
              <span class="text-xs text-gray-400">&ge; 80%</span>
            </div>

            <div
              v-if="data.aiInsights.strongChapters.length === 0"
              class="py-8 text-center text-xs text-gray-400 bg-gray-50 rounded-xl"
            >
              Chưa có chương đạt mốc &ge; 80%.
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="ch in data.aiInsights.strongChapters"
                :key="`${ch.subjectName}-${ch.chapterName}`"
                class="px-3.5 py-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70 flex items-center justify-between gap-3"
              >
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-gray-900 truncate">{{ ch.chapterName }}</div>
                  <div class="text-xs text-gray-500">{{ ch.subjectName }} • {{ ch.correct }}/{{ ch.total }} câu</div>
                </div>
                <span class="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-bold tabular-nums shrink-0">
                  {{ ch.accuracy }}%
                </span>
              </div>
            </div>
          </div>

          <!-- Kiến thức cần bổ sung -->
          <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <Icon name="warning" size="18" class="text-red-500" />
                <h3 class="text-base font-bold text-gray-900">Kiến thức cần bổ sung</h3>
              </div>
              <span class="text-xs text-gray-400">&lt; 65%</span>
            </div>

            <div
              v-if="data.aiInsights.weakChapters.length === 0"
              class="py-8 text-center text-xs text-emerald-700 bg-emerald-50/50 rounded-xl font-medium"
            >
              Không có lỗ hổng kiến thức dưới 65%.
            </div>
            <div v-else class="space-y-2">
              <div
                v-for="ch in data.aiInsights.weakChapters"
                :key="`${ch.subjectName}-${ch.chapterName}`"
                :class="
                  ch.status === 'weak'
                    ? 'bg-red-50/50 border-red-200/70'
                    : 'bg-amber-50/50 border-amber-200/70'
                "
                class="px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3"
              >
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-gray-900 truncate">{{ ch.chapterName }}</div>
                  <div class="text-xs text-gray-500">{{ ch.subjectName }} • {{ ch.correct }}/{{ ch.total }} câu</div>
                </div>
                <span
                  :class="ch.status === 'weak' ? 'bg-red-600' : 'bg-amber-500'"
                  class="px-2 py-0.5 rounded-md text-white text-xs font-bold tabular-nums shrink-0"
                >
                  {{ ch.accuracy }}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 3: Study Recommendations -->
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Icon name="bulb" size="18" class="text-primary" />
              <h3 class="text-base font-bold text-gray-900">Đề xuất ôn tập</h3>
            </div>
            <span class="text-xs text-gray-400">{{ data.aiInsights.recommendations.length }} mục</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="(rec, idx) in data.aiInsights.recommendations"
              :key="idx"
              class="p-3.5 rounded-xl border border-gray-200 bg-gray-50/60 flex flex-col gap-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span
                  :class="{
                    'bg-red-50 text-red-700 border-red-200': rec.priority === 'high',
                    'bg-amber-50 text-amber-700 border-amber-200': rec.priority === 'medium',
                    'bg-emerald-50 text-emerald-700 border-emerald-200': rec.priority === 'low',
                  }"
                  class="px-2 py-0.5 rounded-md border text-[11px] font-semibold"
                >
                  {{ rec.priorityLabel }}
                </span>
                <span class="text-xs text-gray-500 truncate">{{ rec.subjectName }}</span>
              </div>
              <div class="text-sm font-bold text-gray-900">{{ rec.title }}</div>
              <p class="text-xs text-gray-600 leading-relaxed flex-1">{{ rec.detail }}</p>
              <div class="pt-2 border-t border-gray-200/70 flex items-center justify-between text-xs tabular-nums">
                <span class="text-gray-500">Hiện tại: <strong class="text-gray-800">{{ rec.currentAccuracy }}%</strong></span>
                <span class="text-primary font-semibold">Mục tiêu: {{ rec.targetAccuracy }}%</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Row 4: Recent Wrong Questions -->
        <div
          v-if="data.recentMistakes.length > 0"
          class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-base font-bold text-gray-900">Câu làm sai gần đây</h3>
            <span class="text-xs text-gray-400">{{ data.recentMistakes.length }} câu</span>
          </div>

          <div class="space-y-3">
            <div
              v-for="(m, idx) in data.recentMistakes"
              :key="`${m.participantId}-${m.questionId}-${idx}`"
              class="p-4 rounded-xl border border-gray-200 bg-gray-50/50 flex flex-col gap-2"
            >
              <div class="flex flex-wrap items-center gap-2 text-[11px]">
                <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                  {{ m.subjectName }}
                </span>
                <span class="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-semibold">
                  {{ m.chapterName }}
                </span>
                <span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">
                  Bloom: {{ m.bloomLabel }}
                </span>
                <span class="text-gray-400 ml-auto">{{ m.sessionName }} • {{ m.submittedAt }}</span>
              </div>
              <p class="text-sm font-semibold text-gray-900 whitespace-pre-line">{{ m.content }}</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                <div class="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800">
                  <strong>Đã chọn:</strong> {{ m.selectedAnswer }}
                </div>
                <div
                  v-if="m.correctAnswer"
                  class="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800"
                >
                  <strong>Đáp án đúng:</strong> {{ m.correctAnswer }}
                </div>
                <div v-else class="p-2.5 rounded-lg bg-gray-100 border border-gray-200 text-gray-500 italic">
                  Đáp án đúng đang được giáo viên ẩn cho ca thi này.
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import type { KnowledgeMapDto } from '@/api/knowledgeMap.api'

const props = withDefaults(
  defineProps<{
    data: KnowledgeMapDto | null
    isLoading?: boolean
    errorMsg?: string
    isTeacherView?: boolean
  }>(),
  {
    isLoading: false,
    errorMsg: '',
    isTeacherView: false,
  },
)

defineEmits<{
  refresh: []
}>()

const rankBadgeClass = computed(() => {
  const color = props.data?.overview.rank.color
  if (color === 'emerald') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (color === 'blue') return 'bg-sky-50 text-sky-700 border-sky-200'
  if (color === 'amber') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-red-50 text-red-700 border-red-200'
})

const bloomRadarSeries = computed(() => [
  {
    name: 'Độ chính xác (%)',
    data: (props.data?.bloomLevels || []).map((b) => b.accuracy),
  },
])

const bloomRadarOptions = computed(() => ({
  chart: {
    type: 'radar',
    toolbar: { show: false },
    fontFamily: 'Inter, sans-serif',
  },
  xaxis: {
    categories: (props.data?.bloomLevels || []).map((b) => b.bloom),
    labels: {
      style: {
        colors: ['#334155', '#334155', '#334155', '#334155'],
        fontSize: '12px',
        fontWeight: 600,
      },
    },
  },
  yaxis: {
    min: 0,
    max: 100,
    tickAmount: 4,
    labels: {
      formatter: (val: number) => `${Math.round(val)}%`,
    },
  },
  colors: ['#0369a1'],
  stroke: { width: 2.5 },
  fill: { opacity: 0.25 },
  markers: { size: 4 },
  tooltip: {
    y: {
      formatter: (val: number) => `${val}% chính xác`,
    },
  },
}))

const chapterBarSeries = computed(() => [
  {
    name: 'Độ thành thạo (%)',
    data: (props.data?.chapters || []).map((c) => c.accuracy),
  },
])

const chapterBarOptions = computed(() => {
  const chaps = props.data?.chapters || []
  const barColors = chaps.map((c) =>
    c.status === 'strong' ? '#10b981' : c.status === 'moderate' ? '#f59e0b' : '#ef4444',
  )
  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      fontFamily: 'Inter, sans-serif',
    },
    plotOptions: {
      bar: {
        horizontal: true,
        borderRadius: 6,
        barHeight: '58%',
        distributed: true,
      },
    },
    colors: barColors,
    legend: { show: false },
    dataLabels: {
      enabled: true,
      formatter: (val: number) => `${val}%`,
      style: { fontSize: '12px', fontWeight: 700, colors: ['#1e293b'] },
    },
    xaxis: {
      min: 0,
      max: 100,
      categories: chaps.map((c) =>
        c.chapterName.length > 34 ? `${c.chapterName.slice(0, 34)}...` : c.chapterName,
      ),
      labels: { formatter: (val: number) => `${val}%` },
    },
    yaxis: {
      labels: {
        maxWidth: 220,
        style: { fontSize: '12px', fontWeight: 600, colors: ['#334155'] },
      },
    },
    tooltip: {
      y: {
        formatter: (val: number, opts: any) => {
          const ch = chaps[opts.dataPointIndex]
          return ch ? `${val}% (${ch.correct}/${ch.total} câu đúng) • ${ch.subjectName}` : `${val}%`
        },
      },
    },
    grid: { borderColor: '#f1f5f9', strokeDashArray: 4 },
  }
})
</script>
