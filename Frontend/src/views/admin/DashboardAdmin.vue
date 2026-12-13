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
        <router-link
          to="/admin/users"
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100 hover:border-blue-200 transition-colors"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Tổng người dùng</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Icon name="community" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.totalUsers }}</div>
          <div class="text-xs text-gray-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span><strong class="text-blue-600">{{ stats.teacherCount }}</strong> giáo viên</span>
            <span>•</span>
            <span><strong class="text-emerald-600">{{ stats.studentCount }}</strong> học sinh</span>
            <template v-if="stats.lockedUsers > 0">
              <span>•</span>
              <span><strong class="text-red-600">{{ stats.lockedUsers }}</strong> bị khóa</span>
            </template>
          </div>
        </router-link>

        <!-- Card 2: CSDL PostgreSQL còn lại -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">CSDL PostgreSQL còn lại</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Icon name="database" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">
            {{ formatBytes(storage.database.remainingBytes) }}
          </div>
          <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="getUsageBarClass(storage.database.usedPercent)"
              :style="{ width: `${Math.max(storage.database.usedPercent, storage.database.usedBytes > 0 ? 2 : 0)}%` }"
            ></div>
          </div>
          <div class="text-xs text-gray-500">
            Đã dùng <strong class="text-gray-700">{{ formatBytes(storage.database.usedBytes) }}</strong> /
            {{ formatBytes(storage.database.quotaBytes) }} ({{ storage.database.usedPercent }}%)
          </div>
        </div>

        <!-- Card 3: Cloud Storage còn lại -->
        <div
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Cloud Storage còn lại</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <Icon name="hard-drive" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">
            {{ storage.cloud.configured ? formatBytes(storage.cloud.remainingBytes) : 'Chưa kết nối' }}
          </div>
          <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="storage.cloud.configured ? getUsageBarClass(storage.cloud.usedPercent) : 'bg-gray-300'"
              :style="{ width: storage.cloud.configured ? `${Math.max(storage.cloud.usedPercent, storage.cloud.usedBytes > 0 ? 2 : 0)}%` : '0%' }"
            ></div>
          </div>
          <div class="text-xs text-gray-500">
            <template v-if="storage.cloud.configured && !storage.cloud.error">
              Đã dùng <strong class="text-gray-700">{{ formatBytes(storage.cloud.usedBytes) }}</strong> /
              {{ formatBytes(storage.cloud.quotaBytes) }} • {{ storage.cloud.objectCount }} tệp
            </template>
            <template v-else-if="storage.cloud.error">
              Không đọc được dung lượng từ {{ storage.cloud.provider }}
            </template>
            <template v-else>
              Hạn mức cấu hình: {{ formatBytes(storage.cloud.quotaBytes) }}
            </template>
          </div>
        </div>

        <!-- Card 4: Chặn bảo mật (24h) -->
        <router-link
          to="/admin/audit-logs"
          class="bg-white rounded-2xl shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col gap-2.5 sm:gap-3 border border-gray-100 hover:border-orange-200 transition-colors"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm sm:text-[15px] font-medium text-gray-500">Chặn bảo mật (24h)</span>
            <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
              <Icon name="check-shield" size="20" />
            </div>
          </div>
          <div class="text-2xl sm:text-3xl font-bold text-black/85">{{ stats.blockedEvents24h }}</div>
          <div class="text-xs text-gray-500">
            <strong class="text-orange-600">{{ stats.failedLogins24h }}</strong> đăng nhập sai •
            <strong class="text-gray-700">{{ stats.uniqueIps24h }}</strong> IP hoạt động
          </div>
        </router-link>
      </div>

      <!-- Charts & System Infrastructure -->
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
          class="lg:col-span-5 bg-white rounded-2xl shadow-sm p-4 sm:p-5 border border-gray-100 flex flex-col justify-between gap-4"
        >
          <div>
            <div class="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 class="text-base font-bold text-slate-800">Tài nguyên &amp; Hạ tầng hệ thống</h2>
                <p class="text-xs text-gray-500 mt-0.5">Theo dõi dung lượng lưu trữ và bộ nhớ vận hành</p>
              </div>
              <span
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                {{ formatUptime(storage.serverMemory.uptimeSeconds) }}
              </span>
            </div>

            <div class="flex flex-col gap-4">
              <!-- Meter 1: PostgreSQL -->
              <div class="p-3.5 rounded-xl bg-slate-50/80 border border-slate-100">
                <div class="flex items-center justify-between text-xs mb-1.5">
                  <span class="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Icon name="database" size="15" class="text-emerald-600" />
                    {{ storage.database.provider }}
                  </span>
                  <span class="font-semibold" :class="getUsageTextClass(storage.database.usedPercent)">
                    Còn {{ formatBytes(storage.database.remainingBytes) }}
                  </span>
                </div>
                <div class="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="getUsageBarClass(storage.database.usedPercent)"
                    :style="{ width: `${Math.max(storage.database.usedPercent, storage.database.usedBytes > 0 ? 2 : 0)}%` }"
                  ></div>
                </div>
                <div class="flex items-center justify-between text-[11px] text-gray-500 mt-1.5">
                  <span>Đã dùng: {{ formatBytes(storage.database.usedBytes) }}</span>
                  <span>Tổng hạn mức: {{ formatBytes(storage.database.quotaBytes) }} ({{ storage.database.usedPercent }}%)</span>
                </div>
              </div>

              <!-- Meter 2: Cloud Object Storage -->
              <div class="p-3.5 rounded-xl bg-slate-50/80 border border-slate-100">
                <div class="flex items-center justify-between text-xs mb-1.5">
                  <span class="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Icon name="hard-drive" size="15" class="text-sky-600" />
                    {{ storage.cloud.configured ? storage.cloud.provider : 'Cloud Storage (Chưa cấu hình)' }}
                  </span>
                  <span
                    class="font-semibold"
                    :class="storage.cloud.configured ? getUsageTextClass(storage.cloud.usedPercent) : 'text-gray-400'"
                  >
                    {{ storage.cloud.configured ? `Còn ${formatBytes(storage.cloud.remainingBytes)}` : 'N/A' }}
                  </span>
                </div>
                <div class="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="storage.cloud.configured ? getUsageBarClass(storage.cloud.usedPercent) : 'bg-gray-300'"
                    :style="{ width: storage.cloud.configured ? `${Math.max(storage.cloud.usedPercent, storage.cloud.usedBytes > 0 ? 2 : 0)}%` : '0%' }"
                  ></div>
                </div>
                <div class="flex items-center justify-between text-[11px] text-gray-500 mt-1.5">
                  <span>
                    {{
                      storage.cloud.configured
                        ? `Đã dùng: ${formatBytes(storage.cloud.usedBytes)} (${storage.cloud.objectCount} tệp)`
                        : 'Chưa kết nối bucket'
                    }}
                  </span>
                  <span>Tổng hạn mức: {{ formatBytes(storage.cloud.quotaBytes) }}</span>
                </div>
              </div>

              <!-- Meter 3: Server Runtime RAM -->
              <div class="p-3.5 rounded-xl bg-slate-50/80 border border-slate-100">
                <div class="flex items-center justify-between text-xs mb-1.5">
                  <span class="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Icon name="tachometer" size="15" class="text-indigo-600" />
                    {{ storage.serverMemory.provider }}
                  </span>
                  <span class="font-semibold" :class="getUsageTextClass(storage.serverMemory.usedPercent)">
                    Còn {{ formatBytes(storage.serverMemory.remainingBytes) }}
                  </span>
                </div>
                <div class="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="getUsageBarClass(storage.serverMemory.usedPercent)"
                    :style="{ width: `${Math.max(storage.serverMemory.usedPercent, 2)}%` }"
                  ></div>
                </div>
                <div class="flex items-center justify-between text-[11px] text-gray-500 mt-1.5">
                  <span>Đang dùng: {{ formatBytes(storage.serverMemory.usedBytes) }}</span>
                  <span>Tổng RAM: {{ formatBytes(storage.serverMemory.quotaBytes) }} ({{ storage.serverMemory.usedPercent }}%)</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Quick Admin Operational Summary -->
          <div class="grid grid-cols-2 gap-3 pt-3 border-t border-gray-100">
            <router-link
              to="/admin/announcements"
              class="flex items-center justify-between px-3 py-2.5 rounded-xl bg-blue-50/60 hover:bg-blue-50 transition-colors"
            >
              <span class="text-xs text-slate-600 flex items-center gap-1.5">
                <Icon name="broadcast" size="15" class="text-blue-600" />
                Thông báo đang phát
              </span>
              <span class="text-sm font-bold text-blue-700">{{ stats.activeAnnouncementsCount }}</span>
            </router-link>

            <router-link
              to="/admin/reports"
              class="flex items-center justify-between px-3 py-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 transition-colors"
            >
              <span class="text-xs text-slate-600 flex items-center gap-1.5">
                <Icon name="flag" size="15" class="text-amber-600" />
                Báo cáo chờ duyệt
              </span>
              <span class="text-sm font-bold text-amber-700">{{ stats.pendingReportsCount }}</span>
            </router-link>
          </div>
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
    blockedEvents24h: 0,
    failedLogins24h: 0,
    uniqueIps24h: 0,
    pendingReportsCount: 0,
    activeAnnouncementsCount: 0,
  },
  storage: {
    database: {
      provider: 'PostgreSQL (Neon)',
      usedBytes: 0,
      quotaBytes: 512 * 1024 * 1024,
      remainingBytes: 512 * 1024 * 1024,
      usedPercent: 0,
    },
    cloud: {
      configured: false,
      provider: 'not-configured',
      bucket: null,
      usedBytes: 0,
      quotaBytes: 1024 * 1024 * 1024,
      remainingBytes: 1024 * 1024 * 1024,
      usedPercent: 0,
      objectCount: 0,
    },
    serverMemory: {
      provider: 'Render Runtime RAM',
      usedBytes: 0,
      quotaBytes: 512 * 1024 * 1024,
      remainingBytes: 512 * 1024 * 1024,
      usedPercent: 0,
      uptimeSeconds: 0,
    },
  },
  growthChart: {
    categories: [],
    teachers: [],
    students: [],
  },
})

const stats = computed(() => dashboardData.value.stats)
const storage = computed(() => dashboardData.value.storage)

const formatBytes = (bytes: number): string => {
  const safe = Math.max(0, Number(bytes) || 0)
  if (safe >= 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`
  }
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`
  }
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(1)} KB`
  }
  return `${safe} B`
}

const formatUptime = (seconds: number): string => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const mins = Math.floor((total % 3600) / 60)
  if (days > 0) return `Uptime ${days}n ${hours}g`
  if (hours > 0) return `Uptime ${hours}g ${mins}p`
  return `Uptime ${mins}p`
}

const getUsageBarClass = (percent: number): string => {
  if (percent >= 85) return 'bg-red-500'
  if (percent >= 70) return 'bg-amber-500'
  return 'bg-emerald-500'
}

const getUsageTextClass = (percent: number): string => {
  if (percent >= 85) return 'text-red-600'
  if (percent >= 70) return 'text-amber-600'
  return 'text-emerald-600'
}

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

onMounted(async () => {
  isLoading.value = true
  try {
    const res = await getAdminDashboardApi()
    dashboardData.value = {
      stats: { ...dashboardData.value.stats, ...(res?.stats || {}) },
      storage: {
        database: { ...dashboardData.value.storage.database, ...(res?.storage?.database || {}) },
        cloud: { ...dashboardData.value.storage.cloud, ...(res?.storage?.cloud || {}) },
        serverMemory: {
          ...dashboardData.value.storage.serverMemory,
          ...(res?.storage?.serverMemory || {}),
        },
      },
      growthChart: { ...dashboardData.value.growthChart, ...(res?.growthChart || {}) },
    }
  } finally {
    isLoading.value = false
  }
})
</script>
