<template>
  <div class="w-full h-full flex flex-col gap-6 sm:gap-8 lg:gap-10 pb-8 sm:pb-10">
    <!-- Header -->
    <div
      class="w-full flex flex-col md:flex-row items-start md:items-center justify-between gap-6 lg:gap-10 bg-header px-5 py-6 sm:px-8 sm:py-7 lg:px-10 lg:py-8 rounded-2xl sm:rounded-3xl lg:rounded-4xl shadow"
    >
      <div class="flex flex-col flex-1 items-start gap-4 sm:gap-6 lg:gap-7 min-w-0">
        <h1 class="text-3xl sm:text-4xl font-bold text-primary">
          Chào {{ timeOfDay }}, {{ teacherName }}
        </h1>
        <p class="text-secondary font-medium text-base sm:text-lg">
          Hãy cùng kiến tạo những trải nghiệm học tập tuyệt vời cho học sinh của bạn ngày hôm nay.
        </p>
        <div
          class="w-full flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-6 lg:gap-10 text-primary text-base sm:text-lg font-semibold"
        >
          <div class="flex items-center gap-3 shrink-0">
            <Icon name="calendar" size="24"></Icon>
            <span>{{ formatDate }}</span>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <Icon name="calendar-event" size="24"></Icon>
            <span>Ca thi hôm nay: {{ dashboardData.stats.sessionsToday }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Action Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      <!-- Quản lý lớp học -->
      <router-link
        to="/teacher/class-manage"
        class="group hover:-translate-y-1 transition-all duration-200 flex flex-row sm:flex-col items-center gap-3.5 sm:gap-0 bg-white p-4 sm:p-5 lg:p-6 rounded-xl sm:rounded-2xl lg:rounded-3xl shadow-md sm:shadow-lg cursor-pointer select-none"
      >
        <div
          class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-primary/10 group-hover:scale-110 transition-all duration-300 shrink-0 flex items-center justify-center"
        >
          <Icon name="community" size="24" color="#0c6a9e"></Icon>
        </div>
        <div class="flex flex-col flex-1 min-w-0 text-left sm:text-center sm:items-center sm:mb-4 lg:mb-5">
          <span
            class="sm:mt-4 lg:mt-6 text-black font-semibold text-base sm:text-lg truncate sm:whitespace-normal"
          >
            Quản lý lớp học
          </span>
          <p
            class="text-medium text-sm text-black/60 sm:text-inherit text-left sm:text-center mt-0.5 sm:mt-2 lg:mt-3 truncate sm:whitespace-normal"
          >
            Theo dõi tiến độ, quản lý danh sách học sinh và mã tham gia lớp.
          </p>
        </div>
        <div
          class="hidden sm:block mt-4 sm:mt-auto w-full text-center text-sm bg-primary text-white font-medium py-2.5 px-6 rounded-xl transition-all duration-200 group-hover:bg-primary/90"
        >
          Xem chi tiết
        </div>
      </router-link>

      <!-- Quản lý đề thi -->
      <router-link
        to="/teacher/exam-manage"
        class="group hover:-translate-y-1 transition-all duration-200 flex flex-row sm:flex-col items-center gap-3.5 sm:gap-0 sm:bg-button bg-white p-4 sm:p-5 lg:p-6 rounded-xl sm:rounded-2xl lg:rounded-3xl shadow-md sm:shadow-lg cursor-pointer select-none"
      >
        <div
          class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl sm:bg-white/10 max-md:bg-green-100 group-hover:scale-110 transition-all duration-300 shrink-0 flex items-center justify-center"
        >
          <Icon
            name="document"
            :class="isMobile ? 'text-green-400' : 'text-white'"
            size="24"
          ></Icon>
        </div>
        <div class="flex flex-col flex-1 min-w-0 text-left sm:text-center sm:items-center sm:mb-4 lg:mb-5">
          <span
            class="sm:text-white text-black/80 font-semibold text-base sm:text-lg sm:mt-4 lg:mt-6 truncate sm:whitespace-normal"
          >
            Quản lý đề thi
          </span>
          <p
            class="text-medium text-sm text-left sm:text-center text-black/60 sm:text-white/80 mt-0.5 sm:mt-2 lg:mt-3 truncate sm:whitespace-normal"
          >
            Tạo đề thi thủ công, nhập từ file hoặc sinh tự động từ ngân hàng câu hỏi.
          </p>
        </div>
        <div
          class="hidden sm:block mt-4 sm:mt-auto w-full text-center text-sm bg-white text-primary font-medium py-2.5 px-6 rounded-xl transition-all duration-200 group-hover:bg-gray-200"
        >
          Tạo đề ngay
        </div>
      </router-link>

      <!-- Tổ chức ca thi -->
      <router-link
        to="/teacher/session-manage"
        class="group hover:-translate-y-1 transition-all duration-200 flex flex-row sm:flex-col items-center gap-3.5 sm:gap-0 bg-white p-4 sm:p-5 lg:p-6 rounded-xl sm:rounded-2xl lg:rounded-3xl shadow-md sm:shadow-lg cursor-pointer select-none sm:col-span-2 lg:col-span-1"
      >
        <div
          class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-orange/10 group-hover:scale-110 transition-all duration-300 shrink-0 flex items-center justify-center"
        >
          <Icon name="calendar-check" size="24" color="#FF835D"></Icon>
        </div>
        <div class="flex flex-col flex-1 min-w-0 text-left sm:text-center sm:items-center sm:mb-4 lg:mb-5">
          <span
            class="sm:mt-4 lg:mt-6 text-black font-semibold text-base sm:text-lg truncate sm:whitespace-normal"
          >
            Tổ chức ca thi
          </span>
          <p
            class="text-medium text-sm text-black/60 sm:text-inherit text-left sm:text-center mt-0.5 sm:mt-2 lg:mt-3 truncate sm:whitespace-normal"
          >
            Lên lịch, thiết lập mật khẩu và giám sát quá trình làm bài.
          </p>
        </div>
        <div
          class="hidden sm:block mt-4 sm:mt-auto w-full text-center text-sm bg-white text-orange font-medium py-2.5 px-6 rounded-xl transition-all duration-200 border border-[#FF835D] group-hover:bg-orange group-hover:text-white"
        >
          Lên lịch
        </div>
      </router-link>
    </div>

    <!-- Features & Real Stats -->
    <div class="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6 lg:gap-10">
      <div class="bg-white shadow-sm rounded-2xl sm:rounded-3xl p-4 sm:p-5 lg:p-6">
        <div class="text-xl text-black/80 font-bold">Lối tắt nhanh</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 mt-4 sm:mt-5">
          <router-link
            v-for="(feature, index) in listFeature"
            :key="index"
            :to="feature.route"
            class="p-4 sm:p-6 bg-primary/4 hover:bg-primary/8 transition-all duration-200 cursor-pointer rounded-2xl flex items-center gap-4 sm:gap-5"
          >
            <div
              class="w-12 h-12 flex items-center justify-center rounded-xl shrink-0"
              :class="feature.bgicon"
            >
              <Icon :name="feature.icon" :color="feature.color" size="24"></Icon>
            </div>
            <div class="flex flex-col min-w-0">
              <span class="font-bold text-black/80 text-base">{{ feature.title }}</span>
              <span class="text-sm text-gray-500 mt-0.5">{{ feature.description }}</span>
            </div>
          </router-link>
        </div>
      </div>

      <div class="bg-white shadow-sm rounded-2xl sm:rounded-3xl p-4 sm:p-5 lg:p-6">
        <div class="text-xl text-black/80 font-bold">Thống kê nhanh</div>
        <div class="grid grid-cols-2 gap-4 mt-4 sm:mt-5">
          <div
            v-for="(stat, index) in listStatistic"
            :key="index"
            class="p-4 rounded-2xl bg-gray-50 border border-gray-100 flex flex-col gap-1.5"
          >
            <span class="text-xs sm:text-sm text-gray-500 font-medium">{{ stat.title }}</span>
            <span class="text-2xl sm:text-3xl font-bold text-primary">{{ stat.value }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Recent Sessions Table -->
    <div class="bg-white shadow-sm rounded-2xl sm:rounded-3xl p-4 sm:p-6">
      <div class="flex items-center justify-between mb-4">
        <div class="text-xl text-black/80 font-bold">Các ca thi gần đây</div>
        <router-link
          to="/teacher/session-manage"
          class="text-sm font-semibold text-primary hover:underline"
        >
          Xem tất cả
        </router-link>
      </div>

      <div v-if="isLoading" class="py-8 text-center text-sm text-gray-400">
        Đang tải dữ liệu...
      </div>
      <div
        v-else-if="dashboardData.recentSessions.length === 0"
        class="py-8 text-center text-sm text-gray-400"
      >
        Chưa có ca thi nào được tổ chức.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[600px] text-left">
          <thead>
            <tr class="text-xs uppercase text-gray-500 border-b border-gray-200 [&>th]:py-3 [&>th]:px-3">
              <th>Tên ca thi</th>
              <th>Môn / Lớp</th>
              <th>Thời gian bắt đầu</th>
              <th class="text-center">Đã nộp</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in dashboardData.recentSessions"
              :key="item.id"
              @click="router.push(`/teacher/session-manage/${item.id}`)"
              class="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors [&>td]:py-3.5 [&>td]:px-3 text-sm"
            >
              <td class="font-semibold text-gray-900">{{ item.name }}</td>
              <td class="text-gray-600">{{ item.subject }}</td>
              <td class="text-gray-600">{{ item.time }}</td>
              <td class="text-center font-semibold text-primary">{{ item.quantity }}</td>
              <td>
                <span
                  class="px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap"
                  :class="{
                    'bg-green-100 text-green-700': item.status === 'Đang diễn ra',
                    'bg-amber-100 text-amber-700': item.status === 'Sắp diễn ra',
                    'bg-gray-100 text-gray-600': item.status === 'Đã kết thúc',
                  }"
                >
                  {{ item.status }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import { useAuthStore } from '@/stores/authStore'
import { getTeacherDashboardApi, type TeacherDashboardDto } from '@/api/teacher.api'

const router = useRouter()
const authStore = useAuthStore()

const isMobile = ref(window.innerWidth < 640)
const isLoading = ref(true)
const dashboardData = ref<TeacherDashboardDto>({
  stats: {
    totalClasses: 0,
    totalStudents: 0,
    totalExams: 0,
    totalQuestions: 0,
    totalSessions: 0,
    sessionsToday: 0,
  },
  recentSessions: [],
})

const handleResize = () => {
  isMobile.value = window.innerWidth < 640
}

onMounted(async () => {
  window.addEventListener('resize', handleResize)
  isLoading.value = true
  try {
    dashboardData.value = await getTeacherDashboardApi()
  } finally {
    isLoading.value = false
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})

const teacherName = computed(() => {
  const u = authStore.user
  const full = [u?.last_name, u?.first_name].filter(Boolean).join(' ').trim()
  return full || 'Giáo viên'
})

const now = new Date()
const timeOfDay = computed(() => {
  const hour = now.getHours()
  if (hour >= 5 && hour < 12) return 'buổi sáng'
  if (hour >= 12 && hour < 18) return 'buổi chiều'
  return 'buổi tối'
})

const formatDate = computed(() => {
  return now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
})

const listFeature = [
  {
    title: 'Ngân hàng câu hỏi',
    description: 'Quản lý môn học, chương và nhập câu hỏi hàng loạt',
    icon: 'database',
    color: '#0369a1',
    bgicon: 'bg-sky-100',
    route: '/teacher/question-bank',
  },
  {
    title: 'Tạo đề từ ngân hàng',
    description: 'Sinh đề tự động theo ma trận mức độ câu hỏi',
    icon: 'magic',
    color: '#16a34a',
    bgicon: 'bg-green-100',
    route: '/teacher/exam-manage/create-exam-question',
  },
  {
    title: 'Tạo đề từ file Word/TXT',
    description: 'Tải file đề có sẵn và nhận diện tự động câu hỏi',
    icon: 'file',
    color: '#ea580c',
    bgicon: 'bg-orange-100',
    route: '/teacher/exam-manage/create-exam-file',
  },
  {
    title: 'Báo cáo thống kê',
    description: 'Xem phổ điểm, tỉ lệ đạt và câu hỏi học sinh hay sai',
    icon: 'chart',
    color: '#7c3aed',
    bgicon: 'bg-purple-100',
    route: '/teacher/reports',
  },
]

const listStatistic = computed(() => [
  { title: 'Tổng lớp học', value: dashboardData.value.stats.totalClasses },
  { title: 'Tổng học sinh', value: dashboardData.value.stats.totalStudents },
  { title: 'Tổng đề thi', value: dashboardData.value.stats.totalExams },
  { title: 'Câu hỏi trong kho', value: dashboardData.value.stats.totalQuestions },
])
</script>
