<template>
  <div class="w-full h-full flex flex-col gap-4 pb-8 sm:pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
      <router-link to="/teacher/class-manage" class="hover:text-primary transition-colors">
        Quản lý lớp học
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">
        Chi tiết lớp học{{ classDetail?.name ? `: ${classDetail.name}` : '' }}
      </span>
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400 shadow-sm">
      Đang tải thông tin lớp học...
    </div>

    <div
      v-else-if="loadError"
      class="bg-white rounded-2xl p-10 text-center border border-red-200 flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/teacher/class-manage')">
        Quay lại danh sách lớp học
      </Button>
    </div>

    <template v-else-if="classDetail">
      <!-- Header Banner -->
      <div
        class="w-full px-5 py-6 sm:px-8 sm:py-7 lg:px-10 lg:py-8 rounded-2xl sm:rounded-3xl bg-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow"
      >
        <div class="flex flex-col gap-2">
          <div class="text-xl sm:text-2xl font-bold text-primary">{{ classDetail.name }}</div>
          <div class="flex flex-wrap items-center gap-3 text-sm sm:text-base text-secondary">
            <div class="flex items-center gap-2">
              <span class="font-medium">Mã tham gia:</span>
              <span class="font-bold font-mono bg-white/80 px-2.5 py-0.5 rounded-lg text-primary border border-primary/20">
                {{ classDetail.code }}
              </span>
              <button
                type="button"
                @click="copyCode(classDetail.code)"
                class="p-1.5 rounded-lg bg-white/80 hover:bg-white text-primary transition-colors cursor-pointer"
                :title="copied ? 'Đã sao chép' : 'Sao chép mã'"
              >
                <Icon :name="copied ? 'check' : 'copy'" size="16" />
              </button>
            </div>
            <span class="hidden sm:inline text-primary/30">•</span>
            <div class="flex items-center gap-1.5 font-medium">
              <Icon name="group" size="18" />
              <span>Sĩ số: {{ classDetail.studentCount }} sinh viên</span>
            </div>
          </div>
        </div>
        <Button
          variant="primary"
          icon="calendar-check"
          @click="router.push('/teacher/session-manage')"
        >
          Tổ chức ca thi
        </Button>
      </div>

      <!-- Tabs & Search -->
      <div class="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mt-2">
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="activeTab = 'students'"
            :class="
              activeTab === 'students'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            "
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer"
          >
            Danh sách học sinh ({{ classDetail.students.length }})
          </button>
          <button
            type="button"
            @click="activeTab = 'sessions'"
            :class="
              activeTab === 'sessions'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            "
            class="px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer"
          >
            Ca thi đã giao ({{ classDetail.sessions.length }})
          </button>
        </div>

        <Search
          v-model="searchQuery"
          :placeholder="activeTab === 'students' ? 'Tìm kiếm học sinh...' : 'Tìm kiếm ca thi...'"
          class="w-full sm:w-72"
        />
      </div>

      <!-- Tab 1: Students -->
      <div v-if="activeTab === 'students'" class="flex flex-col gap-3">
        <!-- Thanh thao tác hàng loạt khi đã chọn học sinh -->
        <div
          v-if="selectedStudentIds.length > 0"
          class="px-4 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2.5"
        >
          <span class="text-xs sm:text-sm font-semibold text-blue-800">
            Đã chọn <strong>{{ selectedStudentIds.length }}</strong> học sinh
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="promptBulkRemoveStudents"
              :disabled="isBulkRemoving"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="user-minus" size="14" />
              <span>{{ isBulkRemoving ? 'Đang xóa...' : `Xóa khỏi lớp (${selectedStudentIds.length})` }}</span>
            </button>
            <button
              type="button"
              @click="selectedStudentIds = []"
              class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>

        <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-x-auto">
          <div v-if="filteredStudents.length === 0" class="py-12 text-center text-sm text-gray-400">
            {{ classDetail.students.length === 0 ? 'Chưa có học sinh nào tham gia lớp học này.' : 'Không tìm thấy học sinh phù hợp.' }}
          </div>
          <Table
            v-else
            v-model:selectedIds="selectedStudentIds"
            :listTitle="titleTableStudent"
            :listBody="filteredStudents"
          >
            <template #action="{ item }">
              <div class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  @click="router.push(`/teacher/students/${item.id}/knowledge-map`)"
                  class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer whitespace-nowrap"
                  title="Xem bản đồ năng lực học sinh"
                >
                  <Icon name="chart-trend" size="14" />
                  <span>Năng lực</span>
                </button>
                <button
                  type="button"
                  @click="promptRemoveStudent(item as TeacherClassStudentDto)"
                  class="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Xóa khỏi lớp"
                >
                  <Icon name="user-minus" size="18" />
                </button>
              </div>
            </template>
          </Table>
        </div>
      </div>

      <!-- Tab 2: Sessions -->
      <div v-else class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-x-auto">
        <div v-if="filteredSessions.length === 0" class="py-12 text-center text-sm text-gray-400">
          {{ classDetail.sessions.length === 0 ? 'Lớp học này chưa được giao ca thi nào.' : 'Không tìm thấy ca thi phù hợp.' }}
        </div>
        <Table v-else :listTitle="titleTableSession" :listBody="filteredSessions">
          <template #status="{ item }">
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
          </template>
          <template #action="{ item }">
            <button
              type="button"
              @click="router.push(`/teacher/session-manage/${item.id}`)"
              class="px-3 py-1 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer"
            >
              Theo dõi
            </button>
          </template>
        </Table>
      </div>
    </template>

    <PopupConfirm
      v-model="isOpenPopupConfirm"
      variant="warning"
      :title="isBulkRemoveMode ? 'Xóa nhiều học sinh khỏi lớp' : 'Xóa học sinh khỏi lớp'"
      :message="
        isBulkRemoveMode
          ? `Bạn có chắc chắn muốn xóa ${selectedStudentIds.length} học sinh đã chọn khỏi lớp học này không?`
          : `Bạn có chắc chắn muốn xóa học sinh &quot;${removingStudent?.name || ''}&quot; khỏi lớp học này không?`
      "
      @confirm="confirmRemoveStudent"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import Table from '@/components/custom/Table.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  getTeacherClassDetailApi,
  removeStudentFromClassApi,
  type TeacherClassDetailDto,
  type TeacherClassStudentDto,
} from '@/api/class.api'

const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const loadError = ref('')
const classDetail = ref<TeacherClassDetailDto | null>(null)
const activeTab = ref<'students' | 'sessions'>('students')
const searchQuery = ref('')
const copied = ref(false)
const selectedStudentIds = ref<number[]>([])
const isBulkRemoveMode = ref(false)
const isBulkRemoving = ref(false)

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

const titleTableStudent = ref([
  { title: 'Họ và tên', key: 'name' },
  { title: 'Email', key: 'email' },
  { title: 'Ngày tham gia', key: 'dateJoin' },
  { title: 'Thao tác', key: 'action', thClass: 'text-center', tdClass: 'text-center' },
])

const titleTableSession = ref([
  { title: 'Tên ca thi', key: 'name' },
  { title: 'Đề thi', key: 'examName' },
  { title: 'Ngày thi', key: 'date' },
  { title: 'Đã nộp', key: 'quantity', thClass: 'text-center', tdClass: 'text-center' },
  { title: 'Trạng thái', key: 'status' },
  { title: 'Thao tác', key: 'action', thClass: 'text-center', tdClass: 'text-center' },
])

const fetchClassDetail = async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    loadError.value = 'Mã lớp học không hợp lệ'
    isLoading.value = false
    return
  }

  isLoading.value = true
  loadError.value = ''
  try {
    classDetail.value = await getTeacherClassDetailApi(id)
    const validIds = new Set((classDetail.value?.students || []).map((s) => s.id))
    selectedStudentIds.value = selectedStudentIds.value.filter((sid) => validIds.has(sid))
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải chi tiết lớp học'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchClassDetail()
})

watch(
  () => route.params.id,
  () => {
    fetchClassDetail()
  },
)

const filteredStudents = computed(() => {
  const list = classDetail.value?.students || []
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(
    (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
  )
})

const filteredSessions = computed(() => {
  const list = classDetail.value?.sessions || []
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(
    (s) => s.name.toLowerCase().includes(q) || s.examName.toLowerCase().includes(q),
  )
})

const copyCode = async (code: string) => {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(code)
  }
  copied.value = true
  showToast('success', 'Đã sao chép', `Đã sao chép mã tham gia lớp: ${code}`)
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

const isOpenPopupConfirm = ref(false)
const removingStudent = ref<TeacherClassStudentDto | null>(null)

const promptRemoveStudent = (student: TeacherClassStudentDto) => {
  isBulkRemoveMode.value = false
  removingStudent.value = student
  isOpenPopupConfirm.value = true
}

const promptBulkRemoveStudents = () => {
  if (selectedStudentIds.value.length === 0) return
  isBulkRemoveMode.value = true
  removingStudent.value = null
  isOpenPopupConfirm.value = true
}

const confirmRemoveStudent = async () => {
  if (!classDetail.value) return
  if (isBulkRemoveMode.value) {
    if (selectedStudentIds.value.length === 0 || isBulkRemoving.value) return
    isBulkRemoving.value = true
    try {
      const idsToRemove = [...selectedStudentIds.value]
      const results = await Promise.allSettled(
        idsToRemove.map((sid) => removeStudentFromClassApi(classDetail.value!.id, sid)),
      )
      const succeeded = results.filter((r) => r.status === 'fulfilled').length
      const failed = results.length - succeeded
      selectedStudentIds.value = []
      isBulkRemoveMode.value = false
      if (failed === 0) {
        showToast('success', 'Đã xóa', `Đã xóa ${succeeded} học sinh khỏi lớp.`)
      } else {
        showToast(
          'warning',
          'Hoàn tất một phần',
          `Đã xóa ${succeeded} học sinh, ${failed} học sinh không thể xóa.`,
        )
      }
      await fetchClassDetail()
    } catch (error: any) {
      showToast('error', 'Xóa thất bại', error.message || 'Không thể xóa học sinh')
    } finally {
      isBulkRemoving.value = false
    }
    return
  }

  if (!removingStudent.value) return
  try {
    await removeStudentFromClassApi(classDetail.value.id, removingStudent.value.id)
    showToast('success', 'Đã xóa', `Đã xóa học sinh "${removingStudent.value.name}" khỏi lớp.`)
    selectedStudentIds.value = selectedStudentIds.value.filter(
      (sid) => sid !== removingStudent.value?.id,
    )
    removingStudent.value = null
    await fetchClassDetail()
  } catch (error: any) {
    showToast('error', 'Xóa thất bại', error.message || 'Không thể xóa học sinh')
  }
}
</script>
