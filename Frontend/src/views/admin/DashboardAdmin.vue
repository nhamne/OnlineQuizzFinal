<template>
  <div class="w-full h-full flex flex-col gap-5 sm:gap-7 pb-8 sm:pb-10">
    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400 shadow-sm">
      Đang tải dữ liệu thống kê hệ thống...
    </div>

    <template v-else>
      <!-- Cảnh báo bảo mật tài khoản Quản trị viên (Slide 7: 2FA & Đổi mật khẩu 90 ngày) -->
      <div
        v-if="show2FAWarning || showPasswordExpiredWarning"
        class="w-full flex flex-col gap-3"
      >
        <div
          v-if="show2FAWarning"
          class="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
              <Icon name="check-shield" size="22" />
            </div>
            <div>
              <div class="text-sm sm:text-base font-bold text-red-900">
                Tài khoản Quản trị viên chưa bật xác thực 2 lớp (2FA)
              </div>
              <p class="text-xs sm:text-sm text-red-700 mt-0.5">
                Theo chính sách bảo mật hệ thống, quản trị viên cần kích hoạt Google Authenticator (TOTP) để ngăn chặn truy cập trái phép.
              </p>
            </div>
          </div>
          <router-link
            to="/admin/profile?tab=security"
            class="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors shrink-0"
          >
            Thiết lập 2FA ngay
          </router-link>
        </div>

        <div
          v-if="showPasswordExpiredWarning"
          class="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Icon name="alert" size="22" />
            </div>
            <div>
              <div class="text-sm sm:text-base font-bold text-amber-900">
                Mật khẩu Quản trị viên đã quá 90 ngày chưa thay đổi
              </div>
              <p class="text-xs sm:text-sm text-amber-800 mt-0.5">
                Lần đổi mật khẩu gần nhất đã cách đây {{ daysSincePasswordChange }} ngày. Vui lòng cập nhật mật khẩu mạnh mới (không trùng 5 mật khẩu gần nhất).
              </p>
            </div>
          </div>
          <router-link
            to="/admin/profile?tab=security"
            class="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors shrink-0"
          >
            Đổi mật khẩu ngay
          </router-link>
        </div>
      </div>

      <!-- Stat Cards -->
      <div class="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <!-- Card 1: Tổng người dùng -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Tổng người dùng</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Icon name="community" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.totalUsers }}</div>
          <div class="text-xs text-gray-500">
            <span class="font-semibold text-blue-600">{{ stats.teacherCount }}</span> giáo viên •
            <span class="font-semibold text-emerald-600">{{ stats.studentCount }}</span> học sinh
          </div>
        </div>

        <!-- Card 2: Ca thi hôm nay -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Ca thi hôm nay</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Icon name="calendar-alt" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.sessionsToday }}</div>
          <div class="text-xs text-gray-500">
            <span class="font-semibold text-emerald-600">{{ stats.runningSessions }}</span> ca thi đang diễn ra
          </div>
        </div>

        <!-- Card 3: Vi phạm thi -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Lượt vi phạm thi</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
              <Icon name="alert" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.totalViolations }}</div>
          <div class="text-xs text-gray-500">
            <span class="font-semibold text-red-600">{{ stats.lockedUsers }}</span> tài khoản đang bị khóa
          </div>
        </div>

        <!-- Card 4: Đề thi & Bài nộp -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Đề thi & Bài nộp</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <Icon name="document" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.totalExams }}</div>
          <div class="text-xs text-gray-500">
            <span class="font-semibold text-sky-600">{{ stats.totalSubmissions }}</span> bài thi đã hoàn thành
          </div>
        </div>
      </div>

      <!-- Charts -->
      <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div
          class="lg:col-span-7 bg-white rounded-2xl shadow-sm p-4 sm:p-5 border border-gray-100 overflow-hidden"
        >
          <apexchart
            type="area"
            height="340"
            :options="chartOptions1"
            :series="series1"
          ></apexchart>
        </div>

        <div
          class="lg:col-span-5 bg-white rounded-2xl shadow-sm p-4 sm:p-5 border border-gray-100 flex flex-col justify-center items-center overflow-hidden"
        >
          <div v-if="series2.length === 0" class="py-16 text-sm text-gray-400 text-center">
            Chưa có câu hỏi nào trong ngân hàng để thống kê theo môn.
          </div>
          <apexchart
            v-else
            type="donut"
            height="320"
            class="w-full max-w-[400px]"
            :options="chartOptions2"
            :series="series2"
          ></apexchart>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from '@/components/custom/Icon.vue'
import { getAdminDashboardApi, type AdminDashboardDto } from '@/api/admin.api'
import { useAuthStore } from '@/stores/authStore'

const authStore = useAuthStore()
const show2FAWarning = computed(
  () => authStore.user?.role === 'admin' && authStore.user?.two_factor_enabled === false,
)
const showPasswordExpiredWarning = computed(
  () => authStore.user?.role === 'admin' && Boolean(authStore.user?.passwordExpiredWarning),
)
const daysSincePasswordChange = computed(
  () => authStore.user?.daysSincePasswordChange ?? 90,
)

const isLoading = ref(true)
const dashboardData = ref<AdminDashboardDto>({
  stats: {
    totalUsers: 0,
    teacherCount: 0,
    studentCount: 0,
    lockedUsers: 0,
    growthPercent: 0,
    sessionsToday: 0,
    runningSessions: 0,
    totalViolations: 0,
    totalExams: 0,
    totalSubmissions: 0,
  },
  growthChart: {
    categories: [],
    teachers: [],
    students: [],
  },
  questionsBySubject: {
    labels: [],
    series: [],
  },
})

const stats = computed(() => dashboardData.value.stats)

const series1 = computed(() => [
  {
    name: 'Giáo viên mới',
    data: dashboardData.value.growthChart.teachers,
  },
  {
    name: 'Học sinh mới',
    data: dashboardData.value.growthChart.students,
  },
])

const chartOptions1 = computed(() => ({
  chart: {
    type: 'area',
    height: 340,
    fontFamily: 'Inter, sans-serif',
    toolbar: { show: false },
    zoom: { enabled: false },
  },
  title: {
    text: 'Tăng trưởng người dùng (6 tháng gần nhất)',
    align: 'left',
    style: { fontSize: '16px', fontWeight: '700', color: '#1E293B' },
  },
  colors: ['#2563EB', '#10B981'],
  stroke: { curve: 'smooth', width: 2.5 },
  fill: {
    type: 'gradient',
    gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.05 },
  },
  dataLabels: { enabled: false },
  xaxis: {
    categories: dashboardData.value.growthChart.categories,
    labels: { style: { colors: '#64748B', fontSize: '12px' } },
  },
  yaxis: {
    min: 0,
    forceNiceScale: true,
    labels: {
      formatter: (val: number) => Math.round(val).toString(),
      style: { colors: '#64748B' },
    },
  },
  legend: { position: 'top', horizontalAlign: 'right' },
  grid: { borderColor: '#F1F5F9', strokeDashArray: 4 },
}))

const series2 = computed(() => dashboardData.value.questionsBySubject.series)

const chartOptions2 = computed(() => ({
  chart: { type: 'donut', fontFamily: 'Inter, sans-serif' },
  title: {
    text: 'Câu hỏi theo môn học',
    align: 'center',
    style: { fontSize: '16px', fontWeight: '700', color: '#1E293B' },
  },
  labels: dashboardData.value.questionsBySubject.labels,
  colors: ['#2563EB', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4'],
  legend: { position: 'bottom' },
  plotOptions: {
    pie: {
      donut: {
        size: '65%',
        labels: {
          show: true,
          total: {
            show: true,
            label: 'Tổng câu hỏi',
            fontSize: '13px',
            color: '#64748B',
          },
        },
      },
    },
  },
}))

onMounted(async () => {
  isLoading.value = true
  try {
    dashboardData.value = await getAdminDashboardApi()
  } finally {
    isLoading.value = false
  }
})
</script>
