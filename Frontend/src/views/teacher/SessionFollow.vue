<template>
  <div class="w-full h-full flex flex-col gap-4 pb-8">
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
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
        <router-link to="/teacher/session-manage" class="hover:text-primary transition-colors">
          Tổ chức ca thi
        </router-link>
        <span>/</span>
        <span class="text-gray-800 font-semibold truncate">
          Theo dõi ca thi{{ sessionDetail?.nameSession ? `: ${sessionDetail.nameSession}` : '' }}
        </span>
      </div>
    </div>

    <div
      v-if="isLoading"
      class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400"
    >
      Đang tải thông tin ca thi...
    </div>

    <div
      v-else-if="loadError"
      class="bg-white rounded-2xl border border-red-200 p-10 text-center flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <router-link
        to="/teacher/session-manage"
        class="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-semibold text-gray-700"
      >
        Quay lại danh sách ca thi
      </router-link>
    </div>

    <div v-else-if="sessionDetail" class="w-full flex-1 flex flex-col xl:flex-row gap-5">
    <!-- Detail exam session-->
    <div class="border-2 border-blue-300 rounded-lg overflow-hidden xl:w-[340px] shrink-0 h-fit">
      <div
        class="flex items-center gap-2 text-blue-700 bg-[rgb(227,241,254)] p-6 shadow-sm shadow-blue-300 relative z-10"
      >
        <Icon name="calendar-alt" size="24"></Icon>
        <span class="font-bold text-xl">Thông tin ca thi</span>
      </div>

      <div class="h-fit px-4 py-5 bg-white">
        <div class="flex flex-col gap-4">
          <div class="flex-1 rounded-lg">
            <div class="text-[15px] font-normal">Tên ca thi:</div>
            <div class="mt-1 text-[17px] font-semibold text-black/80">{{ sessionDetail.nameSession }}</div>
          </div>
          <div class="flex-1 rounded-lg">
            <div class="text-[15px] font-normal whitespace-nowrap">Môn thi:</div>
            <div
              class="mt-1 text-[13px] font-medium px-2 py-1 w-fit text-white rounded-md bg-[rgb(15,109,233)]"
            >
              {{ sessionDetail.subjectName || 'Chưa phân môn' }}
            </div>
          </div>

          <div class="flex-1 rounded-lg">
            <div class="text-[15px] font-normal">Đề thi:</div>
            <div class="mt-1 text-base font-semibold text-black/80 flex items-center gap-2 flex-wrap">
              <Icon name="book-open" size="18" class="text-blue"></Icon>
              <span>{{ sessionDetail.examName }}</span>
              <span
                v-if="(sessionDetail.variantCount || 1) > 1"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
              >
                {{ sessionDetail.variantCount }} mã đề
              </span>
            </div>
          </div>
          <div class="flex items-center gap-4 flex-wrap">
            <div class="flex-1 rounded-lg">
              <div class="text-[15px] font-normal whitespace-nowrap">Mật khẩu:</div>
              <div class="mt-1 text-base font-semibold text-black/80 flex items-center gap-2">
                <Icon name="lock" size="18" class="text-blue"></Icon>
                <span>{{ sessionDetail.password || 'Không có' }}</span>
              </div>
            </div>
            <div class="flex-1 rounded-lg">
              <div class="text-[15px] font-normal whitespace-nowrap">Thời gian làm bài:</div>
              <div class="mt-1 text-base font-normal text-black/80 flex items-center gap-2">
                <Icon name="hourglass" size="18" class="text-blue"></Icon>
                <span>{{ sessionDetail.duration }} phút</span>
              </div>
            </div>
            <div class="flex-1 rounded-lg">
              <div class="text-[15px] font-normal whitespace-nowrap">Số câu hỏi:</div>
              <div class="mt-1 text-base font-normal text-black/80 flex items-center gap-2">
                <Icon name="message-question" size="18" class="text-blue"></Icon>
                <span>{{ sessionDetail.questionCount }}</span>
              </div>
            </div>
          </div>
          <div class="rounded-lg">
            <div class="text-[15px] font-normal whitespace-nowrap">Lớp học:</div>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <span
                v-for="cls in sessionDetail.nameClass.split(',').map((s) => s.trim()).filter(Boolean)"
                :key="cls"
                class="text-[13px] font-medium border-2 border-blue-300 text-blue-700 rounded-lg w-fit px-2.5 py-0.5"
              >
                {{ cls }}
              </span>
            </div>
          </div>
          <div class="flex-1 rounded-lg">
            <div class="text-[15px] font-normal">Ngày thi:</div>
            <div class="mt-1 text-base font-normal text-black/80 flex items-center gap-2">
              <Icon name="calendar-event" size="18" class="text-blue"></Icon>
              <span>{{ formatDateLabel(sessionDetail.startTime) }}</span>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div class="flex-1 rounded-lg">
              <div class="text-[15px] font-normal">Giờ bắt đầu:</div>
              <div class="mt-1 text-base font-normal text-black/80 flex items-center gap-2">
                <Icon name="clock" size="18" class="text-blue"></Icon>
                <span>{{ formatTimeLabel(sessionDetail.startTime) }}</span>
              </div>
            </div>
            <div class="flex-1 rounded-lg">
              <div class="text-[15px] font-normal">Giờ kết thúc:</div>
              <div class="mt-1 text-base font-normal text-black/80 flex items-center gap-2">
                <Icon name="clock" size="18" class="text-blue"></Icon>
                <span>{{ formatTimeLabel(sessionDetail.endTime) }}</span>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-3">
            <div class="rounded-xl border border-gray-200 bg-gray-50/80 p-3 flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-sm font-semibold text-gray-800">Xem lời giải &amp; đáp án</span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                  :class="
                    sessionDetail.canViewAnswersNow
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : sessionDetail.answerViewMode === 'after_session_end'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-gray-100 text-gray-600 border-gray-200'
                  "
                >
                  {{
                    sessionDetail.canViewAnswersNow
                      ? 'Đang mở cho HS'
                      : sessionDetail.answerViewMode === 'after_session_end'
                        ? 'Tự mở khi hết giờ'
                        : 'Đang ẩn'
                  }}
                </span>
              </div>

              <DropdownFilter
                :model-value="currentAnswerViewMode"
                :list="listAnswerViewModes"
                :icon="sessionDetail.canViewAnswersNow ? 'eye' : 'eye-slash'"
                class="w-full"
                @update:model-value="handleChangeAnswerViewMode"
              />

              <div class="flex items-center justify-between gap-2 pt-0.5">
                <span class="text-[11px] text-gray-500 leading-snug">
                  Có thể thay đổi bất cứ lúc nào, kể cả khi ca thi đã kết thúc.
                </span>
                <button
                  type="button"
                  :disabled="isUpdatingAnswerVisibility"
                  @click="handleQuickToggleAnswers"
                  class="px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                  :class="
                    sessionDetail.canViewAnswersNow
                      ? 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  "
                >
                  {{
                    isUpdatingAnswerVisibility
                      ? 'Đang lưu...'
                      : sessionDetail.canViewAnswersNow
                        ? 'Ẩn đáp án'
                        : 'Mở đáp án ngay'
                  }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div class="flex-1 rounded-lg text-black/80">
                <div class="text-[15px] font-normal">Đảo câu hỏi và đáp án:</div>
                <div
                  class="mt-1 text-base font-normal flex items-center gap-2"
                  :class="sessionDetail.isShuffled ? 'text-green-700' : 'text-gray-500'"
                >
                  <Icon name="checks" size="20"></Icon>
                  <span>{{ sessionDetail.isShuffled ? 'Có' : 'Không' }}</span>
                </div>
              </div>
              <div class="flex-1 rounded-lg text-black/80">
                <div class="text-[15px] font-normal">Cho phép thi lại:</div>
                <div
                  class="mt-1 text-base font-normal flex items-center gap-2"
                  :class="sessionDetail.allowRetake ? 'text-green-700' : 'text-gray-500'"
                >
                  <Icon name="reload" size="18"></Icon>
                  <span>
                    {{
                      sessionDetail.isUnlimitedAttempts || sessionDetail.maxAttempts === 0
                        ? 'Không giới hạn'
                        : sessionDetail.allowRetake
                          ? `Tối đa ${sessionDetail.maxAttempts} lần`
                          : 'Không (1 lần)'
                    }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="flex-1 rounded-lg text-black/80">
            <div class="text-[15px] font-normal">Ghi chú:</div>
            <div
              v-if="sessionDetail.note"
              class="mt-1 text-sm flex items-center gap-2 rounded-xl bg-amber-100 p-3 font-normal"
            >
              <Icon name="document" size="18" class="text-amber-700 shrink-0"></Icon>
              <span>{{ sessionDetail.note }}</span>
            </div>
            <div v-else class="mt-1 text-sm text-gray-400 italic">Không có ghi chú</div>
          </div>
          <div class="flex-1 rounded-lg text-black/80">
            <div class="text-[15px] font-normal">Trạng thái:</div>
            <div
              class="mt-1 text-sm font-medium py-1 px-3 rounded-xl w-fit shadow"
              :class="{
                'text-green-700 bg-green-100': sessionDetail.status === 'Đang diễn ra',
                'text-yellow-700 bg-yellow-100': sessionDetail.status === 'Sắp diễn ra',
                'text-gray-600 bg-gray-100': sessionDetail.status === 'Đã kết thúc',
              }"
            >
              {{ sessionDetail.status }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!--Follow exam session-->
    <div
      class="flex-1 w-full min-w-0 border-2 border-blue-300 rounded-lg overflow-hidden bg-[rgb(227,241,254)] flex flex-col"
    >
      <div
        class="flex flex-wrap items-center justify-between gap-3 w-full px-4 py-4 sm:px-6 sm:py-5 shadow-sm shadow-blue-300 relative z-10"
      >
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <div class="inline-flex p-1 rounded-xl bg-white/80 border border-blue-200">
            <button
              type="button"
              @click="activeFollowTab = 'participants'"
              :class="
                activeFollowTab === 'participants'
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : 'text-blue-800 hover:bg-blue-50 font-semibold'
              "
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Icon name="group" size="17" class="shrink-0" />
              <span>Danh sách thí sinh</span>
            </button>
            <button
              type="button"
              @click="activeFollowTab = 'leaderboard'"
              :class="
                activeFollowTab === 'leaderboard'
                  ? 'bg-amber-500 text-white shadow-xs font-bold'
                  : 'text-blue-800 hover:bg-blue-50 font-semibold'
              "
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Icon name="star" size="16" class="shrink-0" />
              <span>Bảng xếp hạng</span>
            </button>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            @click="router.push(`/teacher/session-manage/${sessionDetail.id}/integrity`)"
            class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white text-blue-700 hover:bg-blue-50 border border-blue-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            title="Xem dòng thời gian toàn vẹn bài thi"
          >
            <Icon name="check-shield" size="15" />
            <span>Toàn vẹn bài thi</span>
          </button>
          <div
            class="flex items-center gap-1.5 text-white bg-[rgb(15,109,233)] w-fit px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap"
            title="Số thí sinh đã nộp bài / Tổng số thí sinh"
          >
            <Icon name="user-line" size="16"></Icon>
            <span>{{ sessionDetail.stats.submittedStudents }}/{{ sessionDetail.stats.totalStudents }}</span>
          </div>
          <button
            type="button"
            @click="fetchSessionDetail"
            class="p-1.5 sm:p-2 rounded-lg bg-white text-blue-700 hover:bg-blue-50 border border-blue-200 transition-colors cursor-pointer"
            title="Làm mới danh sách"
          >
            <Icon name="reload" size="17"></Icon>
          </button>
        </div>
      </div>
      <div v-if="activeFollowTab === 'leaderboard'" class="flex-1 p-3 sm:p-4 bg-white min-w-0">
        <StudentLeaderboardCard
          role="teacher"
          :sessionId="sessionDetail.id"
          defaultPeriod="session"
          :maxPreviewRows="15"
        />
      </div>

      <div v-else class="flex-1 px-3 sm:px-4 py-4 bg-white flex flex-col gap-4 min-w-0">
        <!-- Phân phối mã đề cho thí sinh (khi đề thi có nhiều mã đề) -->
        <div
          v-if="(sessionDetail.variantDistribution?.length || 0) > 1"
          class="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs"
        >
          <span class="font-bold text-indigo-900 inline-flex items-center gap-1.5 mr-1">
            <Icon name="copy" size="14" class="text-indigo-600" />
            Phân phối {{ sessionDetail.variantDistribution!.length }} mã đề:
          </span>
          <span
            v-for="vd in sessionDetail.variantDistribution!.slice(0, 12)"
            :key="vd.code"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-800 font-mono font-semibold"
          >
            <span>Mã {{ vd.code }}:</span>
            <strong class="text-indigo-600">{{ vd.count }} HS</strong>
          </span>
          <span
            v-if="sessionDetail.variantDistribution!.length > 12"
            class="text-[11px] text-indigo-700/80 font-medium"
          >
            +{{ sessionDetail.variantDistribution!.length - 12 }} mã khác
          </span>
        </div>

        <!-- Toolbar: Bulk actions (when selected) + Search -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div
            v-if="selectedStudentIds.length > 0"
            class="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm"
          >
            <span class="font-semibold text-blue-800">
              Đã chọn {{ selectedStudentIds.length }} thí sinh
            </span>
            <span class="text-blue-200">|</span>
            <button
              type="button"
              :disabled="isBulkProcessing"
              @click="exportSelectedStudentsCsv"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="download" size="15" />
              <span>Xuất CSV</span>
            </button>
            <button
              type="button"
              :disabled="isBulkProcessing"
              @click="handleBulkResetViolations"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-amber-700 border border-amber-200 hover:bg-amber-50 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="reload" size="15" />
              <span>Xóa cảnh báo</span>
            </button>
            <button
              type="button"
              :disabled="isBulkProcessing"
              @click="openBulkConfirm('reset_attempt')"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="reload" size="15" />
              <span>Cho thi lại</span>
            </button>
            <button
              type="button"
              :disabled="isBulkProcessing"
              @click="openBulkConfirm('suspend')"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-red-600 border border-red-200 hover:bg-red-50 font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="ban" size="15" />
              <span>Đình chỉ thi</span>
            </button>
            <button
              type="button"
              @click="selectedStudentIds = []"
              class="text-xs text-gray-500 hover:text-gray-800 underline ml-1 cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
          <Search
            v-model="searchStudent"
            placeholder="Tìm kiếm thí sinh"
            class="w-full sm:w-64 sm:ml-auto"
          />
        </div>
        <!--Table-->
        <div
          v-if="filteredStudents.length === 0"
          class="py-12 flex flex-col items-center justify-center gap-2 text-center text-sm text-gray-400"
        >
          <Icon name="group" size="32" class="text-gray-300" />
          <span>
            {{
              sessionDetail.students.length === 0
                ? 'Chưa có sinh viên nào tham gia ca thi'
                : 'Không tìm thấy thí sinh phù hợp.'
            }}
          </span>
        </div>
        <div v-else class="w-full overflow-x-auto custom-scrollbar">
          <Table
            v-model:selectedIds="selectedStudentIds"
            :listTitle="titletable1"
            :listBody="filteredStudents"
            customClassTitle="whitespace-nowrap"
          >
            <template #name="{ item }">
              <div class="min-w-[160px] max-w-[240px]">
                <div class="font-semibold text-sm text-gray-900 truncate" :title="item.name">
                  {{ item.name }}
                </div>
                <div class="text-xs text-gray-500 truncate" :title="item.email">
                  {{ item.email }}
                </div>
              </div>
            </template>
            <template #variantCode="{ item }">
              <span
                v-if="item.variantCode"
                class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap"
              >
                Mã {{ item.variantCode }}
              </span>
              <span v-else class="text-xs text-gray-400">-</span>
            </template>
            <template #score="{ item }">
              <span class="font-semibold text-gray-800 tabular-nums whitespace-nowrap">
                {{ item.score !== null && item.score !== undefined ? item.score : '-' }}
              </span>
            </template>
            <template #countViolation="{ item }">
              <span
                :class="
                  item.countViolation > 0
                    ? 'text-red-600 text-xs inline-flex items-center justify-center w-7 h-7 border border-red-300 bg-red-50 rounded-full font-semibold tabular-nums'
                    : 'text-gray-600 tabular-nums'
                "
                >{{ item.countViolation }}</span
              >
            </template>
            <template #status="{ item }">
              <span
                :class="{
                  'text-green-700 border-green-300 bg-green-50': item.status === 'Đã nộp bài',
                  'text-blue-700 border-blue-300 bg-blue-50': item.status === 'Đang làm',
                  'text-red-700 border-red-300 bg-red-50': item.status === 'Đình chỉ',
                  'text-gray-600 border-gray-300 bg-gray-50':
                    item.status !== 'Đã nộp bài' &&
                    item.status !== 'Đang làm' &&
                    item.status !== 'Đình chỉ',
                }"
                class="inline-flex text-xs items-center justify-center px-2.5 py-1 border rounded-lg whitespace-nowrap font-medium"
                >{{ item.status }}</span
              >
            </template>
            <template #action="{ item }">
              <div class="flex items-center justify-end gap-1.5 whitespace-nowrap">
                <button
                  v-if="item.participantId && sessionDetail"
                  type="button"
                  @click.stop="router.push(`/teacher/session-manage/${sessionDetail.id}/integrity/${item.participantId}`)"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors cursor-pointer whitespace-nowrap"
                  title="Xem dòng thời gian bài thi"
                >
                  <Icon name="history" size="14" />
                  <span>Nhật ký</span>
                </button>
                <button
                  type="button"
                  @click.stop="router.push(`/teacher/students/${item.id}/knowledge-map`)"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer whitespace-nowrap"
                  title="Xem bản đồ năng lực học sinh"
                >
                  <Icon name="chart-trend" size="14" />
                  <span>Năng lực</span>
                </button>
              </div>
            </template>
          </Table>
        </div>
      </div>
    </div>
  </div>

    <PopupConfirm
      v-model="confirmState.isOpen"
      variant="warning"
      :title="confirmState.title"
      :message="confirmState.message"
      @confirm="executeConfirmedBulkAction"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Table from '@/components/custom/Table.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import StudentLeaderboardCard from '@/components/shared/StudentLeaderboardCard.vue'
import {
  getSessionDetailApi,
  sessionParticipantActionApi,
  updateSessionAnswerVisibilityApi,
  type AnswerViewMode,
  type SessionDetailDto,
  type SessionParticipantBulkAction,
} from '@/api/session.api'

const route = useRoute()
const router = useRouter()

const sessionDetail = ref<SessionDetailDto | null>(null)
const activeFollowTab = ref<'participants' | 'leaderboard'>('participants')
const isLoading = ref(true)
const loadError = ref('')
const searchStudent = ref('')
const selectedStudentIds = ref<number[]>([])
const isBulkProcessing = ref(false)
const isUpdatingAnswerVisibility = ref(false)

const listAnswerViewModes = [
  { key: 'never', name: 'Ẩn đáp án' },
  { key: 'after_session_end', name: 'Sau khi ca thi kết thúc' },
  { key: 'after_submit', name: 'Ngay sau khi nộp bài' },
]

const currentAnswerViewMode = computed<AnswerViewMode>(() => {
  if (!sessionDetail.value) return 'never'
  return (
    sessionDetail.value.answerViewMode ||
    (sessionDetail.value.showAnswers ? 'after_submit' : 'never')
  )
})

const applyAnswerViewMode = async (mode: AnswerViewMode) => {
  if (!sessionDetail.value || isUpdatingAnswerVisibility.value) return
  if (mode === currentAnswerViewMode.value) return
  isUpdatingAnswerVisibility.value = true
  try {
    const res = await updateSessionAnswerVisibilityApi(sessionDetail.value.id, mode)
    sessionDetail.value = {
      ...sessionDetail.value,
      showAnswers: res.data.showAnswers,
      answerViewMode: res.data.answerViewMode,
      answerViewModeLabel: res.data.answerViewModeLabel,
      canViewAnswersNow: res.data.canViewAnswersNow,
    }
    showToast('success', 'Cập nhật thành công', res.message)
  } catch (error: any) {
    showToast(
      'error',
      'Cập nhật thất bại',
      error.message || 'Không thể cập nhật chế độ xem đáp án',
    )
  } finally {
    isUpdatingAnswerVisibility.value = false
  }
}

const handleChangeAnswerViewMode = (val: unknown) => {
  const mode = String(val || '') as AnswerViewMode
  if (mode === 'never' || mode === 'after_submit' || mode === 'after_session_end') {
    applyAnswerViewMode(mode)
  }
}

const handleQuickToggleAnswers = () => {
  if (!sessionDetail.value) return
  const nextMode: AnswerViewMode = sessionDetail.value.canViewAnswersNow
    ? 'never'
    : 'after_submit'
  applyAnswerViewMode(nextMode)
}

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

const confirmState = ref<{
  isOpen: boolean
  action: SessionParticipantBulkAction | null
  title: string
  message: string
}>({
  isOpen: false,
  action: null,
  title: '',
  message: '',
})

const titletable1 = computed(() => {
  const cols = [{ title: 'Thí sinh', key: 'name' }]
  if ((sessionDetail.value?.variantCount || 1) > 1) {
    cols.push({
      title: 'Mã đề',
      key: 'variantCode',
      tdClass: 'text-center',
      thClass: 'text-center',
    } as any)
  }
  cols.push(
    { title: 'Trạng thái', key: 'status', tdClass: 'text-center', thClass: 'text-center' } as any,
    { title: 'Điểm', key: 'score', tdClass: 'text-center', thClass: 'text-center' } as any,
    {
      title: 'Vi phạm',
      key: 'countViolation',
      tdClass: 'text-center',
      thClass: 'text-center',
    } as any,
    {
      title: 'Thao tác',
      key: 'action',
      tdClass: 'text-right',
      thClass: 'text-right',
    } as any,
  )
  return cols
})

const fetchSessionDetail = async () => {
  const sessionId = Number(route.params.id)
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    loadError.value = 'Mã ca thi không hợp lệ'
    isLoading.value = false
    return
  }

  isLoading.value = true
  loadError.value = ''
  try {
    sessionDetail.value = await getSessionDetailApi(sessionId)
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải thông tin ca thi'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  fetchSessionDetail()
})

watch(
  () => route.params.id,
  () => {
    fetchSessionDetail()
  },
)

const filteredStudents = computed(() => {
  const list = sessionDetail.value?.students || []
  const kw = searchStudent.value.trim().toLowerCase()
  if (!kw) return list
  return list.filter(
    (s) =>
      s.name.toLowerCase().includes(kw) ||
      s.email.toLowerCase().includes(kw) ||
      s.status.toLowerCase().includes(kw) ||
      (s.variantCode && s.variantCode.toLowerCase().includes(kw)),
  )
})

const formatDateLabel = (iso: string) => {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

const formatTimeLabel = (iso: string) => {
  if (!iso) return '--:--'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '--:--'
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

const runBulkAction = async (action: SessionParticipantBulkAction) => {
  if (!sessionDetail.value || selectedStudentIds.value.length === 0) return
  isBulkProcessing.value = true
  try {
    const res = await sessionParticipantActionApi(
      sessionDetail.value.id,
      action,
      selectedStudentIds.value,
    )
    showToast('success', 'Thành công', res.message)
    selectedStudentIds.value = []
    await fetchSessionDetail()
  } catch (error: any) {
    showToast('error', 'Thao tác thất bại', error.message || 'Không thể thực hiện thao tác')
  } finally {
    isBulkProcessing.value = false
  }
}

const handleBulkResetViolations = () => {
  runBulkAction('reset_violations')
}

const openBulkConfirm = (action: 'suspend' | 'reset_attempt') => {
  const count = selectedStudentIds.value.length
  if (count === 0) return
  if (action === 'suspend') {
    confirmState.value = {
      isOpen: true,
      action,
      title: 'Xác nhận đình chỉ thi',
      message: `Bạn có chắc muốn đình chỉ thi ${count} thí sinh đã chọn? Các thí sinh đang làm bài sẽ bị chốt điểm 0 và không thể tiếp tục làm bài.`,
    }
  } else {
    confirmState.value = {
      isOpen: true,
      action,
      title: 'Xác nhận cho phép thi lại',
      message: `Bạn có chắc muốn đặt lại bài làm cho ${count} thí sinh đã chọn? Kết quả thi hiện tại của các thí sinh này trong ca thi sẽ bị xóa để họ có thể vào thi lại.`,
    }
  }
}

const executeConfirmedBulkAction = async () => {
  if (!confirmState.value.action) return
  const action = confirmState.value.action
  confirmState.value.isOpen = false
  await runBulkAction(action)
}

const exportSelectedStudentsCsv = () => {
  if (!sessionDetail.value) return
  const selectedSet = new Set(selectedStudentIds.value)
  const rows = sessionDetail.value.students.filter((s) => selectedSet.has(s.id))
  if (rows.length === 0) return

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '')
    return `"${str.replace(/"/g, '""')}"`
  }

  const headers = ['STT', 'Họ và tên', 'Email', 'Lớp', 'Trạng thái', 'Điểm', 'Số lần vi phạm', 'Thời gian nộp']
  const csvLines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((s, idx) =>
      [
        idx + 1,
        s.name,
        s.email,
        s.className,
        s.status,
        s.score !== null && s.score !== undefined ? s.score : '',
        s.countViolation,
        s.submittedAt ? new Date(s.submittedAt).toLocaleString('vi-VN') : '',
      ]
        .map(escapeCsv)
        .join(','),
    ),
  ]

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `danh-sach-thi-sinh-${sessionDetail.value.nameSession || sessionDetail.value.id}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  showToast('success', 'Đã xuất danh sách', `Đã xuất ${rows.length} thí sinh ra file CSV.`)
}
</script>

<style lang="css">
.test {
  background-color: rgb(217, 236, 255);
}
</style>
