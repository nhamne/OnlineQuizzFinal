<template>
  <div class="w-full h-full flex flex-col gap-5 pb-10">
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
    <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div class="min-w-0 max-w-xl">
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">Kiểm duyệt báo cáo học liệu</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-1 leading-relaxed">
          Tiếp nhận và xử lý báo cáo vi phạm nội dung câu hỏi trên Kho chia sẻ từ Giáo viên. Để phát cảnh báo bảo mật / bảo trì tới người dùng, sử dụng mục Thông báo hệ thống.
        </p>
      </div>
      <div class="flex items-center gap-2.5 shrink-0">
        <router-link
          to="/admin/announcements"
          class="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-primary hover:bg-secondary text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          Phát thông báo hệ thống
        </router-link>
        <Button
          variant="secondary"
          icon="reload"
          custom-class="whitespace-nowrap shrink-0"
          @click="fetchReports"
        >
          Tải lại
        </Button>
      </div>
    </div>

    <!-- Filter bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="tab in statusTabs"
          :key="tab.key"
          type="button"
          @click="statusFilter = tab.key"
          :class="
            statusFilter === tab.key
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
        placeholder="Tìm theo người gửi, lý do, nội dung..."
        custom-class="mt-0"
        class="w-full sm:w-72"
      />
    </div>

    <!-- List -->
    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải danh sách báo cáo...
    </div>
    <div
      v-else-if="filteredReports.length === 0"
      class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400"
    >
      Không có báo cáo nào phù hợp.
    </div>
    <div v-else class="flex flex-col gap-3">
      <div
        v-for="rep in filteredReports"
        :key="rep.id"
        class="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs flex flex-col gap-3"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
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
            <span class="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
              {{ rep.sourceLabel }}
            </span>
            <span class="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-semibold">
              {{ rep.reason }}
            </span>
          </div>
          <span class="text-xs text-gray-400">{{ formatDate(rep.createdAt) }}</span>
        </div>

        <div class="text-xs sm:text-sm text-gray-600">
          Người gửi:
          <strong class="text-gray-900">{{ rep.reporter?.name || 'Người dùng' }}</strong>
          ({{ rep.reporter?.role === 'teacher' ? 'Giáo viên' : 'Học sinh' }} • {{ rep.reporter?.email }})
          <span v-if="rep.session" class="ml-2">
            • Ca thi: <strong class="text-gray-800">{{ rep.session.name }}</strong>
          </span>
        </div>

        <p class="text-sm text-gray-800 bg-gray-50 p-3.5 rounded-xl border border-gray-100 whitespace-pre-line">
          {{ rep.content }}
        </p>

        <div
          v-if="rep.question"
          class="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs text-gray-700 space-y-1"
        >
          <div class="font-bold text-amber-800">
            Câu hỏi liên quan #{{ rep.question.id }}
            <span v-if="rep.question.isShared" class="ml-1 text-emerald-700">(Đang chia sẻ trên Kho chung)</span>
          </div>
          <p class="text-gray-800 font-medium">{{ rep.question.content }}</p>
        </div>

        <div
          v-if="rep.responseNote"
          class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900"
        >
          <strong>Phản hồi của Admin:</strong> {{ rep.responseNote }}
        </div>

        <div class="flex justify-end">
          <Button
            variant="primary"
            icon="edit"
            customClass="text-xs"
            @click="openHandleModal(rep)"
          >
            {{ rep.status === 'pending' ? 'Xử lý báo cáo' : 'Cập nhật phản hồi' }}
          </Button>
        </div>
      </div>
    </div>

    <!-- Admin Handle Report Modal -->
    <Teleport to="body">
      <div
        v-if="activeReport"
        class="fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        @mousedown.self="activeReport = null"
      >
        <div class="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
          <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 class="text-lg font-bold text-gray-900">Xử lý báo cáo #{{ activeReport.id }}</h3>
            <button
              type="button"
              @click="activeReport = null"
              class="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 inline-flex items-center justify-center cursor-pointer"
            >
              <Icon name="x" size="20" />
            </button>
          </div>
          <div class="p-6 overflow-y-auto space-y-4">
            <div class="text-xs text-gray-600">
              <div><strong>Lý do:</strong> {{ activeReport.reason }}</div>
              <div class="mt-1"><strong>Nội dung:</strong> {{ activeReport.content }}</div>
            </div>

            <label
              v-if="activeReport.question && activeReport.question.examId === null && activeReport.question.isShared"
              class="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 cursor-pointer text-xs text-red-800 font-medium"
            >
              <input v-model="unshareQuestion" type="checkbox" class="mt-0.5 accent-red-600" />
              <span>Gỡ câu hỏi này khỏi Kho chia sẻ (tắt <code>is_shared</code>)</span>
            </label>

            <div>
              <label class="text-xs font-semibold uppercase text-gray-700 block mb-1.5">
                Ghi chú phản hồi
              </label>
              <textarea
                v-model="responseNote"
                rows="3"
                placeholder="Nhập kết quả xử lý hoặc phản hồi cho người báo cáo..."
                class="w-full p-3 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary"
              ></textarea>
            </div>
          </div>
          <div class="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
            <Button variant="secondary" :disabled="isProcessing" @click="activeReport = null">
              Hủy
            </Button>
            <Button
              variant="outline"
              :disabled="isProcessing"
              @click="submitAdminAction('reject')"
            >
              Từ chối
            </Button>
            <Button
              variant="primary"
              icon="check"
              :disabled="isProcessing"
              @click="submitAdminAction('resolve')"
            >
              {{ isProcessing ? 'Đang lưu...' : 'Đánh dấu đã xử lý' }}
            </Button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  getAdminInboxReportsApi,
  resolveAdminReportApi,
  type ReportItemDto,
} from '@/api/report.api'

const reports = ref<ReportItemDto[]>([])
const isLoading = ref(true)
const isProcessing = ref(false)
const statusFilter = ref<'all' | 'pending' | 'resolved' | 'rejected'>('all')
const searchKeyword = ref('')

const activeReport = ref<ReportItemDto | null>(null)
const responseNote = ref('')
const unshareQuestion = ref(false)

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

const fetchReports = async () => {
  isLoading.value = true
  try {
    reports.value = await getAdminInboxReportsApi()
  } catch (err: any) {
    showToast('error', 'Lỗi', err.message || 'Không thể tải báo cáo hệ thống')
  } finally {
    isLoading.value = false
  }
}

onMounted(fetchReports)

const statusTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: reports.value.length },
  {
    key: 'pending' as const,
    label: 'Chờ xử lý',
    count: reports.value.filter((r) => r.status === 'pending').length,
  },
  {
    key: 'resolved' as const,
    label: 'Đã xử lý',
    count: reports.value.filter((r) => r.status === 'resolved').length,
  },
  {
    key: 'rejected' as const,
    label: 'Từ chối',
    count: reports.value.filter((r) => r.status === 'rejected').length,
  },
])

const filteredReports = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  return reports.value.filter((r) => {
    if (statusFilter.value !== 'all' && r.status !== statusFilter.value) return false
    if (!kw) return true
    return (
      r.reason.toLowerCase().includes(kw) ||
      r.content.toLowerCase().includes(kw) ||
      (r.reporter?.name || '').toLowerCase().includes(kw) ||
      (r.reporter?.email || '').toLowerCase().includes(kw)
    )
  })
})

const openHandleModal = (rep: ReportItemDto) => {
  activeReport.value = rep
  responseNote.value = rep.responseNote || ''
  unshareQuestion.value = false
}

const submitAdminAction = async (action: 'resolve' | 'reject') => {
  if (!activeReport.value) return
  isProcessing.value = true
  try {
    const res = await resolveAdminReportApi(activeReport.value.id, {
      action,
      responseNote: responseNote.value.trim(),
      unshareQuestion: unshareQuestion.value,
    })
    showToast('success', 'Thành công', res.message)
    activeReport.value = null
    await fetchReports()
  } catch (err: any) {
    showToast('error', 'Thất bại', err.message || 'Không thể xử lý báo cáo')
  } finally {
    isProcessing.value = false
  }
}

const formatDate = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN')
}
</script>
