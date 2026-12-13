<template>
  <div class="w-full h-full flex flex-col gap-5 sm:gap-6 pb-16 relative">
    <!-- Toast Notification -->
    <ToastMessage
      v-model="toastState.isOpen"
      :type="toastState.type"
      :label="toastState.label"
      :content="toastState.content"
      class="!fixed !top-5 !right-5 !z-50"
    />

    <!-- 1. Breadcrumb -->
    <div class="flex items-center justify-between flex-wrap gap-3">
      <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium">
        <router-link to="/teacher/exam-manage" class="hover:text-primary transition-colors">
          Danh sách đề thi
        </router-link>
        <span class="text-gray-400">/</span>
        <span class="text-gray-800 font-semibold truncate">
          {{ isEditMode ? 'Chỉnh sửa' : 'Chi tiết' }}: {{ examData.nameExam || '...' }}
        </span>
      </div>
    </div>

    <!-- Loading State -->
    <div
      v-if="isLoadingExam"
      class="w-full bg-white rounded-2xl border border-gray-200/80 shadow-xs p-12 text-center text-sm text-gray-400"
    >
      Đang tải chi tiết đề thi...
    </div>

    <!-- Error State -->
    <div
      v-else-if="loadError"
      class="w-full bg-white rounded-2xl border border-red-200 shadow-xs p-10 text-center flex flex-col items-center gap-3"
    >
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <Button variant="secondary" @click="router.push('/teacher/exam-manage')">
        Quay lại danh sách đề thi
      </Button>
    </div>

    <template v-else>
    <!-- Banner đề thi đang nằm trong mục Lưu trữ -->
    <div
      v-if="examData.isArchived"
      class="no-print w-full rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
        <Icon name="archive" size="18" class="text-amber-600 shrink-0 mt-0.5" />
        <span>
          Đề thi này đang ở mục <strong>Đã lưu trữ</strong>
          <template v-if="examData.archivedAt"> (từ ngày {{ examData.archivedAt }})</template>
          để bảo toàn lịch sử ca thi và bảng điểm học sinh. Hãy khôi phục nếu bạn muốn chỉnh sửa hoặc dùng lại cho ca thi mới.
        </span>
      </div>
      <Button
        variant="secondary"
        icon="reload"
        custom-class="shrink-0 whitespace-nowrap"
        @click="handleRestoreCurrentExam"
      >
        Khôi phục đề thi
      </Button>
    </div>

    <!-- 2. Exam Info Banner Card (View Mode & Inline Edit Mode) -->
    <div
      class="w-full bg-white rounded-2xl border border-gray-200/80 shadow-xs p-5 sm:p-6 lg:p-7 transition-all"
    >
      <!-- VIEW MODE -->
      <div
        v-if="!isEditMode"
        class="flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <!-- Left: Title, Badges & Key Metadata -->
        <div class="flex flex-col gap-2.5 max-w-2xl">
          <!-- Badges & Tags Row -->
          <div class="flex items-center gap-2 flex-wrap">
            <span
              :class="[
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border',
                examData.status === 'Xuất bản'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                  : 'bg-amber-50 text-amber-700 border-amber-200/60',
              ]"
            >
              <span
                :class="[
                  'w-1.5 h-1.5 rounded-full',
                  examData.status === 'Xuất bản' ? 'bg-emerald-500' : 'bg-amber-500',
                ]"
              ></span>
              {{ examData.status }}
            </span>

            <span
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200/60"
            >
              <Icon name="book" size="14" class="text-blue-600" />
              <span>{{ examData.nameSubject }}</span>
            </span>

            <span
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200/60 font-mono"
            >
              {{ hasVariants ? 'Mã bộ đề' : 'Mã đề' }}: {{ examData.code }}
            </span>

            <span
              v-if="hasVariants"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/70"
            >
              <Icon name="copy" size="13" />
              <span>{{ examData.variants.length }} mã đề</span>
            </span>

            <span
              v-else
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200/70"
            >
              <span>1 đề chung</span>
            </span>
          </div>

          <!-- Exam Title -->
          <h1 class="text-xl sm:text-2xl lg:text-3xl font-extrabold text-gray-900 tracking-tight leading-snug">
            {{ examData.nameExam }}
          </h1>

          <!-- Subtitle / Description -->
          <p
            v-if="examData.description"
            class="text-xs sm:text-sm text-gray-500 font-normal leading-relaxed -mt-0.5"
          >
            {{ examData.description }}
          </p>

          <!-- Key Metadata Strip -->
          <div
            class="flex flex-wrap items-center gap-y-2 gap-x-4 sm:gap-x-5 text-xs sm:text-sm text-gray-500 pt-1"
          >
            <div class="flex items-center gap-1.5">
              <Icon name="clock" size="15" class="text-primary shrink-0" />
              <span
                >Thời gian:
                <strong class="text-gray-800 font-semibold">{{ examData.time }}</strong></span
              >
            </div>
            <span class="text-gray-300 hidden sm:inline">•</span>
            <div class="flex items-center gap-1.5">
              <Icon name="document" size="15" class="text-primary shrink-0" />
              <span
                >Số lượng:
                <strong class="text-gray-800 font-semibold">
                  {{ displayedQuestions.length }} câu hỏi{{ hasVariants && activeVariantCode ? `/mã (kho ${examData.questions.length} câu)` : '' }}
                </strong></span
              >
            </div>
            <span class="text-gray-300 hidden sm:inline">•</span>
            <div class="flex items-center gap-1.5">
              <Icon name="checks" size="15" class="text-primary shrink-0" />
              <span
                >Tổng điểm:
                <strong class="text-gray-800 font-semibold">{{ totalExamScore }} điểm</strong></span
              >
            </div>
            <span class="text-gray-300 hidden sm:inline">•</span>
            <div class="flex items-center gap-1.5">
              <Icon name="calendar-event" size="15" class="text-primary shrink-0" />
              <span
                >Ngày tạo:
                <strong class="text-gray-800 font-semibold">{{ examData.createdAt }}</strong></span
              >
            </div>
          </div>
        </div>

        <!-- Right: Teacher Quick Action Buttons (View Mode Only) -->
        <div class="shrink-0 flex flex-wrap items-center gap-2.5 self-start lg:self-center no-print">
          <Button
            v-if="!hasVariants && examData.questions.length >= 2"
            variant="secondary"
            icon="copy"
            customClass="h-10 px-4 text-xs sm:text-sm rounded-xl cursor-pointer border-indigo-200 text-indigo-700 hover:bg-indigo-50"
            @click="openGenerateVariantsModal"
          >
            Sinh nhiều mã đề
          </Button>
          <Button
            variant="secondary"
            icon="download"
            customClass="h-10 px-4 text-xs sm:text-sm rounded-xl cursor-pointer"
            @click="handlePrintExam"
          >
            In / Xuất PDF
          </Button>
          <Button
            v-if="examData.status === 'Bản nháp'"
            variant="primary"
            icon="publish"
            customClass="h-10 px-4 text-xs sm:text-sm rounded-xl cursor-pointer"
            @click="handlePublishExam"
          >
            Xuất bản đề
          </Button>
        </div>
      </div>

      <!-- INLINE EDIT MODE FOR EXAM INFO -->
      <div v-else class="flex flex-col gap-4">
        <div class="flex items-center justify-between border-b border-gray-100 pb-3">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="edit" size="18" />
            </div>
            <span class="font-bold text-base sm:text-lg text-gray-900">Chỉnh sửa thông tin đề thi</span>
            <span
              v-if="hasUnsavedChanges"
              class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
            >
              Chưa lưu thay đổi
            </span>
          </div>
          <Button
            variant="primary"
            icon="save"
            :disabled="isSaving"
            customClass="h-9 px-5 text-xs sm:text-sm rounded-xl cursor-pointer"
            @click="saveExamInfo"
          >
            {{ isSaving ? 'Đang lưu...' : 'Lưu thông tin' }}
          </Button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-gray-700 mb-1.5">
              Tên đề thi <span class="text-red-500">*</span>
            </label>
            <input
              v-model="examInfoForm.nameExam"
              type="text"
              placeholder="Nhập tên đề thi..."
              class="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5">
              Môn học <span class="text-red-500">*</span>
            </label>
            <DropdownFilter
              v-model="examInfoForm.subjectId"
              :list="subjectDropdownOptions"
              placeholder="Chọn môn học..."
              button-class="mt-0 px-3.5 py-2.5 rounded-xl"
              text-class="text-sm font-normal text-gray-800"
              menu-class="!w-full !min-w-full"
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5">
              Thời gian làm bài (phút) <span class="text-red-500">*</span>
            </label>
            <input
              v-model.number="examInfoForm.duration"
              type="number"
              min="1"
              placeholder="VD: 90"
              class="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-700 mb-1.5">
              Trạng thái
            </label>
            <DropdownFilter
              v-model="examInfoForm.isPublic"
              :list="statusDropdownOptions"
              button-class="mt-0 px-3.5 py-2.5 rounded-xl"
              text-class="text-sm font-normal text-gray-800"
              menu-class="!w-full !min-w-full"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Main Content: Left (Questions) & Right (Sidebar) -->
    <div class="grid grid-cols-1 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px] gap-6 items-start">
      <!-- LEFT: Filter Toolbar + Questions List -->
      <div class="flex flex-col gap-4 sm:gap-5 min-w-0">
        <!-- Variant Switcher Bar (chỉ hiện khi bộ đề có nhiều mã đề) -->
        <div
          v-if="hasVariants && !isEditMode"
          class="bg-indigo-50/60 rounded-2xl border border-indigo-200/70 p-3.5 sm:p-4 flex flex-col gap-3"
        >
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <Icon name="copy" size="18" />
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold text-indigo-950">
                  {{ activeVariantCode ? `Đang xem Mã đề ${activeVariantCode}` : 'Đang xem toàn bộ kho câu hỏi của bộ đề' }}
                </div>
                <p class="text-xs text-indigo-700/80">
                  {{ examData.variants.length }} mã đề ({{ examData.variants[0]?.code }} – {{ examData.variants[examData.variants.length - 1]?.code }})
                  • {{ examData.questionsPerVariant }} câu/mã
                  • Kho dùng: {{ examData.questions.length }} câu
                  <template v-if="examData.overlapStats">
                    • Trùng TB: <strong class="text-indigo-900">{{ examData.overlapStats.avgOverlapPercent }}%</strong>
                    (tối đa {{ examData.overlapStats.maxOverlapPercent }}%)
                  </template>
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0 no-print">
              <button
                type="button"
                @click="isAnswerMatrixOpen = true"
                class="h-10 px-3 rounded-lg border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-100/70 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                title="Xem bảng đáp án tổng hợp tất cả mã đề"
              >
                <Icon name="table" size="15" />
                <span>Bảng đáp án</span>
              </button>
              <button
                type="button"
                @click="stepVariant(-1)"
                :disabled="currentVariantIndex <= 0"
                class="h-10 px-2.5 rounded-lg border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-100/60 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer transition-colors"
                title="Mã đề trước"
              >
                <Icon name="chevron-left" size="16" />
              </button>
              <DropdownFilter
                v-model="selectedVariantKey"
                :list="variantFilterOptions"
                icon="copy"
                class="w-44 sm:w-48 shrink-0"
                button-class="p-2 rounded-lg h-10"
                menu-class="!min-w-[195px] max-h-64 overflow-y-auto"
              />
              <button
                type="button"
                @click="stepVariant(1)"
                :disabled="currentVariantIndex < 0 || currentVariantIndex >= examData.variants.length - 1"
                class="h-10 px-2.5 rounded-lg border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-100/60 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer transition-colors"
                title="Mã đề tiếp theo"
              >
                <Icon name="chevron-right" size="16" />
              </button>
            </div>
          </div>

          <!-- Dải nút chọn nhanh tất cả các mã đề (hiện trực quan để giáo viên thấy rõ toàn bộ mã đề đã tạo) -->
          <div class="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-indigo-200/60 no-print">
            <span class="text-[11px] font-semibold text-indigo-800/80 mr-1">
              Danh sách mã đề:
            </span>
            <button
              v-for="v in quickVariantPills"
              :key="v.id"
              type="button"
              @click="selectedVariantKey = String(v.id)"
              :class="
                selectedVariantKey === String(v.id)
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs font-bold'
                  : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100/70 font-semibold'
              "
              class="px-2.5 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer"
            >
              Mã {{ v.code }}
            </button>
            <span
              v-if="hiddenVariantPillCount > 0"
              class="px-2 py-1 text-[11px] font-medium text-indigo-700/80"
            >
              +{{ hiddenVariantPillCount }} mã khác (chọn ở ô thả xuống)
            </span>
            <button
              type="button"
              @click="selectedVariantKey = 'all'"
              :class="
                selectedVariantKey === 'all'
                  ? 'bg-slate-800 text-white border-slate-800 shadow-xs font-bold'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
              "
              class="px-2.5 py-1 rounded-lg border text-xs transition-all cursor-pointer ml-auto"
            >
              Kho gốc ({{ examData.questions.length }} câu)
            </button>
          </div>
        </div>

        <!-- Cảnh báo đồng bộ nếu đề khai báo > 1 mã nhưng chưa có bản ghi mã đề -->
        <div
          v-else-if="!hasVariants && examData.variantCount > 1 && !isEditMode"
          class="bg-amber-50/80 rounded-2xl border border-amber-200 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print"
        >
          <div class="flex items-start gap-2.5 text-xs text-amber-900">
            <Icon name="alert" size="18" class="text-amber-600 shrink-0 mt-0.5" />
            <span>
              Đề thi này được khai báo <strong>{{ examData.variantCount }} mã đề</strong> nhưng chưa có danh sách mã đề chi tiết. Bạn có thể sinh lại ngay bây giờ.
            </span>
          </div>
          <Button
            variant="primary"
            icon="copy"
            customClass="h-9 px-4 text-xs rounded-xl cursor-pointer shrink-0"
            @click="openGenerateVariantsModal"
          >
            Sinh {{ examData.variantCount }} mã đề ngay
          </Button>
        </div>

        <!-- Ghi chú đồng bộ khi chỉnh sửa bộ đề nhiều mã -->
        <div
          v-else-if="hasVariants && isEditMode"
          class="bg-amber-50/70 rounded-2xl border border-amber-200/80 p-3.5 text-xs text-amber-900 flex items-start gap-2.5"
        >
          <Icon name="info-circle" size="17" class="text-amber-600 shrink-0 mt-0.5" />
          <span>
            Bạn đang chỉnh sửa trên <strong>kho {{ examData.questions.length }} câu hỏi gốc</strong> của bộ đề gồm
            <strong>{{ examData.variants.length }} mã đề</strong>. Mọi chỉnh sửa nội dung hoặc đáp án đúng sẽ tự động cập nhật đồng bộ cho tất cả các mã đề chứa câu hỏi đó.
          </span>
        </div>

        <!-- Toolbar: Search + Difficulty Filter + Add Question Button -->
        <div
          class="bg-white rounded-2xl border border-gray-200/80 shadow-2xs p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 no-print"
        >
          <Search
            v-model="questionSearch"
            placeholder="Tìm kiếm nội dung câu hỏi, đáp án..."
            custom-class="mt-0"
            class="flex-1 min-w-0"
          />

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <DropdownFilter
              icon="tachometer"
              class="-mt-2 flex-1 sm:w-44 shrink-0 min-w-0"
              menu-class="!min-w-[175px]"
              v-model="difficultyFilter"
              :list="difficultyOptions"
            />

            <!-- Mobile Answer Key Toggle Button -->
            <button
              type="button"
              @click="showAnswerKey = !showAnswerKey"
              :class="[
                'lg:hidden h-[42px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap',
                showAnswerKey
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-50 text-gray-600 border-gray-200',
              ]"
            >
              {{ showAnswerKey ? 'Hiện đáp án' : 'Ẩn đáp án' }}
            </button>

            <!-- Button Thêm câu hỏi -->
            <Button
              v-if="isEditMode"
              variant="primary"
              icon="plus"
              customClass="h-[42px] px-4 text-xs sm:text-sm rounded-xl cursor-pointer shrink-0"
              @click="openAddQuestionModal"
            >
              Thêm câu hỏi
            </Button>
          </div>
        </div>

        <!-- Questions List -->
        <div v-if="filteredQuestions.length > 0" class="flex flex-col gap-4 sm:gap-5">
          <div
            v-for="q in filteredQuestions"
            :key="q.id"
            :id="`question-${q.questionNumber}`"
            :class="[
              'bg-white rounded-2xl border shadow-2xs p-5 sm:p-6 transition-all duration-300 scroll-mt-20 flex flex-col gap-4 group',
              activeQuestionNumber === q.questionNumber
                ? 'border-primary ring-2 ring-primary/20'
                : 'border-gray-200/80 hover:border-gray-300',
            ]"
          >
            <!-- Question Header Row -->
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold text-sm sm:text-base text-gray-900">
                  Câu {{ q.questionNumber }}
                </span>
                <span
                  class="px-2.5 py-0.5 rounded-full text-xs font-medium text-gray-500 bg-gray-100 border border-gray-200/70"
                >
                  {{ q.score }} điểm
                </span>
                <span
                  :class="getDifficultyBadgeClass(q.difficulty)"
                  class="px-2.5 py-0.5 rounded-full text-xs font-semibold border"
                >
                  {{ q.difficulty }}
                </span>
                <span v-if="q.chapter" class="text-xs text-gray-400 font-medium hidden sm:inline">
                  • {{ q.chapter }}
                </span>
              </div>

              <!-- Question Action Buttons (Edit & Delete) -->
              <div v-if="isEditMode" class="flex items-center gap-1.5 no-print">
                <button
                  type="button"
                  @click="openEditQuestionModal(q)"
                  class="p-1.5 rounded-lg text-gray-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium"
                  title="Chỉnh sửa câu hỏi này"
                >
                  <Icon name="edit" size="16" />
                  <span class="hidden sm:inline">Sửa</span>
                </button>
                <button
                  type="button"
                  @click="confirmDeleteQuestion(q)"
                  class="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium"
                  title="Xóa câu hỏi này"
                >
                  <Icon name="trash" size="16" />
                  <span class="hidden sm:inline">Xóa</span>
                </button>
              </div>
            </div>

            <!-- Question Body -->
            <div class="flex flex-col gap-3">
              <div class="font-bold text-sm sm:text-base text-gray-900 leading-relaxed whitespace-pre-line">
                {{ q.content }}
              </div>

              <!-- Code Snippet (if applicable) -->
              <pre
                v-if="q.codeSnippet"
                class="bg-slate-900 text-slate-100 rounded-xl p-3.5 sm:p-4 font-mono text-xs sm:text-sm overflow-x-auto leading-relaxed border border-slate-800"
              ><code>{{ q.codeSnippet }}</code></pre>
            </div>

            <!-- 4 Options in 2x2 Grid -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div
                v-for="opt in q.options"
                :key="opt.id"
                :class="getOptionBoxClass(q, opt.id)"
                class="flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-xl border transition-all"
              >
                <div class="flex items-center gap-3 flex-1 min-w-0">
                  <!-- Option Letter Badge (A, B, C, D) -->
                  <div
                    :class="getOptionBadgeClass(q, opt.id)"
                    class="w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 transition-colors"
                  >
                    {{ opt.id }}
                  </div>
                  <!-- Option Content -->
                  <span
                    :class="[
                      'text-xs sm:text-sm leading-normal break-words',
                      showAnswerKey && q.correctAnswer === opt.id
                        ? 'text-gray-900 font-semibold'
                        : 'text-gray-700 font-medium',
                    ]"
                  >
                    {{ opt.content }}
                  </span>
                </div>

                <!-- Right Checkmark Icon for Correct Answer -->
                <div v-if="showAnswerKey && q.correctAnswer === opt.id" class="shrink-0 flex items-center pl-1">
                  <svg
                    class="w-5 h-5 text-emerald-600 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          <!-- Bottom Add Question Quick Card -->
          <button
            v-if="isEditMode"
            type="button"
            @click="openAddQuestionModal"
            class="w-full py-4 rounded-2xl border-2 border-dashed border-gray-300 hover:border-primary hover:bg-primary/5 text-gray-500 hover:text-primary font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer no-print"
          >
            <Icon name="plus-circle" size="20" />
            <span>Thêm câu hỏi mới vào đề thi</span>
          </button>
        </div>

        <!-- Empty Filtered / Empty Exam State -->
        <div
          v-else
          class="bg-white rounded-2xl border border-gray-200/80 p-10 text-center flex flex-col items-center gap-3"
        >
          <div class="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
            <Icon name="search" size="24" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="font-bold text-gray-800 text-sm sm:text-base">
              {{ examData.questions.length === 0 ? 'Đề thi chưa có câu hỏi nào' : 'Không tìm thấy câu hỏi phù hợp' }}
            </span>
            <span class="text-xs sm:text-sm text-gray-400">
              {{
                examData.questions.length === 0
                  ? 'Hãy nhấn nút Thêm câu hỏi để bắt đầu xây dựng nội dung đề thi.'
                  : 'Thử thay đổi từ khóa tìm kiếm hoặc chọn lại bộ lọc mức độ câu hỏi.'
              }}
            </span>
          </div>
          <div class="flex items-center gap-2.5 mt-1">
            <Button
              v-if="examData.questions.length > 0"
              variant="outline"
              customClass="h-9 px-4 text-xs rounded-xl cursor-pointer"
              @click="resetFilters"
            >
              Đặt lại bộ lọc
            </Button>
            <Button
              v-if="isEditMode"
              variant="primary"
              icon="plus"
              customClass="h-9 px-4 text-xs rounded-xl cursor-pointer"
              @click="openAddQuestionModal"
            >
              Thêm câu hỏi
            </Button>
          </div>
        </div>
      </div>

      <!-- RIGHT: Sticky Sidebar -->
      <div class="flex flex-col gap-4 lg:sticky lg:top-4 no-print">
        <!-- Card 1: Question Navigator & Difficulty Structure -->
        <div class="bg-white rounded-2xl border border-gray-200/80 shadow-2xs p-5 flex flex-col gap-4">
          <div class="flex items-start justify-between">
            <div class="flex flex-col">
              <h2 class="font-bold text-base text-gray-900 leading-tight">Sơ đồ đề thi</h2>
              <span class="text-xs text-gray-400 mt-0.5">Chọn câu để xem nhanh</span>
            </div>
            <div
              class="px-2.5 py-0.5 rounded-full text-xs font-bold text-sky-600 bg-sky-50 border border-sky-100"
            >
              {{ displayedQuestions.length }} câu
            </div>
          </div>

          <!-- Numbers Grid (5 Columns) -->
          <div v-if="displayedQuestions.length > 0" class="grid grid-cols-5 gap-2">
            <button
              v-for="q in displayedQuestions"
              :key="q.id"
              type="button"
              @click="scrollToQuestion(q.questionNumber)"
              :class="getPaletteButtonClass(q)"
              class="rounded-xl aspect-square flex items-center justify-center text-xs font-bold transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
              :title="`Câu ${q.questionNumber} (${q.difficulty})`"
            >
              {{ q.questionNumber }}
            </button>
          </div>
          <div v-else class="text-xs text-gray-400 italic py-2 text-center bg-gray-50 rounded-xl">
            Chưa có câu hỏi nào
          </div>

          <!-- Difficulty Matrix Distribution -->
          <div class="pt-3 border-t border-gray-100 flex flex-col gap-2.5">
            <span class="text-xs font-bold text-gray-700 uppercase tracking-wider">Cấu trúc mức độ</span>
            <div class="flex flex-col gap-2">
              <div
                v-for="stat in difficultyStats"
                :key="stat.label"
                class="flex flex-col gap-1"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-gray-600 font-medium">{{ stat.label }}</span>
                  <span class="font-bold text-gray-800">{{ stat.count }} câu ({{ stat.percent }}%)</span>
                </div>
                <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    :class="stat.barClass"
                    class="h-full rounded-full transition-all duration-500"
                    :style="{ width: `${stat.percent}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Card 2: Show/Hide Answer Key Toggle -->
        <div
          class="bg-white rounded-2xl border border-gray-200/80 shadow-2xs p-4 sm:p-5 flex items-center justify-between gap-3"
        >
          <div class="flex flex-col">
            <span class="font-bold text-sm text-gray-900 leading-tight">Hiện đáp án đúng</span>
            <span class="text-xs text-gray-400 mt-0.5">Tắt để xem dưới góc nhìn học sinh</span>
          </div>

          <button
            type="button"
            @click="showAnswerKey = !showAnswerKey"
            :class="[
              'w-12 h-6.5 rounded-full p-0.5 transition-colors duration-200 cursor-pointer flex items-center outline-none shrink-0',
              showAnswerKey ? 'bg-primary' : 'bg-gray-300',
            ]"
            :aria-checked="showAnswerKey"
            role="switch"
          >
            <div
              :class="[
                'w-5.5 h-5.5 bg-white rounded-full shadow-md transform transition-transform duration-200',
                showAnswerKey ? 'translate-x-5.5' : 'translate-x-0',
              ]"
            ></div>
          </button>
        </div>

        <!-- Card 3: Usage History in Sessions -->
        <div class="bg-white rounded-2xl border border-gray-200/80 shadow-2xs p-5 flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-sm text-gray-900">Lịch sử sử dụng đề</h3>
            <span class="text-xs font-semibold text-gray-500">{{ examData.usedSessions.length }} ca thi</span>
          </div>
          <div v-if="examData.usedSessions.length > 0" class="flex flex-col gap-2.5">
            <div
              v-for="session in examData.usedSessions"
              :key="session.id"
              @click="router.push(`/teacher/session-manage/${session.id}`)"
              class="p-3 rounded-xl bg-gray-50 hover:bg-primary/5 border border-gray-200/60 hover:border-primary/30 transition-all cursor-pointer flex flex-col gap-1"
            >
              <span class="text-xs font-bold text-gray-800 line-clamp-1">{{ session.title }}</span>
              <div class="flex items-center justify-between text-[11px] text-gray-500">
                <span>{{ session.className }}</span>
                <span>{{ session.date }}</span>
              </div>
            </div>
          </div>
          <div v-else class="text-xs text-gray-400 italic py-2">
            Đề thi này chưa được dùng trong ca thi nào.
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Add / Edit Question -->
    <Popup
      v-model="isQuestionModalOpen"
      width="680px"
      :title="editingQuestionId ? `Chỉnh sửa câu hỏi ${questionForm.questionNumber}` : 'Thêm câu hỏi mới'"
      :desc="editingQuestionId ? 'Cập nhật nội dung và đáp án cho câu hỏi' : 'Nhập đầy đủ nội dung câu hỏi và chọn 1 đáp án đúng'"
      :icon="editingQuestionId ? 'edit' : 'plus-circle'"
      :btnAcceptText="editingQuestionId ? 'Lưu thay đổi' : 'Thêm vào đề thi'"
      btnAcceptIcon="save"
      @accept="saveQuestionForm"
    >
      <template #custom-body>
        <div class="p-4 sm:p-6 overflow-y-auto custom-scrollbar max-h-[65vh] space-y-4">
          <!-- Meta row: Difficulty, Score, Chapter -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
                Mức độ
              </label>
              <DropdownFilter
                v-model="questionForm.difficulty"
                :list="questionDifficultyOptions"
                button-class="mt-0 px-3 py-2 rounded-xl"
                text-class="text-xs sm:text-sm font-normal text-gray-800"
                menu-class="!w-full !min-w-full"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
                Điểm số
              </label>
              <input
                v-model="questionForm.score"
                type="number"
                step="0.05"
                min="0"
                max="10"
                placeholder="1.0"
                class="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
                Chương / Chủ đề
              </label>
              <input
                v-model="questionForm.chapter"
                type="text"
                placeholder="VD: Chương 1: HTTP"
                class="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </div>
          </div>

          <!-- Question Content -->
          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1.5">
              Nội dung câu hỏi <span class="text-red-500">*</span>
            </label>
            <textarea
              v-model="questionForm.content"
              rows="3"
              placeholder="Nhập câu hỏi tại đây..."
              class="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-y"
            ></textarea>
          </div>

          <!-- Optional Code Snippet -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700">
                Đoạn mã nguồn / Code minh họa (Tùy chọn)
              </label>
              <button
                type="button"
                @click="showCodeInput = !showCodeInput"
                class="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {{ showCodeInput ? 'Ẩn khung code' : '+ Thêm đoạn code' }}
              </button>
            </div>
            <textarea
              v-if="showCodeInput"
              v-model="questionForm.codeSnippet"
              rows="4"
              placeholder="Nhập đoạn code minh họa nếu có..."
              class="w-full px-3.5 py-2.5 font-mono text-xs bg-slate-900 text-slate-100 border border-slate-700 rounded-xl outline-none focus:border-primary resize-y"
            ></textarea>
          </div>

          <!-- 4 Options with Correct Answer Selector -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <label class="block text-xs font-semibold uppercase tracking-wider text-gray-700">
                Các phương án trả lời <span class="text-red-500">*</span>
              </label>
              <span class="text-[11px] text-gray-500">Click chữ cái A/B/C/D để chọn đáp án đúng</span>
            </div>

            <div class="space-y-2.5">
              <div
                v-for="opt in questionForm.options"
                :key="opt.id"
                :class="[
                  'flex items-center gap-2.5 p-2 rounded-xl border transition-all',
                  questionForm.correctAnswer === opt.id
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-gray-200 bg-white',
                ]"
              >
                <button
                  type="button"
                  @click="questionForm.correctAnswer = opt.id"
                  :class="[
                    'w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer transition-all',
                    questionForm.correctAnswer === opt.id
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                  ]"
                  :title="`Đặt ${opt.id} là đáp án đúng`"
                >
                  {{ opt.id }}
                </button>
                <input
                  v-model="opt.content"
                  type="text"
                  :placeholder="`Nhập nội dung đáp án ${opt.id}...`"
                  class="flex-1 min-w-0 text-xs sm:text-sm bg-transparent outline-none text-gray-800 py-1"
                />
                <span
                  v-if="questionForm.correctAnswer === opt.id"
                  class="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0"
                >
                  Đáp án đúng
                </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </Popup>

    <!-- Popup Bảng đáp án tổng hợp tất cả mã đề -->
    <Popup
      v-model="isAnswerMatrixOpen"
      title="Bảng đáp án tổng hợp các mã đề"
      :desc="`${examData.nameExam} • ${examData.variants.length} mã đề • ${examData.questionsPerVariant} câu/mã`"
      icon="table"
      width="920px"
      btnAcceptText="Xuất file CSV đáp án"
      btnCancelText="Đóng"
      btnAcceptIcon="download"
      @accept="handleExportAnswerMatrixCsv"
      @cancel="isAnswerMatrixOpen = false"
    >
      <template #custom-body>
        <div class="p-4 sm:p-5 flex flex-col gap-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-600">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Tổng số mã: <strong class="text-slate-900">{{ examData.variants.length }}</strong></span>
              <span>•</span>
              <span>Số câu/mã: <strong class="text-slate-900">{{ examData.questionsPerVariant }}</strong></span>
              <template v-if="examData.overlapStats">
                <span>•</span>
                <span>Trùng TB: <strong class="text-indigo-700">{{ examData.overlapStats.avgOverlapPercent }}%</strong></span>
                <span>•</span>
                <span>Trùng tối đa: <strong class="text-amber-700">{{ examData.overlapStats.maxOverlapPercent }}%</strong></span>
              </template>
            </div>
            <button
              type="button"
              @click="handleCopyAnswerMatrix"
              class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-primary hover:text-primary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Icon name="copy" size="13" />
              <span>Sao chép cho Excel</span>
            </button>
          </div>

          <div class="max-h-[420px] overflow-auto rounded-xl border border-gray-200 custom-scrollbar">
            <table class="w-full border-collapse text-xs text-center">
              <thead class="sticky top-0 z-10 bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th class="sticky left-0 z-20 bg-slate-100 py-2.5 px-3 border-b border-r border-gray-200 whitespace-nowrap">
                    Câu
                  </th>
                  <th
                    v-for="v in examData.variants"
                    :key="v.id"
                    class="py-2.5 px-3 border-b border-r border-gray-200 font-mono whitespace-nowrap"
                  >
                    Mã {{ v.code }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 bg-white">
                <tr
                  v-for="row in answerMatrixRows"
                  :key="row.questionNumber"
                  class="hover:bg-slate-50/80"
                >
                  <td class="sticky left-0 z-[5] bg-slate-50 py-2 px-3 font-bold text-slate-700 border-r border-gray-200 whitespace-nowrap">
                    Câu {{ row.questionNumber }}
                  </td>
                  <td
                    v-for="(ans, idx) in row.answers"
                    :key="idx"
                    class="py-2 px-3 border-r border-gray-100 font-mono font-bold text-emerald-700"
                  >
                    <span class="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-50 border border-emerald-200/70">
                      {{ ans }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
    </Popup>

    <!-- Modal Sinh nhiều mã đề từ đề thi hiện tại -->
    <Popup
      v-model="isGenerateVariantsOpen"
      title="Sinh nhiều mã đề từ đề thi"
      desc="Hệ thống sẽ trộn thứ tự câu hỏi tạo các mã đề riêng (101, 102...) và tự động phân phối đều cho học sinh khi mở ca thi."
      icon="copy"
      width="500px"
      btnCancelText="Hủy"
      :btnAcceptText="isGeneratingVariants ? 'Đang sinh mã đề...' : 'Sinh mã đề ngay'"
      btnAcceptIcon="copy"
      @accept="handleGenerateVariants"
      @cancel="isGenerateVariantsOpen = false"
    >
      <template #custom-body>
        <div class="p-5 flex flex-col gap-4">
          <div>
            <label class="block text-xs font-bold text-gray-700 mb-2">
              Số lượng mã đề muốn tạo (2 – 200) <span class="text-red-500">*</span>
            </label>
            <div
              class="h-11 px-2 border border-gray-300 rounded-xl bg-gray-50/70 flex items-center gap-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"
            >
              <button
                type="button"
                @click="generateVariantCount = Math.max(2, (Number(generateVariantCount) || 2) - 1)"
                :disabled="Number(generateVariantCount) <= 2"
                class="w-8 h-8 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 font-bold text-sm flex items-center justify-center cursor-pointer"
              >
                −
              </button>
              <input
                v-model.number="generateVariantCount"
                type="number"
                min="2"
                max="200"
                step="1"
                @wheel.prevent
                class="outline-none w-full text-center font-bold text-base text-gray-900 bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                @click="generateVariantCount = Math.min(200, (Number(generateVariantCount) || 2) + 1)"
                :disabled="Number(generateVariantCount) >= 200"
                class="w-8 h-8 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 font-bold text-sm flex items-center justify-center cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
          <div class="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs text-indigo-900 leading-relaxed">
            <strong>Dự kiến tạo {{ Math.max(2, Math.min(200, Number(generateVariantCount) || 2)) }} mã đề</strong>
            (Mã 101 – Mã {{ 100 + Math.max(2, Math.min(200, Number(generateVariantCount) || 2)) }}) từ
            <strong>{{ examData.questions.length }} câu hỏi</strong> hiện có. Mỗi mã đề có thứ tự câu hỏi khác nhau hoàn toàn và có bảng đáp án riêng.
          </div>
        </div>
      </template>
    </Popup>

    <!-- Modal Tùy chọn In / Xuất PDF -->
    <Popup
      v-model="isPrintModalOpen"
      title="In / Xuất PDF đề thi"
      desc="Chọn phạm vi mã đề và định dạng hiển thị đáp án trước khi xuất file PDF chuẩn khổ A4."
      icon="download"
      width="560px"
      btnCancelText="Hủy"
      btnAcceptText="Xuất PDF / In ngay"
      btnAcceptIcon="download"
      @accept="executePrintExam"
      @cancel="isPrintModalOpen = false"
    >
      <template #custom-body>
        <div class="p-5 flex flex-col gap-4 text-xs sm:text-sm">
          <!-- 1. Phạm vi xuất (hiện rõ lựa chọn khi đề có nhiều mã đề) -->
          <div v-if="hasVariants" class="flex flex-col gap-2">
            <label class="text-xs font-bold text-gray-700 uppercase tracking-wide">
              1. Phạm vi mã đề muốn xuất
            </label>
            <div class="flex flex-col gap-2">
              <button
                type="button"
                @click="printScope = 'all_variants'"
                :class="
                  printScope === 'all_variants'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                "
                class="p-3 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer"
              >
                <span
                  :class="printScope === 'all_variants' ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300 bg-white'"
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5"
                >
                  <span v-if="printScope === 'all_variants'" class="w-1.5 h-1.5 rounded-full bg-white"></span>
                </span>
                <div class="min-w-0">
                  <div class="font-bold text-gray-900">
                    Xuất toàn bộ {{ examData.variants.length }} mã đề
                    (Mã {{ examData.variants[0]?.code }} – Mã {{ examData.variants[examData.variants.length - 1]?.code }})
                  </div>
                  <div class="text-xs text-gray-500 mt-0.5">
                    Mỗi mã đề đầy đủ {{ examData.questionsPerVariant }} câu hỏi và tự động ngắt sang trang mới.
                  </div>
                </div>
              </button>

              <button
                v-if="activeVariantCode"
                type="button"
                @click="printScope = 'current_variant'"
                :class="
                  printScope === 'current_variant'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                "
                class="p-3 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer"
              >
                <span
                  :class="printScope === 'current_variant' ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300 bg-white'"
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5"
                >
                  <span v-if="printScope === 'current_variant'" class="w-1.5 h-1.5 rounded-full bg-white"></span>
                </span>
                <div class="min-w-0">
                  <div class="font-bold text-gray-900">
                    Chỉ xuất Mã đề đang xem (Mã đề {{ activeVariantCode }})
                  </div>
                  <div class="text-xs text-gray-500 mt-0.5">
                    Xuất đầy đủ {{ displayedQuestions.length }} câu hỏi theo đúng thứ tự của Mã đề {{ activeVariantCode }}.
                  </div>
                </div>
              </button>

              <button
                type="button"
                @click="printScope = 'pool'"
                :class="
                  printScope === 'pool'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                "
                class="p-3 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer"
              >
                <span
                  :class="printScope === 'pool' ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300 bg-white'"
                  class="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5"
                >
                  <span v-if="printScope === 'pool'" class="w-1.5 h-1.5 rounded-full bg-white"></span>
                </span>
                <div class="min-w-0">
                  <div class="font-bold text-gray-900">
                    Xuất toàn bộ kho câu hỏi gốc ({{ examData.questions.length }} câu)
                  </div>
                  <div class="text-xs text-gray-500 mt-0.5">
                    Xuất toàn bộ câu hỏi nguồn dùng để sinh ra bộ {{ examData.variants.length }} mã đề này.
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div
            v-else
            class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700"
          >
            <strong>Đề thi 1 mã chung ({{ examData.code }}):</strong> Hệ thống sẽ xuất đầy đủ toàn bộ
            <strong>{{ examData.questions.length }} câu hỏi</strong> chuẩn khổ giấy A4 (tự động phân trang, không bị cắt).
          </div>

          <!-- 2. Chế độ đáp án -->
          <div class="flex flex-col gap-2">
            <label class="text-xs font-bold text-gray-700 uppercase tracking-wide">
              {{ hasVariants ? '2.' : '1.' }} Định dạng hiển thị đáp án
            </label>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                @click="printShowAnswers = false"
                :class="
                  !printShowAnswers
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                "
                class="p-3 rounded-xl border text-left transition-all cursor-pointer"
              >
                <div class="font-bold text-gray-900">Bản phát cho học sinh</div>
                <div class="text-[11px] text-gray-500 mt-0.5">
                  Ẩn đáp án đúng, có khung Họ tên / Lớp / SBD ở đầu đề.
                </div>
              </button>
              <button
                type="button"
                @click="printShowAnswers = true"
                :class="
                  printShowAnswers
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                "
                class="p-3 rounded-xl border text-left transition-all cursor-pointer"
              >
                <div class="font-bold text-gray-900">Bản giáo viên (Có đáp án)</div>
                <div class="text-[11px] text-gray-500 mt-0.5">
                  Tô xanh và đánh dấu ✓ trực tiếp trên đáp án đúng mỗi câu.
                </div>
              </button>
            </div>
          </div>

          <!-- 3. Bảng đáp án cuối đề -->
          <label
            class="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer hover:bg-gray-100/70 transition-colors"
          >
            <input
              v-model="printIncludeAnswerKey"
              type="checkbox"
              class="w-4 h-4 mt-0.5 accent-primary rounded border-gray-300 cursor-pointer shrink-0"
            />
            <span class="text-xs text-gray-700 leading-relaxed">
              <strong class="text-gray-900 block">Kèm bảng đáp án ở trang cuối</strong>
              {{
                hasVariants && printScope === 'all_variants'
                  ? `In bảng ma trận đáp án tổng hợp cho toàn bộ ${examData.variants.length} mã đề ở trang cuối.`
                  : 'In bảng tóm tắt đáp án (Câu 1 → hết) gọn gàng ở trang cuối để chấm bài nhanh.'
              }}
            </span>
          </label>
        </div>
      </template>
    </Popup>

    <!-- Confirm Delete Question Popup -->
    <PopupConfirm
      v-model="isDeleteConfirmOpen"
      variant="warning"
      title="Xóa câu hỏi khỏi đề thi"
      :message="`Bạn có chắc chắn muốn xóa Câu ${deletingQuestion?.questionNumber || ''} khỏi đề thi này? Thứ tự các câu hỏi còn lại sẽ được cập nhật tự động.`"
      @confirm="executeDeleteQuestion"
    />

    <!-- Confirm Leave With Unsaved Changes Popup -->
    <PopupConfirm
      v-model="isLeaveConfirmOpen"
      variant="warning"
      title="Thông tin chưa được lưu"
      message="Bạn có thay đổi chưa được lưu. Nếu rời khỏi trang lúc này, các thay đổi sẽ bị mất. Bạn có chắc chắn muốn rời đi không?"
      @confirm="confirmLeavePage"
      @cancel="cancelLeavePage"
    />
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import Icon from '@/components/custom/Icon.vue'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Popup from '@/components/custom/Popup.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  generateExamVariantsApi,
  getExamBankMatrixApi,
  getExamDetailApi,
  restoreExamApi,
  updateExamApi,
  type BankSubjectMatrixDto,
  type ExamDetailDto,
  type ExamVariantDto,
  type VariantOverlapStatsDto,
} from '@/api/exam.api'
import { rebalancePointsPreservingWeights } from '@/utils/questionParser'
import { exportExamToPdf, type ExamPdfScope } from '@/utils/examPdfExport'

const MAX_EXAM_SCORE = 10
const lockedQuestionIds = ref<Set<number>>(new Set())

const route = useRoute()
const router = useRouter()
const isEditMode = computed(() => route.query.edit === '1')

type DifficultyLevel = 'Dễ' | 'Trung bình' | 'Khó' | 'Rất khó'

interface ExamQuestion {
  id: number
  questionNumber: number
  score: string
  difficulty: DifficultyLevel
  chapterId?: number | null
  chapter?: string
  content: string
  codeSnippet?: string
  options: { id: string; answerId?: number; content: string }[]
  correctAnswer: string
}

interface UsedSession {
  id: number
  title: string
  className: string
  date: string
}

interface ExamMeta {
  id: number
  code: string
  nameExam: string
  subjectId: number | null
  nameSubject: string
  description: string
  status: 'Xuất bản' | 'Bản nháp' | 'Đã lưu trữ'
  isPublic: boolean
  isArchived?: boolean
  archivedAt?: string | null
  duration: number
  time: string
  variantCount: number
  questionsPerVariant: number
  variants: ExamVariantDto[]
  overlapStats: VariantOverlapStatsDto | null
  createdAt: string
  usedSessions: UsedSession[]
  questions: ExamQuestion[]
}

// Toast state
const toastState = ref({
  isOpen: false,
  type: 'success' as 'info' | 'success' | 'warning' | 'error',
  label: '',
  content: '',
})

const showToast = (type: 'info' | 'success' | 'warning' | 'error', label: string, content: string) => {
  toastState.value = { isOpen: true, type, label, content }
}

// View states
const isLoadingExam = ref(true)
const isSaving = ref(false)
const loadError = ref('')
const showAnswerKey = ref(true)
const questionSearch = ref('')
const difficultyFilter = ref<string>('all')
const selectedVariantKey = ref<string>('all')
const isAnswerMatrixOpen = ref(false)
const activeQuestionNumber = ref<number>(1)
const subjectsList = ref<BankSubjectMatrixDto[]>([])

const difficultyOptions = [
  { key: 'all', name: 'Tất cả mức độ' },
  { key: 'Dễ', name: 'Dễ' },
  { key: 'Trung bình', name: 'Trung bình' },
  { key: 'Khó', name: 'Khó' },
  { key: 'Rất khó', name: 'Rất khó' },
]

const questionDifficultyOptions = [
  { key: 'Dễ', name: 'Dễ' },
  { key: 'Trung bình', name: 'Trung bình' },
  { key: 'Khó', name: 'Khó' },
  { key: 'Rất khó', name: 'Rất khó' },
]

const statusDropdownOptions = [
  { key: true, name: 'Xuất bản' },
  { key: false, name: 'Bản nháp' },
]

const subjectDropdownOptions = computed(() =>
  subjectsList.value.map((s) => ({ key: s.id, name: s.name })),
)

const createEmptyExam = (): ExamMeta => ({
  id: Number(route.params.id) || 0,
  code: '',
  nameExam: '',
  subjectId: null,
  nameSubject: '',
  description: '',
  status: 'Bản nháp',
  isPublic: false,
  isArchived: false,
  archivedAt: null,
  duration: 60,
  time: '60 phút',
  variantCount: 1,
  questionsPerVariant: 0,
  variants: [],
  overlapStats: null,
  createdAt: '',
  usedSessions: [],
  questions: [],
})

const examData = ref<ExamMeta>(createEmptyExam())

const mapDtoToExamMeta = (dto: ExamDetailDto): ExamMeta => ({
  id: dto.id,
  code: dto.code,
  nameExam: dto.nameExam,
  subjectId: dto.subjectId,
  nameSubject: dto.nameSubject,
  description: '',
  status: dto.status,
  isPublic: dto.isPublic,
  isArchived: Boolean(dto.isArchived),
  archivedAt: dto.archivedAt || null,
  duration: dto.duration,
  time: dto.time,
  variantCount: dto.variantCount || 1,
  questionsPerVariant: dto.questionsPerVariant || (dto.questions || []).length,
  variants: dto.variants || [],
  overlapStats: dto.overlapStats || null,
  createdAt: dto.createdAt,
  usedSessions: dto.usedSessions || [],
  questions: (dto.questions || []).map((q) => ({
    id: q.id,
    questionNumber: q.questionNumber,
    score: String(q.score ?? 0),
    difficulty: q.difficulty,
    chapterId: q.chapterId,
    chapter: q.chapter || '',
    content: q.content,
    options: (q.options || []).map((o) => ({
      id: o.id,
      answerId: o.answerId,
      content: o.content,
    })),
    correctAnswer: q.correctAnswer || 'A',
  })),
})

const syncSelectedVariantKey = () => {
  if (examData.value.variants.length <= 1) {
    selectedVariantKey.value = 'all'
    return
  }
  const exists =
    selectedVariantKey.value === 'all' ||
    examData.value.variants.some((v) => String(v.id) === selectedVariantKey.value)
  if (!exists || selectedVariantKey.value === 'all') {
    selectedVariantKey.value = String(examData.value.variants[0]!.id)
  }
}

const handleRestoreCurrentExam = async () => {
  if (!examData.value.id) return
  try {
    const res = await restoreExamApi(examData.value.id)
    showToast('success', 'Đã khôi phục đề thi', res.message)
    await fetchExamDetail()
  } catch (error: any) {
    showToast('error', 'Khôi phục thất bại', error.message || 'Không thể khôi phục đề thi')
  }
}

const fetchExamDetail = async () => {
  const examId = Number(route.params.id)
  if (!Number.isInteger(examId) || examId <= 0) {
    loadError.value = 'Mã đề thi không hợp lệ'
    isLoadingExam.value = false
    return
  }

  isLoadingExam.value = true
  loadError.value = ''
  try {
    const [detail, subjects] = await Promise.all([
      getExamDetailApi(examId),
      getExamBankMatrixApi().catch(() => []),
    ])
    subjectsList.value = subjects
    examData.value = mapDtoToExamMeta(detail)
    selectedVariantKey.value =
      examData.value.variants.length > 1 ? String(examData.value.variants[0]!.id) : 'all'
    if (displayedQuestions.value.length > 0) {
      activeQuestionNumber.value = displayedQuestions.value[0]!.questionNumber
    }
    if (route.query.edit === '1') {
      startEditExamInfo()
    }
  } catch (error: any) {
    loadError.value = error.message || 'Không thể tải thông tin đề thi'
  } finally {
    isLoadingExam.value = false
  }
}

const hasUnsavedQuestionChanges = ref(false)
const isLeaveConfirmOpen = ref(false)
let pendingRouteNext: ((allow?: boolean) => void) | null = null

const hasUnsavedInfoChanges = computed(() => {
  if (!isEditMode.value || isLoadingExam.value || Boolean(loadError.value)) return false
  return (
    examInfoForm.value.nameExam.trim() !== examData.value.nameExam ||
    Number(examInfoForm.value.subjectId) !== Number(examData.value.subjectId || 0) ||
    Number(examInfoForm.value.duration) !== Number(examData.value.duration) ||
    Boolean(examInfoForm.value.isPublic) !== Boolean(examData.value.isPublic)
  )
})

const hasUnsavedChanges = computed(
  () => isEditMode.value && (hasUnsavedQuestionChanges.value || hasUnsavedInfoChanges.value),
)

const handleBeforeUnload = (event: BeforeUnloadEvent) => {
  if (!hasUnsavedChanges.value) return
  event.preventDefault()
  event.returnValue = ''
}

const confirmLeavePage = () => {
  hasUnsavedQuestionChanges.value = false
  const nextFn = pendingRouteNext
  pendingRouteNext = null
  if (nextFn) nextFn(true)
}

const cancelLeavePage = () => {
  const nextFn = pendingRouteNext
  pendingRouteNext = null
  if (nextFn) nextFn(false)
}

onBeforeRouteLeave((_to, _from, next) => {
  if (!hasUnsavedChanges.value) {
    next()
    return
  }
  pendingRouteNext = next
  isLeaveConfirmOpen.value = true
})

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  fetchExamDetail()
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

watch(
  () => route.params.id,
  () => {
    hasUnsavedQuestionChanges.value = false
    lockedQuestionIds.value.clear()
    isEditingExamInfo.value = false
    fetchExamDetail()
  },
)

const hasVariants = computed(() => examData.value.variants.length > 1)

const MAX_INLINE_VARIANT_PILLS = 12
const quickVariantPills = computed(() => {
  const all = examData.value.variants
  if (all.length <= MAX_INLINE_VARIANT_PILLS) return all
  const head = all.slice(0, MAX_INLINE_VARIANT_PILLS - 1)
  const active = all.find((v) => String(v.id) === selectedVariantKey.value)
  if (active && !head.some((v) => v.id === active.id)) {
    return [...head, active]
  }
  return all.slice(0, MAX_INLINE_VARIANT_PILLS)
})
const hiddenVariantPillCount = computed(() =>
  Math.max(0, examData.value.variants.length - quickVariantPills.value.length),
)

const isGenerateVariantsOpen = ref(false)
const generateVariantCount = ref<number>(2)
const isGeneratingVariants = ref(false)

const openGenerateVariantsModal = () => {
  generateVariantCount.value = examData.value.variantCount > 1 ? examData.value.variantCount : 2
  isGenerateVariantsOpen.value = true
}

const handleGenerateVariants = async () => {
  const count = Number(generateVariantCount.value)
  if (!Number.isInteger(count) || count < 2 || count > 200) {
    showToast('warning', 'Số mã đề không hợp lệ', 'Vui lòng nhập số nguyên từ 2 đến 200!')
    return
  }
  if (isGeneratingVariants.value) return
  isGeneratingVariants.value = true
  try {
    const updated = await generateExamVariantsApi(examData.value.id, count)
    examData.value = mapDtoToExamMeta(updated)
    selectedVariantKey.value =
      examData.value.variants.length > 1 ? String(examData.value.variants[0]!.id) : 'all'
    isGenerateVariantsOpen.value = false
    showToast(
      'success',
      'Sinh mã đề thành công',
      `Đã tạo ${examData.value.variants.length} mã đề (Mã ${examData.value.variants[0]?.code} – Mã ${examData.value.variants[examData.value.variants.length - 1]?.code})!`,
    )
  } catch (error: any) {
    showToast('error', 'Sinh mã đề thất bại', error.message || 'Không thể sinh mã đề cho đề thi này')
  } finally {
    isGeneratingVariants.value = false
  }
}

const variantFilterOptions = computed(() => [
  ...examData.value.variants.map((v) => ({
    key: String(v.id),
    name: `Mã đề ${v.code}`,
  })),
  { key: 'all', name: `Tất cả câu trong kho (${examData.value.questions.length})` },
])

const currentVariantIndex = computed(() => {
  if (selectedVariantKey.value === 'all') return -1
  return examData.value.variants.findIndex((v) => String(v.id) === selectedVariantKey.value)
})

const activeVariantCode = computed(() => {
  const idx = currentVariantIndex.value
  return idx >= 0 ? examData.value.variants[idx]!.code : ''
})

const stepVariant = (delta: number) => {
  if (!hasVariants.value) return
  const nextIdx = currentVariantIndex.value + delta
  if (nextIdx >= 0 && nextIdx < examData.value.variants.length) {
    selectedVariantKey.value = String(examData.value.variants[nextIdx]!.id)
  }
}

const answerMatrixRows = computed(() => {
  if (!hasVariants.value) return []
  const qMap = new Map(examData.value.questions.map((q) => [q.id, q]))
  const maxRows = Math.max(
    examData.value.questionsPerVariant || 0,
    ...examData.value.variants.map((v) => v.questionIds.length),
  )
  const rows: { questionNumber: number; answers: string[] }[] = []
  for (let i = 0; i < maxRows; i++) {
    rows.push({
      questionNumber: i + 1,
      answers: examData.value.variants.map((v) => {
        const qId = v.questionIds[i]
        const q = qId !== undefined ? qMap.get(qId) : undefined
        return q?.correctAnswer || '-'
      }),
    })
  }
  return rows
})

const handleExportAnswerMatrixCsv = () => {
  if (!hasVariants.value || answerMatrixRows.value.length === 0) return
  const header = ['Câu', ...examData.value.variants.map((v) => `Mã ${v.code}`)]
  const lines = [
    header.join(','),
    ...answerMatrixRows.value.map((r) => [`Câu ${r.questionNumber}`, ...r.answers].join(',')),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `bang-dap-an-${examData.value.code.toLowerCase() || 'de-thi'}.csv`
  a.click()
  URL.revokeObjectURL(url)
  showToast('success', 'Xuất file thành công', `Đã tải bảng đáp án của ${examData.value.variants.length} mã đề!`)
}

const handleCopyAnswerMatrix = async () => {
  if (!hasVariants.value || answerMatrixRows.value.length === 0) return
  const header = ['Câu', ...examData.value.variants.map((v) => `Mã ${v.code}`)]
  const tsv = [
    header.join('\t'),
    ...answerMatrixRows.value.map((r) => [`Câu ${r.questionNumber}`, ...r.answers].join('\t')),
  ].join('\n')
  try {
    await navigator.clipboard.writeText(tsv)
    showToast('success', 'Đã sao chép', 'Bạn có thể dán trực tiếp bảng đáp án vào Excel hoặc Word.')
  } catch {
    showToast('warning', 'Không thể sao chép', 'Trình duyệt từ chối quyền clipboard, vui lòng dùng nút Xuất file CSV.')
  }
}

const displayedQuestions = computed<ExamQuestion[]>(() => {
  if (isEditMode.value || !hasVariants.value || selectedVariantKey.value === 'all') {
    return examData.value.questions
  }
  const variant = examData.value.variants.find((v) => String(v.id) === selectedVariantKey.value)
  if (!variant) return examData.value.questions
  const qMap = new Map(examData.value.questions.map((q) => [q.id, q]))
  return variant.questionIds
    .map((id) => qMap.get(id))
    .filter((q): q is ExamQuestion => Boolean(q))
    .map((q, idx) => ({
      ...q,
      questionNumber: idx + 1,
    }))
})

// Dynamic Total Score
const totalExamScore = computed(() => {
  const total = displayedQuestions.value.reduce((sum, q) => sum + (parseFloat(q.score) || 0), 0)
  return Number.isInteger(total) ? total : Number(total.toFixed(2))
})

// Inline Exam Info Editing State
const isEditingExamInfo = ref(false)
const examInfoForm = ref({
  nameExam: '',
  subjectId: 0,
  duration: 60,
  isPublic: false,
})

const startEditExamInfo = () => {
  examInfoForm.value = {
    nameExam: examData.value.nameExam,
    subjectId: examData.value.subjectId || subjectsList.value[0]?.id || 0,
    duration: examData.value.duration || 60,
    isPublic: examData.value.isPublic,
  }
  isEditingExamInfo.value = true
}

const saveExamInfo = async () => {
  if (!examInfoForm.value.nameExam.trim() || !examInfoForm.value.subjectId || !examInfoForm.value.duration || examInfoForm.value.duration <= 0) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập đầy đủ Tên đề thi, Môn học và Thời gian (> 0 phút)!')
    return
  }
  if (examData.value.questions.length === 0) {
    showToast('warning', 'Thiếu câu hỏi', 'Đề thi phải có ít nhất 1 câu hỏi!')
    return
  }
  isSaving.value = true
  try {
    const updated = await updateExamApi(examData.value.id, {
      name: examInfoForm.value.nameExam.trim(),
      subjectId: examInfoForm.value.subjectId,
      duration: Number(examInfoForm.value.duration),
      isPublic: examInfoForm.value.isPublic,
      questions: serializeQuestionsForApi(examData.value.questions),
    })
    examData.value = mapDtoToExamMeta(updated)
    syncSelectedVariantKey()
    hasUnsavedQuestionChanges.value = false
    lockedQuestionIds.value.clear()
    startEditExamInfo()
    showToast('success', 'Đã lưu', 'Thông tin đề thi và danh sách câu hỏi đã được lưu!')
  } catch (error: any) {
    showToast('error', 'Cập nhật thất bại', error.message || 'Không thể lưu thông tin đề thi')
  } finally {
    isSaving.value = false
  }
}

// Filtering Questions
const filteredQuestions = computed(() => {
  return displayedQuestions.value.filter((q) => {
    if (difficultyFilter.value !== 'all' && q.difficulty !== difficultyFilter.value) {
      return false
    }
    if (questionSearch.value.trim()) {
      const kw = questionSearch.value.toLowerCase().trim()
      const matchContent = q.content.toLowerCase().includes(kw)
      const matchOptions = q.options.some((opt) => opt.content.toLowerCase().includes(kw))
      const matchChapter = (q.chapter || '').toLowerCase().includes(kw)
      if (!matchContent && !matchOptions && !matchChapter) {
        return false
      }
    }
    return true
  })
})

const filteredQuestionNumbers = computed(() => new Set(filteredQuestions.value.map((q) => q.questionNumber)))

// Difficulty Breakdown Stats
const difficultyStats = computed(() => {
  const source = displayedQuestions.value
  const total = source.length || 1
  const levels: { label: DifficultyLevel; barClass: string }[] = [
    { label: 'Dễ', barClass: 'bg-emerald-500' },
    { label: 'Trung bình', barClass: 'bg-sky-500' },
    { label: 'Khó', barClass: 'bg-amber-500' },
    { label: 'Rất khó', barClass: 'bg-rose-500' },
  ]
  return levels.map((lvl) => {
    const count = source.filter((q) => q.difficulty === lvl.label).length
    return {
      label: lvl.label,
      count,
      percent: source.length === 0 ? 0 : Math.round((count / total) * 100),
      barClass: lvl.barClass,
    }
  })
})

// Add / Edit Question Modal State
const isQuestionModalOpen = ref(false)
const editingQuestionId = ref<number | null>(null)
const showCodeInput = ref(false)

const createEmptyQuestionForm = (): ExamQuestion => {
  const nextCount = examData.value.questions.length + 1
  const suggestedScore = Number((MAX_EXAM_SCORE / nextCount).toFixed(2))
  return {
    id: 0,
    questionNumber: nextCount,
    score: String(suggestedScore),
    difficulty: 'Dễ',
    chapter: '',
    content: '',
    codeSnippet: '',
    options: [
      { id: 'A', content: '' },
      { id: 'B', content: '' },
      { id: 'C', content: '' },
      { id: 'D', content: '' },
    ],
    correctAnswer: 'A',
  }
}

const questionForm = ref<ExamQuestion>(createEmptyQuestionForm())

const openAddQuestionModal = () => {
  editingQuestionId.value = null
  questionForm.value = createEmptyQuestionForm()
  showCodeInput.value = false
  isQuestionModalOpen.value = true
}

const openEditQuestionModal = (q: ExamQuestion) => {
  editingQuestionId.value = q.id
  questionForm.value = {
    ...q,
    codeSnippet: q.codeSnippet || '',
    chapter: q.chapter || '',
    options: q.options.map((opt) => ({ ...opt })),
  }
  showCodeInput.value = Boolean(q.codeSnippet && q.codeSnippet.trim() !== '')
  isQuestionModalOpen.value = true
}

const serializeQuestionsForApi = (list: ExamQuestion[]) =>
  list.map((q) => ({
    id: q.id > 0 ? q.id : null,
    chapterId: q.chapterId || null,
    level: q.difficulty,
    content: q.content.trim(),
    points: parseFloat(q.score) || 0,
    answers: q.options.map((opt) => ({
      answerId: opt.answerId || null,
      text: opt.content.trim(),
      isCorrect: q.correctAnswer === opt.id,
    })),
  }))

const saveQuestionForm = async () => {
  if (!questionForm.value.content.trim()) {
    showToast('warning', 'Thiếu nội dung', 'Vui lòng nhập nội dung câu hỏi!')
    return
  }
  const hasEmptyOption = questionForm.value.options.some((opt) => !opt.content.trim())
  if (hasEmptyOption) {
    showToast('warning', 'Thiếu đáp án', 'Vui lòng nhập đầy đủ nội dung cho cả 4 đáp án A, B, C, D!')
    return
  }

  const parsedScore = Number(questionForm.value.score)
  if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > MAX_EXAM_SCORE) {
    showToast('warning', 'Điểm số không hợp lệ', `Điểm mỗi câu hỏi phải từ 0 đến ${MAX_EXAM_SCORE} điểm!`)
    return
  }

  const clampedScore = Number(parsedScore.toFixed(2))
  const formattedScore = String(clampedScore)
  const nextQuestions = examData.value.questions.map((q) => ({
    ...q,
    options: q.options.map((o) => ({ ...o })),
  }))

  let targetIndex = -1
  let shouldRebalance = false

  if (editingQuestionId.value !== null) {
    const idx = nextQuestions.findIndex((q) => q.id === editingQuestionId.value)
    if (idx !== -1) {
      const prevScore = Number(nextQuestions[idx]!.score) || 0
      shouldRebalance = Math.abs(clampedScore - prevScore) > 0.001
      targetIndex = idx
      if (shouldRebalance && editingQuestionId.value !== 0) {
        lockedQuestionIds.value.add(editingQuestionId.value)
      }
      nextQuestions[idx] = {
        ...questionForm.value,
        score: formattedScore,
        options: questionForm.value.options.map((opt) => ({
          id: opt.id,
          answerId: opt.answerId,
          content: opt.content.trim(),
        })),
      }
    }
  } else {
    shouldRebalance = true
    targetIndex = nextQuestions.length
    const tempId = -(Date.now() + nextQuestions.length)
    lockedQuestionIds.value.add(tempId)
    nextQuestions.push({
      id: tempId,
      questionNumber: nextQuestions.length + 1,
      score: formattedScore,
      difficulty: questionForm.value.difficulty,
      chapter: questionForm.value.chapter?.trim() || undefined,
      content: questionForm.value.content.trim(),
      options: questionForm.value.options.map((opt) => ({
        id: opt.id,
        content: opt.content.trim(),
      })),
      correctAnswer: questionForm.value.correctAnswer,
    })
  }

  if (shouldRebalance && nextQuestions.length > 0) {
    const pointItems = nextQuestions.map((q) => ({ points: Number(q.score) || 0 }))
    const lockedIdxSet = new Set<number>()
    nextQuestions.forEach((q, idx) => {
      if (q.id !== 0 && lockedQuestionIds.value.has(q.id)) {
        lockedIdxSet.add(idx)
      }
    })
    rebalancePointsPreservingWeights(pointItems, targetIndex, lockedIdxSet, MAX_EXAM_SCORE)
    nextQuestions.forEach((q, idx) => {
      q.score = String(pointItems[idx]?.points ?? 0)
    })
  }

  examData.value.questions = nextQuestions.map((q, idx) => ({
    ...q,
    questionNumber: idx + 1,
  }))
  hasUnsavedQuestionChanges.value = true
  isQuestionModalOpen.value = false

  if (editingQuestionId.value !== null) {
    showToast('info', 'Chưa lưu vào hệ thống', `Đã cập nhật Câu ${questionForm.value.questionNumber}. Nhấn "Lưu thông tin" để hoàn tất!`)
  } else {
    resetFilters()
    const newNum = examData.value.questions.length
    showToast('info', 'Chưa lưu vào hệ thống', `Đã thêm Câu ${newNum} vào bản nháp. Nhấn "Lưu thông tin" để lưu!`)
    await nextTick()
    scrollToQuestion(newNum)
  }
}

// Delete Question State & Actions
const isDeleteConfirmOpen = ref(false)
const deletingQuestion = ref<ExamQuestion | null>(null)

const confirmDeleteQuestion = (q: ExamQuestion) => {
  deletingQuestion.value = q
  isDeleteConfirmOpen.value = true
}

const executeDeleteQuestion = async () => {
  if (!deletingQuestion.value) return
  if (examData.value.questions.length <= 1) {
    showToast('warning', 'Không thể xóa', 'Đề thi phải có ít nhất 1 câu hỏi!')
    deletingQuestion.value = null
    return
  }

  const targetNum = deletingQuestion.value.questionNumber
  if (deletingQuestion.value.id !== 0) {
    lockedQuestionIds.value.delete(deletingQuestion.value.id)
  }
  const remaining = examData.value.questions
    .filter((q) => q.id !== deletingQuestion.value?.id)
    .map((q) => ({ ...q, options: q.options.map((o) => ({ ...o })) }))
  deletingQuestion.value = null

  if (remaining.length > 0) {
    const pointItems = remaining.map((q) => ({ points: Number(q.score) || 0 }))
    rebalancePointsPreservingWeights(pointItems, -1, new Set<number>(), MAX_EXAM_SCORE)
    remaining.forEach((q, idx) => {
      q.score = String(pointItems[idx]?.points ?? 0)
    })
  }

  examData.value.questions = remaining.map((q, idx) => ({
    ...q,
    questionNumber: idx + 1,
  }))
  hasUnsavedQuestionChanges.value = true
  showToast('info', 'Chưa lưu vào hệ thống', `Đã xóa Câu ${targetNum}. Nhấn "Lưu thông tin" để lưu thay đổi!`)
}

// Styling Helpers
const getDifficultyBadgeClass = (diff: DifficultyLevel) => {
  switch (diff) {
    case 'Dễ':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'Trung bình':
      return 'bg-sky-50 text-sky-700 border-sky-200'
    case 'Khó':
      return 'bg-amber-50 text-amber-700 border-amber-200'
    case 'Rất khó':
      return 'bg-rose-50 text-rose-700 border-rose-200'
  }
}

const getOptionBoxClass = (q: ExamQuestion, optId: string) => {
  if (showAnswerKey.value && q.correctAnswer === optId) {
    return 'border-emerald-500 bg-emerald-50/40 shadow-2xs'
  }
  return 'border-gray-200 bg-white'
}

const getOptionBadgeClass = (q: ExamQuestion, optId: string) => {
  if (showAnswerKey.value && q.correctAnswer === optId) {
    return 'bg-emerald-600 text-white shadow-2xs'
  }
  return 'bg-gray-100 text-gray-500'
}

const getPaletteButtonClass = (q: ExamQuestion) => {
  if (activeQuestionNumber.value === q.questionNumber) {
    return 'bg-primary text-white shadow-xs font-bold border border-primary'
  }
  if (!filteredQuestionNumbers.value.has(q.questionNumber)) {
    return 'bg-gray-50 border border-gray-200 text-gray-300 opacity-60'
  }
  return 'bg-white border border-gray-200 text-gray-700 hover:border-primary hover:text-primary hover:bg-primary/5'
}

// Actions
const scrollToQuestion = (questionNum: number) => {
  activeQuestionNumber.value = questionNum
  const el = document.getElementById(`question-${questionNum}`)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

const resetFilters = () => {
  questionSearch.value = ''
  difficultyFilter.value = 'all'
}

const isPrintModalOpen = ref(false)
const printScope = ref<ExamPdfScope>('all_variants')
const printShowAnswers = ref<boolean>(false)
const printIncludeAnswerKey = ref<boolean>(true)

const handlePrintExam = () => {
  if (examData.value.questions.length === 0) {
    showToast('warning', 'Không có câu hỏi', 'Đề thi chưa có câu hỏi nào để xuất PDF!')
    return
  }
  printScope.value = hasVariants.value
    ? activeVariantCode.value
      ? 'all_variants'
      : 'pool'
    : 'pool'
  printShowAnswers.value = showAnswerKey.value
  printIncludeAnswerKey.value = true
  isPrintModalOpen.value = true
}

const executePrintExam = () => {
  const activeVariant =
    selectedVariantKey.value !== 'all'
      ? examData.value.variants.find((v) => String(v.id) === selectedVariantKey.value)
      : null

  const ok = exportExamToPdf({
    examCode: examData.value.code,
    examName: examData.value.nameExam,
    subjectName: examData.value.nameSubject,
    durationText: examData.value.time,
    createdAt: examData.value.createdAt,
    totalScore: totalExamScore.value,
    questions: examData.value.questions,
    variants: examData.value.variants,
    scope: hasVariants.value ? printScope.value : 'pool',
    activeVariantId: activeVariant?.id ?? null,
    showCorrectAnswers: printShowAnswers.value,
    includeAnswerKeyTable: printIncludeAnswerKey.value,
  })

  if (!ok) {
    showToast('error', 'Không thể xuất PDF', 'Trình duyệt không hỗ trợ tạo bản in. Vui lòng thử lại.')
    return
  }
  isPrintModalOpen.value = false
}

const handlePublishExam = async () => {
  isSaving.value = true
  try {
    const updated = await updateExamApi(examData.value.id, { isPublic: true })
    examData.value = mapDtoToExamMeta(updated)
    syncSelectedVariantKey()
    showToast('success', 'Đã xuất bản', `Đề thi "${examData.value.nameExam}" đã sẵn sàng để tổ chức ca thi!`)
  } catch (error: any) {
    showToast('error', 'Xuất bản thất bại', error.message || 'Không thể xuất bản đề thi')
  } finally {
    isSaving.value = false
  }
}
</script>

<style scoped>
@media print {
  .no-print {
    display: none !important;
  }
}
</style>
