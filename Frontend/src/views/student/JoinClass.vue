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

    <div class="w-full flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div class="flex flex-col gap-1">
        <span class="text-2xl sm:text-3xl font-semibold text-primary-bg">Danh sách lớp học</span>
        <span class="text-sm text-gray-500">
          Tổng số lớp học:
          <span class="font-semibold text-black/80">{{ filteredClasses.length }}</span>
        </span>
      </div>
      <Button class="w-full sm:w-auto" icon="plus" @click="openJoinModal">Tham gia lớp học</Button>
    </div>

    <div class="mt-4 w-full flex items-center justify-between gap-2 sm:gap-4">
      <Search v-model="searchQuery" class="flex-1 min-w-0" placeholder="Tìm kiếm lớp học, giáo viên..." />
      <DropdownFilter
        class="w-36 sm:w-48 shrink-0"
        icon="slider"
        v-model="selectedSort"
        :list="listSort"
      />
      <Button
        variant="secondary"
        custom-class="w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center"
        @click="resetFilters"
        title="Tải lại"
      >
        <Icon name="reload" size="20" />
      </Button>
    </div>

    <div v-if="isLoading" class="mt-8 bg-white rounded-2xl p-12 text-center text-sm text-gray-400 shadow-sm">
      Đang tải danh sách lớp học...
    </div>

    <!-- Empty State -->
    <div
      v-else-if="listClasses.length === 0"
      class="mt-10 bg-white rounded-3xl p-10 text-center shadow-sm border border-gray-100 flex flex-col items-center gap-3"
    >
      <div class="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center">
        <Icon name="community" size="30" />
      </div>
      <h2 class="text-lg font-bold text-gray-900">Bạn chưa tham gia lớp học nào</h2>
      <p class="text-sm text-gray-500 max-w-md">
        Nhập mã tham gia do giáo viên cung cấp để vào lớp học và nhận các ca thi trực tuyến.
      </p>
      <Button icon="plus" class="mt-2" @click="openJoinModal">Tham gia lớp học ngay</Button>
    </div>

    <div
      v-else-if="filteredClasses.length === 0"
      class="mt-8 bg-white rounded-2xl p-10 text-center text-sm text-gray-400 shadow-sm"
    >
      Không tìm thấy lớp học phù hợp.
    </div>

    <!-- Class Cards Grid -->
    <div v-else class="mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      <div
        v-for="item in filteredClasses"
        :key="item.id"
        @click="router.push(`/student/join-class/${item.id}`)"
        class="group bg-white rounded-2xl border border-gray-200 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 overflow-hidden cursor-pointer flex flex-col"
      >
        <div class="h-24 bg-gradient-to-r from-primary to-sky-500 p-4 flex items-start justify-between">
          <span class="px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-semibold backdrop-blur-xs">
            {{ item.quantitySession }} ca thi
          </span>
          <span class="px-2.5 py-1 rounded-lg bg-white/90 text-primary text-xs font-bold font-mono">
            {{ item.code }}
          </span>
        </div>

        <div class="p-5 flex-1 flex flex-col gap-3">
          <div>
            <h3 class="text-lg font-bold text-gray-900 group-hover:text-primary transition-colors line-clamp-1">
              {{ item.nameClass }}
            </h3>
            <p class="text-xs text-gray-500 mt-0.5">Ngày tham gia: {{ item.joinDate }}</p>
          </div>

          <div class="flex items-center gap-2 text-sm text-gray-700">
            <Icon name="user" size="16" class="text-primary shrink-0" />
            <span class="truncate">GV: <strong>{{ item.nameTeacher }}</strong></span>
          </div>

          <div class="mt-auto pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <div class="text-gray-400">Ca thi gần nhất</div>
              <div class="font-semibold text-gray-800 truncate">{{ item.nameSessionRecent }}</div>
            </div>
            <span
              v-if="item.statusSessionRecent"
              class="px-2 py-0.5 rounded-full font-semibold shrink-0"
              :class="{
                'bg-green-100 text-green-700': item.statusSessionRecent === 'Đang diễn ra',
                'bg-amber-100 text-amber-700': item.statusSessionRecent === 'Sắp diễn ra',
                'bg-gray-100 text-gray-600': item.statusSessionRecent === 'Đã kết thúc',
              }"
            >
              {{ item.statusSessionRecent }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Join Class Modal -->
    <Popup
      v-model="isOpen"
      v-model:inputValue="codeJoin"
      title="Tham gia lớp học"
      desc="Nhập mã tham gia do giáo viên cung cấp để vào lớp học."
      icon="community"
      labelInput="Mã tham gia (bắt buộc)"
      placeholder="Ví dụ: ABC123"
      :btnAcceptText="isJoining ? 'Đang xử lý...' : 'Tham gia'"
      @accept="handleJoinClass"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import Popup from '@/components/custom/Popup.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  getStudentClassesApi,
  joinStudentClassApi,
  type StudentClassDto,
} from '@/api/student.api'

const router = useRouter()

const isLoading = ref(true)
const isJoining = ref(false)
const isOpen = ref(false)
const codeJoin = ref('')
const searchQuery = ref('')
const selectedSort = ref('new')
const listClasses = ref<StudentClassDto[]>([])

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

const listSort = [
  { key: 'new', name: 'Mới tham gia' },
  { key: 'old', name: 'Cũ nhất' },
  { key: 'atoz', name: 'Tên A-Z' },
]

const fetchClasses = async () => {
  isLoading.value = true
  try {
    listClasses.value = await getStudentClassesApi()
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải danh sách lớp học')
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchClasses()
})

const filteredClasses = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const filtered = listClasses.value.filter((c) => {
    if (!q) return true
    return (
      c.nameClass.toLowerCase().includes(q) ||
      c.nameTeacher.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q)
    )
  })
  const sorted = [...filtered]
  if (selectedSort.value === 'old') {
    sorted.sort((a, b) => (a.joinedAt || '').localeCompare(b.joinedAt || ''))
  } else if (selectedSort.value === 'atoz') {
    sorted.sort((a, b) => a.nameClass.localeCompare(b.nameClass, 'vi'))
  } else {
    sorted.sort((a, b) => (b.joinedAt || '').localeCompare(a.joinedAt || ''))
  }
  return sorted
})

const resetFilters = () => {
  searchQuery.value = ''
  selectedSort.value = 'new'
  fetchClasses()
}

const openJoinModal = () => {
  codeJoin.value = ''
  isOpen.value = true
}

const handleJoinClass = async () => {
  if (!codeJoin.value.trim()) {
    showToast('warning', 'Thiếu mã lớp', 'Vui lòng nhập mã tham gia lớp học!')
    return
  }
  if (isJoining.value) return
  isJoining.value = true
  try {
    const joined = await joinStudentClassApi(codeJoin.value.trim())
    isOpen.value = false
    codeJoin.value = ''
    showToast('success', 'Thành công', `Đã tham gia lớp "${joined.nameClass}"!`)
    await fetchClasses()
  } catch (error: any) {
    showToast('error', 'Tham gia thất bại', error.message || 'Mã lớp không hợp lệ')
  } finally {
    isJoining.value = false
  }
}
</script>
