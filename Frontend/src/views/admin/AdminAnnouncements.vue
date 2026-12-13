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
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">
          Thông báo hệ thống &amp; Cảnh báo bảo mật
        </h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Quản trị viên chủ động phát cảnh báo bảo mật, thông báo bảo trì hoặc hướng dẫn an toàn trực tiếp xuống tài khoản Giáo viên và Học sinh.
        </p>
      </div>
      <Button variant="secondary" icon="reload" @click="fetchAnnouncements">Tải lại</Button>
    </div>

    <!-- Summary Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
        <div class="text-xs font-semibold uppercase tracking-wider text-gray-500">Tổng thông báo đã phát</div>
        <div class="text-2xl font-bold text-gray-900 mt-1">{{ summary.total }}</div>
      </div>
      <div class="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
        <div class="text-xs font-semibold uppercase tracking-wider text-emerald-700">Đang hiển thị</div>
        <div class="text-2xl font-bold text-emerald-600 mt-1">{{ summary.active }}</div>
      </div>
      <div class="bg-white rounded-2xl border border-red-200 p-4 shadow-2xs">
        <div class="text-xs font-semibold uppercase tracking-wider text-red-700">Cảnh báo khẩn cấp</div>
        <div class="text-2xl font-bold text-red-600 mt-1">{{ summary.critical }}</div>
      </div>
    </div>

    <!-- Form phát thông báo mới -->
    <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 sm:p-6 flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Icon name="check-shield" size="22" class="text-primary" />
          <h2 class="text-base sm:text-lg font-bold text-gray-900">Phát thông báo / cảnh báo mới</h2>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-xs text-gray-500 mr-1">Mẫu nhanh:</span>
          <button
            v-for="tpl in quickTemplates"
            :key="tpl.label"
            type="button"
            @click="applyTemplate(tpl)"
            class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-primary/10 hover:text-primary text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            {{ tpl.label }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="sm:col-span-3">
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
            Tiêu đề thông báo <span class="text-red-500">*</span>
          </label>
          <input
            v-model="formTitle"
            type="text"
            maxlength="200"
            placeholder="VD: Cảnh báo bảo mật — Không chia sẻ mật khẩu & mã OTP"
            class="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </div>

        <div>
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
            Mức độ cảnh báo
          </label>
          <DropdownFilter
            v-model="formSeverity"
            :list="severityOptions"
            icon="warning"
            button-class="px-3.5 py-2.5 rounded-xl h-[42px]"
            text-class="text-sm font-normal text-gray-800"
          />
        </div>

        <div>
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
            Đối tượng nhận
          </label>
          <DropdownFilter
            v-model="formTargetRole"
            :list="targetRoleOptions"
            icon="community"
            button-class="px-3.5 py-2.5 rounded-xl h-[42px]"
            text-class="text-sm font-normal text-gray-800"
          />
        </div>

        <div>
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
            Tự động ẩn sau (tùy chọn)
          </label>
          <input
            v-model="formExpiresAt"
            type="datetime-local"
            class="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary"
          />
        </div>

        <div class="sm:col-span-3">
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
            Nội dung chi tiết &amp; hướng dẫn người dùng <span class="text-red-500">*</span>
          </label>
          <textarea
            v-model="formContent"
            rows="3"
            maxlength="3000"
            placeholder="Nhập nội dung thông báo hệ thống hoặc khuyến nghị bảo mật gửi tới người dùng..."
            class="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-y"
          ></textarea>
        </div>
      </div>

      <div class="flex justify-end">
        <Button
          variant="primary"
          icon="send"
          :disabled="isSubmitting"
          @click="handleCreate"
        >
          {{ isSubmitting ? 'Đang phát...' : 'Phát thông báo ngay' }}
        </Button>
      </div>
    </div>

    <!-- Danh sách thông báo đã phát -->
    <div class="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
      <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <h2 class="text-base font-bold text-gray-900">Lịch sử thông báo đã phát</h2>
        <span class="text-xs text-gray-500">{{ items.length }} thông báo</span>
      </div>

      <div v-if="isLoading" class="py-12 text-center text-sm text-gray-400">
        Đang tải danh sách thông báo...
      </div>
      <div v-else-if="items.length === 0" class="py-12 text-center text-sm text-gray-400">
        Chưa có thông báo hệ thống nào. Bạn có thể chọn mẫu nhanh ở trên để phát thông báo đầu tiên.
      </div>
      <div v-else class="divide-y divide-gray-100">
        <div
          v-for="item in items"
          :key="item.id"
          class="p-5 flex flex-col gap-2.5 hover:bg-slate-50/60 transition-colors"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-bold border"
                :class="getSeverityBadgeClass(item.severity)"
              >
                {{ item.severityLabel }}
              </span>
              <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                {{ item.targetRoleLabel }}
              </span>
              <span
                v-if="item.isActive && !item.isExpired"
                class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"
              >
                Đang hiển thị
              </span>
              <span
                v-else
                class="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-500 border border-gray-200 text-xs font-semibold"
              >
                {{ item.isExpired ? 'Đã hết hạn' : 'Đã ẩn' }}
              </span>
            </div>
            <span class="text-xs text-gray-400">
              Phát lúc: {{ formatDateTime(item.createdAt) }} • bởi {{ item.authorName }}
            </span>
          </div>

          <div class="text-sm sm:text-base font-bold text-gray-900">{{ item.title }}</div>
          <p class="text-xs sm:text-sm text-gray-700 whitespace-pre-line leading-relaxed">
            {{ item.content }}
          </p>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span v-if="item.expiresAt" class="text-xs text-gray-500">
              Hết hạn: {{ formatDateTime(item.expiresAt) }}
            </span>
            <span v-else class="text-xs text-gray-400">Hiển thị cho đến khi Admin tắt</span>
            <div class="flex items-center gap-2">
              <Button
                variant="secondary"
                :disabled="busyId === item.id"
                @click="handleToggleActive(item)"
              >
                {{ item.isActive ? 'Ẩn thông báo' : 'Hiển thị lại' }}
              </Button>
              <button
                type="button"
                :disabled="busyId === item.id"
                @click="handleDelete(item)"
                class="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  createAdminAnnouncementApi,
  deleteAdminAnnouncementApi,
  getAdminAnnouncementsApi,
  updateAdminAnnouncementApi,
  type AnnouncementSeverity,
  type AnnouncementTargetRole,
  type SystemAnnouncementDto,
} from '@/api/admin.api'

const isLoading = ref(true)
const isSubmitting = ref(false)
const busyId = ref<number | null>(null)
const items = ref<SystemAnnouncementDto[]>([])
const summary = ref({ total: 0, active: 0, critical: 0 })

const formTitle = ref('')
const formContent = ref('')
const formSeverity = ref<AnnouncementSeverity>('warning')
const formTargetRole = ref<AnnouncementTargetRole>('all')
const formExpiresAt = ref('')

const severityOptions = [
  { key: 'info', name: 'Thông tin hệ thống (Xanh dương)' },
  { key: 'warning', name: 'Cảnh báo bảo mật (Vàng cam)' },
  { key: 'critical', name: 'Khẩn cấp / Sự cố bảo mật (Đỏ)' },
]

const targetRoleOptions = [
  { key: 'all', name: 'Toàn hệ thống (Giáo viên & Học sinh)' },
  { key: 'teacher', name: 'Chỉ Giáo viên' },
  { key: 'student', name: 'Chỉ Học sinh' },
]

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

const quickTemplates = [
  {
    label: 'Cảnh báo Phishing / Self-XSS',
    severity: 'warning' as AnnouncementSeverity,
    targetRole: 'all' as AnnouncementTargetRole,
    title: 'Cảnh báo bảo mật: Kiểm tra đúng tên miền & không dán mã lạ vào trình duyệt',
    content:
      'Chỉ đăng nhập tại địa chỉ chính thức https://nguyenthithuynham.id.vn. Tuyệt đối không chia sẻ mật khẩu, mã 2FA và không sao chép/dán mã lạ vào F12 Console (phòng chống Self-XSS).',
  },
  {
    label: 'Nhắc đổi mật khẩu 90 ngày',
    severity: 'warning' as AnnouncementSeverity,
    targetRole: 'all' as AnnouncementTargetRole,
    title: 'Thông báo chính sách mật khẩu định kỳ 90 ngày',
    content:
      'Theo chính sách bảo mật mới, tất cả tài khoản Giáo viên và Học sinh cần thay đổi mật khẩu tối thiểu 90 ngày/lần (dài ≥ 12 ký tự gồm chữ hoa, chữ thường, số, ký tự đặc biệt và không trùng 5 mật khẩu gần nhất).',
  },
  {
    label: 'Bảo trì khẩn cấp',
    severity: 'critical' as AnnouncementSeverity,
    targetRole: 'all' as AnnouncementTargetRole,
    title: 'Thông báo bảo trì & cập nhật bản vá bảo mật hệ thống',
    content:
      'Hệ thống sẽ tiến hành cập nhật bản vá bảo mật và sao lưu dữ liệu vào lúc 23:30 hôm nay (dự kiến 10 phút). Thầy cô và học sinh vui lòng hoàn tất nộp bài trước thời gian trên.',
  },
]

const applyTemplate = (tpl: (typeof quickTemplates)[number]) => {
  formTitle.value = tpl.title
  formContent.value = tpl.content
  formSeverity.value = tpl.severity
  formTargetRole.value = tpl.targetRole
}

const fetchAnnouncements = async () => {
  isLoading.value = true
  try {
    const res = await getAdminAnnouncementsApi()
    summary.value = res.summary
    items.value = res.items
  } catch (err: any) {
    showToast('error', 'Lỗi tải dữ liệu', err.message || 'Không thể tải thông báo hệ thống')
  } finally {
    isLoading.value = false
  }
}

const handleCreate = async () => {
  if (formTitle.value.trim().length < 3) {
    showToast('warning', 'Thiếu tiêu đề', 'Vui lòng nhập tiêu đề thông báo (tối thiểu 3 ký tự).')
    return
  }
  if (formContent.value.trim().length < 5) {
    showToast('warning', 'Thiếu nội dung', 'Vui lòng nhập nội dung thông báo (tối thiểu 5 ký tự).')
    return
  }

  isSubmitting.value = true
  try {
    await createAdminAnnouncementApi({
      title: formTitle.value.trim(),
      content: formContent.value.trim(),
      severity: formSeverity.value,
      targetRole: formTargetRole.value,
      expiresAt: formExpiresAt.value ? new Date(formExpiresAt.value).toISOString() : null,
    })
    formTitle.value = ''
    formContent.value = ''
    formExpiresAt.value = ''
    showToast('success', 'Đã phát thông báo', 'Thông báo đã được gửi trực tiếp tới người dùng!')
    await fetchAnnouncements()
  } catch (err: any) {
    showToast('error', 'Phát thất bại', err.message || 'Không thể phát thông báo')
  } finally {
    isSubmitting.value = false
  }
}

const handleToggleActive = async (item: SystemAnnouncementDto) => {
  busyId.value = item.id
  try {
    await updateAdminAnnouncementApi(item.id, { isActive: !item.isActive })
    showToast(
      'info',
      'Đã cập nhật',
      item.isActive ? 'Đã ẩn thông báo khỏi màn hình người dùng.' : 'Đã hiển thị lại thông báo.',
    )
    await fetchAnnouncements()
  } catch (err: any) {
    showToast('error', 'Lỗi cập nhật', err.message || 'Không thể đổi trạng thái thông báo')
  } finally {
    busyId.value = null
  }
}

const handleDelete = async (item: SystemAnnouncementDto) => {
  busyId.value = item.id
  try {
    await deleteAdminAnnouncementApi(item.id)
    showToast('success', 'Đã xóa', `Đã xóa thông báo "${item.title}".`)
    await fetchAnnouncements()
  } catch (err: any) {
    showToast('error', 'Lỗi xóa', err.message || 'Không thể xóa thông báo')
  } finally {
    busyId.value = null
  }
}

const getSeverityBadgeClass = (severity: string) => {
  if (severity === 'critical') return 'bg-red-50 text-red-700 border-red-200'
  if (severity === 'warning') return 'bg-amber-50 text-amber-800 border-amber-200'
  return 'bg-sky-50 text-sky-700 border-sky-200'
}

const formatDateTime = (iso: string | null) => {
  if (!iso) return '--'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--'
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

onMounted(fetchAnnouncements)
</script>
