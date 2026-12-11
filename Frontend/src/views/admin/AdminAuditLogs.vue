<template>
  <div class="w-full h-full flex flex-col gap-5 pb-12">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">
          Giám sát &amp; Nhật ký bảo mật
        </h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Theo dõi hoạt động đăng nhập, thao tác quản trị, cảnh báo WAF và giới hạn tần suất.
        </p>
      </div>
      <Button variant="secondary" icon="reload" @click="fetchLogs">Tải lại</Button>
    </div>

    <!-- KPI Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div
        class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase text-gray-500">Tổng nhật ký</span>
          <Icon name="history" size="18" class="text-primary" />
        </div>
        <span class="text-2xl sm:text-3xl font-extrabold text-primary tabular-nums">
          {{ auditData.summary.totalLogs }}
        </span>
        <span class="text-xs text-gray-400">Toàn hệ thống</span>
      </div>

      <div
        class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase text-gray-500">Đăng nhập sai (24h)</span>
          <Icon name="warning" size="18" class="text-amber-500" />
        </div>
        <span class="text-2xl sm:text-3xl font-extrabold text-amber-600 tabular-nums">
          {{ auditData.summary.failedLogins24h }}
        </span>
        <span class="text-xs text-gray-400">Mật khẩu / 2FA sai</span>
      </div>

      <div
        class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase text-gray-500">WAF / Rate-limit (24h)</span>
          <Icon name="check-shield" size="18" class="text-red-500" />
        </div>
        <span class="text-2xl sm:text-3xl font-extrabold text-red-600 tabular-nums">
          {{ auditData.summary.blockedEvents24h }}
        </span>
        <span class="text-xs text-gray-400">Yêu cầu đã chặn</span>
      </div>

      <div
        class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase text-gray-500">IP hoạt động (24h)</span>
          <Icon name="community" size="18" class="text-sky-600" />
        </div>
        <span class="text-2xl sm:text-3xl font-extrabold text-sky-600 tabular-nums">
          {{ auditData.summary.uniqueIps24h }}
        </span>
        <span class="text-xs text-gray-400">Địa chỉ IP khác nhau</span>
      </div>
    </div>

    <!-- Suspicious IP Alert Strip -->
    <div
      v-if="auditData.summary.suspiciousIps.length > 0"
      class="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
    >
      <div class="flex items-center gap-2.5 text-red-800 text-xs sm:text-sm font-semibold">
        <Icon name="warning" size="18" class="text-red-600 shrink-0" />
        <span>Phát hiện IP bất thường</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="item in auditData.summary.suspiciousIps"
          :key="item.ip"
          type="button"
          @click="searchKeyword = item.ip"
          class="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-mono font-bold hover:bg-red-100 cursor-pointer"
        >
          {{ item.ip }} ({{ item.count }})
        </button>
      </div>
    </div>

    <!-- Filter Toolbar -->
    <div
      class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-white p-4 rounded-2xl border border-gray-200 shadow-xs"
    >
      <Search
        v-model="searchKeyword"
        placeholder="Tìm email, IP, nội dung..."
        custom-class="mt-0 h-[42px]"
      />
      <DropdownFilter
        v-model="selectedAction"
        :list="actionOptions"
        icon="filter"
        button-class="p-2 rounded-lg h-[42px]"
      />
      <DropdownFilter
        v-model="selectedStatus"
        :list="statusOptions"
        icon="check-shield"
        button-class="p-2 rounded-lg h-[42px]"
      />
    </div>

    <!-- Logs Table -->
    <div class="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
      <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <h2 class="text-base font-bold text-gray-900">Nhật ký sự kiện mới nhất</h2>
        <span class="text-xs text-gray-500">{{ auditData.logs.length }} bản ghi</span>
      </div>

      <div v-if="isLoading" class="py-12 text-center text-sm text-gray-400">
        Đang tải nhật ký hệ thống...
      </div>

      <div v-else-if="auditData.logs.length === 0" class="py-12 text-center text-sm text-gray-400">
        Chưa có bản ghi nhật ký nào phù hợp.
      </div>

      <div v-else class="overflow-x-auto custom-scrollbar">
        <table class="w-full min-w-[780px] text-left text-sm">
          <thead class="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-200">
            <tr class="[&>th]:px-4 [&>th]:py-3 whitespace-nowrap">
              <th>Thời gian</th>
              <th>Người thực hiện</th>
              <th>Hành động</th>
              <th>Trạng thái</th>
              <th>Địa chỉ IP</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="log in auditData.logs"
              :key="log.id"
              class="border-b border-gray-100 hover:bg-gray-50/70 [&>td]:px-4 [&>td]:py-3 align-top"
            >
              <td class="text-xs text-gray-600 font-mono whitespace-nowrap tabular-nums">
                {{ formatDateTime(log.createdAt) }}
              </td>
              <td class="min-w-[160px]">
                <div class="font-semibold text-gray-900 text-xs sm:text-sm truncate max-w-[200px]">
                  {{ log.actorName }}
                </div>
                <div class="text-[11px] text-gray-500 flex items-center gap-1.5 mt-0.5">
                  <span
                    class="uppercase font-semibold px-1.5 py-0.2 rounded bg-gray-100 text-gray-600"
                  >
                    {{ log.actorRole }}
                  </span>
                  <span v-if="log.actorEmail" class="truncate max-w-[140px]">{{
                    log.actorEmail
                  }}</span>
                </div>
              </td>
              <td class="font-medium text-gray-800 text-xs sm:text-sm whitespace-nowrap">
                {{ log.actionLabel }}
              </td>
              <td class="whitespace-nowrap">
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                  :class="getStatusClass(log.status)"
                >
                  {{ getStatusLabel(log.status) }}
                </span>
              </td>
              <td class="text-xs font-mono text-gray-600 whitespace-nowrap">
                {{ log.ipAddress }}
              </td>
              <td class="text-xs text-gray-600 max-w-[300px] break-words">
                {{ log.detail || '-' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import { getAdminAuditLogsApi, type AdminAuditLogsResponseDto } from '@/api/admin.api'

const isLoading = ref(true)
const searchKeyword = ref('')
const selectedAction = ref('all')
const selectedStatus = ref('all')

const auditData = ref<AdminAuditLogsResponseDto>({
  summary: {
    totalLogs: 0,
    failedLogins24h: 0,
    blockedEvents24h: 0,
    uniqueIps24h: 0,
    suspiciousIps: [],
  },
  logs: [],
})

const actionOptions = [
  { key: 'all', name: 'Tất cả hành động' },
  { key: 'login_success', name: 'Đăng nhập thành công' },
  { key: 'login_failed', name: 'Đăng nhập thất bại' },
  { key: 'admin_2fa_success', name: '2FA Admin thành công' },
  { key: 'admin_2fa_failed', name: '2FA Admin thất bại' },
  { key: 'admin_2fa_enabled', name: 'Bật 2FA Admin' },
  { key: 'admin_user_status_changed', name: 'Khóa / Mở tài khoản' },
  { key: 'password_changed', name: 'Đổi mật khẩu' },
  { key: 'rate_limit_exceeded', name: 'Chặn Brute-force / DDoS' },
  { key: 'account_login_locked', name: 'Khóa tạm theo Email' },
  { key: 'captcha_failed', name: 'Chặn Bot (CAPTCHA)' },
  { key: 'geo_ip_blocked', name: 'Chặn IP nước ngoài' },
  { key: 'waf_blocked', name: 'WAF chặn SQLi / XSS' },
  { key: 'file_security_blocked', name: 'Chặn tệp giả mạo / Polyglot' },
  { key: 'malware_file_blocked', name: 'Chặn mã độc tải lên' },
  { key: 'exam_file_cloud_stored', name: 'Lưu tệp đề lên Cloud' },
  { key: 'system_announcement_created', name: 'Phát thông báo hệ thống' },
]

const statusOptions = [
  { key: 'all', name: 'Tất cả trạng thái' },
  { key: 'success', name: 'Thành công' },
  { key: 'failed', name: 'Thất bại' },
  { key: 'blocked', name: 'Đã chặn' },
  { key: 'warning', name: 'Cảnh báo' },
]

const fetchLogs = async () => {
  isLoading.value = true
  try {
    auditData.value = await getAdminAuditLogsApi({
      action: selectedAction.value,
      status: selectedStatus.value,
      search: searchKeyword.value,
      limit: 120,
    })
  } catch {
    // keep current view
  } finally {
    isLoading.value = false
  }
}

let searchDebounce: ReturnType<typeof setTimeout> | null = null
watch(searchKeyword, () => {
  if (searchDebounce) clearTimeout(searchDebounce)
  searchDebounce = setTimeout(fetchLogs, 350)
})
watch([selectedAction, selectedStatus], fetchLogs)

onMounted(fetchLogs)

const formatDateTime = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--'
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

const getStatusClass = (status: string) => {
  if (status === 'success') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (status === 'blocked') return 'bg-red-50 text-red-700 border-red-200'
  if (status === 'failed') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-sky-50 text-sky-700 border-sky-200'
}

const getStatusLabel = (status: string) => {
  if (status === 'success') return 'Thành công'
  if (status === 'blocked') return 'Đã chặn'
  if (status === 'failed') return 'Thất bại'
  return 'Cảnh báo'
}
</script>
