<template>
  <div class="w-full h-full flex flex-col gap-5 pb-12">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Breadcrumb & Actions -->
    <div class="flex flex-wrap items-center justify-between gap-3 no-print">
      <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
        <router-link to="/student/results" class="hover:text-primary transition-colors">
          Kết quả của tôi
        </router-link>
        <span>/</span>
        <span class="text-gray-800 font-semibold truncate">
          Chi tiết bài thi{{ resultData?.examInfo.title ? `: ${resultData.examInfo.title}` : '' }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="resultData"
          variant="primary"
          icon="chart-trend"
          @click="router.push('/student/knowledge-map')"
        >
          Bản đồ năng lực
        </Button>
        <Button
          v-if="resultData"
          variant="secondary"
          icon="flag"
          @click="openReportExamModal()"
        >
          Báo cáo đề thi
        </Button>
        <Button variant="secondary" icon="download" @click="handlePrint">In / Xuất PDF</Button>
        <Button variant="outline" @click="router.push('/student/results')">Trở lại danh sách</Button>
      </div>
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải chi tiết bài thi...
    </div>

    <div
      v-else-if="loadError"
      class="bg-white rounded-2xl p-10 text-center border border-red-200 flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/student/results')">
        Quay lại danh sách kết quả
      </Button>
    </div>

    <template v-else-if="resultData">
      <!-- Banner -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 sm:p-6 flex flex-col lg:flex-row justify-between gap-5">
        <div class="flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Đã hoàn thành
            </span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-mono bg-gray-100 text-gray-600">
              Mã ca: {{ resultData.examInfo.code }}
            </span>
            <span class="px-2.5 py-1 rounded-lg text-xs font-mono bg-gray-100 text-gray-600">
              Mã đề: {{ resultData.examInfo.examCode }}
            </span>
            <span
              class="px-2.5 py-1 rounded-full text-xs font-semibold border inline-flex items-center gap-1"
              :class="
                (resultData.examInfo.violationCount ?? 0) > 0
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              "
            >
              <Icon
                :name="(resultData.examInfo.violationCount ?? 0) > 0 ? 'warning' : 'check-shield'"
                size="13"
              />
              <span>
                {{
                  (resultData.examInfo.violationCount ?? 0) > 0
                    ? `Vi phạm: ${resultData.examInfo.violationCount} lần`
                    : 'Không vi phạm'
                }}
              </span>
            </span>
          </div>

          <h1 class="text-xl sm:text-2xl font-extrabold text-gray-900">{{ resultData.examInfo.title }}</h1>

          <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-gray-500">
            <span>Môn: <strong class="text-gray-800">{{ resultData.examInfo.subject }}</strong></span>
            <span>•</span>
            <span>Lớp: <strong class="text-gray-800">{{ resultData.examInfo.className }}</strong></span>
            <span>•</span>
            <span>GV: <strong class="text-gray-800">{{ resultData.examInfo.teacher }}</strong></span>
            <span>•</span>
            <span>Nộp bài: <strong class="text-gray-800">{{ resultData.examInfo.submittedAt }}</strong></span>
            <span>•</span>
            <span>Thời gian: <strong class="text-gray-800">{{ resultData.examInfo.duration }}</strong></span>
          </div>
        </div>

        <div class="flex flex-wrap sm:flex-nowrap items-stretch gap-3 shrink-0">
          <div
            class="px-5 py-4 rounded-2xl border flex flex-col items-center justify-center min-w-[130px] flex-1 sm:flex-none"
            :class="
              (resultData.examInfo.violationCount ?? 0) > 0
                ? 'bg-red-50/70 border-red-200'
                : 'bg-emerald-50/60 border-emerald-200'
            "
          >
            <div class="text-xs font-semibold uppercase text-gray-500">Số lần vi phạm</div>
            <div
              class="text-3xl font-extrabold mt-0.5 tabular-nums"
              :class="(resultData.examInfo.violationCount ?? 0) > 0 ? 'text-red-600' : 'text-emerald-600'"
            >
              {{ resultData.examInfo.violationCount ?? 0 }}
              <span class="text-sm font-semibold text-gray-400">lần</span>
            </div>
            <div
              class="text-xs font-semibold mt-1"
              :class="(resultData.examInfo.violationCount ?? 0) > 0 ? 'text-red-700' : 'text-emerald-700'"
            >
              {{
                (resultData.examInfo.violationCount ?? 0) > 3
                  ? 'Vượt giới hạn'
                  : (resultData.examInfo.violationCount ?? 0) > 0
                    ? 'Có cảnh báo'
                    : 'Hợp lệ'
              }}
            </div>
          </div>

          <div class="px-6 py-4 rounded-2xl bg-primary/5 border border-primary/20 flex flex-col items-center justify-center min-w-[140px] flex-1 sm:flex-none">
            <div class="text-xs font-semibold uppercase text-gray-500">Điểm số</div>
            <div class="text-3xl font-extrabold text-primary mt-0.5">
              {{ resultData.examInfo.score }} <span class="text-base font-semibold text-gray-400">/ 10</span>
            </div>
            <div class="text-xs font-semibold text-gray-700 mt-1">
              Xếp loại: {{ resultData.examInfo.grade }}
              <template v-if="resultData.examInfo.showAnswers"> ({{ accuracyPercent }}%)</template>
            </div>
          </div>
        </div>
      </div>

      <!-- Bảng xếp hạng học sinh (hiện ngay sau khi nộp bài: theo ca thi, tuần, tháng, điểm số & số bài hoàn thành) -->
      <StudentLeaderboardCard
        role="student"
        :sessionId="resultData.examInfo.sessionId"
        defaultPeriod="session"
        :maxPreviewRows="8"
      />

      <!-- Review Questions & Sidebar -->
      <div class="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-6 items-start">
        <div class="flex flex-col gap-4 min-w-0">
          <div
            v-if="!resultData.examInfo.showAnswers"
            class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-800 flex items-start gap-2.5"
          >
            <Icon name="clock" size="18" class="text-amber-600 shrink-0 mt-0.5" />
            <span>
              <template v-if="resultData.examInfo.answerViewMode === 'after_session_end' && resultData.examInfo.sessionEndTime">
                Đáp án đúng và kết quả chi tiết từng câu sẽ <strong>tự động hiển thị sau khi ca thi kết thúc lúc {{ resultData.examInfo.sessionEndTime }}</strong>. Hiện tại bạn chỉ có thể xem điểm tổng và phương án đã chọn.
              </template>
              <template v-else>
                Giáo viên hiện đang ẩn đáp án đúng và kết quả đúng/sai từng câu cho ca thi này. Bạn chỉ có thể xem điểm tổng và phương án đã chọn.
              </template>
            </span>
          </div>

          <div
            v-for="q in resultData.questions"
            :key="q.id"
            :id="`result-q-${q.questionNumber}`"
            class="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col gap-3.5 scroll-mt-20"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-bold text-gray-900">Câu {{ q.questionNumber }}</span>
                <span class="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                  {{ q.score }} điểm
                </span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  @click="openReportQuestionModal(q)"
                  class="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 text-xs font-semibold transition-colors cursor-pointer"
                  title="Báo lỗi câu hỏi hoặc sai đáp án"
                >
                  <Icon name="flag" size="13" />
                  <span>Báo lỗi</span>
                </button>
                <span
                  v-if="resultData.examInfo.showAnswers"
                  class="px-2.5 py-0.5 rounded-full text-xs font-bold"
                  :class="q.isCorrect ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'"
                >
                  {{ q.isCorrect ? 'Trả lời đúng' : 'Trả lời sai' }}
                </span>
                <span
                  v-else
                  class="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                  :class="q.selectedAnswer ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-500'"
                >
                  {{ q.selectedAnswer ? `Đã chọn ${q.selectedAnswer}` : 'Chưa trả lời' }}
                </span>
              </div>
            </div>

            <div class="font-semibold text-sm sm:text-base text-gray-900 whitespace-pre-line">
              {{ q.content }}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                v-for="opt in q.options"
                :key="opt.id"
                class="p-3 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm"
                :class="getOptionClass(q, opt.id)"
              >
                <span
                  class="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0"
                  :class="getOptionBadgeClass(q, opt.id)"
                >
                  {{ opt.id }}
                </span>
                <span class="flex-1 break-words">{{ opt.content }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Sticky Navigator -->
        <div class="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col gap-4 lg:sticky lg:top-4 no-print">
          <div class="flex items-center justify-between">
            <span class="font-bold text-gray-900">Sơ đồ bài làm</span>
            <span
              v-if="resultData.examInfo.showAnswers"
              class="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full"
            >
              {{ correctCount }}/{{ totalQuestions }} đúng
            </span>
            <span
              v-else
              class="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full"
            >
              {{ answeredCount }}/{{ totalQuestions }} đã làm
            </span>
          </div>

          <div class="grid grid-cols-5 gap-2">
            <button
              v-for="q in resultData.questions"
              :key="q.id"
              type="button"
              @click="scrollToQuestion(q.questionNumber)"
              :class="
                resultData.examInfo.showAnswers
                  ? q.isCorrect
                    ? 'bg-emerald-500 text-white border-emerald-600'
                    : 'bg-red-500 text-white border-red-600'
                  : q.selectedAnswer
                    ? 'bg-primary text-white border-primary'
                    : 'bg-gray-100 text-gray-500 border-gray-200'
              "
              class="aspect-square rounded-xl border text-xs font-bold flex items-center justify-center cursor-pointer"
            >
              {{ q.questionNumber }}
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Popup Báo cáo đề thi / câu hỏi (2 tab: Giáo viên & Hệ thống / Admin) -->
    <ReportModal
      v-model="isReportModalOpen"
      sourceType="exam_session"
      :sessionId="resultData?.examInfo.sessionId ?? null"
      :questionId="reportingQuestion?.id ?? null"
      :contextTitle="
        reportingQuestion
          ? `${resultData?.examInfo.title || 'Đề thi'} • Câu ${reportingQuestion.questionNumber}`
          : resultData?.examInfo.title || 'Báo cáo đề thi'
      "
      :questionPreview="reportingQuestion?.content || ''"
      @submitted="handleReportSubmitted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import ReportModal from '@/components/custom/ReportModal.vue'
import StudentLeaderboardCard from '@/components/shared/StudentLeaderboardCard.vue'
import { getStudentResultDetailApi, type StudentResultDetailDto } from '@/api/student.api'

const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const loadError = ref('')
const resultData = ref<StudentResultDetailDto | null>(null)
const isReportModalOpen = ref(false)
const reportingQuestion = ref<StudentResultDetailDto['questions'][number] | null>(null)

const toastState = ref({
  isOpen: false,
  type: 'success' as 'info' | 'success' | 'warning' | 'error',
  label: '',
  content: '',
})

const openReportExamModal = () => {
  reportingQuestion.value = null
  isReportModalOpen.value = true
}

const openReportQuestionModal = (q: StudentResultDetailDto['questions'][number]) => {
  reportingQuestion.value = q
  isReportModalOpen.value = true
}

const handleReportSubmitted = (message: string) => {
  toastState.value = {
    isOpen: true,
    type: 'success',
    label: 'Đã gửi báo cáo',
    content: message,
  }
}

const totalQuestions = computed(() => resultData.value?.questions.length || 0)
const correctCount = computed(
  () => resultData.value?.questions.filter((q) => q.isCorrect === true).length || 0,
)
const answeredCount = computed(
  () => resultData.value?.questions.filter((q) => Boolean(q.selectedAnswer)).length || 0,
)
const accuracyPercent = computed(() =>
  totalQuestions.value > 0 ? Math.round((correctCount.value / totalQuestions.value) * 100) : 0,
)

const getOptionClass = (q: StudentResultDetailDto['questions'][number], optId: string) => {
  if (!resultData.value?.examInfo.showAnswers) {
    if (q.selectedAnswer === optId) {
      return 'border-primary bg-primary/5 text-primary font-semibold'
    }
    return 'border-gray-200 bg-white text-gray-700'
  }
  if (q.correctAnswer === optId) {
    return 'border-emerald-500 bg-emerald-50/50 text-emerald-900 font-semibold'
  }
  if (q.selectedAnswer === optId) {
    return q.isCorrect
      ? 'border-emerald-500 bg-emerald-50/50 text-emerald-900 font-semibold'
      : 'border-red-400 bg-red-50/60 text-red-900 font-semibold'
  }
  return 'border-gray-200 bg-white text-gray-700'
}

const getOptionBadgeClass = (q: StudentResultDetailDto['questions'][number], optId: string) => {
  if (!resultData.value?.examInfo.showAnswers) {
    if (q.selectedAnswer === optId) {
      return 'bg-primary text-white'
    }
    return 'bg-gray-100 text-gray-500'
  }
  if (q.correctAnswer === optId) {
    return 'bg-emerald-600 text-white'
  }
  if (q.selectedAnswer === optId) {
    return q.isCorrect ? 'bg-emerald-600 text-white' : 'bg-red-500 text-white'
  }
  return 'bg-gray-100 text-gray-500'
}

const scrollToQuestion = (num: number) => {
  const el = document.getElementById(`result-q-${num}`)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const handlePrint = () => {
  window.print()
}

onMounted(async () => {
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    loadError.value = 'Mã kết quả không hợp lệ'
    isLoading.value = false
    return
  }
  try {
    resultData.value = await getStudentResultDetailApi(id)
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải chi tiết bài thi'
  } finally {
    isLoading.value = false
  }
})
</script>

<style scoped>
@media print {
  .no-print {
    display: none !important;
  }
}
</style>
