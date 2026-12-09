<template>
  <div class="w-full h-full flex flex-col gap-5">
    <!-- Breadcrumb & Controls -->
    <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-2 text-xs text-gray-500 font-medium">
          <button
            type="button"
            @click="router.back()"
            class="hover:text-primary transition-colors cursor-pointer"
          >
            &larr; Quay lại
          </button>
          <span>/</span>
          <span class="text-gray-700 font-semibold">
            {{ mapData?.student.name || 'Học sinh' }}
          </span>
        </div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">
          Bản đồ năng lực học sinh
        </h1>
      </div>

      <div class="flex flex-wrap items-center gap-2 w-full lg:w-auto">
        <DropdownFilter
          v-if="studentSwitcherOptions.length > 1"
          v-model="selectedStudentIdModel"
          :list="studentSwitcherOptions"
          icon="user"
          button-class="p-2 rounded-lg h-[42px]"
          class="flex-1 sm:w-56"
        />
        <DropdownFilter
          v-model="selectedSubject"
          :list="subjectOptions"
          icon="book"
          button-class="p-2 rounded-lg h-[42px]"
          class="flex-1 sm:w-52"
        />
        <Button
          variant="secondary"
          customClass="w-[42px] h-[42px] p-0 flex items-center justify-center shrink-0"
          title="Tải lại"
          @click="fetchStudentMap"
        >
          <Icon name="reload" size="18" />
        </Button>
      </div>
    </div>

    <KnowledgeMapView
      :data="mapData"
      :isLoading="isLoading"
      :errorMsg="errorMsg"
      :isTeacherView="true"
      @refresh="fetchStudentMap"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import KnowledgeMapView from '@/components/shared/KnowledgeMapView.vue'
import { getTeacherStudentKnowledgeMapApi, type KnowledgeMapDto } from '@/api/knowledgeMap.api'

const route = useRoute()
const router = useRouter()

const mapData = ref<KnowledgeMapDto | null>(null)
const isLoading = ref(true)
const errorMsg = ref('')
const selectedSubject = ref('all')

const currentStudentId = computed(() => Number(route.params.id))

const subjectOptions = computed(() => [
  { key: 'all', name: 'Tất cả môn học' },
  ...(mapData.value?.availableSubjects || []).map((s) => ({
    key: String(s.id),
    name: s.name,
  })),
])

const studentSwitcherOptions = computed(() =>
  (mapData.value?.peerStudents || []).map((s) => ({
    key: String(s.id),
    name: s.name,
  })),
)

const selectedStudentIdModel = computed({
  get: () => String(currentStudentId.value || ''),
  set: (val: string) => {
    const nextId = Number(val)
    if (nextId > 0 && nextId !== currentStudentId.value) {
      selectedSubject.value = 'all'
      router.push(`/teacher/students/${nextId}/knowledge-map`)
    }
  },
})

const fetchStudentMap = async () => {
  const sid = currentStudentId.value
  if (!Number.isInteger(sid) || sid <= 0) {
    errorMsg.value = 'Mã học sinh không hợp lệ'
    isLoading.value = false
    return
  }
  isLoading.value = true
  errorMsg.value = ''
  try {
    mapData.value = await getTeacherStudentKnowledgeMapApi(sid, selectedSubject.value)
  } catch (err: any) {
    errorMsg.value = err.message || 'Không thể tải đánh giá năng lực học sinh'
  } finally {
    isLoading.value = false
  }
}

onMounted(fetchStudentMap)
watch([currentStudentId, selectedSubject], fetchStudentMap)
</script>
