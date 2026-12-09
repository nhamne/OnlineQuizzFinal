<template>
  <div class="flex flex-col w-full pb-8">
    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium mb-4 sm:mb-5">
      <router-link to="/teacher/exam-manage" class="hover:text-primary transition-colors">
        Danh sách đề thi
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">Tạo đề thi từ file</span>
    </div>

    <div class="flex flex-col lg:grid lg:grid-cols-2 gap-6 lg:gap-8 w-full">
      <!-- Left Column: Upload & Basic Info -->
      <div class="flex flex-col">
        <!-- Title -->
        <div class="flex items-center gap-2">
          <div class="text-xl sm:text-2xl font-bold text-black/80">Tạo đề thi từ file</div>
          <span
            class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold"
          >
            <Icon name="magic" size="13" />
            AI Nhận dạng
          </span>
        </div>
        <div class="mt-1 text-xs sm:text-sm text-black/60 leading-relaxed">
          Tải lên PDF, Word (.docx), TXT hoặc ảnh đề thi để tự động bóc tách câu hỏi trắc nghiệm.
        </div>

        <!-- Upload Dropzone -->
        <div
          @click="!isParsingFile && triggerFileInput()"
          @dragover.prevent
          @drop.prevent="!isParsingFile && handleDrop($event)"
          :class="isParsingFile ? 'opacity-75 pointer-events-none' : 'cursor-pointer'"
          class="mt-4 sm:mt-5 flex flex-col items-center justify-center gap-3 sm:gap-4 p-5 sm:p-8 min-h-[250px] sm:h-80 rounded-2xl sm:rounded-3xl bg-white border-2 border-dashed border-gray-300 hover:bg-primary/5 hover:border-primary/80 transition-all duration-300 shadow-sm text-center"
        >
          <input
            type="file"
            ref="fileInputRef"
            @change="handleFileSelect"
            class="hidden"
            accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
          />
          <div
            class="bg-blue-100 text-primary w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0"
          >
            <Icon :name="isParsingFile ? 'magic' : 'folder-upload'" size="30" :class="isParsingFile ? 'animate-pulse' : ''" />
          </div>
          <div>
            <div class="text-sm sm:text-base font-semibold text-black/80 px-2">
              {{
                isParsingFile
                  ? 'Đang dùng AI nhận dạng câu hỏi từ tệp...'
                  : selecetedFile
                    ? selecetedFile.name
                    : 'Tải tệp tin của bạn lên'
              }}
            </div>
            <div class="text-xs sm:text-sm text-gray-500 mt-1">
              {{
                isParsingFile
                  ? 'Vui lòng chờ vài giây trong khi hệ thống bóc tách nội dung'
                  : selecetedFile
                    ? `${(selecetedFile.size / 1024).toFixed(1)} KB${parseEngineLabel ? ` • ${parseEngineLabel}` : ''}`
                    : 'Kéo thả tệp PDF, DOCX, TXT hoặc ảnh đề thi vào đây'
              }}
            </div>
          </div>
          <Button
            variant="primary"
            icon="plus-circle"
            :disabled="isParsingFile"
            class="w-full sm:w-auto text-xs sm:text-sm py-2.5"
          >
            {{
              isParsingFile
                ? 'Đang phân tích...'
                : selecetedFile
                  ? 'Chọn tệp khác'
                  : 'Chọn tệp từ máy tính'
            }}
          </Button>
          <div class="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mt-1">
            <div
              class="flex items-center gap-1.5 text-primary font-semibold text-[11px] uppercase bg-primary/10 px-2.5 py-1 rounded-md"
            >
              <Icon name="file" size="14" />
              PDF
            </div>
            <div
              class="flex items-center gap-1.5 text-primary font-semibold text-[11px] uppercase bg-primary/10 px-2.5 py-1 rounded-md"
            >
              <Icon name="file" size="14" />
              DOCX
            </div>
            <div
              class="flex items-center gap-1.5 text-primary font-semibold text-[11px] uppercase bg-primary/10 px-2.5 py-1 rounded-md"
            >
              <Icon name="file" size="14" />
              TXT
            </div>
            <div
              class="flex items-center gap-1.5 text-primary font-semibold text-[11px] uppercase bg-primary/10 px-2.5 py-1 rounded-md"
            >
              <Icon name="file" size="14" />
              PNG / JPG
            </div>
          </div>
        </div>

        <div
          class="mt-3 text-[11px] sm:text-xs text-gray-600 bg-blue-50/70 border border-blue-100 rounded-xl px-3.5 py-2.5 space-y-1 leading-relaxed"
        >
          <div>
            <strong>AI nhận dạng linh hoạt:</strong> Tự động đọc hiểu đề thi từ PDF, Word, TXT hoặc ảnh chụp
            <strong>không bắt buộc theo khuôn mẫu cố định</strong> (tự bỏ qua tiêu đề, nhận diện đáp án in đậm, gạch chân, dấu <code class="text-primary font-bold">*</code>, bảng đáp án hoặc gợi ý đáp án nếu file chưa đánh dấu).
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <strong>Mức độ tùy chọn:</strong>
            <code
              class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-green-700 font-semibold"
              >[Dễ]</code
            >
            <code
              class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-yellow-700 font-semibold"
              >[Trung bình]</code
            >
            <code
              class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-orange-700 font-semibold"
              >[Khó]</code
            >
            <code
              class="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-red-700 font-semibold"
              >[Rất khó]</code
            >
            <span class="text-gray-500">(không ghi AI sẽ tự đánh giá)</span>
          </div>
        </div>

        <!-- Basic Info Box -->
        <div class="mt-4 sm:mt-5 bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
          <div class="uppercase text-sm sm:text-base text-black/80 font-bold tracking-wide">
            Thông tin cơ bản
          </div>
          <div class="mt-4">
            <span class="text-xs sm:text-sm text-black/80 font-semibold mb-1.5 block"
              >Tên đề thi</span
            >
            <Input
              v-model="nameExam"
              placeholder="Nhập tên đề thi"
              icon="clipboard"
              variant="required"
            />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-3 items-start">
            <div class="min-w-0">
              <span class="text-xs sm:text-sm text-black/80 font-semibold block"
                >Môn học</span
              >
              <DropdownFilter
                v-if="subjectOptions.length > 0"
                v-model="selectedSubjectId"
                :list="subjectOptions"
                icon="book"
                button-class="mt-2 px-3 py-2 rounded-lg h-[42px]"
              />
              <div
                v-else
                class="mt-2 p-2.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 text-xs text-amber-800 flex items-center justify-between gap-2"
              >
                <span>Chưa có môn học nào.</span>
                <router-link
                  to="/teacher/question-bank"
                  class="font-bold text-primary hover:underline shrink-0"
                >
                  + Tạo môn ở Ngân hàng
                </router-link>
              </div>
            </div>
            <div class="min-w-0">
              <span class="text-xs sm:text-sm text-black/80 font-semibold block"
                >Thời gian (phút)</span
              >
              <Input
                v-model="time"
                type="number"
                placeholder="Thời gian (phút)"
                icon="clock"
                variant="required"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column: Detected Questions & Actions -->
      <div
        class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 flex flex-col min-h-[340px] lg:min-h-full"
      >
        <div
          class="text-black/80 font-bold uppercase text-base sm:text-lg flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100"
        >
          <div class="flex items-center">
            <span class="w-1.5 h-5 bg-blue-500 mr-2.5 rounded-full"></span>
            <span>Câu hỏi đã nhận diện</span>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="text-xs sm:text-sm font-semibold text-blue bg-blue-50 px-2.5 py-1 rounded-lg"
            >
              {{ parsedQuestion.length }} câu hỏi
            </span>
            <span
              v-if="parsedQuestion.length > 0"
              class="text-xs font-semibold px-2.5 py-1 rounded-lg"
              :class="
                Math.abs(totalCurrentPoints - totalScore) < 0.01
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              "
            >
              {{ totalCurrentPoints }} / {{ totalScore }} đ
            </span>
          </div>
        </div>

        <!-- Trạng thái bộ nhận dạng & cảnh báo từ AI / hệ thống -->
        <div v-if="parseEngineLabel || parseWarnings.length > 0" class="mt-3 space-y-2">
          <div
            v-if="parseEngineLabel"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium"
            :class="
              parseEngine === 'gemini-ai'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            "
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <Icon :name="parseEngine === 'gemini-ai' ? 'magic' : 'warning'" size="15" class="shrink-0" />
              <span class="truncate">{{ parseEngineLabel }}</span>
            </div>
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0"
              :class="
                parseEngine === 'gemini-ai'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-200/80 text-amber-900'
              "
            >
              {{ parseEngine === 'gemini-ai' ? 'AI Tự do' : 'Nội bộ' }}
            </span>
          </div>
          <div
            v-if="parseWarnings.length > 0"
            class="px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[11px] sm:text-xs text-amber-900 space-y-1"
          >
            <div v-for="(warn, wIdx) in parseWarnings.slice(0, 4)" :key="wIdx" class="leading-relaxed">
              • {{ warn }}
            </div>
            <div v-if="parseWarnings.length > 4" class="text-[11px] text-amber-700 font-medium">
              ... và {{ parseWarnings.length - 4 }} lưu ý khác.
            </div>
          </div>
        </div>

        <!-- Thanh chia điểm nhanh -->
        <div
          v-if="parsedQuestion.length > 0"
          class="mt-3 flex flex-wrap items-center justify-between gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200/80 text-xs"
        >
          <div class="flex items-center gap-2">
            <span class="font-semibold text-gray-600">Thang điểm:</span>
            <input
              v-model.number="totalScore"
              type="number"
              min="1"
              step="1"
              class="w-14 px-2 py-0.5 text-xs font-bold text-center bg-white border border-gray-300 rounded-md outline-none focus:border-primary"
            />
          </div>
          <button
            type="button"
            @click="applyEvenPoints"
            class="font-semibold text-primary bg-primary/10 hover:bg-primary/15 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
          >
            Chia đều điểm
          </button>
        </div>

        <!-- Questions List or Empty State -->
        <div class="flex-1 flex flex-col justify-center py-6 custom-scrollbar">
          <div
            v-if="!parsedQuestion.length"
            class="flex flex-col items-center justify-center text-center p-6 text-gray-400 gap-2.5 my-auto"
          >
            <div
              class="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-400"
            >
              <Icon name="file" size="24" />
            </div>
            <p class="text-xs sm:text-sm max-w-xs text-gray-500 leading-relaxed">
              Chưa có câu hỏi nào. Hãy tải lên tệp tin của bạn để hệ thống nhận diện tự động.
            </p>
          </div>

          <div
            v-else
            class="space-y-3 sm:space-y-4 max-h-[520px] overflow-y-auto custom-scrollbar pr-1"
          >
            <div
              v-for="(item, index) in parsedQuestion"
              :key="item.localId"
              class="bg-gray-50/80 p-4 rounded-xl border border-gray-200 space-y-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 flex-wrap">
                  <div class="font-bold text-sm text-blue">Câu {{ item.number || index + 1 }}:</div>
                  <span
                    v-if="!item.hasExplicitCorrect"
                    class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold"
                    title="File không đánh dấu sẵn đáp án đúng — hãy kiểm tra hoặc click vào đáp án đúng"
                  >
                    {{ parseEngine === 'gemini-ai' ? 'AI gợi ý đáp án' : 'Kiểm tra đáp án' }}
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <div
                    class="flex items-center gap-1 bg-white border border-gray-200 rounded-lg px-2 py-0.5"
                  >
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
                    button-class="mt-0 px-2 py-1 rounded-lg bg-white border-gray-200 gap-1"
                    text-class="text-[11px] font-semibold text-gray-700"
                    menu-class="!min-w-[125px] text-xs"
                    :icon-size="13"
                  />
                </div>
              </div>
              <div class="text-xs sm:text-sm text-black/80 font-medium">{{ item.content }}</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                  v-for="(ans, aIdx) in item.answers"
                  :key="ans.id"
                  type="button"
                  @click="setCorrectAnswer(index, ans.id)"
                  :class="
                    ans.isCorrect
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                      : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'
                  "
                  class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors cursor-pointer"
                  title="Click để chọn đáp án đúng"
                >
                  <span
                    :class="
                      ans.isCorrect ? 'bg-emerald-600 text-white' : 'bg-gray-200 text-gray-700'
                    "
                    class="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                  >
                    {{ ['A', 'B', 'C', 'D'][aIdx] }}
                  </span>
                  <span class="truncate">{{ ans.text }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Bottom Actions -->
        <div
          class="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 mt-auto"
        >
          <Button
            variant="secondary"
            class="w-full sm:w-auto"
            icon="save"
            :disabled="isSubmitting"
            @click="submitExam(false)"
          >
            Lưu bản nháp
          </Button>
          <Button
            variant="primary"
            class="w-full sm:w-auto"
            icon="publish"
            :disabled="isSubmitting"
            @click="submitExam(true)"
          >
            Xuất bản
          </Button>
        </div>
      </div>
    </div>

    <!-- Toast Message -->
    <ToastMessage
      v-model="isOpenToastMessage"
      :type="type"
      :label="label"
      :content="message"
      class="!fixed !top-5 !right-5 !z-[70]"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import Input from '@/components/custom/Input.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  calculateTotalPoints,
  distributePointsEvenly,
  rebalanceQuestionPoints,
  type ParsedQuestion,
} from '@/utils/questionParser'
import { createExamApi, parseExamFileApi } from '@/api/exam.api'
import { getQuestionBankApi } from '@/api/questionBank.api'

const router = useRouter()
const nameExam = ref<string>('')
const selectedSubjectId = ref<string>('')
const subjectOptions = ref<{ key: string; name: string }[]>([])
const time = ref<string>('45')
const totalScore = ref<number>(10)
const levelOptions = ['Dễ', 'Trung bình', 'Khó', 'Rất khó']
const levelDropdownOptions = levelOptions.map((lvl) => ({ key: lvl, name: lvl }))
const parsedQuestion = ref<ParsedQuestion[]>([])
const lockedPointIds = ref<Set<string>>(new Set())

const applyEvenPoints = () => {
  lockedPointIds.value.clear()
  distributePointsEvenly(parsedQuestion.value, totalScore.value)
}

const onQuestionPointsChange = (localId: string) => {
  rebalanceQuestionPoints(parsedQuestion.value, localId, lockedPointIds.value, totalScore.value)
}

const totalCurrentPoints = computed(() => calculateTotalPoints(parsedQuestion.value))
const isSubmitting = ref<boolean>(false)

const type = ref<'info' | 'success' | 'warning' | 'error'>('info')
const label = ref<string>('')
const message = ref<string>('')

const fileInputRef = ref<HTMLInputElement | null>(null)
const selecetedFile = ref<File | null>(null)
const isParsingFile = ref<boolean>(false)
const parseEngine = ref<string>('')
const parseEngineLabel = ref<string>('')
const parseWarnings = ref<string[]>([])
const isOpenToastMessage = ref<boolean>(false)

const showToast = (
  toastType: 'info' | 'success' | 'warning' | 'error',
  toastLabel: string,
  toastContent: string,
) => {
  type.value = toastType
  label.value = toastLabel
  message.value = toastContent
  isOpenToastMessage.value = true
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

const triggerFileInput = () => {
  if (fileInputRef.value) {
    fileInputRef.value.click()
  }
}

const handleFileSelect = (event: Event) => {
  const target = event.target as HTMLInputElement
  if (target.files && target.files?.length > 0) {
    const file = target.files[0]
    if (file) {
      processFile(file)
    }
    target.value = ''
  }
}

const handleDrop = (event: DragEvent) => {
  if (event.dataTransfer && event.dataTransfer.files.length > 0) {
    const file = event.dataTransfer.files[0]
    if (file) {
      processFile(file)
    }
  }
}

const setCorrectAnswer = (qIdx: number, answerId: string) => {
  const target = parsedQuestion.value[qIdx]
  if (!target) return
  target.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu tệp tin'))
    reader.readAsDataURL(file)
  })

const processFile = async (file: File) => {
  const allowedExtensions = ['pdf', 'docx', 'txt', 'png', 'jpg', 'jpeg']
  const fileExt = file.name.split('.').pop()?.toLowerCase()
  if (!fileExt || !allowedExtensions.includes(fileExt)) {
    showToast(
      'warning',
      'Định dạng chưa hỗ trợ',
      'Vui lòng chọn tệp PDF, Word (.docx), TXT hoặc ảnh (.png, .jpg).',
    )
    return
  }

  if (file.size > 15 * 1024 * 1024) {
    showToast('warning', 'Tệp quá lớn', 'Vui lòng chọn tệp có dung lượng dưới 15MB.')
    return
  }

  selecetedFile.value = file
  parseEngine.value = ''
  parseEngineLabel.value = ''
  parseWarnings.value = []
  isParsingFile.value = true

  try {
    const base64Data = await fileToBase64(file)
    const parsed = await parseExamFileApi({
      fileName: file.name,
      mimeType: file.type || '',
      base64Data,
      preferAi: true,
    })

    parseEngine.value = parsed.engine || ''
    parseEngineLabel.value = parsed.engineLabel || ''
    parseWarnings.value = Array.isArray(parsed.warnings) ? parsed.warnings : []
    lockedPointIds.value.clear()
    const nextQuestions: ParsedQuestion[] = (parsed.questions || []).map((q) => ({ ...q }))
    distributePointsEvenly(nextQuestions, totalScore.value)
    parsedQuestion.value = nextQuestions

    if (!nameExam.value.trim()) {
      nameExam.value = file.name.replace(/\.[^/.]+$/, '')
    }

    if (nextQuestions.length === 0) {
      showToast(
        'warning',
        'Không nhận diện được câu hỏi',
        parsed.aiConfigured
          ? 'AI chưa tìm thấy câu hỏi trắc nghiệm rõ ràng trong tệp này. Vui lòng kiểm tra lại nội dung tệp.'
          : 'Máy chủ chưa gắn GEMINI_API_KEY nên bộ đọc nội bộ chưa bóc được bố cục tệp này. Hãy cấu hình GEMINI_API_KEY hoặc dùng bố cục rõ ràng hơn.',
      )
    } else {
      showToast(
        'success',
        'Nhận dạng thành công',
        `${parsed.engineLabel}: đã bóc tách ${nextQuestions.length} câu hỏi từ ${file.name}.`,
      )
    }
  } catch (error: any) {
    parsedQuestion.value = []
    showToast('error', 'Nhận dạng tệp thất bại', error.message || 'Không thể đọc nội dung tệp tin')
  } finally {
    isParsingFile.value = false
  }
}

const submitExam = async (isPublic: boolean) => {
  if (!nameExam.value.trim()) {
    showToast('warning', 'Cảnh báo', 'Vui lòng nhập tên đề thi!')
    return
  }
  if (!selectedSubjectId.value) {
    showToast('warning', 'Cảnh báo', 'Vui lòng chọn môn học!')
    return
  }
  const durationNum = Number(time.value)
  if (!Number.isInteger(durationNum) || durationNum <= 0) {
    showToast('warning', 'Cảnh báo', 'Vui lòng nhập thời gian làm bài lớn hơn 0 phút!')
    return
  }
  if (parsedQuestion.value.length === 0) {
    showToast('warning', 'Cảnh báo', 'Chưa có câu hỏi nào được nhận diện từ tệp!')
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
</script>
