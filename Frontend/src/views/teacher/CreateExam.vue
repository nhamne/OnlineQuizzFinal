<template>
  <div class="flex flex-col pb-8">
    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium mb-4 sm:mb-5">
      <router-link to="/teacher/exam-manage" class="hover:text-primary transition-colors">
        Danh sách đề thi
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">Tạo đề thi thủ công</span>
    </div>

    <!-- Top Info and Tips -->
    <div class="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4 sm:gap-5">
      <!-- Thông tin cơ bản -->
      <div class="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
        <div>
          <div class="uppercase text-sm sm:text-base text-black/80 font-bold tracking-wide">Thông tin cơ bản</div>
          <div class="mt-4">
            <span class="text-xs sm:text-sm text-black/80 font-semibold mb-1.5 block">Tên đề thi</span>
            <Input
              v-model="nameExam"
              placeholder="Nhập tên đề thi"
              icon="clipboard"
              variant="required"
            />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-3">
            <div>
              <span class="text-xs sm:text-sm text-black/80 font-semibold mb-1.5 block">Môn học</span>
              <DropdownFilter
                v-if="subjectOptions.length > 0"
                v-model="selectedSubjectId"
                :list="subjectOptions"
                icon="book"
              />
              <div
                v-else
                class="mt-2 p-2.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 text-xs text-amber-800 flex items-center justify-between gap-2"
              >
                <span>Chưa có môn học nào.</span>
                <router-link to="/teacher/question-bank" class="font-bold text-primary hover:underline shrink-0">
                  + Tạo môn ở Ngân hàng câu hỏi
                </router-link>
              </div>
            </div>
            <div>
              <span class="text-xs sm:text-sm text-black/80 font-semibold mb-1.5 block">Thời gian (phút)</span>
              <Input v-model="time" type="number" placeholder="Nhập thời gian (phút)" icon="clock" variant="required" />
            </div>
          </div>
        </div>
      </div>

      <!-- Chế độ thủ công banner / tips -->
      <div class="bg-secondary p-5 sm:p-7 rounded-2xl shadow-sm flex flex-col justify-between gap-4 text-white">
        <div>
          <div class="font-bold text-base sm:text-lg">Chế độ thủ công</div>
          <p class="text-white/80 text-xs sm:text-sm mt-1 leading-relaxed">
            Bạn đang tự soạn thảo nội dung câu hỏi và đáp án cho đề thi này
          </p>
        </div>
        <div class="flex items-center gap-2.5 bg-white/10 p-3 rounded-xl border border-white/15">
          <div class="rounded-lg h-7 w-7 bg-white/20 flex items-center justify-center shrink-0">
            <Icon name="bulb" size="18" color="white" />
          </div>
          <p class="text-white/90 text-xs sm:text-sm leading-snug">Mẹo: Bạn có thể nhập nhanh từ file Excel hoặc file Word</p>
        </div>
      </div>
    </div>

    <!-- Mobile Switch Tabs (Soạn câu hỏi vs Xem trước) -->
    <div class="flex lg:hidden mt-4 bg-white p-1 rounded-xl shadow-sm border border-gray-200 gap-1">
      <button
        type="button"
        @click="activeMobileTab = 'editor'"
        :class="activeMobileTab === 'editor' ? 'bg-secondary text-white font-bold shadow-sm' : 'text-gray-600 font-medium hover:bg-gray-50'"
        class="flex-1 py-2 text-xs sm:text-sm rounded-lg flex items-center justify-center gap-1.5 transition-all"
      >
        <Icon name="edit" size="16" />
        <span>Soạn câu hỏi</span>
      </button>
      <button
        type="button"
        @click="activeMobileTab = 'preview'"
        :class="activeMobileTab === 'preview' ? 'bg-secondary text-white font-bold shadow-sm' : 'text-gray-600 font-medium hover:bg-gray-50'"
        class="flex-1 py-2 text-xs sm:text-sm rounded-lg flex items-center justify-center gap-1.5 transition-all"
      >
        <Icon name="eye" size="16" />
        <span>Xem trước ({{ parsedQuestion.length }})</span>
      </button>
    </div>

    <!-- Editor and Preview container -->
    <div
      class="mt-3 lg:mt-5 bg-white h-fit border border-gray-200 rounded-t-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-gray-200"
    >
      <!-- Editor Column -->
      <div :class="activeMobileTab === 'editor' ? 'block' : 'hidden lg:block'">
        <div class="w-full h-full p-4 sm:p-6 flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
            <span class="text-xs font-bold uppercase tracking-wider text-gray-600">
              Soạn thảo nội dung đề thi
            </span>
            <div class="flex items-center gap-2.5">
              <button
                v-if="rawText"
                type="button"
                @click="rawText = ''"
                class="text-xs font-medium text-gray-500 hover:text-red-600 cursor-pointer"
              >
                Xóa trắng
              </button>
              <button
                type="button"
                @click="rawText = SAMPLE_AZOTA_TEXT"
                class="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Chèn đề mẫu
              </button>
            </div>
          </div>

          <textarea
            ref="textareaRef"
            v-model="rawText"
            @input="resizeTextarea"
            class="outline-none w-full min-h-[280px] lg:min-h-[360px] font-mono text-xs sm:text-sm text-black/80 resize-none leading-relaxed"
            placeholder="Nhập câu hỏi tại đây...

Quy tắc:

Câu [SỐ]: [Mức độ] Nội dung câu hỏi

*A. Đáp án đúng (thêm dấu * trước đáp án đúng)
B. Đáp án 2
C. Đáp án 3
D. Đáp án 4"
          ></textarea>

          <div class="mt-auto text-[11px] sm:text-xs text-gray-600 bg-blue-50/70 border border-blue-100 rounded-xl px-3.5 py-2.5 space-y-1 leading-relaxed">
            <div>
              <strong>Đáp án đúng:</strong> Đặt <code class="text-primary font-bold">*</code> trước đáp án (<code class="text-primary font-bold">*A.</code>) hoặc ghi bảng <code class="text-primary font-bold">Đáp án: 1.A 2.B</code> ở cuối.
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <strong>Định dạng mức độ:</strong>
              <code class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-green-700 font-semibold">[Dễ]</code>
              <code class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-yellow-700 font-semibold">[Trung bình]</code>
              <code class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-orange-700 font-semibold">[Khó]</code>
              <code class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-red-700 font-semibold">[Rất khó]</code>
              <span class="text-gray-500">(VD: <code class="text-primary font-semibold">Câu 1: [Khó] ...</code>, mặc định là Dễ)</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Preview Column -->
      <div
        :class="activeMobileTab === 'preview' ? 'block' : 'hidden lg:block'"
        class="w-full bg-gray-50/70 lg:relative"
      >
        <div
          class="w-full h-full p-4 sm:p-6 custom-scrollbar max-h-[600px] overflow-y-auto lg:max-h-none lg:absolute lg:inset-0"
        >
        <!-- Empty state -->
        <div
          v-if="!rawText || rawText.trim() === ''"
          class="w-full min-h-[220px] lg:h-full flex items-center justify-center p-6"
        >
          <div class="text-center text-xs sm:text-sm text-gray-400 max-w-xs">
            Chưa có câu hỏi nào. Hãy nhập câu hỏi theo gợi ý ở khung bên trái
          </div>
        </div>

        <!-- Question List -->
        <div v-else class="space-y-3 sm:space-y-4">
          <div
            v-for="(item, index) in parsedQuestion"
            :key="item.localId"
            class="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-sm"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="font-bold text-sm sm:text-base text-blue">Câu {{ item.number }}:</div>
              <div class="flex items-center gap-2">
                <div class="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg px-2 py-0.5">
                  <input
                    v-model.number="item.points"
                    type="number"
                    min="0"
                    :max="totalScore"
                    step="0.05"
                    @change="onQuestionPointsChange(item.localId)"
                    class="w-12 text-[11px] font-bold text-primary bg-transparent outline-none text-right"
                    title="Sửa điểm câu này (các câu khác tự động cân bằng theo tổng điểm)"
                  />
                  <span class="text-[11px] text-gray-500 font-medium">đ</span>
                </div>
                <DropdownFilter
                  v-model="item.level"
                  :list="levelDropdownOptions"
                  button-class="mt-0 px-2 py-1 rounded-lg bg-gray-50 border-gray-200 gap-1"
                  text-class="text-[11px] font-semibold text-gray-700"
                  menu-class="!min-w-[125px] text-xs"
                  :icon-size="13"
                />
              </div>
            </div>
            <div class="mt-2 text-xs sm:text-sm text-black/80 font-medium whitespace-pre-wrap">{{ item.content }}</div>
            <ul class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-3">
              <li
                v-for="(option, optIdx) in item.answers"
                :key="option.id"
                @click="setPreviewCorrectAnswer(index, option.id)"
                class="border border-gray-200 p-2.5 rounded-xl flex items-center gap-2 text-xs sm:text-sm font-medium transition-all cursor-pointer"
                :class="option.isCorrect ? 'bg-blue/5 border-blue/40 text-blue font-semibold' : 'text-gray-700 bg-white hover:bg-gray-50'"
                title="Click để chọn đáp án đúng"
              >
                <div
                  :class="
                    option.isCorrect
                      ? 'text-white bg-blue h-6 w-6 sm:h-7 sm:w-7 text-xs'
                      : 'bg-gray-100 text-gray-600 h-6 w-6 sm:h-7 sm:w-7 text-xs'
                  "
                  class="shrink-0 rounded-full flex items-center justify-center font-bold"
                >
                  {{ ['A', 'B', 'C', 'D'][optIdx] }}
                </div>
                <span class="break-words line-clamp-2">{{ option.text }}</span>
              </li>
            </ul>
          </div>
        </div>
        </div>
      </div>
    </div>

    <!-- Bottom Action Bar -->
    <div
      class="bg-white p-4 sm:px-8 sm:py-5 rounded-b-2xl border border-t-0 border-gray-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 sm:gap-5 shadow-sm"
    >
      <div class="flex flex-wrap items-center gap-3 sm:gap-5">
        <div class="flex items-center gap-2">
          <p class="text-xs sm:text-sm text-black/70 font-semibold uppercase">Tổng câu:</p>
          <span class="text-lg sm:text-xl text-blue font-bold">{{ parsedQuestion.length }}</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs sm:text-sm text-black/70 font-semibold uppercase">Thang điểm:</span>
          <input
            v-model.number="totalScore"
            type="number"
            min="1"
            step="1"
            class="w-16 px-2 py-1 text-xs sm:text-sm font-bold text-center border border-gray-300 rounded-lg outline-none focus:border-primary"
          />
          <button
            type="button"
            @click="applyEvenPoints"
            class="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Chia đều điểm
          </button>
        </div>
        <div class="flex items-center gap-1.5 text-xs sm:text-sm">
          <span class="text-gray-500 font-medium">Tổng điểm hiện tại:</span>
          <span
            class="font-bold"
            :class="Math.abs(totalCurrentPoints - totalScore) < 0.01 ? 'text-emerald-600' : 'text-amber-600'"
          >
            {{ totalCurrentPoints }} / {{ totalScore }} đ
          </span>
        </div>
      </div>
      <div class="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
        <Button variant="secondary" class="flex-1 sm:flex-none" icon="save" :disabled="isSubmitting" @click="submitExam(false)">
          Lưu bản nháp
        </Button>
        <Button variant="primary" class="flex-1 sm:flex-none" icon="publish" :disabled="isSubmitting" @click="submitExam(true)">
          Xuất bản
        </Button>
      </div>
    </div>

    <!-- Toast Message -->
    <ToastMessage
      v-model="toastState.isOpen"
      :type="toastState.type"
      :label="toastState.label"
      :content="toastState.content"
      class="!fixed !top-5 !right-5 !z-[70]"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  calculateTotalPoints,
  distributePointsEvenly,
  parseQuestionsFromText,
  rebalanceQuestionPoints,
  SAMPLE_AZOTA_TEXT,
  type ParsedQuestion,
} from '@/utils/questionParser'
import { createExamApi } from '@/api/exam.api'
import { getQuestionBankApi } from '@/api/questionBank.api'

const router = useRouter()
const activeMobileTab = ref<'editor' | 'preview'>('editor')

const nameExam = ref<string>('')
const selectedSubjectId = ref<string>('')
const subjectOptions = ref<{ key: string; name: string }[]>([])
const time = ref<string>('45')
const rawText = ref<string>('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const isSubmitting = ref<boolean>(false)

const toastState = ref({
  isOpen: false,
  type: 'warning' as 'info' | 'success' | 'warning' | 'error',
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

onMounted(async () => {
  try {
    const data = await getQuestionBankApi()
    subjectOptions.value = (data.subjects || []).map((s) => ({
      key: String(s.id),
      name: s.name,
    }))
    if (subjectOptions.value[0]) {
      selectedSubjectId.value = subjectOptions.value[0].key
    }
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải danh sách môn học')
  }
})

const levelOptions = ['Dễ', 'Trung bình', 'Khó', 'Rất khó']
const levelDropdownOptions = levelOptions.map((lvl) => ({ key: lvl, name: lvl }))
const totalScore = ref<number>(10)
const parsedQuestion = ref<ParsedQuestion[]>([])
const lockedPointIds = ref<Set<string>>(new Set())

watch(
  rawText,
  (val) => {
    lockedPointIds.value.clear()
    const parsed = parseQuestionsFromText(val, 'Dễ').questions
    distributePointsEvenly(parsed, totalScore.value)
    parsedQuestion.value = parsed
  },
  { immediate: true },
)

const applyEvenPoints = () => {
  lockedPointIds.value.clear()
  distributePointsEvenly(parsedQuestion.value, totalScore.value)
}

const onQuestionPointsChange = (localId: string) => {
  rebalanceQuestionPoints(parsedQuestion.value, localId, lockedPointIds.value, totalScore.value)
}

const totalCurrentPoints = computed(() => calculateTotalPoints(parsedQuestion.value))

const setPreviewCorrectAnswer = (qIdx: number, answerId: string) => {
  const target = parsedQuestion.value[qIdx]
  if (!target) return
  target.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const submitExam = async (isPublic: boolean) => {
  if (!nameExam.value.trim()) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập tên đề thi!')
    return
  }
  if (!selectedSubjectId.value) {
    showToast('warning', 'Thiếu môn học', 'Vui lòng chọn môn học!')
    return
  }
  const durationNum = Number(time.value)
  if (!Number.isInteger(durationNum) || durationNum <= 0) {
    showToast('warning', 'Thời gian không hợp lệ', 'Vui lòng nhập thời gian làm bài lớn hơn 0 phút!')
    return
  }
  if (parsedQuestion.value.length === 0) {
    showToast('warning', 'Chưa có câu hỏi', 'Vui lòng soạn ít nhất 1 câu hỏi đúng định dạng!')
    return
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    await createExamApi({
      name: nameExam.value.trim(),
      subjectId: Number(selectedSubjectId.value),
      duration: durationNum,
      totalScore: Number(totalScore.value) || 10,
      isPublic,
      questions: parsedQuestion.value.map((q) => ({
        level: q.level,
        content: q.content,
        points: Number(q.points) || 0,
        answers: q.answers.map((a) => ({ text: a.text, isCorrect: a.isCorrect })),
      })),
    })
    showToast(
      'success',
      'Thành công',
      isPublic ? 'Đã xuất bản đề thi thành công!' : 'Đã lưu bản nháp đề thi thành công!',
    )
    setTimeout(() => {
      router.push('/teacher/exam-manage')
    }, 800)
  } catch (error: any) {
    showToast('error', 'Lưu thất bại', error.message || 'Không thể tạo đề thi')
  } finally {
    isSubmitting.value = false
  }
}

const resizeTextarea = () => {
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
    textareaRef.value.style.height = `${textareaRef.value.scrollHeight}px`
  }
}
</script>
