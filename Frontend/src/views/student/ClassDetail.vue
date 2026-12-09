<template>
  <div class="w-full h-full flex flex-col gap-5 pb-10">
    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
      <router-link to="/student/join-class" class="hover:text-primary transition-colors">
        Danh sách lớp học
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">
        Chi tiết: {{ classDetail?.nameClass || '...' }}
      </span>
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải thông tin lớp học...
    </div>

    <div
      v-else-if="loadError"
      class="bg-white rounded-2xl p-10 text-center border border-red-200 flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/student/join-class')">
        Quay lại danh sách lớp
      </Button>
    </div>

    <template v-else-if="classDetail">
      <!-- Class Info Banner -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 sm:p-6 flex flex-col lg:flex-row justify-between gap-5">
        <div class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Đang tham gia
            </span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-gray-100 text-gray-700">
              Mã lớp: {{ classDetail.code }}
            </span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 text-blue-700">
              Sĩ số: {{ classDetail.students.length }} học sinh
            </span>
          </div>
          <h1 class="text-xl sm:text-2xl font-extrabold text-gray-900">{{ classDetail.nameClass }}</h1>
          <div class="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-gray-500">
            <span>Ngày tham gia: <strong class="text-gray-800">{{ classDetail.joinDate }}</strong></span>
            <span>•</span>
            <span>Số ca thi: <strong class="text-gray-800">{{ classDetail.quantitySession }} bài thi</strong></span>
          </div>
        </div>

        <div class="flex items-center gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200 self-start lg:self-center">
          <div class="w-11 h-11 rounded-full bg-primary text-white font-bold flex items-center justify-center shrink-0">
            {{ getInitials(classDetail.nameTeacher) }}
          </div>
          <div class="min-w-0">
            <div class="text-xs text-gray-500">Giáo viên phụ trách</div>
            <div class="font-bold text-sm text-gray-900 truncate">{{ classDetail.nameTeacher }}</div>
            <div class="text-xs text-gray-500 truncate">{{ classDetail.teacherEmail }}</div>
          </div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div class="flex border-b border-gray-200 px-4 pt-3 gap-2">
          <button
            type="button"
            @click="activeTab = 'sessions'"
            :class="
              activeTab === 'sessions'
                ? 'border-b-2 border-primary text-primary font-bold'
                : 'text-gray-500 hover:text-gray-800 font-medium'
            "
            class="px-4 py-2.5 text-sm transition-colors cursor-pointer"
          >
            Ca thi của lớp ({{ classDetail.sessions.length }})
          </button>
          <button
            type="button"
            @click="activeTab = 'students'"
            :class="
              activeTab === 'students'
                ? 'border-b-2 border-primary text-primary font-bold'
                : 'text-gray-500 hover:text-gray-800 font-medium'
            "
            class="px-4 py-2.5 text-sm transition-colors cursor-pointer"
          >
            Danh sách học sinh ({{ classDetail.students.length }})
          </button>
        </div>

        <!-- Tab Sessions -->
        <div v-if="activeTab === 'sessions'" class="p-5">
          <div v-if="classDetail.sessions.length === 0" class="py-10 text-center text-sm text-gray-400">
            Lớp học này chưa có ca thi nào.
          </div>
          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              v-for="session in classDetail.sessions"
              :key="session.id"
              class="p-4 rounded-xl border border-gray-200 hover:border-primary/40 transition-all flex flex-col gap-3"
            >
              <div class="flex items-start justify-between gap-2">
                <h3 class="font-bold text-gray-900 text-base">{{ session.title }}</h3>
                <span
                  class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0"
                  :class="{
                    'bg-green-100 text-green-700': session.statusKey === 'ongoing',
                    'bg-amber-100 text-amber-700': session.statusKey === 'upcoming',
                    'bg-gray-100 text-gray-600': session.statusKey === 'finished',
                  }"
                >
                  {{ session.status }}
                </span>
              </div>

              <div class="text-xs text-gray-500 space-y-1">
                <div>Bắt đầu: <strong class="text-gray-700">{{ session.startTime }}</strong></div>
                <div>Thời gian: <strong class="text-gray-700">{{ session.duration }}</strong> • {{ session.questionCount }} câu hỏi</div>
              </div>

              <div class="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                <span v-if="session.myScore !== null" class="text-sm font-bold text-emerald-600">
                  Điểm: {{ session.myScore }} / 10
                </span>
                <span v-else class="text-xs text-gray-400">Chưa làm bài</span>

                <router-link
                  v-if="session.myResultId"
                  :to="`/student/results/${session.myResultId}`"
                  class="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  Xem kết quả
                </router-link>
                <router-link
                  v-else-if="session.statusKey === 'ongoing'"
                  :to="`/student/my-sessions/${session.id}`"
                  class="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors"
                >
                  Vào thi ngay
                </router-link>
                <span v-else class="text-xs text-gray-400 font-medium">
                  {{ session.statusKey === 'upcoming' ? 'Chưa mở' : 'Đã đóng' }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab Students -->
        <div v-else class="p-5 space-y-4">
          <Search
            v-model="studentSearch"
            placeholder="Tìm kiếm học sinh theo tên, mã học sinh, email..."
            class="w-full sm:w-80"
          />

          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-200">
                <tr class="[&>th]:px-4 [&>th]:py-3">
                  <th class="w-14">STT</th>
                  <th>Học sinh</th>
                  <th>Mã học sinh</th>
                  <th>Ngày tham gia</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="filteredStudents.length === 0">
                  <td colspan="4" class="py-8 text-center text-gray-400">Không tìm thấy học sinh phù hợp.</td>
                </tr>
                <tr
                  v-for="(st, idx) in filteredStudents"
                  :key="st.id"
                  class="border-b border-gray-100 [&>td]:px-4 [&>td]:py-3"
                >
                  <td class="text-gray-500">{{ idx + 1 }}</td>
                  <td>
                    <div class="flex items-center gap-2.5">
                      <div class="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                        {{ getInitials(st.name) }}
                      </div>
                      <div>
                        <div class="font-semibold text-gray-900 flex items-center gap-1.5">
                          <span>{{ st.name }}</span>
                          <span
                            v-if="st.isCurrentUser"
                            class="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold"
                          >
                            Bạn
                          </span>
                        </div>
                        <div class="text-xs text-gray-500">{{ st.email }}</div>
                      </div>
                    </div>
                  </td>
                  <td class="font-mono text-xs text-gray-600">{{ st.studentCode }}</td>
                  <td class="text-gray-600">{{ st.joinDate }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import { getStudentClassDetailApi, type StudentClassDetailDto } from '@/api/student.api'

const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const loadError = ref('')
const classDetail = ref<StudentClassDetailDto | null>(null)
const activeTab = ref<'sessions' | 'students'>('sessions')
const studentSearch = ref('')

const getInitials = (name: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase()
}

const fetchDetail = async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    loadError.value = 'Mã lớp học không hợp lệ'
    isLoading.value = false
    return
  }
  isLoading.value = true
  loadError.value = ''
  try {
    classDetail.value = await getStudentClassDetailApi(id)
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải thông tin lớp học'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchDetail()
})

watch(
  () => route.params.id,
  () => {
    fetchDetail()
  },
)

const filteredStudents = computed(() => {
  const list = classDetail.value?.students || []
  const q = studentSearch.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q),
  )
})
</script>
