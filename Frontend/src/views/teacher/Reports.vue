<template>
  <div class="w-full h-full flex flex-col gap-5 sm:gap-6 pb-10">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Header -->
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-primary-bg">Báo cáo thống kê</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Phân tích kết quả học tập, phổ điểm và câu hỏi cần lưu ý từ dữ liệu thi thực tế.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="secondary" icon="reload" @click="refreshCurrentTab">Tải lại</Button>
        <Button v-if="activeReportTab === 'stats'" variant="primary" icon="download" @click="exportCsv">
          Xuất báo cáo CSV
        </Button>
        <Button
          v-else
          variant="primary"
          icon="flag"
          @click="isAdminReportOpen = true"
        >
          Báo lỗi hệ thống cho Admin
        </Button>
      </div>
    </div>

    <!-- Top Mode Tabs -->
    <div class="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        @click="activeReportTab = 'stats'"
        :class="
          activeReportTab === 'stats'
            ? 'bg-primary text-white shadow-sm font-bold'
            : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 font-medium'
        "
        class="px-4 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 transition-all cursor-pointer"
      >
        <Icon name="chart" size="18" />
        <span>Thống kê kết quả</span>
      </button>
      <button
        type="button"
        @click="activeReportTab = 'review'"
        :class="
          activeReportTab === 'review'
            ? 'bg-primary text-white shadow-sm font-bold'
            : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 font-medium'
        "
        class="px-4 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 transition-all cursor-pointer"
      >
        <Icon name="flag" size="18" />
        <span>Review &amp; Báo cáo câu hỏi</span>
        <span
          v-if="pendingReviewCount > 0"
          :class="activeReportTab === 'review' ? 'bg-white text-red-600' : 'bg-red-500 text-white'"
          class="px-2 py-0.5 rounded-full text-[11px] font-bold"
        >
          {{ pendingReviewCount }}
        </span>
      </button>
      <button
        type="button"
        @click="activeReportTab = 'sent'"
        :class="
          activeReportTab === 'sent'
            ? 'bg-primary text-white shadow-sm font-bold'
            : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 font-medium'
        "
        class="px-4 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 transition-all cursor-pointer"
      >
        <Icon name="send" size="18" />
        <span>Báo cáo đã gửi</span>
        <span
          v-if="sentReports.length > 0"
          :class="
            activeReportTab === 'sent'
              ? 'bg-white text-primary'
              : sentRespondedCount > 0
                ? 'bg-emerald-500 text-white'
                : 'bg-gray-200 text-gray-700'
          "
          class="px-2 py-0.5 rounded-full text-[11px] font-bold"
        >
          {{ sentReports.length }}
        </span>
      </button>
    </div>

    <template v-if="activeReportTab === 'stats'">
    <!-- Filters -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
      <Search
        v-model="searchKeyword"
        placeholder="Tìm kiếm ca thi, học sinh..."
        custom-class="mt-0 h-[42px]"
      />
      <DropdownFilter
        v-model="selectedClass"
        :list="classList"
        icon="community"
        button-class="p-2 rounded-lg h-[42px]"
      />
      <DropdownFilter
        v-model="selectedSession"
        :list="sessionList"
        icon="calendar-alt"
        button-class="p-2 rounded-lg h-[42px]"
      />
      <DropdownFilter
        v-model="selectedPeriod"
        :list="periodList"
        icon="clock"
        button-class="p-2 rounded-lg h-[42px]"
      />
    </div>

    <div v-if="isLoading" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
      Đang tổng hợp dữ liệu báo cáo...
    </div>

    <template v-else>
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1.5">
          <span class="text-xs font-semibold uppercase text-gray-500">Điểm trung bình</span>
          <span class="text-2xl sm:text-3xl font-extrabold text-primary">{{ reportData.kpi.avgScore }} / 10</span>
          <span class="text-xs text-gray-400">Tính trên {{ reportData.kpi.totalSubmissions }} bài nộp</span>
        </div>
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1.5">
          <span class="text-xs font-semibold uppercase text-gray-500">Tỉ lệ đạt (&ge; 5.0)</span>
          <span class="text-2xl sm:text-3xl font-extrabold text-emerald-600">{{ reportData.kpi.passRate }}%</span>
          <span class="text-xs text-gray-400">Tỉ lệ hoàn thành: {{ reportData.kpi.completionRate }}%</span>
        </div>
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1.5">
          <span class="text-xs font-semibold uppercase text-gray-500">Tổng lượt nộp bài</span>
          <span class="text-2xl sm:text-3xl font-extrabold text-sky-600">{{ reportData.kpi.totalSubmissions }}</span>
          <span class="text-xs text-gray-400">Trong {{ reportData.sessions.length }} ca thi</span>
        </div>
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-1.5">
          <span class="text-xs font-semibold uppercase text-gray-500">Tổng lượt vi phạm</span>
          <span class="text-2xl sm:text-3xl font-extrabold text-red-600">{{ reportData.kpi.totalViolations }}</span>
          <span class="text-xs text-gray-400">Chuyển tab / rời màn hình thi</span>
        </div>
      </div>

      <!-- Charts & Difficulty Breakdown -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-7 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <h2 class="text-base font-bold text-gray-900 mb-3">Phổ điểm bài thi</h2>
          <div v-if="reportData.kpi.totalSubmissions === 0" class="py-16 text-center text-sm text-gray-400">
            Chưa có bài nộp nào để vẽ biểu đồ phổ điểm.
          </div>
          <apexchart
            v-else
            type="bar"
            height="290"
            :options="scoreChartOptions"
            :series="scoreChartSeries"
          />
        </div>

        <div class="lg:col-span-5 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-4">
          <h2 class="text-base font-bold text-gray-900">Tỉ lệ làm đúng theo mức độ</h2>
          <div class="flex flex-col gap-3.5 my-auto">
            <div v-for="lvl in reportData.difficultyBreakdown" :key="lvl.label" class="flex flex-col gap-1.5">
              <div class="flex justify-between text-xs sm:text-sm">
                <span class="font-semibold text-gray-700">{{ lvl.label }}</span>
                <span class="font-bold text-gray-900">
                  {{ lvl.accuracy }}% ({{ lvl.correct }}/{{ lvl.total }})
                </span>
              </div>
              <div class="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-500"
                  :class="
                    lvl.label === 'Dễ'
                      ? 'bg-emerald-500'
                      : lvl.label === 'Trung bình'
                        ? 'bg-sky-500'
                        : lvl.label === 'Khó'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                  "
                  :style="{ width: `${lvl.accuracy}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Sessions Summary Table -->
      <div class="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div class="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 class="text-base font-bold text-gray-900">Thống kê chi tiết theo ca thi</h2>
          <span class="text-xs text-gray-500">{{ filteredSessions.length }} ca thi</span>
        </div>
        <div v-if="filteredSessions.length === 0" class="py-10 text-center text-sm text-gray-400">
          Chưa có dữ liệu ca thi phù hợp.
        </div>
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[700px] text-left text-sm">
            <thead class="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-200">
              <tr class="[&>th]:px-4 [&>th]:py-3">
                <th>Ca thi</th>
                <th>Lớp học</th>
                <th>Ngày thi</th>
                <th class="text-center">Bài nộp</th>
                <th class="text-center">Điểm TB</th>
                <th class="text-center">Tỉ lệ đạt</th>
                <th class="text-center">Vi phạm</th>
                <th class="text-right">Phân tích</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="s in filteredSessions"
                :key="s.id"
                class="border-b border-gray-100 hover:bg-gray-50 [&>td]:px-4 [&>td]:py-3"
              >
                <td class="font-semibold text-gray-900">{{ s.name }}</td>
                <td class="text-gray-600">{{ s.className }}</td>
                <td class="text-gray-500">{{ s.date }}</td>
                <td class="text-center font-medium">{{ s.submittedCount }}/{{ s.assignedCount }}</td>
                <td class="text-center font-bold text-primary">{{ s.avgScore }}</td>
                <td class="text-center font-semibold text-emerald-600">{{ s.passRate }}%</td>
                <td class="text-center font-semibold" :class="s.violations > 0 ? 'text-red-600' : 'text-gray-500'">
                  {{ s.violations }}
                </td>
                <td class="text-right">
                  <div class="inline-flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      @click="router.push(`/teacher/session-manage/${s.id}/integrity`)"
                      class="px-2.5 py-1 rounded-lg text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer whitespace-nowrap"
                    >
                      Toàn vẹn
                    </button>
                    <button
                      type="button"
                      @click="openMistakesModal(s)"
                      class="px-2.5 py-1 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 cursor-pointer whitespace-nowrap"
                    >
                      Câu hay sai
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Top Students & At-Risk Students -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h2 class="text-base font-bold text-gray-900 mb-3">Học sinh đạt điểm cao nhất</h2>
          <div v-if="filteredTopStudents.length === 0" class="py-8 text-center text-sm text-gray-400">
            Chưa có dữ liệu học sinh nộp bài.
          </div>
          <div v-else class="space-y-2.5">
            <div
              v-for="(st, idx) in filteredTopStudents"
              :key="st.id"
              class="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                  #{{ idx + 1 }}
                </span>
                <div class="min-w-0">
                  <div class="font-semibold text-sm text-gray-900 truncate">{{ st.name }}</div>
                  <div class="text-xs text-gray-500 truncate">{{ st.email }} • {{ st.examsTaken }} bài</div>
                </div>
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <span class="font-extrabold text-base text-emerald-600">{{ st.avgScore }} đ</span>
                <button
                  type="button"
                  @click="router.push(`/teacher/students/${st.id}/knowledge-map`)"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer"
                  title="Xem bản đồ năng lực học sinh"
                >
                  <Icon name="chart-trend" size="13" />
                  <span>Năng lực</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h2 class="text-base font-bold text-gray-900 mb-3">Học sinh cần lưu ý (Điểm &lt; 5 hoặc có vi phạm)</h2>
          <div v-if="filteredAtRiskStudents.length === 0" class="py-8 text-center text-sm text-gray-400">
            Không có học sinh nào nằm trong nhóm cần lưu ý.
          </div>
          <div v-else class="space-y-2.5">
            <div
              v-for="st in filteredAtRiskStudents"
              :key="st.id"
              class="flex items-center justify-between p-3 rounded-xl bg-red-50/40 border border-red-100"
            >
              <div class="min-w-0">
                <div class="font-semibold text-sm text-gray-900 truncate">{{ st.name }}</div>
                <div class="text-xs text-gray-500 truncate">
                  {{ st.email }} • Vi phạm: <strong class="text-red-600">{{ st.violations }}</strong>
                </div>
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <span class="font-extrabold text-base text-red-600">{{ st.avgScore }} đ</span>
                <button
                  type="button"
                  @click="router.push(`/teacher/students/${st.id}/knowledge-map`)"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Xem bản đồ năng lực & điểm yếu"
                >
                  <Icon name="chart-trend" size="13" />
                  <span>Năng lực</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Mistakes Modal -->
    <Popup
      v-model="isMistakesModalOpen"
      :title="`Câu hỏi học sinh hay sai - ${selectedMistakeSession?.name || ''}`"
      width="640px"
      icon="alert"
      btnAcceptText="Đóng"
      @accept="isMistakesModalOpen = false"
    >
      <template #custom-body>
        <div class="p-5 max-h-[60vh] overflow-y-auto custom-scrollbar space-y-3">
          <div
            v-if="!selectedMistakeSession || selectedMistakeSession.topMistakes.length === 0"
            class="py-8 text-center text-sm text-gray-400"
          >
            Chưa ghi nhận câu trả lời sai nào trong ca thi này.
          </div>
          <div
            v-for="(q, idx) in selectedMistakeSession?.topMistakes || []"
            :key="q.id"
            class="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 space-y-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-primary">Top {{ idx + 1 }} • {{ q.level }}</span>
              <span class="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                Sai {{ q.wrongCount }}/{{ q.totalAnswered }} ({{ q.wrongRate }}%)
              </span>
            </div>
            <p class="text-sm font-medium text-gray-900">{{ q.content }}</p>
          </div>
        </div>
      </template>
    </Popup>
    </template>

    <!-- Tab 2: Review & Báo cáo câu hỏi -->
    <template v-else-if="activeReportTab === 'review'">
      <div class="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="tab in reviewStatusTabs"
            :key="tab.key"
            type="button"
            @click="reviewStatusFilter = tab.key"
            :class="
              reviewStatusFilter === tab.key
                ? 'bg-primary text-white font-bold shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium'
            "
            class="px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {{ tab.label }} ({{ tab.count }})
          </button>
        </div>
        <Search
          v-model="reviewSearchKeyword"
          placeholder="Tìm theo người báo, lý do, câu hỏi..."
          custom-class="mt-0"
          class="w-full sm:w-72"
        />
      </div>

      <div v-if="isLoadingInbox" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
        Đang tải danh sách báo cáo câu hỏi...
      </div>
      <div
        v-else-if="filteredInboxReports.length === 0"
        class="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm text-gray-400"
      >
        Chưa có báo cáo câu hỏi nào phù hợp.
      </div>
      <div v-else class="flex flex-col gap-3.5">
        <div
          v-for="rep in filteredInboxReports"
          :key="rep.id"
          class="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs flex flex-col gap-3"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span
                :class="{
                  'bg-amber-50 text-amber-700 border-amber-200': rep.status === 'pending',
                  'bg-emerald-50 text-emerald-700 border-emerald-200': rep.status === 'resolved',
                  'bg-gray-100 text-gray-600 border-gray-200': rep.status === 'rejected',
                }"
                class="px-2.5 py-1 rounded-full border text-xs font-bold"
              >
                {{ rep.statusLabel }}
              </span>
              <span class="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                {{ rep.sourceLabel }}
              </span>
              <span class="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-semibold">
                {{ rep.reason }}
              </span>
            </div>
            <span class="text-xs text-gray-400">{{ formatReportTime(rep.createdAt) }}</span>
          </div>

          <div class="text-xs sm:text-sm text-gray-600">
            Người báo cáo:
            <strong class="text-gray-900">{{ rep.reporter?.name || 'Người dùng' }}</strong>
            ({{ rep.reporter?.role === 'teacher' ? 'Giáo viên khác' : 'Học sinh' }} • {{ rep.reporter?.email }})
            <span v-if="rep.session" class="ml-2">
              • Ca thi: <strong class="text-gray-800">{{ rep.session.name }}</strong>
            </span>
          </div>

          <div class="text-sm text-gray-800 bg-gray-50 p-3.5 rounded-xl border border-gray-100 whitespace-pre-line">
            {{ rep.content }}
          </div>

          <div
            v-if="rep.question"
            class="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-2"
          >
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-bold text-primary">
                Câu hỏi #{{ rep.question.id }}
                <span class="font-normal text-gray-500">
                  ({{ rep.question.examId ? 'Thuộc đề thi' : 'Thuộc kho ngân hàng' }})
                </span>
              </span>
            </div>
            <p class="text-sm font-semibold text-gray-900 whitespace-pre-line">{{ rep.question.content }}</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div
                v-for="(ans, aIdx) in rep.question.answers"
                :key="ans.id"
                :class="
                  ans.isCorrect
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                    : 'bg-white border-gray-200 text-gray-700'
                "
                class="px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-2"
              >
                <span class="font-bold">{{ ['A', 'B', 'C', 'D'][aIdx] || aIdx + 1 }}.</span>
                <span class="truncate flex-1">{{ ans.content }}</span>
                <span v-if="ans.isCorrect" class="text-[11px] text-emerald-700 font-bold shrink-0">Đúng</span>
              </div>
            </div>
          </div>

          <div
            v-if="rep.responseNote"
            class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900"
          >
            <strong>Phản hồi đã lưu:</strong> {{ rep.responseNote }}
          </div>

          <div class="flex justify-end">
            <Button
              variant="primary"
              icon="edit"
              customClass="text-xs"
              @click="openReviewModal(rep)"
            >
              {{ rep.question ? 'Review & Sửa câu hỏi' : 'Xem & Phản hồi' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Review & Edit Question + Auto Re-grade Modal -->
      <Teleport to="body">
        <div
          v-if="activeReviewReport"
          class="fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          @mousedown.self="activeReviewReport = null"
        >
          <div class="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <h3 class="text-lg font-bold text-gray-900">
                  Review câu hỏi &amp; Xử lý báo cáo #{{ activeReviewReport.id }}
                </h3>
                <p class="text-xs text-gray-500 mt-0.5">
                  {{ activeReviewReport.reason }} • Từ {{ activeReviewReport.reporter?.name }}
                </p>
              </div>
              <button
                type="button"
                @click="activeReviewReport = null"
                class="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 inline-flex items-center justify-center cursor-pointer"
              >
                <Icon name="x" size="20" />
              </button>
            </div>

            <div class="p-6 overflow-y-auto space-y-4">
              <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
                <strong>Nội dung báo cáo:</strong> {{ activeReviewReport.content }}
              </div>

              <!-- Question Editor (when report references a question) -->
              <div v-if="reviewEditQuestion" class="space-y-3 p-4 rounded-2xl bg-gray-50 border border-gray-200">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold uppercase tracking-wider text-primary">
                    Chỉnh sửa trực tiếp câu hỏi &amp; đáp án
                  </span>
                  <span
                    v-if="activeReviewReport.question?.examId"
                    class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold"
                  >
                    Tự động chấm lại điểm bài đã nộp
                  </span>
                </div>

                <div>
                  <label class="text-xs font-semibold text-gray-700 block mb-1">Nội dung câu hỏi</label>
                  <textarea
                    v-model="reviewEditQuestion.content"
                    rows="3"
                    class="w-full p-2.5 text-sm border border-gray-300 rounded-xl bg-white outline-none focus:border-primary"
                  ></textarea>
                </div>

                <div class="space-y-2">
                  <label class="text-xs font-semibold text-gray-700 block">
                    Các đáp án (nhấn vào chữ cái A/B/C/D để đặt làm đáp án đúng)
                  </label>
                  <div
                    v-for="(ans, aIdx) in reviewEditQuestion.answers"
                    :key="ans.id"
                    :class="
                      ans.isCorrect
                        ? 'border-emerald-400 bg-emerald-50/70'
                        : 'border-gray-200 bg-white'
                    "
                    class="flex items-center gap-2 p-2 rounded-xl border transition-colors"
                  >
                    <button
                      type="button"
                      @click="setReviewCorrectAnswer(ans.id)"
                      :class="
                        ans.isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      "
                      class="w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer"
                      title="Đặt làm đáp án đúng"
                    >
                      {{ ['A', 'B', 'C', 'D'][aIdx] || aIdx + 1 }}
                    </button>
                    <input
                      v-model="ans.content"
                      type="text"
                      class="flex-1 min-w-0 text-sm bg-transparent outline-none text-gray-800"
                    />
                    <span v-if="ans.isCorrect" class="text-xs font-bold text-emerald-700 px-2 shrink-0">
                      Đáp án đúng
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label class="text-xs font-semibold uppercase text-gray-700 block mb-1.5">
                  Ghi chú phản hồi cho người báo cáo
                </label>
                <textarea
                  v-model="reviewResponseNote"
                  rows="3"
                  placeholder="Ví dụ: Đã kiểm tra và sửa đáp án đúng sang B, hệ thống đã cập nhật lại điểm cho cả lớp."
                  class="w-full p-3 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary"
                ></textarea>
              </div>
            </div>

            <div class="px-6 py-4 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" :disabled="isResolvingReview" @click="activeReviewReport = null">
                Hủy
              </Button>
              <Button
                variant="outline"
                :disabled="isResolvingReview"
                @click="submitTeacherReview('reject')"
              >
                Từ chối báo cáo
              </Button>
              <Button
                variant="primary"
                icon="save"
                :disabled="isResolvingReview"
                @click="submitTeacherReview('resolve')"
              >
                {{
                  isResolvingReview
                    ? 'Đang xử lý...'
                    : activeReviewReport.question?.examId
                      ? 'Lưu sửa & Chấm lại điểm'
                      : 'Lưu & Đánh dấu đã xử lý'
                }}
              </Button>
            </div>
          </div>
        </div>
      </Teleport>
    </template>

    <!-- Tab 3: Báo cáo tôi đã gửi (cho Admin hoặc Giáo viên khác) -->
    <template v-else>
      <div class="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="tab in sentTargetTabs"
              :key="tab.key"
              type="button"
              @click="sentTargetFilter = tab.key"
              :class="
                sentTargetFilter === tab.key
                  ? 'bg-primary text-white font-bold shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium'
              "
              class="px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-colors cursor-pointer"
            >
              {{ tab.label }} ({{ tab.count }})
            </button>
          </div>

          <Search
            v-model="sentSearchKeyword"
            placeholder="Tìm theo lý do, câu hỏi, phản hồi..."
            custom-class="mt-0"
            class="w-full sm:w-80"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
          <span class="text-xs font-semibold text-gray-500 mr-1">Trạng thái:</span>
          <button
            v-for="st in sentStatusTabs"
            :key="st.key"
            type="button"
            @click="sentStatusFilter = st.key"
            :class="
              sentStatusFilter === st.key
                ? 'bg-slate-800 text-white font-semibold'
                : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100 font-medium'
            "
            class="px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer"
          >
            {{ st.label }} ({{ st.count }})
          </button>
        </div>
      </div>

      <div v-if="isLoadingSent" class="bg-white rounded-2xl p-12 text-center text-sm text-gray-400">
        Đang tải danh sách báo cáo bạn đã gửi...
      </div>

      <div
        v-else-if="filteredSentReports.length === 0"
        class="bg-white rounded-2xl border border-gray-200 p-12 text-center flex flex-col items-center gap-2"
      >
        <Icon name="send" size="34" class="text-gray-300" />
        <p class="text-sm font-medium text-gray-600">
          {{
            sentReports.length === 0
              ? 'Bạn chưa gửi báo cáo nào cho Admin hoặc Giáo viên khác.'
              : 'Không có báo cáo nào phù hợp bộ lọc.'
          }}
        </p>
        <p class="text-xs text-gray-400 max-w-md">
          Các báo cáo lỗi câu hỏi từ Kho chia sẻ hoặc báo cáo sự cố hệ thống gửi Admin và phản hồi tương ứng sẽ hiển thị tại đây.
        </p>
      </div>

      <div v-else class="flex flex-col gap-3.5">
        <div
          v-for="rep in filteredSentReports"
          :key="rep.id"
          class="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs flex flex-col gap-3"
        >
          <div class="flex flex-wrap items-start justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <span
                :class="{
                  'bg-amber-50 text-amber-700 border-amber-200': rep.status === 'pending',
                  'bg-emerald-50 text-emerald-700 border-emerald-200': rep.status === 'resolved',
                  'bg-gray-100 text-gray-600 border-gray-200': rep.status === 'rejected',
                }"
                class="px-2.5 py-1 rounded-full border text-xs font-bold"
              >
                {{ rep.statusLabel }}
              </span>
              <span
                :class="
                  rep.targetRole === 'admin'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                "
                class="px-2.5 py-1 rounded-full border text-xs font-semibold"
              >
                {{
                  rep.targetRole === 'admin'
                    ? 'Gửi Quản trị viên (Admin)'
                    : `Gửi Giáo viên${rep.targetTeacher ? `: ${rep.targetTeacher.name}` : ''}`
                }}
              </span>
              <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                {{ rep.reason }}
              </span>
            </div>
            <span class="text-xs text-gray-400 whitespace-nowrap">
              Gửi lúc: {{ formatReportTime(rep.createdAt) }}
            </span>
          </div>

          <div
            v-if="rep.question"
            class="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/80 space-y-2"
          >
            <div class="text-xs font-bold text-primary">
              Câu hỏi #{{ rep.question.id }}
              <span class="font-normal text-gray-500">({{ rep.sourceLabel }})</span>
            </div>
            <p class="text-sm font-semibold text-gray-900 whitespace-pre-line">
              {{ rep.question.content }}
            </p>
          </div>

          <div class="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-1">
            <div class="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Nội dung bạn đã gửi
            </div>
            <p class="text-sm text-gray-800 whitespace-pre-line">{{ rep.content }}</p>
          </div>

          <div
            v-if="rep.status !== 'pending' || rep.responseNote"
            :class="
              rep.status === 'resolved'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            "
            class="p-4 rounded-xl border space-y-1.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-bold">
                <Icon
                  :name="rep.targetRole === 'admin' ? 'check-shield' : 'user-id-card'"
                  size="16"
                  :class="rep.status === 'resolved' ? 'text-emerald-700' : 'text-slate-600'"
                />
                <span>
                  {{
                    rep.targetRole === 'admin'
                      ? 'Phản hồi từ Quản trị viên (Admin)'
                      : `Phản hồi từ Giáo viên${rep.targetTeacher ? ` (${rep.targetTeacher.name})` : ''}`
                  }}
                </span>
              </div>
              <span v-if="rep.resolvedAt" class="text-[11px] opacity-75">
                Xử lý lúc: {{ formatReportTime(rep.resolvedAt) }}
              </span>
            </div>
            <p class="text-sm whitespace-pre-line leading-relaxed">
              {{ rep.responseNote || 'Báo cáo của bạn đã được xử lý.' }}
            </p>
          </div>

          <div
            v-else
            class="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-800 flex items-center gap-2"
          >
            <Icon name="clock" size="15" class="shrink-0" />
            <span>
              Đang chờ
              <strong>{{ rep.targetRole === 'admin' ? 'Quản trị viên' : 'Giáo viên phụ trách' }}</strong>
              kiểm tra và phản hồi...
            </span>
          </div>
        </div>
      </div>
    </template>

    <!-- Modal gửi báo cáo sự cố hệ thống cho Admin -->
    <ReportModal
      v-model="isAdminReportOpen"
      :adminOnly="true"
      defaultTab="admin"
      sourceType="system"
      contextTitle="Báo cáo sự cố / góp ý hệ thống"
      @submitted="handleAdminReportSubmitted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Popup from '@/components/custom/Popup.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import ReportModal from '@/components/custom/ReportModal.vue'
import {
  getTeacherReportsApi,
  type TeacherReportSessionDto,
  type TeacherReportsDto,
} from '@/api/teacher.api'
import {
  getMyReportsApi,
  getTeacherInboxReportsApi,
  resolveTeacherReportApi,
  type ReportItemDto,
} from '@/api/report.api'

const router = useRouter()
const activeReportTab = ref<'stats' | 'review' | 'sent'>('stats')
const inboxReports = ref<ReportItemDto[]>([])
const isLoadingInbox = ref(false)
const sentReports = ref<ReportItemDto[]>([])
const isLoadingSent = ref(false)
const sentTargetFilter = ref<'all' | 'teacher' | 'admin'>('all')
const sentStatusFilter = ref<'all' | 'pending' | 'resolved' | 'rejected'>('all')
const sentSearchKeyword = ref('')
const isAdminReportOpen = ref(false)
const reviewStatusFilter = ref<'all' | 'pending' | 'resolved' | 'rejected'>('all')
const reviewSearchKeyword = ref('')
const activeReviewReport = ref<ReportItemDto | null>(null)
const reviewEditQuestion = ref<{
  content: string
  answers: { id: number; content: string; isCorrect: boolean }[]
} | null>(null)
const reviewResponseNote = ref('')
const isResolvingReview = ref(false)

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

const isLoading = ref(true)
const searchKeyword = ref('')
const selectedClass = ref('all')
const selectedSession = ref('all')
const selectedPeriod = ref('all')

const periodList = [
  { key: 'all', name: 'Toàn thời gian' },
  { key: '7', name: '7 ngày gần nhất' },
  { key: '30', name: '30 ngày gần nhất' },
  { key: '90', name: '90 ngày gần nhất' },
]

const reportData = ref<TeacherReportsDto>({
  filters: { classes: [], sessions: [] },
  kpi: { avgScore: 0, passRate: 0, totalSubmissions: 0, completionRate: 0, totalViolations: 0 },
  scoreDistribution: { categories: [], counts: [] },
  difficultyBreakdown: [],
  sessions: [],
  topStudents: [],
  atRiskStudents: [],
})

const classList = computed(() => [
  { key: 'all', name: 'Tất cả lớp học' },
  ...reportData.value.filters.classes.map((c) => ({ key: String(c.id), name: c.name })),
])

const sessionList = computed(() => [
  { key: 'all', name: 'Tất cả ca thi' },
  ...reportData.value.filters.sessions.map((s) => ({ key: String(s.id), name: s.name })),
])

const fetchReports = async () => {
  isLoading.value = true
  try {
    reportData.value = await getTeacherReportsApi({
      classId: selectedClass.value,
      sessionId: selectedSession.value,
      period: selectedPeriod.value,
    })
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải dữ liệu báo cáo')
  } finally {
    isLoading.value = false
  }
}

const fetchInboxReports = async () => {
  isLoadingInbox.value = true
  try {
    inboxReports.value = await getTeacherInboxReportsApi()
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải danh sách báo cáo câu hỏi')
  } finally {
    isLoadingInbox.value = false
  }
}

const fetchSentReports = async () => {
  isLoadingSent.value = true
  try {
    sentReports.value = await getMyReportsApi()
  } catch (error: any) {
    showToast('error', 'Lỗi', error.message || 'Không thể tải danh sách báo cáo đã gửi')
  } finally {
    isLoadingSent.value = false
  }
}

const handleAdminReportSubmitted = async (msg: string) => {
  showToast('success', 'Đã gửi báo cáo', msg)
  activeReportTab.value = 'sent'
  await fetchSentReports()
}

const refreshCurrentTab = () => {
  if (activeReportTab.value === 'review') {
    fetchInboxReports()
  } else if (activeReportTab.value === 'sent') {
    fetchSentReports()
  } else {
    fetchReports()
  }
}

onMounted(() => {
  fetchReports()
  fetchInboxReports()
  fetchSentReports()
})

const sentRespondedCount = computed(
  () => sentReports.value.filter((r) => r.status !== 'pending').length,
)

const sentTargetTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: sentReports.value.length },
  {
    key: 'admin' as const,
    label: 'Gửi Admin',
    count: sentReports.value.filter((r) => r.targetRole === 'admin').length,
  },
  {
    key: 'teacher' as const,
    label: 'Gửi Giáo viên khác',
    count: sentReports.value.filter((r) => r.targetRole === 'teacher').length,
  },
])

const sentStatusTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: sentReports.value.length },
  {
    key: 'pending' as const,
    label: 'Chờ xử lý',
    count: sentReports.value.filter((r) => r.status === 'pending').length,
  },
  {
    key: 'resolved' as const,
    label: 'Đã xử lý',
    count: sentReports.value.filter((r) => r.status === 'resolved').length,
  },
  {
    key: 'rejected' as const,
    label: 'Từ chối',
    count: sentReports.value.filter((r) => r.status === 'rejected').length,
  },
])

const filteredSentReports = computed(() => {
  const kw = sentSearchKeyword.value.trim().toLowerCase()
  return sentReports.value.filter((r) => {
    if (sentTargetFilter.value !== 'all' && r.targetRole !== sentTargetFilter.value) return false
    if (sentStatusFilter.value !== 'all' && r.status !== sentStatusFilter.value) return false
    if (!kw) return true
    return (
      r.reason.toLowerCase().includes(kw) ||
      r.content.toLowerCase().includes(kw) ||
      (r.responseNote || '').toLowerCase().includes(kw) ||
      (r.question?.content || '').toLowerCase().includes(kw) ||
      (r.targetTeacher?.name || '').toLowerCase().includes(kw)
    )
  })
})

const pendingReviewCount = computed(
  () => inboxReports.value.filter((r) => r.status === 'pending').length,
)

const reviewStatusTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: inboxReports.value.length },
  {
    key: 'pending' as const,
    label: 'Chờ xử lý',
    count: inboxReports.value.filter((r) => r.status === 'pending').length,
  },
  {
    key: 'resolved' as const,
    label: 'Đã xử lý',
    count: inboxReports.value.filter((r) => r.status === 'resolved').length,
  },
  {
    key: 'rejected' as const,
    label: 'Từ chối',
    count: inboxReports.value.filter((r) => r.status === 'rejected').length,
  },
])

const filteredInboxReports = computed(() => {
  const kw = reviewSearchKeyword.value.trim().toLowerCase()
  return inboxReports.value.filter((r) => {
    if (reviewStatusFilter.value !== 'all' && r.status !== reviewStatusFilter.value) return false
    if (!kw) return true
    return (
      r.reason.toLowerCase().includes(kw) ||
      r.content.toLowerCase().includes(kw) ||
      (r.reporter?.name || '').toLowerCase().includes(kw) ||
      (r.question?.content || '').toLowerCase().includes(kw)
    )
  })
})

const formatReportTime = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN')
}

const openReviewModal = (rep: ReportItemDto) => {
  activeReviewReport.value = rep
  reviewResponseNote.value = rep.responseNote || ''
  if (rep.question) {
    reviewEditQuestion.value = {
      content: rep.question.content,
      answers: rep.question.answers.map((a) => ({
        id: a.id,
        content: a.content,
        isCorrect: Boolean(a.isCorrect),
      })),
    }
  } else {
    reviewEditQuestion.value = null
  }
}

const setReviewCorrectAnswer = (answerId: number) => {
  if (!reviewEditQuestion.value) return
  reviewEditQuestion.value.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const submitTeacherReview = async (action: 'resolve' | 'reject') => {
  if (!activeReviewReport.value) return
  if (
    action === 'resolve' &&
    reviewEditQuestion.value &&
    !reviewEditQuestion.value.answers.some((a) => a.isCorrect)
  ) {
    showToast('warning', 'Thiếu đáp án đúng', 'Vui lòng chọn ít nhất một đáp án đúng!')
    return
  }

  isResolvingReview.value = true
  try {
    const res = await resolveTeacherReportApi(activeReviewReport.value.id, {
      action,
      responseNote: reviewResponseNote.value.trim(),
      ...(action === 'resolve' && reviewEditQuestion.value
        ? { updatedQuestion: reviewEditQuestion.value }
        : {}),
    })
    showToast('success', 'Thành công', res.message)
    activeReviewReport.value = null
    await Promise.all([fetchInboxReports(), fetchReports()])
  } catch (err: any) {
    showToast('error', 'Xử lý thất bại', err.message || 'Không thể xử lý báo cáo')
  } finally {
    isResolvingReview.value = false
  }
}

watch([selectedClass, selectedSession, selectedPeriod], () => {
  fetchReports()
})

const filteredSessions = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return reportData.value.sessions
  return reportData.value.sessions.filter(
    (s) =>
      s.name.toLowerCase().includes(kw) ||
      s.className.toLowerCase().includes(kw) ||
      s.subjectName.toLowerCase().includes(kw),
  )
})

const filteredTopStudents = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return reportData.value.topStudents
  return reportData.value.topStudents.filter(
    (s) => s.name.toLowerCase().includes(kw) || s.email.toLowerCase().includes(kw),
  )
})

const filteredAtRiskStudents = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return reportData.value.atRiskStudents
  return reportData.value.atRiskStudents.filter(
    (s) => s.name.toLowerCase().includes(kw) || s.email.toLowerCase().includes(kw),
  )
})

const scoreChartSeries = computed(() => [
  {
    name: 'Số bài thi',
    data: reportData.value.scoreDistribution.counts,
  },
])

const scoreChartOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
  colors: ['#0369a1'],
  plotOptions: { bar: { borderRadius: 6, columnWidth: '48%' } },
  dataLabels: { enabled: true },
  xaxis: { categories: reportData.value.scoreDistribution.categories },
  yaxis: {
    min: 0,
    forceNiceScale: true,
    labels: { formatter: (v: number) => Math.round(v).toString() },
  },
  grid: { borderColor: '#F1F5F9', strokeDashArray: 4 },
}))

const isMistakesModalOpen = ref(false)
const selectedMistakeSession = ref<TeacherReportSessionDto | null>(null)

const openMistakesModal = (session: TeacherReportSessionDto) => {
  selectedMistakeSession.value = session
  isMistakesModalOpen.value = true
}

const exportCsv = () => {
  const headers = ['Ca thi', 'Lớp học', 'Ngày thi', 'Đã nộp', 'Sĩ số', 'Điểm TB', 'Tỉ lệ đạt (%)', 'Vi phạm']
  const rows = filteredSessions.value.map((s) => [
    `"${s.name.replace(/"/g, '""')}"`,
    `"${s.className.replace(/"/g, '""')}"`,
    s.date,
    s.submittedCount,
    s.assignedCount,
    s.avgScore,
    s.passRate,
    s.violations,
  ])
  const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `bao-cao-thong-ke-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  showToast('success', 'Đã xuất file', 'Đã tải xuống báo cáo thống kê định dạng CSV!')
}
</script>
