<template>
  <div class="w-full h-full pb-8 sm:pb-10">
    <div class="w-full flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div class="flex flex-col gap-1">
        <span class="text-2xl sm:text-3xl font-semibold text-primary-bg">Ca thi của tôi</span>
        <span class="text-sm text-gray-500">
          Tổng số ca thi:
          <span class="font-semibold text-black/80">{{ filteredSessions.length }}</span>
        </span>
      </div>

      <!-- View Mode Switcher -->
      <div class="flex items-center bg-white border border-gray-200 rounded-xl p-1">
        <button
          type="button"
          @click="activeTab = 'list'"
          :class="activeTab === 'list' ? 'bg-primary text-white' : 'text-gray-500 hover:text-gray-800'"
          class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Icon name="list" size="16" />
          <span>Thẻ</span>
        </button>
        <button
          type="button"
          @click="activeTab = 'table'"
          :class="activeTab === 'table' ? 'bg-primary text-white' : 'text-gray-500 hover:text-gray-800'"
          class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Icon name="table" size="16" />
          <span>Bảng</span>
        </button>
      </div>
    </div>

    <!-- Toolbar -->
    <div class="mt-4 w-full flex items-center justify-between gap-2 sm:gap-4">
      <Search v-model="searchQuery" class="flex-1 min-w-0" placeholder="Tìm kiếm ca thi, lớp học..." />
      <DropdownFilter
        class="w-36 sm:w-48 shrink-0"
        icon="slider"
        v-model="selectedStatus"
        :list="listStatus"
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

    <div v-if="isLoading" class="mt-8 bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải danh sách ca thi...
    </div>

    <div
      v-else-if="filteredSessions.length === 0"
      class="mt-8 bg-white rounded-2xl p-12 text-center text-sm text-gray-400 shadow-sm"
    >
      {{ listSession.length === 0 ? 'Bạn chưa có ca thi nào được giao.' : 'Không tìm thấy ca thi phù hợp.' }}
    </div>

    <!-- Card View -->
    <div
      v-else-if="activeTab === 'list'"
      class="mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
    >
      <div
        v-for="item in filteredSessions"
        :key="item.id"
        @click="router.push(`/student/my-sessions/${item.id}`)"
        class="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs hover:shadow-md hover:border-primary/40 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col gap-3"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
            <Icon name="calendar-alt" size="20" />
          </div>
          <span
            class="px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap"
            :class="{
              'bg-green-100 text-green-700': item.status === 'ongoing',
              'bg-amber-100 text-amber-700': item.status === 'upcoming',
              'bg-gray-100 text-gray-600': item.status === 'finished',
            }"
          >
            {{ item.statusLabel }}
          </span>
        </div>

        <div>
          <h3 class="font-bold text-base text-gray-900 line-clamp-1">{{ item.nameSession }}</h3>
          <p class="text-xs text-gray-500 mt-0.5">{{ item.nameClass }}</p>
        </div>

        <div class="text-xs text-gray-600 space-y-1 pt-2 border-t border-gray-100">
          <div>Bắt đầu: <strong>{{ item.startAt }}</strong></div>
          <div>Kết thúc: <strong>{{ item.finishAt }}</strong></div>
          <div class="flex items-center justify-between pt-1">
            <span>Thời lượng: <strong>{{ item.time }} phút</strong></span>
            <span>
              Lượt làm:
              <strong>
                {{
                  item.isUnlimitedAttempts || item.maxAttempts === 0
                    ? `${item.attemptsUsed} / Không giới hạn`
                    : `${item.attemptsUsed}/${item.maxAttempts}`
                }}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Table View -->
    <div v-else class="mt-6 bg-white rounded-2xl border border-gray-200 shadow-xs overflow-x-auto">
      <table class="w-full min-w-[700px] text-left text-sm">
        <thead class="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-200">
          <tr class="[&>th]:px-4 [&>th]:py-3">
            <th>Tên ca thi</th>
            <th>Lớp học</th>
            <th>Bắt đầu</th>
            <th>Thời lượng</th>
            <th class="text-center">Lượt làm</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in filteredSessions"
            :key="item.id"
            @click="router.push(`/student/my-sessions/${item.id}`)"
            class="border-b border-gray-100 hover:bg-gray-50 cursor-pointer [&>td]:px-4 [&>td]:py-3"
          >
            <td class="font-semibold text-gray-900">{{ item.nameSession }}</td>
            <td class="text-gray-600">{{ item.nameClass }}</td>
            <td class="text-gray-600">{{ item.startAt }}</td>
            <td class="text-gray-600">{{ item.time }} phút</td>
            <td class="text-center font-medium">
              {{
                item.isUnlimitedAttempts || item.maxAttempts === 0
                  ? `${item.attemptsUsed} / Không giới hạn`
                  : `${item.attemptsUsed}/${item.maxAttempts}`
              }}
            </td>
            <td>
              <span
                class="px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap"
                :class="{
                  'bg-green-100 text-green-700': item.status === 'ongoing',
                  'bg-amber-100 text-amber-700': item.status === 'upcoming',
                  'bg-gray-100 text-gray-600': item.status === 'finished',
                }"
              >
                {{ item.statusLabel }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import { getStudentSessionsApi, type StudentSessionItemDto } from '@/api/student.api'

const router = useRouter()

const isLoading = ref(true)
const activeTab = ref<'list' | 'table'>('list')
const searchQuery = ref('')
const selectedStatus = ref('all')
const listSession = ref<StudentSessionItemDto[]>([])

const listStatus = [
  { key: 'all', name: 'Tất cả trạng thái' },
  { key: 'upcoming', name: 'Sắp diễn ra' },
  { key: 'ongoing', name: 'Đang diễn ra' },
  { key: 'finished', name: 'Đã kết thúc' },
]

const fetchSessions = async () => {
  isLoading.value = true
  try {
    listSession.value = await getStudentSessionsApi()
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchSessions()
})

const filteredSessions = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return listSession.value.filter((s) => {
    if (selectedStatus.value !== 'all' && s.status !== selectedStatus.value) return false
    if (q) {
      return (
        s.nameSession.toLowerCase().includes(q) ||
        s.nameClass.toLowerCase().includes(q) ||
        s.examName.toLowerCase().includes(q)
      )
    }
    return true
  })
})

const resetFilters = () => {
  searchQuery.value = ''
  selectedStatus.value = 'all'
  fetchSessions()
}
</script>
