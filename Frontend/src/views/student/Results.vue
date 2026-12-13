<template>
  <div class="w-full h-full flex flex-col gap-6 pb-10">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">Kết quả của tôi</h1>
      <p class="text-xs sm:text-sm text-gray-500 mt-1">
        So sánh điểm số cá nhân của bạn với điểm trung bình chung của lớp theo môn học.
      </p>
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải kết quả thi...
    </div>

    <template v-else>
      <!-- Charts Row -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-8 bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h2 class="text-base font-bold text-gray-900 mb-3">Điểm trung bình theo môn học</h2>
          <div v-if="data.chart.categories.length === 0" class="py-16 text-center text-sm text-gray-400">
            Chưa có dữ liệu điểm thi để thống kê.
          </div>
          <apexchart
            v-else
            type="line"
            height="320"
            :options="chartOptions1"
            :series="series1"
          />
        </div>

        <div class="lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col items-center justify-center gap-2">
          <h2 class="text-base font-bold text-gray-900 text-center">Tiến độ hoàn thành các ca thi</h2>
          <apexchart
            type="radialBar"
            height="240"
            width="240"
            :options="chartOptions2"
            :series="series2"
          />
          <div class="text-xs text-gray-500 font-medium">
            Đã hoàn thành <strong class="text-primary">{{ data.completion.completed }}/{{ data.completion.total }}</strong> ca thi
          </div>
        </div>
      </div>

      <!-- History List -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 sm:p-6 flex flex-col gap-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold text-gray-900">Lịch sử các ca thi đã làm</h2>
            <p class="text-xs text-gray-500">{{ filteredResults.length }} lượt nộp bài</p>
          </div>
          <DropdownFilter
            class="w-full sm:w-56"
            icon="book"
            v-model="selectedSubject"
            :list="listSubject"
          />
        </div>

        <div v-if="filteredResults.length === 0" class="py-10 text-center text-sm text-gray-400">
          Chưa có kết quả bài thi nào.
        </div>

        <div v-else class="flex flex-col gap-3">
          <div
            v-for="item in filteredResults"
            :key="item.id"
            class="p-4 rounded-2xl border border-gray-200 hover:border-primary/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div class="flex items-center gap-4 min-w-0">
              <div
                class="w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 font-extrabold"
                :class="
                  item.score >= 8
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : item.score >= 5
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-red-50 text-red-600 border border-red-200'
                "
              >
                <span class="text-lg leading-none">{{ item.score }}</span>
                <span class="text-[10px] font-medium opacity-75">/10</span>
              </div>
              <div class="min-w-0">
                <div class="font-bold text-base text-gray-900 truncate">{{ item.title }}</div>
                <div class="text-xs text-gray-500 mt-0.5 truncate">
                  {{ item.subject }} • {{ item.className }} • Lần {{ item.attemptNumber }} • {{ item.submittedAt }}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0">
              <span
                class="px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap"
                :class="
                  (item.violationCount ?? 0) > 0
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                "
              >
                {{
                  (item.violationCount ?? 0) > 0
                    ? `Vi phạm: ${item.violationCount} lần`
                    : '0 vi phạm'
                }}
              </span>
              <button
                type="button"
                @click="router.push(`/student/results/${item.id}`)"
                class="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer"
              >
                Xem chi tiết
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import { getStudentResultsApi, type StudentResultsDto } from '@/api/student.api'

const router = useRouter()
const isLoading = ref(true)
const selectedSubject = ref('all')

const data = ref<StudentResultsDto>({
  completion: { completed: 0, total: 0, percent: 0 },
  chart: { categories: [], studentScores: [], classAverages: [] },
  subjects: [],
  results: [],
})

const listSubject = computed(() => [
  { key: 'all', name: 'Tất cả môn học' },
  ...data.value.subjects.map((s) => ({ key: s, name: s })),
])

const filteredResults = computed(() => {
  if (selectedSubject.value === 'all') return data.value.results
  return data.value.results.filter((r) => r.subject === selectedSubject.value)
})

const series1 = computed(() => [
  { name: 'Điểm của bạn', type: 'column', data: data.value.chart.studentScores },
  { name: 'Điểm TB lớp', type: 'line', data: data.value.chart.classAverages },
])

const chartOptions1 = computed(() => ({
  chart: { type: 'line', toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
  colors: ['#0369a1', '#f97316'],
  stroke: { width: [0, 3], curve: 'smooth' },
  plotOptions: { bar: { borderRadius: 6, columnWidth: '40%' } },
  xaxis: { categories: data.value.chart.categories },
  yaxis: { min: 0, max: 10 },
  legend: { position: 'top' },
  grid: { borderColor: '#F1F5F9', strokeDashArray: 4 },
}))

const series2 = computed(() => [data.value.completion.percent])

const chartOptions2 = {
  chart: { type: 'radialBar', fontFamily: 'Inter, sans-serif' },
  colors: ['#0369a1'],
  plotOptions: {
    radialBar: {
      hollow: { size: '65%' },
      dataLabels: {
        name: { show: true, fontSize: '12px', color: '#64748B' },
        value: { fontSize: '24px', fontWeight: 700, color: '#0F172A' },
      },
    },
  },
  labels: ['Hoàn thành'],
}

onMounted(async () => {
  isLoading.value = true
  try {
    data.value = await getStudentResultsApi()
  } finally {
    isLoading.value = false
  }
})
</script>
