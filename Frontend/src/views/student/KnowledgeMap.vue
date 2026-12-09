<template>
  <div class="w-full h-full flex flex-col gap-5">
    <!-- Top Header & Subject Filter -->
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">Bản đồ năng lực</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Phân tích năng lực theo chương, mức độ Bloom và gợi ý ôn tập.
        </p>
      </div>
      <div class="flex items-center gap-2 w-full sm:w-auto">
        <DropdownFilter
          v-model="selectedSubject"
          :list="subjectOptions"
          icon="book"
          button-class="p-2 rounded-lg h-[42px]"
          class="flex-1 sm:w-56"
        />
        <Button
          variant="secondary"
          customClass="w-[42px] h-[42px] p-0 flex items-center justify-center shrink-0"
          title="Tải lại"
          @click="fetchKnowledgeMap"
        >
          <Icon name="reload" size="18" />
        </Button>
      </div>
    </div>

    <KnowledgeMapView
      :data="mapData"
      :isLoading="isLoading"
      :errorMsg="errorMsg"
      :isTeacherView="false"
      @refresh="fetchKnowledgeMap"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import KnowledgeMapView from '@/components/shared/KnowledgeMapView.vue'
import { getStudentKnowledgeMapApi, type KnowledgeMapDto } from '@/api/knowledgeMap.api'

const mapData = ref<KnowledgeMapDto | null>(null)
const isLoading = ref(true)
const errorMsg = ref('')
const selectedSubject = ref('all')

const subjectOptions = computed(() => [
  { key: 'all', name: 'Tất cả môn học' },
  ...(mapData.value?.availableSubjects || []).map((s) => ({
    key: String(s.id),
    name: s.name,
  })),
])

const fetchKnowledgeMap = async () => {
  isLoading.value = true
  errorMsg.value = ''
  try {
    mapData.value = await getStudentKnowledgeMapApi(selectedSubject.value)
  } catch (err: any) {
    errorMsg.value = err.message || 'Không thể tải dữ liệu bản đồ năng lực'
  } finally {
    isLoading.value = false
  }
}

onMounted(fetchKnowledgeMap)
watch(selectedSubject, fetchKnowledgeMap)
</script>
