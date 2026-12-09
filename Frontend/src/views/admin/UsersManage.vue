<template>
  <div class="w-full h-full flex flex-col gap-4 sm:gap-5 pb-8 sm:pb-10">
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
      <div class="flex items-center gap-2">
        <span class="text-xl sm:text-2xl font-bold text-primary-bg">Quản lý người dùng</span>
        <span class="text-sm sm:text-base font-medium text-gray-500">
          ({{ filteredUsers.length }}/{{ listUser.length }})
        </span>
      </div>
    </div>

    <!-- Toolbar -->
    <div class="w-full flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 sm:gap-3">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <Search v-model="searchQuery" placeholder="Tìm kiếm tên, email..." class="flex-1 min-w-0" />
        <Button
          variant="secondary"
          customClass="lg:hidden h-[42px] px-3 shrink-0 mt-2 flex items-center justify-center"
          title="Xuất CSV"
          @click="handleExportCsv"
        >
          <Icon name="download" size="18" />
        </Button>
        <Button
          variant="secondary"
          customClass="lg:hidden w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center"
          @click="resetFilter"
          title="Tải lại"
        >
          <Icon name="reload" size="18" />
        </Button>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <DropdownFilter
          class="flex-1 sm:w-44 lg:w-44 shrink-0 min-w-0"
          icon="user"
          v-model="selectedRole"
          :list="listRole"
        />
        <DropdownFilter
          class="flex-1 sm:w-44 lg:w-44 shrink-0 min-w-0"
          icon="check-circle"
          v-model="selectedStatus"
          :list="listStatus"
        />
        <Button
          variant="secondary"
          icon="download"
          customClass="hidden lg:flex h-[42px] px-4 mt-2 shrink-0 whitespace-nowrap"
          @click="handleExportCsv"
        >
          Export CSV
        </Button>
        <Button
          variant="secondary"
          customClass="hidden lg:flex w-[42px] h-[42px] p-0 shrink-0 mt-2 items-center justify-center"
          @click="resetFilter"
          title="Tải lại"
        >
          <Icon name="reload" size="20" />
        </Button>
      </div>
    </div>

    <!-- Table -->
    <div v-if="isLoading" class="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-400">
      Đang tải danh sách người dùng...
    </div>
    <div v-else-if="filteredUsers.length === 0" class="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-400">
      Không tìm thấy người dùng phù hợp
    </div>
    <div v-else class="w-full overflow-x-auto bg-white rounded-2xl shadow-sm border border-gray-200">
      <Table :listTitle="titletable" :listBody="filteredUsers">
        <template #role="{ item }">
          <span
            class="px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap"
            :class="
              item.role === 'teacher'
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            "
          >
            {{ item.role === 'teacher' ? 'Giáo viên' : 'Học sinh' }}
          </span>
        </template>
        <template #status="{ item }">
          <span
            class="px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap"
            :class="
              item.is_active
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-600 border border-red-200'
            "
          >
            {{ item.is_active ? 'Hoạt động' : 'Bị khóa' }}
          </span>
        </template>
        <template #action="{ item }">
          <div class="flex items-center justify-center gap-1.5">
            <button
              type="button"
              @click="openDetailModal(item as AdminUserDto)"
              class="p-1.5 rounded-lg text-gray-500 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              title="Xem chi tiết"
            >
              <Icon name="eye" size="18" />
            </button>
            <button
              type="button"
              @click="openResetPasswordModal(item as AdminUserDto)"
              class="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
              title="Đặt lại mật khẩu"
            >
              <Icon name="key" size="18" />
            </button>
            <button
              type="button"
              @click="promptToggleStatus(item as AdminUserDto)"
              class="p-1.5 rounded-lg transition-colors cursor-pointer"
              :class="
                item.is_active
                  ? 'text-gray-500 hover:text-red-600 hover:bg-red-50'
                  : 'text-emerald-600 hover:bg-emerald-50'
              "
              :title="item.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'"
            >
              <Icon :name="item.is_active ? 'lock' : 'check-circle'" size="18" />
            </button>
          </div>
        </template>
      </Table>
    </div>

    <!-- Confirm Lock / Unlock -->
    <PopupConfirm
      v-model="isOpenPopupConfirm"
      variant="warning"
      :title="targetUser?.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'"
      :message="
        targetUser?.is_active
          ? `Bạn có chắc chắn muốn khóa tài khoản ${targetUser?.name} (${targetUser?.email})?`
          : `Bạn có chắc chắn muốn mở khóa tài khoản ${targetUser?.name} (${targetUser?.email})?`
      "
      @confirm="confirmToggleStatus"
    />

    <!-- Detail User Popup -->
    <Popup
      v-model="isDetailModalOpen"
      title="Thông tin người dùng"
      width="480px"
      icon="user-id-card"
      btnAcceptText="Đóng"
      @accept="isDetailModalOpen = false"
    >
      <template #custom-body>
        <div v-if="detailUser" class="p-5 sm:p-6 space-y-3 text-sm">
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Họ và tên</span>
            <span class="font-semibold text-gray-900">{{ detailUser.name }}</span>
          </div>
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Email</span>
            <span class="font-medium text-gray-800">{{ detailUser.email }}</span>
          </div>
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Số điện thoại</span>
            <span class="font-medium text-gray-800">{{ detailUser.phone || 'Chưa cập nhật' }}</span>
          </div>
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Vai trò</span>
            <span class="font-semibold text-primary">
              {{ detailUser.role === 'teacher' ? 'Giáo viên' : 'Học sinh' }}
            </span>
          </div>
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Trạng thái</span>
            <span :class="detailUser.is_active ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'">
              {{ detailUser.is_active ? 'Đang hoạt động' : 'Đã bị khóa' }}
            </span>
          </div>
          <div class="flex justify-between py-2 border-b border-gray-100">
            <span class="text-gray-500">Ngày tham gia</span>
            <span class="font-medium text-gray-800">{{ detailUser.datejoin || '-' }}</span>
          </div>
          <div class="grid grid-cols-2 gap-3 pt-2">
            <div class="p-3 rounded-xl bg-gray-50 border border-gray-200 text-center">
              <div class="text-xs text-gray-500">
                {{ detailUser.role === 'teacher' ? 'Lớp giảng dạy' : 'Lớp tham gia' }}
              </div>
              <div class="text-lg font-bold text-gray-900 mt-0.5">{{ detailUser.stats.classesCount }}</div>
            </div>
            <div class="p-3 rounded-xl bg-gray-50 border border-gray-200 text-center">
              <div class="text-xs text-gray-500">
                {{ detailUser.role === 'teacher' ? 'Đề thi đã tạo' : 'Lượt thi đã làm' }}
              </div>
              <div class="text-lg font-bold text-gray-900 mt-0.5">
                {{ detailUser.role === 'teacher' ? detailUser.stats.examsCount : detailUser.stats.sessionsCount }}
              </div>
            </div>
          </div>
        </div>
      </template>
    </Popup>

    <!-- Reset Password Popup -->
    <Popup
      v-model="isResetModalOpen"
      title="Đặt lại mật khẩu"
      :desc="targetUser ? `Tài khoản: ${targetUser.email}` : ''"
      width="460px"
      icon="key"
      btnAcceptText="Xác nhận đặt lại"
      @accept="confirmResetPassword"
    >
      <template #custom-body>
        <div class="p-5 sm:p-6 space-y-3">
          <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700">
            Mật khẩu mới (để trống để tự sinh ngẫu nhiên)
          </label>
          <Input
            v-model="resetPasswordInput"
            placeholder="≥ 12 ký tự gồm chữ hoa, thường, số, ký tự đặc biệt..."
          />
          <PasswordStrengthMeter
            :password="resetPasswordInput"
            :role="targetUser?.role || 'student'"
          />
        </div>
      </template>
    </Popup>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Table from '@/components/custom/Table.vue'
import Popup from '@/components/custom/Popup.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import Input from '@/components/custom/Input.vue'
import PasswordStrengthMeter from '@/components/custom/PasswordStrengthMeter.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import { validatePasswordByRole } from '@/utils/passwordPolicy'
import {
  getAdminUsersApi,
  resetAdminUserPasswordApi,
  toggleAdminUserStatusApi,
  type AdminUserDto,
} from '@/api/admin.api'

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

const isLoading = ref(true)
const searchQuery = ref('')
const selectedRole = ref('all')
const selectedStatus = ref('all')
const listUser = ref<AdminUserDto[]>([])

const listRole = [
  { key: 'all', name: 'Tất cả vai trò' },
  { key: 'student', name: 'Học sinh' },
  { key: 'teacher', name: 'Giáo viên' },
]

const listStatus = [
  { key: 'all', name: 'Tất cả trạng thái' },
  { key: 'online', name: 'Hoạt động' },
  { key: 'offline', name: 'Bị khóa' },
]

const titletable = ref([
  { title: 'Người dùng', key: 'name' },
  { title: 'Email', key: 'email' },
  { title: 'Vai trò', key: 'role' },
  { title: 'Trạng thái', key: 'status' },
  { title: 'Ngày tham gia', key: 'datejoin' },
  { title: 'Thao tác', key: 'action', thClass: 'text-center', tdClass: 'text-center' },
])

const fetchUsers = async () => {
  isLoading.value = true
  try {
    listUser.value = await getAdminUsersApi()
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải danh sách người dùng')
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchUsers()
})

const filteredUsers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return listUser.value.filter((item) => {
    if (selectedRole.value !== 'all' && item.role !== selectedRole.value) return false
    if (selectedStatus.value !== 'all' && item.status !== selectedStatus.value) return false
    if (q) {
      const matchName = item.name.toLowerCase().includes(q)
      const matchEmail = item.email.toLowerCase().includes(q)
      if (!matchName && !matchEmail) return false
    }
    return true
  })
})

const resetFilter = () => {
  searchQuery.value = ''
  selectedRole.value = 'all'
  selectedStatus.value = 'all'
  fetchUsers()
}

// Actions
const isOpenPopupConfirm = ref(false)
const isDetailModalOpen = ref(false)
const isResetModalOpen = ref(false)
const targetUser = ref<AdminUserDto | null>(null)
const detailUser = ref<AdminUserDto | null>(null)
const resetPasswordInput = ref('')

const openDetailModal = (item: AdminUserDto) => {
  detailUser.value = item
  isDetailModalOpen.value = true
}

const openResetPasswordModal = (item: AdminUserDto) => {
  targetUser.value = item
  resetPasswordInput.value = ''
  isResetModalOpen.value = true
}

const promptToggleStatus = (item: AdminUserDto) => {
  targetUser.value = item
  isOpenPopupConfirm.value = true
}

const confirmToggleStatus = async () => {
  if (!targetUser.value) return
  try {
    const nextActive = !targetUser.value.is_active
    const updated = await toggleAdminUserStatusApi(targetUser.value.id, nextActive)
    const idx = listUser.value.findIndex((u) => u.id === updated.id)
    if (idx !== -1) listUser.value[idx] = updated
    showToast(
      'success',
      'Thành công',
      nextActive ? `Đã mở khóa tài khoản ${updated.email}` : `Đã khóa tài khoản ${updated.email}`,
    )
  } catch (error: any) {
    showToast('error', 'Thất bại', error.message || 'Không thể cập nhật trạng thái')
  }
}

const confirmResetPassword = async () => {
  if (!targetUser.value) return
  const trimmedPwd = resetPasswordInput.value.trim()
  if (trimmedPwd) {
    const pwdError = validatePasswordByRole(trimmedPwd, targetUser.value.role)
    if (pwdError) {
      showToast('warning', 'Mật khẩu chưa đạt yêu cầu', pwdError)
      return
    }
  }
  try {
    const res = await resetAdminUserPasswordApi(
      targetUser.value.id,
      resetPasswordInput.value.trim() || undefined,
    )
    isResetModalOpen.value = false
    showToast(
      'success',
      'Đã đặt lại mật khẩu',
      `Mật khẩu mới của ${res.email} là: ${res.newPassword}`,
    )
  } catch (error: any) {
    showToast('error', 'Thất bại', error.message || 'Không thể đặt lại mật khẩu')
  }
}

const handleExportCsv = () => {
  const headers = ['STT', 'Họ tên', 'Email', 'Vai trò', 'Trạng thái', 'Ngày tham gia']
  const rows = filteredUsers.value.map((u, idx) => [
    idx + 1,
    `"${u.name.replace(/"/g, '""')}"`,
    `"${u.email}"`,
    u.role === 'teacher' ? 'Giáo viên' : 'Học sinh',
    u.is_active ? 'Hoạt động' : 'Bị khóa',
    u.datejoin || '',
  ])
  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `danh-sach-nguoi-dung-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
</script>
