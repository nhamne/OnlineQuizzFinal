<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      @mousedown.self="handleClose"
    >
      <div class="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        <!-- Header -->
        <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h3 class="text-lg font-bold text-gray-900">Báo cáo / Phản hồi</h3>
            <p v-if="contextTitle" class="text-xs text-gray-500 mt-0.5 truncate">
              {{ contextTitle }}
            </p>
          </div>
          <button
            type="button"
            :disabled="isSubmitting"
            @click="handleClose"
            class="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 inline-flex items-center justify-center cursor-pointer"
          >
            <Icon name="x" size="20" />
          </button>
        </div>

        <!-- Chỉ cho phép chọn báo cáo Admin khi báo nội dung vi phạm trên Kho chia sẻ (sourceType = shared_bank) -->
        <div v-if="!adminOnly && allowAdminModerationTab" class="px-6 pt-4">
          <div class="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-gray-100">
            <button
              type="button"
              @click="switchTab('teacher')"
              :class="
                activeTab === 'teacher'
                  ? 'bg-white text-primary shadow-sm font-bold'
                  : 'text-gray-600 hover:text-gray-900 font-medium'
              "
              class="py-2.5 px-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Icon name="user-id-card" size="17" />
              <span>Báo cáo cho Giáo viên</span>
            </button>
            <button
              type="button"
              @click="switchTab('admin')"
              :class="
                activeTab === 'admin'
                  ? 'bg-white text-red-600 shadow-sm font-bold'
                  : 'text-gray-600 hover:text-gray-900 font-medium'
              "
              class="py-2.5 px-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Icon name="flag" size="17" />
              <span>Báo vi phạm học liệu (Admin)</span>
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto flex flex-col gap-4">
          <div
            :class="
              activeTab === 'teacher'
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            "
            class="p-3 rounded-xl border text-xs leading-relaxed"
          >
            <template v-if="activeTab === 'teacher'">
              Gửi trực tiếp cho <strong>Giáo viên phụ trách</strong> để review lại câu hỏi/đáp án. Nếu đáp án bị sai, giáo viên có thể sửa và hệ thống sẽ tự động chấm lại điểm.
            </template>
            <template v-else>
              Gửi yêu cầu kiểm duyệt tới <strong>Quản trị viên (Admin)</strong> nếu câu hỏi chia sẻ trên kho chung có nội dung vi phạm quy định hoặc sao chép trái phép.
            </template>
          </div>

          <div
            v-if="questionPreview"
            class="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700"
          >
            <span class="font-bold text-gray-500 uppercase text-[10px] block mb-1">
              Câu hỏi đang báo cáo:
            </span>
            <p class="line-clamp-3 font-medium text-gray-800">{{ questionPreview }}</p>
          </div>

          <div v-if="errorMsg" class="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-600 font-medium">
            {{ errorMsg }}
          </div>

          <!-- Reason options -->
          <div>
            <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-2">
              Lý do báo cáo <span class="text-red-500">*</span>
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="r in currentReasonOptions"
                :key="r"
                type="button"
                @click="selectedReason = r"
                :class="
                  selectedReason === r
                    ? activeTab === 'teacher'
                      ? 'bg-primary text-white border-primary'
                      : 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                "
                class="px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
              >
                {{ r }}
              </button>
            </div>
          </div>

          <!-- Detailed description -->
          <div>
            <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1.5">
              Mô tả chi tiết <span class="text-red-500">*</span>
            </label>
            <textarea
              v-model="reportContent"
              rows="4"
              :placeholder="
                activeTab === 'teacher'
                  ? 'Ví dụ: Câu này đáp án đúng phải là B thay vì A vì theo định nghĩa...'
                  : 'Mô tả nội dung học liệu vi phạm trên kho chia sẻ...'
              "
              class="w-full p-3 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-y"
            ></textarea>
          </div>
        </div>

        <!-- Footer -->
        <div class="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-2.5">
          <Button variant="secondary" :disabled="isSubmitting" @click="handleClose">Hủy</Button>
          <Button
            variant="primary"
            icon="send"
            :disabled="isSubmitting"
            @click="handleSubmit"
          >
            {{ isSubmitting ? 'Đang gửi...' : 'Gửi báo cáo' }}
          </Button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import {
  createReportApi,
  type ReportSourceType,
  type ReportTargetRole,
} from '@/api/report.api'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    defaultTab?: ReportTargetRole
    adminOnly?: boolean
    sourceType?: ReportSourceType
    sessionId?: number | null
    questionId?: number | null
    contextTitle?: string
    questionPreview?: string
  }>(),
  {
    defaultTab: 'teacher',
    adminOnly: false,
    sourceType: 'exam_session',
    sessionId: null,
    questionId: null,
    contextTitle: '',
    questionPreview: '',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submitted: [message: string]
}>()

const teacherReasons = [
  'Sai đáp án đúng',
  'Nội dung câu hỏi bị lỗi / sai kiến thức',
  'Thiếu dữ kiện / lỗi hiển thị câu hỏi',
  'Câu hỏi bị trùng lặp',
  'Khác',
]

const adminReasons = [
  'Nội dung câu hỏi vi phạm quy định',
  'Câu hỏi chia sẻ sai kiến thức nghiêm trọng',
  'Nội dung trùng lặp / spam trên kho chung',
  'Khác',
]

const allowAdminModerationTab = computed(() => props.sourceType === 'shared_bank')

const activeTab = ref<ReportTargetRole>('teacher')
const selectedReason = ref(teacherReasons[0]!)
const reportContent = ref('')
const isSubmitting = ref(false)
const errorMsg = ref('')

const currentReasonOptions = computed(() =>
  activeTab.value === 'teacher' ? teacherReasons : adminReasons,
)

const switchTab = (tab: ReportTargetRole) => {
  activeTab.value = tab
  selectedReason.value = (tab === 'teacher' ? teacherReasons[0] : adminReasons[0])!
  errorMsg.value = ''
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      const initialTab: ReportTargetRole =
        props.adminOnly && allowAdminModerationTab.value
          ? 'admin'
          : allowAdminModerationTab.value
            ? props.defaultTab
            : 'teacher'
      activeTab.value = initialTab
      selectedReason.value =
        (initialTab === 'teacher' ? teacherReasons[0] : adminReasons[0])!
      reportContent.value = ''
      errorMsg.value = ''
    }
  },
)

const handleClose = () => {
  if (isSubmitting.value) return
  emit('update:modelValue', false)
}

const handleSubmit = async () => {
  errorMsg.value = ''
  if (!selectedReason.value.trim()) {
    errorMsg.value = 'Vui lòng chọn lý do báo cáo.'
    return
  }
  if (reportContent.value.trim().length < 5) {
    errorMsg.value = 'Vui lòng nhập mô tả chi tiết (ít nhất 5 ký tự).'
    return
  }

  isSubmitting.value = true
  try {
    const res = await createReportApi({
      targetRole: activeTab.value,
      sourceType:
        activeTab.value === 'admin' && !props.questionId && !props.sessionId
          ? 'system'
          : props.sourceType,
      sessionId: props.sessionId,
      questionId: props.questionId,
      reason: selectedReason.value,
      content: reportContent.value.trim(),
    })
    emit('update:modelValue', false)
    emit('submitted', res.message)
  } catch (err: any) {
    errorMsg.value = err.message || 'Không thể gửi báo cáo. Vui lòng thử lại.'
  } finally {
    isSubmitting.value = false
  }
}
</script>
