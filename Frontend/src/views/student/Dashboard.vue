<template>
  <div class="w-full h-full flex flex-col gap-6 pb-10">
    <!-- Welcome Banner -->
    <div
      class="w-full rounded-2xl sm:rounded-3xl bg-gradient-to-r from-primary via-secondary to-sky-500 p-6 sm:p-8 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
    >
      <div class="flex flex-col gap-2">
        <h1 class="text-2xl sm:text-3xl font-bold">Chào {{ timeOfDay }}, {{ studentName }}</h1>
        <p class="text-sm sm:text-base text-white/85">
          Theo dõi lớp học, lịch thi sắp tới và tiến độ học tập của bạn ngay tại đây.
        </p>
      </div>
      <router-link
        to="/student/join-class"
        class="px-5 py-2.5 rounded-xl bg-white text-primary font-semibold text-sm hover:bg-gray-100 transition-colors shrink-0"
      >
        + Tham gia lớp học
      </router-link>
    </div>

    <!-- 3 Quick Action Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
      <router-link
        to="/student/join-class"
        class="group hover:-translate-y-1 transition-all duration-200 bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 cursor-pointer"
      >
        <div class="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Icon name="community" size="24" />
        </div>
        <div class="min-w-0">
          <div class="font-bold text-gray-900">Tham gia lớp học</div>
          <div class="text-xs text-gray-500 mt-0.5">{{ dashboardData.classes.length }} lớp đang tham gia</div>
        </div>
      </router-link>

      <router-link
        to="/student/my-sessions"
        class="group hover:-translate-y-1 transition-all duration-200 bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 cursor-pointer"
      >
        <div class="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
          <Icon name="calendar-check" size="24" />
        </div>
        <div class="min-w-0">
          <div class="font-bold text-gray-900">Ca thi của tôi</div>
          <div class="text-xs text-gray-500 mt-0.5">{{ ongoingCount }} ca thi đang diễn ra</div>
        </div>
      </router-link>

      <router-link
        to="/student/results"
        class="group hover:-translate-y-1 transition-all duration-200 bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 cursor-pointer"
      >
        <div class="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
          <Icon name="chart" size="24" />
        </div>
        <div class="min-w-0">
          <div class="font-bold text-gray-900">Xem kết quả thi</div>
          <div class="text-xs text-gray-500 mt-0.5">Xem điểm số và bài làm chi tiết</div>
        </div>
      </router-link>
    </div>

    <!-- Main Content: Chart + Recent Sessions -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Learning Progress Chart -->
      <div class="lg:col-span-8 bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 class="text-lg font-bold text-gray-900">Tiến độ học tập</h2>
            <p class="text-xs sm:text-sm text-gray-500">Điểm số qua các ca thi gần nhất</p>
          </div>
          <DropdownFilter
            class="w-full sm:w-56"
            icon="community"
            v-model="selectedClass"
            :list="listClass"
          />
        </div>

        <div v-if="isLoading" class="py-16 text-center text-sm text-gray-400">
          Đang tải biểu đồ tiến độ...
        </div>
        <div
          v-else-if="dashboardData.chart.scores.length === 0"
          class="py-16 text-center text-sm text-gray-400"
        >
          Chưa có bài thi đã hoàn thành để hiển thị biểu đồ điểm số.
        </div>
        <apexchart
          v-else
          type="area"
          height="300"
          :options="chartOptions"
          :series="series"
        />
      </div>

      <!-- Recent Sessions -->
      <div class="lg:col-span-4 bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col gap-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-bold text-gray-900">Ca thi gần đây</h2>
          <router-link to="/student/my-sessions" class="text-xs font-semibold text-primary hover:underline">
            Xem tất cả
          </router-link>
        </div>

        <div v-if="isLoading" class="py-8 text-center text-sm text-gray-400">
          Đang tải...
        </div>
        <div
          v-else-if="dashboardData.recentSessions.length === 0"
          class="py-8 text-center text-sm text-gray-400"
        >
          Chưa có ca thi nào được giao.
        </div>
        <div v-else class="flex flex-col gap-3">
          <div
            v-for="session in dashboardData.recentSessions"
            :key="session.id"
            class="p-3.5 rounded-xl border border-gray-200 hover:border-primary/40 transition-all flex flex-col gap-2"
          >
            <div class="flex items-start justify-between gap-2">
              <span class="font-bold text-sm text-gray-900 line-clamp-1">{{ session.nameSession }}</span>
              <span
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
                :class="{
                  'bg-green-100 text-green-700': session.status === 'ongoing',
                  'bg-amber-100 text-amber-700': session.status === 'upcoming',
                  'bg-gray-100 text-gray-600': session.status === 'finished',
                }"
              >
                {{ session.statusLabel }}
              </span>
            </div>
            <div class="text-xs text-gray-500 flex flex-col gap-0.5">
              <span>Lớp: {{ session.nameClass }}</span>
              <span>Bắt đầu: {{ session.startAt }}</span>
            </div>
            <Button
              variant="secondary"
              customClass="w-full h-8 text-xs mt-1"
              @click="router.push(`/student/my-sessions/${session.id}`)"
            >
              Chi tiết ca thi
            </Button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import { useAuthStore } from '@/stores/authStore'
import { getStudentDashboardApi, type StudentDashboardDto } from '@/api/student.api'

const router = useRouter()
const authStore = useAuthStore()

const isLoading = ref(true)
const selectedClass = ref('all')
const dashboardData = ref<StudentDashboardDto>({
  classes: [],
  chart: { categories: [], scores: [] },
  recentSessions: [],
})

const studentName = computed(() => {
  const u = authStore.user
  const full = [u?.last_name, u?.first_name].filter(Boolean).join(' ').trim()
  return full || 'Học viên'
})

const timeOfDay = computed(() => {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return 'buổi sáng'
  if (hour >= 12 && hour < 18) return 'buổi chiều'
  return 'buổi tối'
})

const listClass = computed(() => [
  { key: 'all', name: 'Tất cả lớp học' },
  ...dashboardData.value.classes,
])

const ongoingCount = computed(
  () => dashboardData.value.recentSessions.filter((s) => s.status === 'ongoing').length,
)

const series = computed(() => [
  {
    name: 'Điểm của bạn',
    data: dashboardData.value.chart.scores,
  },
])

const chartOptions = computed(() => ({
  chart: { type: 'area', height: 300, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
  colors: ['#0369a1'],
  stroke: { curve: 'smooth', width: 3 },
  fill: {
    type: 'gradient',
    gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05 },
  },
  xaxis: { categories: dashboardData.value.chart.categories },
  yaxis: { min: 0, max: 10 },
  dataLabels: { enabled: true },
  grid: { borderColor: '#F1F5F9', strokeDashArray: 4 },
}))

const fetchDashboard = async () => {
  isLoading.value = true
  try {
    dashboardData.value = await getStudentDashboardApi(selectedClass.value)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchDashboard()
})

watch(selectedClass, () => {
  fetchDashboard()
})
</script>
