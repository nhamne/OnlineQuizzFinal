<template>
  <div class="w-full h-full flex flex-col gap-5 pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
      <router-link to="/student/my-sessions" class="hover:text-primary transition-colors">
        Ca thi của tôi
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">
        {{ sessionDetail?.nameSession || 'Chuẩn bị vào thi' }}
      </span>
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tải thông tin ca thi...
    </div>

    <div
      v-else-if="loadError"
      class="bg-white rounded-2xl p-10 text-center border border-red-200 flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/student/my-sessions')">
        Quay lại danh sách ca thi
      </Button>
    </div>

    <div v-else-if="sessionDetail" class="max-w-2xl w-full mx-auto flex flex-col gap-5">
      <div class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 sm:p-8 flex flex-col gap-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <span
              class="px-2.5 py-1 rounded-full text-xs font-bold inline-block mb-2"
              :class="{
                'bg-green-100 text-green-700': sessionDetail.status === 'ongoing',
                'bg-amber-100 text-amber-700': sessionDetail.status === 'upcoming',
                'bg-gray-100 text-gray-600': sessionDetail.status === 'finished',
              }"
            >
              {{ sessionDetail.statusLabel }}
            </span>
            <h1 class="text-2xl font-extrabold text-gray-900">{{ sessionDetail.nameSession }}</h1>
            <p class="text-sm text-gray-500 mt-1">
              {{ sessionDetail.subjectName ? `${sessionDetail.subjectName} • ` : '' }}Lớp: {{ sessionDetail.nameClass }}
            </p>
          </div>
        </div>

        <!-- Info Rows -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100 text-sm">
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Thời gian làm bài</span>
            <span class="font-bold text-gray-900">{{ sessionDetail.time }} phút</span>
          </div>
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Số lượng câu hỏi</span>
            <span class="font-bold text-gray-900">{{ sessionDetail.questionCount }} câu hỏi</span>
          </div>
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Thời gian mở ca</span>
            <span class="font-semibold text-gray-800 text-xs">{{ sessionDetail.startAt }}</span>
          </div>
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Thời gian đóng ca</span>
            <span class="font-semibold text-gray-800 text-xs">{{ sessionDetail.finishAt }}</span>
          </div>
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Số lượt làm bài</span>
            <span class="font-bold text-primary">
              {{
                sessionDetail.isUnlimitedAttempts || sessionDetail.maxAttempts === 0
                  ? `${sessionDetail.attemptsUsed} lượt (Không giới hạn)`
                  : `${sessionDetail.attemptsUsed} / ${sessionDetail.maxAttempts} lượt`
              }}
            </span>
          </div>
          <div class="flex items-center justify-between sm:flex-col sm:items-start gap-1">
            <span class="text-gray-500 text-xs">Đề thi</span>
            <span class="font-semibold text-gray-800 truncate max-w-full">{{ sessionDetail.examName }}</span>
          </div>
        </div>

        <div
          v-if="sessionDetail.note"
          class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900"
        >
          <strong>Ghi chú từ giáo viên:</strong> {{ sessionDetail.note }}
        </div>

        <!-- Password Input (if required and not resuming) -->
        <!-- Dùng type="text" kết hợp che ký tự CSS (-webkit-text-security) thay vì type="password"
             để Chrome Password Manager tuyệt đối không bật popup "Lưu mật khẩu?" / "Cảnh báo lộ mật khẩu" khi vào phòng thi -->
        <div v-if="sessionDetail.hasPassword && sessionDetail.canStart && !sessionDetail.inProgressParticipantId">
          <label class="text-xs font-semibold uppercase tracking-wider text-gray-700 block mb-1">
            Mật khẩu vào phòng thi <span class="text-red-500">*</span>
          </label>
          <div
            class="mt-2 px-3 py-2 border border-gray-300 rounded-lg bg-primary/5 flex items-center gap-2 transition-all duration-200 focus-within:border-blue-500 focus-within:shadow-[0_0_0_3px_rgba(59,130,246,0.1),0_0_20px_rgba(59,130,246,0.15)]"
          >
            <input
              v-model="passwordInput"
              type="text"
              name="exam-room-access-code"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              placeholder="Nhập mật khẩu do giáo viên cung cấp"
              :class="['outline-none w-full bg-transparent', isRoomCodeMasked ? 'room-code-masked' : '']"
              @keyup.enter="handleEnterExam"
            />
            <button
              type="button"
              @click="isRoomCodeMasked = !isRoomCodeMasked"
              class="text-gray-500 hover:text-gray-800 shrink-0 cursor-pointer flex items-center"
              :title="isRoomCodeMasked ? 'Hiện mật khẩu phòng thi' : 'Ẩn mật khẩu phòng thi'"
            >
              <Icon :name="isRoomCodeMasked ? 'eye' : 'eye-slash'" size="20" />
            </button>
          </div>
        </div>

        <!-- Enter Exam Button -->
        <Button
          v-if="sessionDetail.canStart"
          variant="primary"
          :disabled="isStarting"
          customClass="w-full h-11 text-sm font-bold"
          @click="handleEnterExam"
        >
          {{
            isStarting
              ? 'Đang vào phòng thi...'
              : sessionDetail.inProgressParticipantId
                ? 'Tiếp tục làm bài'
                : 'Vào ca thi'
          }}
        </Button>
        <div
          v-else
          class="p-3 rounded-xl bg-gray-100 text-center text-sm font-medium text-gray-600"
        >
          {{
            sessionDetail.status === 'upcoming'
              ? 'Ca thi chưa đến giờ bắt đầu.'
              : sessionDetail.status === 'finished'
                ? 'Ca thi đã kết thúc.'
                : 'Bạn đã hoàn thành hết số lượt làm bài cho phép.'
          }}
        </div>
      </div>

      <!-- Previous Attempts History -->
      <div
        v-if="sessionDetail.attempts.length > 0"
        class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col gap-3"
      >
        <h2 class="text-base font-bold text-gray-900">Lịch sử các lượt đã nộp</h2>
        <div class="space-y-2">
          <div
            v-for="att in sessionDetail.attempts"
            :key="att.id"
            class="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100 text-sm"
          >
            <div>
              <span class="font-bold text-gray-900">Lần {{ att.attemptNumber }}</span>
              <span class="text-xs text-gray-500 ml-2">{{ att.submittedAt }}</span>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-extrabold text-emerald-600">{{ att.score }} / 10</span>
              <router-link
                :to="`/student/results/${att.id}`"
                class="text-xs font-semibold text-primary hover:underline"
              >
                Xem chi tiết
              </router-link>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  getStudentSessionDetailApi,
  startStudentSessionApi,
  stashPrefetchedExamStart,
  type StudentSessionDetailDto,
} from '@/api/student.api'

const route = useRoute()
const router = useRouter()

const isLoading = ref(true)
const isStarting = ref(false)
const loadError = ref('')
const sessionDetail = ref<StudentSessionDetailDto | null>(null)
const passwordInput = ref('')
const isRoomCodeMasked = ref(true)

const toastState = ref({
  isOpen: false,
  type: 'error' as 'info' | 'success' | 'warning' | 'error',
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
  const id = Number(route.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    loadError.value = 'Mã ca thi không hợp lệ'
    isLoading.value = false
    return
  }
  try {
    sessionDetail.value = await getStudentSessionDetailApi(id)
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải thông tin ca thi'
  } finally {
    isLoading.value = false
  }
})

const handleEnterExam = async () => {
  if (!sessionDetail.value) return
  if (
    sessionDetail.value.hasPassword &&
    !sessionDetail.value.inProgressParticipantId &&
    !passwordInput.value.trim()
  ) {
    showToast('warning', 'Thiếu mật khẩu', 'Vui lòng nhập mật khẩu vào phòng thi!')
    return
  }
  isStarting.value = true
  try {
    const startedData = await startStudentSessionApi(
      sessionDetail.value.id,
      passwordInput.value.trim() || undefined,
    )
    passwordInput.value = ''
    stashPrefetchedExamStart(startedData)
    router.push({
      name: 'student-take-exam',
      params: { id: sessionDetail.value.id },
    })
  } catch (error: any) {
    showToast('error', 'Không thể vào thi', error.message || 'Vui lòng thử lại')
  } finally {
    isStarting.value = false
  }
}
</script>

<style scoped>
.room-code-masked {
  -webkit-text-security: disc;
  text-security: disc;
}
</style>
