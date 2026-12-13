<template>
  <div class="w-full h-full pb-8 sm:pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <div class="w-full flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3 sm:gap-4">
      <div class="flex flex-col gap-1 shrink-0">
        <span class="text-2xl sm:text-3xl font-semibold text-primary-bg whitespace-nowrap">
          Danh sách đề thi
        </span>
        <p class="text-xs sm:text-sm text-gray-500">Lưu trữ và quản lý hệ thống đề thi tập trung.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full xl:w-auto xl:justify-end">
        <Button
          icon="plus"
          class="w-full sm:w-auto text-xs sm:text-sm whitespace-nowrap"
          @click="router.push('/teacher/exam-manage/create-exam')"
        >
          Tạo đề thi thủ công
        </Button>
        <Button
          variant="secondary"
          icon="magic"
          class="flex-1 sm:flex-none sm:w-auto text-xs sm:text-sm whitespace-nowrap"
          @click="router.push('/teacher/exam-manage/create-exam-file')"
        >
          <span class="hidden sm:inline">Tạo đề thi </span>từ file
        </Button>
        <Button
          variant="secondary"
          icon="database"
          class="flex-1 sm:flex-none sm:w-auto text-xs sm:text-sm whitespace-nowrap"
          @click="router.push('/teacher/exam-manage/create-exam-question')"
        >
          <span class="hidden sm:inline">Tạo </span>từ ngân hàng<span class="hidden sm:inline"> câu hỏi</span>
        </Button>
      </div>
    </div>

    <!-- Tab chuyển đổi Đang hoạt động / Đã lưu trữ -->
    <div class="mt-4 sm:mt-5 flex items-center gap-2 border-b border-gray-200">
      <button
        type="button"
        @click="activeArchiveTab = 'active'"
        class="px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 -mb-px"
        :class="
          activeArchiveTab === 'active'
            ? 'border-primary text-primary'
            : 'border-transparent text-gray-500 hover:text-gray-700'
        "
      >
        <span>Đang hoạt động</span>
        <span
          class="px-2 py-0.5 rounded-full text-xs font-bold"
          :class="activeArchiveTab === 'active' ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-600'"
        >
          {{ activeExamsCount }}
        </span>
      </button>
      <button
        type="button"
        @click="activeArchiveTab = 'archived'"
        class="px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 -mb-px"
        :class="
          activeArchiveTab === 'archived'
            ? 'border-amber-600 text-amber-700'
            : 'border-transparent text-gray-500 hover:text-gray-700'
        "
      >
        <Icon name="archive" size="16" />
        <span>Đã lưu trữ</span>
        <span
          class="px-2 py-0.5 rounded-full text-xs font-bold"
          :class="activeArchiveTab === 'archived' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'"
        >
          {{ archivedExamsCount }}
        </span>
      </button>
    </div>

    <div
      v-if="activeArchiveTab === 'archived'"
      class="mt-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-800 flex items-start gap-2.5"
    >
      <Icon name="info-circle" size="18" class="text-amber-600 shrink-0 mt-0.5" />
      <span>
        Các đề thi đã từng sử dụng trong ca thi sẽ được chuyển vào <strong>Đã lưu trữ</strong> thay vì xóa vĩnh viễn nhằm bảo toàn toàn bộ bảng điểm, bài làm và lịch sử thi của học sinh. Bạn có thể bấm <strong>Khôi phục</strong> bất cứ lúc nào.
      </span>
    </div>

    <!-- Thanh tìm kiếm & lọc & hành động -->
    <div class="mt-4 w-full flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5 sm:gap-3">
      <!-- Tìm kiếm (+ Reload trên mobile) -->
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <Search v-model="searchQuery" placeholder="Tìm kiếm đề thi..." class="flex-1 min-w-0" />
        <Button
          variant="secondary"
          custom-class="w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center sm:hidden"
          @click="resetFilters"
          title="Tải lại"
        >
          <Icon name="reload" size="20"></Icon>
        </Button>
      </div>

      <!-- Lọc môn + Lọc trạng thái + Export/Settings + Reload -->
      <div class="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
        <DropdownFilter
          icon="book"
          class="flex-1 sm:w-44 lg:w-48 shrink-0 min-w-[140px]"
          v-model="selecedSubject"
          :list="listSubject"
        />
        <DropdownFilter
          icon="clock"
          class="flex-1 sm:w-36 lg:w-40 shrink-0 min-w-[125px]"
          v-model="selecedStatus"
          :list="listStatus"
        />

        <!-- Export & Settings -->
        <div class="flex items-center mt-2 shrink-0">
          <div
            class="relative flex items-center border border-gray-300 bg-primary/5 h-10.5 rounded-lg"
          >
            <button
              type="button"
              @click="handleExportExamsCsv"
              class="px-3 sm:px-3.5 flex items-center gap-1.5 justify-center h-full bg-white hover:bg-white/60 hover:text-primary/80 transition-colors duration-200 cursor-pointer rounded-l-lg whitespace-nowrap"
              title="Xuất file CSV"
            >
              <Icon name="download" size="18"></Icon>
              <span class="text-sm font-medium hidden sm:inline">Export file</span>
            </button>
            <DropdownFilter
              class="h-full static!"
              type="action"
              v-model="selecedSetting"
              :list="listConfig"
              menu-class="!w-max !min-w-[195px] [&_span]:whitespace-nowrap right-0 top-full"
            >
              <template #button="{ toggle }">
                <div
                  @click="toggle"
                  class="flex items-center justify-center border-l border-gray-300 px-3 bg-white hover:bg-white/60 hover:text-primary/80 transition-colors duration-200 cursor-pointer rounded-r-lg h-full"
                >
                  <Icon name="settings" size="18"></Icon>
                </div>
              </template>
            </DropdownFilter>
          </div>
        </div>

        <!-- Reload trên màn hình sm trở lên -->
        <Button
          variant="secondary"
          custom-class="w-[42px] h-[42px] p-0 shrink-0 mt-2 hidden sm:flex items-center justify-center cursor-pointer"
          @click="resetFilters"
          title="Tải lại"
        >
          <Icon name="reload" size="20"></Icon>
        </Button>
      </div>
    </div>

    <!-- Bảng danh sách đề thi -->
    <div class="mt-6 sm:mt-8 overflow-x-auto shadow-lg rounded-2xl border border-gray-200 bg-white">
      <table class="w-full min-w-[620px] text-left">
        <thead>
          <tr class="uppercase text-xs text-gray-500 [&>th]:px-4 [&>th]:py-3.5 whitespace-nowrap bg-gray-50/70 border-b border-gray-200">
            <th class="w-12 text-center">
              <input
                type="checkbox"
                :checked="isAllSelected"
                @change="toggleSelectAll"
                class="w-4 h-4 cursor-pointer accent-primary rounded border-gray-300"
              />
            </th>
            <th>Tên đề thi</th>
            <th>Môn học</th>
            <th>Trạng thái</th>
            <th class="text-right">Hành động</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="isLoading">
            <td colspan="5" class="px-4 py-10 text-center text-sm text-gray-400">
              Đang tải danh sách đề thi...
            </td>
          </tr>
          <tr v-else-if="filteredExams.length === 0">
            <td colspan="5" class="px-4 py-10 text-center text-sm text-gray-400">
              {{
                activeArchiveTab === 'archived'
                  ? 'Chưa có đề thi nào trong mục Lưu trữ.'
                  : listExam.length === 0
                    ? 'Chưa có đề thi nào. Hãy tạo đề thi đầu tiên!'
                    : 'Không tìm thấy đề thi phù hợp.'
              }}
            </td>
          </tr>
          <tr
            v-else
            v-for="item in filteredExams"
            :key="item.id"
            @click="router.push(`/teacher/exam-manage/${item.id}`)"
            class="[&>td]:px-4 [&>td]:py-3 border-t border-gray-100 hover:bg-gray-50 transition-colors duration-200 cursor-pointer"
          >
            <td class="w-12 text-center" @click.stop>
              <input
                type="checkbox"
                :checked="selectedIds.includes(item.id)"
                @change="toggleSelectOne(item.id)"
                class="w-4 h-4 cursor-pointer accent-primary rounded border-gray-300"
              />
            </td>
            <td>
              <div class="flex flex-col gap-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-black/80 text-sm sm:text-base font-semibold whitespace-nowrap">{{ item.nameExam }}</span>
                  <span
                    v-if="(item.variantCount || 1) > 1"
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap"
                  >
                    {{ item.variantCount }} mã đề
                  </span>
                  <span
                    v-if="(item.runningSessionCount || 0) > 0"
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap"
                    :title="item.deleteBlockedReason"
                  >
                    Đang thi ({{ item.runningSessionCount }} ca)
                  </span>
                  <span
                    v-else-if="(item.upcomingSessionCount || 0) > 0"
                    class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"
                    :title="item.deleteBlockedReason"
                  >
                    Sắp thi ({{ item.upcomingSessionCount }} ca)
                  </span>
                  <span
                    v-else-if="(item.sessionCount || 0) > 0"
                    class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap"
                  >
                    Đã dùng ({{ item.sessionCount }} ca)
                  </span>
                </div>
                <span class="text-gray-400 text-[11px] sm:text-xs uppercase whitespace-nowrap">
                  Thời gian thi: {{ item.time }} • {{ item.questionCount }} câu{{ (item.variantCount || 1) > 1 ? '/mã' : '' }}
                  <template v-if="item.isArchived && item.archivedAt">
                    • Lưu trữ ngày {{ item.archivedAt }}
                  </template>
                </span>
              </div>
            </td>
            <td class="text-sm text-gray-600 font-normal whitespace-nowrap">{{ item.nameSubject }}</td>
            <td class="whitespace-nowrap">
              <span
                class="px-2.5 py-1 rounded-full text-[11px] uppercase font-semibold whitespace-nowrap"
                :class="
                  item.isArchived
                    ? 'bg-slate-100 text-slate-600'
                    : item.status === 'Xuất bản'
                      ? 'bg-green-100/80 text-green-700'
                      : 'bg-amber-100/80 text-amber-600'
                "
                >{{ item.status }}</span
              >
            </td>
            <td class="whitespace-nowrap">
              <div class="flex justify-end items-center gap-3">
                <template v-if="item.isArchived">
                  <button
                    type="button"
                    @click.stop="handleRestoreExam(item)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                    title="Khôi phục đề thi về danh sách hoạt động"
                  >
                    <Icon name="reload" size="14"></Icon>
                    <span>Khôi phục</span>
                  </button>
                  <button
                    v-if="item.canHardDelete"
                    type="button"
                    @click.stop="handleDeleteExam(item)"
                    class="text-gray-500 hover:text-red-500 transition-colors cursor-pointer"
                    title="Xóa vĩnh viễn đề thi"
                  >
                    <Icon name="trash" size="18"></Icon>
                  </button>
                </template>
                <template v-else>
                  <button
                    type="button"
                    @click.stop="router.push({ path: `/teacher/exam-manage/${item.id}`, query: { edit: '1' } })"
                    class="text-gray-500 hover:text-primary transition-colors cursor-pointer"
                    title="Chỉnh sửa đề thi"
                  >
                    <Icon name="edit" size="18"></Icon>
                  </button>
                  <button
                    type="button"
                    @click.stop="handleDeleteExam(item)"
                    :class="
                      (item.activeSessionCount || 0) > 0
                        ? 'text-gray-300 cursor-not-allowed'
                        : item.canArchive
                          ? 'text-amber-600 hover:text-amber-700 cursor-pointer'
                          : 'text-gray-500 hover:text-red-500 cursor-pointer'
                    "
                    class="transition-colors"
                    :title="
                      (item.activeSessionCount || 0) > 0
                        ? item.deleteBlockedReason || 'Đề đang gắn ca thi nên không thể xóa'
                        : item.canArchive
                          ? 'Lưu trữ đề thi (đã có lịch sử ca thi, bảo toàn điểm học sinh)'
                          : 'Xóa vĩnh viễn đề thi'
                    "
                  >
                    <Icon :name="item.canArchive ? 'archive' : 'trash'" size="18"></Icon>
                  </button>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PopupConfirm
      v-model="isOpen"
      variant="warning"
      :message="confirmModalMessage"
      :title="confirmModalTitle"
      @confirm="confirmDeleteExam"
    ></PopupConfirm>

    <!-- Tổng quan trang -->
    <div class="mt-6 sm:mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5">
      <div class="min-w-0 flex flex-col gap-1 sm:gap-2 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-200">
        <span class="text-sm sm:text-base text-gray-600">Tổng đề thi: </span>
        <span class="text-black/80 font-bold text-xl sm:text-2xl">{{ examStats.totalExams }}</span>
      </div>
      <div class="min-w-0 flex flex-col gap-1 sm:gap-2 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-200">
        <span class="text-sm sm:text-base text-gray-600">Phổ biến nhất: </span>
        <span class="text-black/80 font-bold text-lg sm:text-xl lg:text-2xl truncate" :title="examStats.mostPopularSubject">
          {{ examStats.mostPopularSubject }}
        </span>
      </div>
      <div class="min-w-0 flex flex-col gap-1 sm:gap-2 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-200">
        <span class="text-sm sm:text-base text-gray-600">Tổng số câu hỏi: </span>
        <span class="text-black/80 font-bold text-xl sm:text-2xl">{{ examStats.totalQuestions }}</span>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { useRouter } from 'vue-router'
import { computed, onMounted, ref, watch } from 'vue'
import {
  bulkDeleteExamsApi,
  deleteExamApi,
  getExamsApi,
  restoreExamApi,
  type ExamItemDto,
  type ExamStatsDto,
} from '@/api/exam.api'

const isOpen = ref(false)
const router = useRouter()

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

const searchQuery = ref('')
const activeArchiveTab = ref<'active' | 'archived'>('active')
const selecedSubject = ref('all')
const selecedStatus = ref('all')
const selecedSetting = ref('')
const isLoading = ref(false)
const selectedIds = ref<number[]>([])
const deletingExam = ref<ExamItemDto | null>(null)
const isBulkDeleting = ref(false)

watch(activeArchiveTab, () => {
  selectedIds.value = []
})

const activeExamsCount = computed(() => listExam.value.filter((e) => !e.isArchived).length)
const archivedExamsCount = computed(() => listExam.value.filter((e) => e.isArchived).length)

const listExam = ref<ExamItemDto[]>([])
const examStats = ref<ExamStatsDto>({
  totalExams: 0,
  mostPopularSubject: '-',
  totalQuestions: 0,
})

const fetchExams = async () => {
  isLoading.value = true
  try {
    const data = await getExamsApi()
    listExam.value = data.exams || []
    examStats.value = data.stats || {
      totalExams: 0,
      mostPopularSubject: '-',
      totalQuestions: 0,
    }
  } catch (error: any) {
    showToast('error', 'Tải dữ liệu thất bại', error.message || 'Không thể tải danh sách đề thi')
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchExams()
})

const listSubject = computed(() => {
  const uniqueSubjects = Array.from(
    new Set(listExam.value.map((e) => e.nameSubject).filter(Boolean)),
  )
  return [
    { key: 'all', name: 'Tất cả các môn' },
    ...uniqueSubjects.map((name) => ({ key: name, name })),
  ]
})

const listStatus = [
  { key: 'all', name: 'Tất cả' },
  { key: 'published', name: 'Xuất bản' },
  { key: 'draft', name: 'Bản nháp' },
]

const filteredExams = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return listExam.value.filter((item) => {
    const matchesArchiveTab =
      activeArchiveTab.value === 'archived' ? Boolean(item.isArchived) : !item.isArchived
    if (!matchesArchiveTab) return false
    if (selecedSubject.value !== 'all' && item.nameSubject !== selecedSubject.value) {
      return false
    }
    if (activeArchiveTab.value === 'active') {
      if (selecedStatus.value === 'published' && !item.isPublic) {
        return false
      }
      if (selecedStatus.value === 'draft' && item.isPublic) {
        return false
      }
    }
    if (q) {
      const matchName = item.nameExam.toLowerCase().includes(q)
      const matchSubj = item.nameSubject.toLowerCase().includes(q)
      if (!matchName && !matchSubj) return false
    }
    return true
  })
})

const resetFilters = () => {
  searchQuery.value = ''
  selecedSubject.value = 'all'
  selecedStatus.value = 'all'
  fetchExams()
}

const isAllSelected = computed(
  () =>
    filteredExams.value.length > 0 &&
    filteredExams.value.every((item) => selectedIds.value.includes(item.id)),
)

const toggleSelectAll = () => {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = filteredExams.value.map((item) => item.id)
  }
}

const toggleSelectOne = (id: number) => {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((item) => item !== id)
  } else {
    selectedIds.value.push(id)
  }
}

const listConfig = ref([
  { key: 'delete', name: 'Xóa / Lưu trữ mục đã chọn', icon: 'trash' },
])

const confirmModalTitle = computed(() => {
  if (isBulkDeleting.value) return 'Xóa / Lưu trữ đề thi đã chọn'
  if (deletingExam.value?.canArchive) return 'Lưu trữ đề thi'
  return 'Xóa vĩnh viễn đề thi'
})

const confirmModalMessage = computed(() => {
  if (isBulkDeleting.value) {
    return `Bạn muốn xử lý ${selectedIds.value.length} đề thi đã chọn? Đề chưa gắn ca thi sẽ bị xóa vĩnh viễn; đề đã có lịch sử ca thi kết thúc sẽ được chuyển sang mục Lưu trữ để bảo toàn điểm học sinh; đề đang/sắp thi sẽ tự động được giữ lại.`
  }
  const target = deletingExam.value
  if (!target) return ''
  if (target.canArchive) {
    return `Đề thi "${target.nameExam}" đã từng dùng cho ${target.sessionCount || 0} ca thi. Để bảo toàn điểm số và bài làm của học sinh, đề sẽ được chuyển vào mục Đã lưu trữ thay vì xóa vĩnh viễn. Tiếp tục?`
  }
  return `Bạn có chắc chắn muốn xóa vĩnh viễn đề thi "${target.nameExam}" không? Hành động này không thể hoàn tác.`
})

watch(selecedSetting, async (action) => {
  if (!action) return
  selecedSetting.value = ''
  if (selectedIds.value.length === 0) {
    showToast('warning', 'Chưa chọn đề thi', 'Vui lòng tích chọn ít nhất 1 đề thi!')
    return
  }
  if (action === 'delete') {
    isBulkDeleting.value = true
    deletingExam.value = null
    isOpen.value = true
  }
})

const handleDeleteExam = (item: ExamItemDto) => {
  if ((item.activeSessionCount || 0) > 0) {
    showToast(
      'warning',
      'Không thể xóa đề thi',
      item.deleteBlockedReason ||
        'Đề thi đang được dùng cho ca thi đang diễn ra hoặc sắp diễn ra.',
    )
    return
  }
  isBulkDeleting.value = false
  deletingExam.value = item
  isOpen.value = true
}

const handleRestoreExam = async (item: ExamItemDto) => {
  try {
    const res = await restoreExamApi(item.id)
    showToast('success', 'Đã khôi phục đề thi', res.message)
    await fetchExams()
  } catch (error: any) {
    showToast('error', 'Khôi phục thất bại', error.message || 'Không thể khôi phục đề thi')
  }
}

const handleExportExamsCsv = () => {
  const headers = ['STT', 'Tên đề thi', 'Môn học', 'Thời gian', 'Số câu hỏi', 'Trạng thái', 'Ngày tạo']
  const rows = filteredExams.value.map((e, idx) => [
    idx + 1,
    `"${e.nameExam.replace(/"/g, '""')}"`,
    `"${e.nameSubject.replace(/"/g, '""')}"`,
    e.time,
    e.questionCount,
    e.status,
    e.createdAt,
  ])
  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `danh-sach-de-thi-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  showToast('success', 'Thành công', 'Đã xuất danh sách đề thi ra file CSV!')
}

const confirmDeleteExam = async () => {
  try {
    if (isBulkDeleting.value) {
      const res = await bulkDeleteExamsApi(selectedIds.value)
      selectedIds.value = []
      showToast(
        res.skippedCount > 0 ? 'warning' : 'success',
        'Hoàn tất xử lý đề thi',
        res.message,
      )
    } else if (deletingExam.value !== null) {
      const target = deletingExam.value
      const res = await deleteExamApi(target.id)
      selectedIds.value = selectedIds.value.filter((id) => id !== target.id)
      showToast(
        'success',
        res.action === 'archived' ? 'Đã lưu trữ đề thi' : 'Đã xóa đề thi',
        res.message,
      )
      deletingExam.value = null
    }
    await fetchExams()
  } catch (error: any) {
    showToast('error', 'Thao tác thất bại', error.message || 'Không thể xóa đề thi')
  }
}
</script>
