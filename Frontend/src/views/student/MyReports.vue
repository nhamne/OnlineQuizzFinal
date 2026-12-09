<template>
  <div class="w-full h-full flex flex-col gap-5 sm:gap-6 pb-10">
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
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">Báo cáo &amp; Phản hồi</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Theo dõi tiến độ xử lý và phản hồi từ Giáo viên hoặc Quản trị viên cho các báo cáo bạn đã gửi.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon="reload" @click="fetchMyReports">Tải lại</Button>
        <Button variant="primary" icon="flag" @click="isAdminReportOpen = true">
          Báo lỗi hệ thống cho Admin
        </Button>
      </div>
    </div>

    <!-- Summary Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
        <div class="text-xs font-medium text-gray-500">Tổng báo cáo đã gửi</div>
        <div class="text-2xl font-bold text-gray-900 mt-1">{{ reports.length }}</div>
      </div>
      <div class="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
        <div class="text-xs font-medium text-amber-700">Đang chờ xử lý</div>
        <div class="text-2xl font-bold text-amber-600 mt-1">{{ pendingCount }}</div>
      </div>
      <div class="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
        <div class="text-xs font-medium text-emerald-700">Đã xử lý &amp; phản hồi</div>
        <div class="text-2xl font-bold text-emerald-600 mt-1">{{ resolvedCount }}</div>
      </div>
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
        <div class="text-xs font-medium text-gray-500">Từ chối / Đóng</div>
        <div class="text-2xl font-bold text-gray-700 mt-1">{{ rejectedCount }}</div>
      </div>
    </div>

    <!-- Filters -->
    <div class="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <!-- Target Filter -->
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="tab in targetTabs"
            :key="tab.key"
            type="button"
            @click="targetFilter = tab.key"
            :class="
              targetFilter === tab.key
                ? 'bg-primary text-white font-bold shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium'
            "
            class="px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {{ tab.label }} ({{ tab.count }})
          </button>
        </div>

        <Search
          v-model="searchKeyword"
          placeholder="Tìm theo lý do, câu hỏi, ca thi, phản hồi..."
          custom-class="mt-0"
          class="w-full sm:w-80"
        />
      </div>

      <!-- Status Filter -->
      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
        <span class="text-xs font-semibold text-gray-500 mr-1">Trạng thái:</span>
        <button
          v-for="st in statusTabs"
          :key="st.key"
          type="button"
          @click="statusFilter = st.key"
          :class="
            statusFilter === st.key
              ? 'bg-slate-800 text-white font-semibold'
              : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100 font-medium'
          "
          class="px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer"
        >
          {{ st.label }} ({{ st.count }})
        </button>
      </div>
    </div>

    <!-- List -->
    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải danh sách báo cáo của bạn...
    </div>

    <div
      v-else-if="filteredReports.length === 0"
      class="bg-white rounded-2xl border border-gray-200 p-12 text-center flex flex-col items-center gap-2"
    >
      <Icon name="flag" size="34" class="text-gray-300" />
      <p class="text-sm font-medium text-gray-600">
        {{ reports.length === 0 ? 'Bạn chưa gửi báo cáo nào.' : 'Không tìm thấy báo cáo nào phù hợp bộ lọc.' }}
      </p>
      <p class="text-xs text-gray-400 max-w-md">
        Bạn có thể báo cáo câu hỏi/đáp án ngay trong màn Chi tiết bài thi hoặc nhấn nút "Báo lỗi hệ thống cho Admin" ở góc trên.
      </p>
    </div>

    <div v-else class="flex flex-col gap-3.5">
      <div
        v-for="rep in filteredReports"
        :key="rep.id"
        class="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs flex flex-col gap-3"
      >
        <!-- Top badges -->
        <div class="flex flex-wrap items-start justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <span
              :class="{
                'bg-amber-50 text-amber-700 border-amber-200': rep.status === 'pending',
                'bg-emerald-50 text-emerald-700 border-emerald-200': rep.status === 'resolved',
                'bg-gray-100 text-gray-600 border-gray-200': rep.status === 'rejected',
              }"
              class="px-2.5 py-1 rounded-full border text-xs font-bold"
            >
              {{ rep.statusLabel }}
            </span>

            <span
              :class="
                rep.targetRole === 'admin'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              "
              class="px-2.5 py-1 rounded-full border text-xs font-semibold"
            >
              {{
                rep.targetRole === 'admin'
                  ? 'Gửi Quản trị viên (Admin)'
                  : `Gửi Giáo viên${rep.targetTeacher ? `: ${rep.targetTeacher.name}` : ''}`
              }}
            </span>

            <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
              {{ rep.reason }}
            </span>
          </div>

          <span class="text-xs text-gray-400 whitespace-nowrap">
            Gửi lúc: {{ formatDateTime(rep.createdAt) }}
          </span>
        </div>

        <!-- Session / Context -->
        <div v-if="rep.session" class="text-xs sm:text-sm text-gray-600">
          Ca thi: <strong class="text-gray-900">{{ rep.session.name }}</strong>
        </div>

        <!-- Question preview (if attached) -->
        <div
          v-if="rep.question"
          class="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-2"
        >
          <div class="text-xs font-bold text-primary">
            Câu hỏi #{{ rep.question.id }}
          </div>
          <p class="text-sm font-semibold text-gray-900 whitespace-pre-line">
            {{ rep.question.content }}
          </p>
          <div v-if="rep.question.answers?.length" class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div
              v-for="(ans, aIdx) in rep.question.answers"
              :key="ans.id"
              :class="
                ans.isCorrect === true
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                  : 'bg-white border-gray-200 text-gray-700'
              "
              class="px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-2"
            >
              <span class="font-bold">{{ ['A', 'B', 'C', 'D'][aIdx] || aIdx + 1 }}.</span>
              <span class="truncate flex-1">{{ ans.content }}</span>
              <span
                v-if="ans.isCorrect === true"
                class="text-[11px] text-emerald-700 font-bold shrink-0"
              >
                Đáp án đúng
              </span>
            </div>
          </div>
        </div>

        <!-- Reporter's own message -->
        <div class="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
          <div class="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Nội dung bạn đã gửi
          </div>
          <p class="text-sm text-gray-800 whitespace-pre-line">{{ rep.content }}</p>
        </div>

        <!-- Response from Teacher / Admin -->
        <div
          v-if="rep.status !== 'pending' || rep.responseNote"
          :class="
            rep.status === 'resolved'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          "
          class="p-4 rounded-xl border space-y-1.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 text-xs font-bold">
              <Icon
                :name="rep.targetRole === 'admin' ? 'check-shield' : 'user-id-card'"
                size="16"
                :class="rep.status === 'resolved' ? 'text-emerald-700' : 'text-slate-600'"
              />
              <span>
                {{
                  rep.targetRole === 'admin'
                    ? 'Phản hồi từ Quản trị viên (Admin)'
                    : `Phản hồi từ Giáo viên${rep.targetTeacher ? ` (${rep.targetTeacher.name})` : ''}`
                }}
              </span>
            </div>
            <span v-if="rep.resolvedAt" class="text-[11px] opacity-75">
              Xử lý lúc: {{ formatDateTime(rep.resolvedAt) }}
            </span>
          </div>
          <p class="text-sm whitespace-pre-line leading-relaxed">
            {{ rep.responseNote || 'Báo cáo của bạn đã được xem xét và cập nhật trạng thái.' }}
          </p>
        </div>

        <div
          v-else
          class="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-800 flex items-center gap-2"
        >
          <Icon name="clock" size="15" class="shrink-0" />
          <span>
            Đang chờ
            <strong>{{ rep.targetRole === 'admin' ? 'Quản trị viên' : 'Giáo viên phụ trách' }}</strong>
            kiểm tra và phản hồi...
          </span>
        </div>
      </div>
    </div>

    <!-- Modal gửi báo cáo sự cố hệ thống cho Admin -->
    <ReportModal
      v-model="isAdminReportOpen"
      :adminOnly="true"
      defaultTab="admin"
      sourceType="system"
      contextTitle="Báo cáo sự cố / góp ý hệ thống"
      @submitted="handleReportSubmitted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import ReportModal from '@/components/custom/ReportModal.vue'
import { getMyReportsApi, type ReportItemDto } from '@/api/report.api'

const reports = ref<ReportItemDto[]>([])
const isLoading = ref(true)
const targetFilter = ref<'all' | 'teacher' | 'admin'>('all')
const statusFilter = ref<'all' | 'pending' | 'resolved' | 'rejected'>('all')
const searchKeyword = ref('')
const isAdminReportOpen = ref(false)

const toastState = ref({
  isOpen: false,
  type: 'success' as 'info' | 'success' | 'warning' | 'error',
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

const fetchMyReports = async () => {
  isLoading.value = true
  try {
    reports.value = await getMyReportsApi()
  } catch (err: any) {
    showToast('error', 'Lỗi', err.message || 'Không thể tải danh sách báo cáo của bạn')
  } finally {
    isLoading.value = false
  }
}

const handleReportSubmitted = async (msg: string) => {
  showToast('success', 'Đã gửi báo cáo', msg)
  await fetchMyReports()
}

const pendingCount = computed(() => reports.value.filter((r) => r.status === 'pending').length)
const resolvedCount = computed(() => reports.value.filter((r) => r.status === 'resolved').length)
const rejectedCount = computed(() => reports.value.filter((r) => r.status === 'rejected').length)

const targetTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: reports.value.length },
  {
    key: 'teacher' as const,
    label: 'Gửi Giáo viên',
    count: reports.value.filter((r) => r.targetRole === 'teacher').length,
  },
  {
    key: 'admin' as const,
    label: 'Gửi Admin',
    count: reports.value.filter((r) => r.targetRole === 'admin').length,
  },
])

const statusTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: reports.value.length },
  { key: 'pending' as const, label: 'Chờ xử lý', count: pendingCount.value },
  { key: 'resolved' as const, label: 'Đã xử lý', count: resolvedCount.value },
  { key: 'rejected' as const, label: 'Từ chối', count: rejectedCount.value },
])

const filteredReports = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  return reports.value.filter((r) => {
    if (targetFilter.value !== 'all' && r.targetRole !== targetFilter.value) return false
    if (statusFilter.value !== 'all' && r.status !== statusFilter.value) return false
    if (!kw) return true
    return (
      r.reason.toLowerCase().includes(kw) ||
      r.content.toLowerCase().includes(kw) ||
      (r.responseNote || '').toLowerCase().includes(kw) ||
      (r.session?.name || '').toLowerCase().includes(kw) ||
      (r.question?.content || '').toLowerCase().includes(kw) ||
      (r.targetTeacher?.name || '').toLowerCase().includes(kw)
    )
  })
})

const formatDateTime = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN')
}

onMounted(fetchMyReports)
</script>
