<template>
  <div class="w-full h-full flex flex-col pb-8 sm:pb-10">
    <!-- Toast Notification -->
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
    <div
      class="w-full flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4"
    >
      <div class="flex flex-col gap-0.5 sm:gap-1">
        <h1 class="text-xl sm:text-2xl lg:text-3xl font-bold text-primary-bg">Danh sách lớp học</h1>
        <p class="text-xs sm:text-sm text-gray-500">
          Tổng số lớp học:
          <span class="font-bold text-black/80">{{ listClasses.length }}</span>
        </p>
      </div>
      <Button
        class="w-full sm:w-auto text-xs sm:text-sm py-2.5 sm:py-3"
        icon="plus"
        @click="openCreateModal"
      >
        Tạo lớp học mới
      </Button>
    </div>

    <!-- Toolbar: Single-row on mobile -->
    <div class="mt-3.5 sm:mt-4 w-full flex items-center justify-between gap-1.5 sm:gap-3">
      <!-- Tìm kiếm -->
      <Search
        v-model="searchQuery"
        class="w-[30%] sm:flex-1"
        :placeholder="isMobile ? 'Tìm kiếm' : 'Tìm kiếm lớp học, mã lớp...'"
      />

      <!-- Lọc theo sĩ số -->
      <DropdownFilter
        class="sm:w-40 lg:w-44 shrink-0"
        icon="group"
        v-model="selectedSize"
        :list="listClassSize"
      />

      <!-- Sắp xếp -->
      <DropdownFilter
        class="sm:w-40 lg:w-44 shrink-0"
        icon="slider"
        v-model="selectedSort"
        :list="listSort"
      />

      <!-- Reload -->
      <Button
        variant="secondary"
        custom-class="w-[38px] h-[38px] sm:w-[42px] sm:h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center text-gray-600"
        @click="resetFilter"
        title="Tải lại"
      >
        <Icon name="reload" size="18"></Icon>
      </Button>
    </div>

    <!-- Pagination & count info -->
    <div
      class="mt-3.5 sm:mt-5 flex items-center justify-between gap-2 text-xs sm:text-sm text-gray-500 font-medium"
    >
      <div>
        Hiển thị <span class="font-bold text-black/80">{{ filteredClasses.length }}</span> trên tổng
        <span class="font-bold text-black/80">{{ listClasses.length }}</span> lớp học
      </div>
      <div>Trang <span class="font-bold text-black/80">1</span> / 1</div>
    </div>

    <!-- Loading state -->
    <div
      v-if="isLoading"
      class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6"
    >
      <div
        v-for="n in 3"
        :key="n"
        class="h-64 rounded-2xl border border-gray-100 bg-white p-5 animate-pulse flex flex-col justify-between"
      >
        <div class="h-20 bg-gray-100 rounded-xl"></div>
        <div class="space-y-2.5">
          <div class="h-4 bg-gray-100 rounded w-2/3"></div>
          <div class="h-3 bg-gray-100 rounded w-1/3"></div>
          <div class="h-10 bg-gray-100 rounded-xl"></div>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div
      v-else-if="filteredClasses.length === 0"
      class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 mt-4 shadow-sm"
    >
      <div
        class="w-12 h-12 rounded-full bg-gray-100 mx-auto flex items-center justify-center text-gray-400 mb-2"
      >
        <Icon :name="listClasses.length === 0 ? 'home-add' : 'search'" size="22" />
      </div>
      <p class="text-sm font-semibold text-gray-700">
        {{ listClasses.length === 0 ? 'Chưa có lớp học nào' : 'Không tìm thấy lớp học nào' }}
      </p>
      <p class="text-xs text-gray-400 mt-1">
        {{
          listClasses.length === 0
            ? 'Hãy tạo lớp học đầu tiên để bắt đầu quản lý sinh viên và ca thi'
            : 'Hãy thử tìm kiếm với từ khóa khác hoặc đặt lại bộ lọc'
        }}
      </p>
      <Button
        v-if="listClasses.length === 0"
        variant="primary"
        icon="plus"
        class="mt-4 mx-auto text-xs"
        @click="openCreateModal"
        >Tạo lớp học mới</Button
      >
      <Button v-else variant="secondary" class="mt-4 mx-auto text-xs" @click="resetFilter"
        >Đặt lại bộ lọc</Button
      >
    </div>

    <!-- Grid danh sách lớp học -->
    <div v-else class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
      <div
        v-for="item in filteredClasses"
        :key="item.id"
        class="group relative rounded-2xl overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 border border-gray-100 flex flex-col bg-white"
      >
        <!-- Action Buttons (Edit / Trash) -->
        <div
          class="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10"
        >
          <button
            type="button"
            class="w-8 h-8 inline-flex items-center justify-center shrink-0 rounded-lg bg-black/35 hover:bg-black/55 text-white transition-colors cursor-pointer"
            title="Chỉnh sửa lớp học"
            @click.stop="editClass(item.id)"
          >
            <Icon name="edit" size="16" />
          </button>
          <button
            type="button"
            class="w-8 h-8 inline-flex items-center justify-center shrink-0 rounded-lg bg-black/35 hover:bg-red-600 text-white transition-colors cursor-pointer"
            title="Xóa lớp học"
            @click.stop="deleteClass(item.id)"
          >
            <Icon name="trash" size="16" />
          </button>
        </div>

        <!-- Banner Header -->
        <div class="bg-secondary w-full h-24 sm:h-28 flex justify-center items-center shrink-0">
          <Icon name="education" color="white" size="64"></Icon>
        </div>

        <!-- Card Body -->
        <div class="p-4 sm:p-5 lg:p-6 flex flex-col flex-1 justify-between">
          <div>
            <h2
              class="text-base sm:text-lg font-bold text-black/85 truncate"
              :title="item.nameClass"
            >
              {{ item.nameClass }}
            </h2>
            <p class="text-xs text-gray-400 mt-0.5">Ngày tạo: {{ item.createdAt }}</p>

            <!-- Join Code Box -->
            <div
              class="mt-3.5 flex items-center justify-between bg-secondary/5 border border-secondary/10 rounded-xl py-2 px-3 sm:py-2.5 sm:px-3.5"
            >
              <div class="flex flex-col min-w-0">
                <span class="uppercase text-[10px] tracking-wider font-bold text-gray-500"
                  >Mã tham gia</span
                >
                <span
                  class="text-sm sm:text-base font-bold text-secondary tracking-wide truncate"
                  >{{ item.codeJoin }}</span
                >
              </div>
              <button
                type="button"
                @click="copyCode(item.codeJoin, item.id)"
                class="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-white shadow-xs text-secondary hover:bg-secondary hover:text-white transition-all cursor-pointer shrink-0"
                :title="copiedId === item.id ? 'Đã sao chép' : 'Sao chép mã'"
              >
                <Icon :name="copiedId === item.id ? 'check' : 'copy'" size="18" />
              </button>
            </div>
          </div>

          <!-- Bottom: Student count & Manage button -->
          <div
            class="flex items-center justify-between mt-4 sm:mt-5 pt-3 border-t border-gray-100 gap-2"
          >
            <div
              class="flex items-center gap-1.5 text-xs sm:text-sm text-gray-600 font-semibold truncate"
            >
              <Icon name="group" size="18" class="shrink-0 text-gray-500"></Icon>
              <span class="truncate">{{ item.quantity }} Sinh viên</span>
            </div>
            <button
              type="button"
              class="flex items-center gap-1 text-xs sm:text-sm text-secondary hover:text-primary font-bold cursor-pointer shrink-0 transition-colors"
              @click="toDetail(item.id)"
            >
              <span>Quản lý</span>
              <Icon name="arrow-right" size="18"></Icon>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal tạo lớp học -->
    <Popup
      v-model="isOpen"
      v-model:inputValue="nameClass"
      title="Tạo lớp học mới"
      desc="Nhập tên lớp học, hệ thống sẽ tự động sinh mã tham gia cho học sinh."
      icon="home-add"
      labelInput="Tên lớp học (bắt buộc)"
      placeholder="Ví dụ: Lập trình Web nâng cao - D18CNPM1"
      btnAcceptIcon="plus"
      @accept="handleCreateClass"
    />

    <!-- Modal sửa lớp học -->
    <Popup
      v-model="isOpenEditClass"
      v-model:inputValue="nameClassBefore"
      title="Sửa lớp học"
      desc="Cập nhật tên lớp học. Mã tham gia sẽ được giữ nguyên."
      icon="edit"
      labelInput="Tên lớp học mới"
      btnAcceptText="Lưu"
      @accept="handleSaveEdit"
    />

    <!-- Modal xác nhận xóa -->
    <PopupConfirm
      v-model="isOpenPopupConfirm"
      variant="warning"
      title="Xóa lớp học"
      :message="`Bạn chắc chắn muốn xóa lớp học ${deletingClassName}?`"
      @confirm="handleConfirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Search from '@/components/custom/Search.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import Icon from '@/components/custom/Icon.vue'
import Popup from '@/components/custom/Popup.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useWindowSize } from '@vueuse/core'
import {
  createClassApi,
  deleteClassApi,
  getTeacherClassesApi,
  updateClassApi,
  type TeacherClassDto,
} from '@/api/class.api'

const { width } = useWindowSize()
const isMobile = computed(() => {
  return width.value < 768
})

const router = useRouter()

const toDetail = (classId: number) => {
  router.push(`/teacher/class-manage/${classId}`)
}

interface Class {
  id: number
  nameClass: string
  quantity: number
  createdAt: string
  codeJoin: string
}

const formatCreatedAt = (isoString: string | null) => {
  if (!isoString) return ''
  return isoString.slice(0, 10)
}

const mapDtoToClass = (dto: TeacherClassDto): Class => ({
  id: dto.id,
  nameClass: dto.name,
  quantity: dto.student_count ?? 0,
  createdAt: formatCreatedAt(dto.created_at),
  codeJoin: dto.join_code || '',
})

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

const listClasses = ref<Class[]>([])
const isLoading = ref(false)
const isSubmitting = ref(false)

const fetchClasses = async () => {
  isLoading.value = true
  try {
    const data = await getTeacherClassesApi()
    listClasses.value = data.map(mapDtoToClass)
  } catch (error: any) {
    showToast('error', 'Tải dữ liệu thất bại', error.message || 'Không thể tải danh sách lớp học')
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchClasses()
})

const searchQuery = ref('')
const selectedSize = ref<string>('all')
const selectedSort = ref<string>('new')

const copiedId = ref<number | null>(null)

const copyCode = (code: string, id: number) => {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(code)
    copiedId.value = id
    setTimeout(() => {
      if (copiedId.value === id) {
        copiedId.value = null
      }
    }, 1500)
  }
}

const resetFilter = () => {
  searchQuery.value = ''
  selectedSize.value = 'all'
  selectedSort.value = 'new'
  fetchClasses()
}

const listClassSize = [
  { key: 'all', name: 'Tất cả' },
  { key: 'empty', name: 'Chưa có SV' },
  { key: 'under30', name: '1-30 SV' },
  { key: 'over30', name: 'Trên 30 SV' },
]

const listSort = [
  { key: 'new', name: 'Mới nhất' },
  { key: 'old', name: 'Cũ nhất' },
  { key: 'atoz', name: 'Tên (A-Z)' },
  { key: 'quantity', name: 'Sĩ số ↑' },
  { key: 'quantityreserved', name: 'Sĩ số ↓' },
]

const filteredClasses = computed(() => {
  let result = [...listClasses.value]

  // Filter by search
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    result = result.filter(
      (c) => c.nameClass.toLowerCase().includes(q) || c.codeJoin.toLowerCase().includes(q),
    )
  }

  // Filter by size
  if (selectedSize.value === 'empty') {
    result = result.filter((c) => c.quantity === 0)
  } else if (selectedSize.value === 'under30') {
    result = result.filter((c) => c.quantity > 0 && c.quantity <= 30)
  } else if (selectedSize.value === 'over30') {
    result = result.filter((c) => c.quantity > 30)
  }

  // Sort
  if (selectedSort.value === 'new') {
    result.sort((a, b) => b.id - a.id)
  } else if (selectedSort.value === 'old') {
    result.sort((a, b) => a.id - b.id)
  } else if (selectedSort.value === 'atoz') {
    result.sort((a, b) => a.nameClass.localeCompare(b.nameClass, 'vi'))
  } else if (selectedSort.value === 'quantity') {
    result.sort((a, b) => a.quantity - b.quantity)
  } else if (selectedSort.value === 'quantityreserved') {
    result.sort((a, b) => b.quantity - a.quantity)
  }

  return result
})

const isOpen = ref(false)
const isOpenEditClass = ref(false)
const isOpenPopupConfirm = ref(false)
const nameClass = ref('')
const nameClassBefore = ref('')
const deletingClassName = ref('')
const selectedClassId = ref<number | null>(null)

const openCreateModal = () => {
  nameClass.value = ''
  isOpen.value = true
}

const handleCreateClass = async () => {
  const trimmedName = nameClass.value.trim()
  if (!trimmedName) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập tên lớp học!')
    return
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    const created = await createClassApi(trimmedName)
    listClasses.value.unshift(mapDtoToClass(created))
    nameClass.value = ''
    isOpen.value = false
    showToast('success', 'Thành công', `Đã tạo lớp học "${created.name}" (Mã: ${created.join_code})`)
  } catch (error: any) {
    showToast('error', 'Tạo lớp thất bại', error.message || 'Không thể tạo lớp học')
  } finally {
    isSubmitting.value = false
  }
}

const deleteClass = (id: number) => {
  selectedClassId.value = id
  deletingClassName.value = listClasses.value.find((item) => item.id === id)?.nameClass || ''
  isOpenPopupConfirm.value = true
}

const handleConfirmDelete = async () => {
  if (!selectedClassId.value || isSubmitting.value) return

  const targetId = selectedClassId.value
  const targetName = deletingClassName.value
  isSubmitting.value = true
  try {
    await deleteClassApi(targetId)
    listClasses.value = listClasses.value.filter((item) => item.id !== targetId)
    selectedClassId.value = null
    deletingClassName.value = ''
    showToast('success', 'Đã xóa', `Đã xóa lớp học "${targetName}"`)
  } catch (error: any) {
    showToast('error', 'Xóa thất bại', error.message || 'Không thể xóa lớp học')
  } finally {
    isSubmitting.value = false
  }
}

const editClass = (id: number) => {
  selectedClassId.value = id
  nameClassBefore.value = listClasses.value.find((item) => item.id === id)?.nameClass || ''
  isOpenEditClass.value = true
}

const handleSaveEdit = async () => {
  const trimmedName = nameClassBefore.value.trim()
  if (!trimmedName) {
    showToast('warning', 'Thiếu thông tin', 'Tên lớp học không được để trống!')
    return
  }
  if (!selectedClassId.value || isSubmitting.value) return

  const targetId = selectedClassId.value
  isSubmitting.value = true
  try {
    const updated = await updateClassApi(targetId, trimmedName)
    const idx = listClasses.value.findIndex((item) => item.id === targetId)
    if (idx !== -1) {
      listClasses.value[idx] = mapDtoToClass(updated)
    }
    selectedClassId.value = null
    isOpenEditClass.value = false
    showToast('success', 'Đã cập nhật', `Đã đổi tên lớp thành "${updated.name}"`)
  } catch (error: any) {
    showToast('error', 'Cập nhật thất bại', error.message || 'Không thể cập nhật tên lớp')
  } finally {
    isSubmitting.value = false
  }
}
</script>
