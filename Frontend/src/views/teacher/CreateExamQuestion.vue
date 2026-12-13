<template>
  <div class="flex flex-col pb-10 w-full min-h-screen">
    <!-- Breadcrumb -->
    <div class="flex items-center gap-2 text-xs sm:text-sm text-gray-500 font-medium mb-3">
      <router-link to="/teacher/exam-manage" class="hover:text-primary transition-colors">
        Danh sách đề thi
      </router-link>
      <span>/</span>
      <span class="text-gray-800 font-semibold truncate">Tạo đề thi từ ngân hàng</span>
    </div>

    <!-- 1. Header (Top Bar) -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-xl sm:text-2xl font-bold text-[#1E293B]">Tạo đề thi từ ngân hàng</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-0.5">
          Thiết lập cấu trúc ma trận để hệ thống chọn ngẫu nhiên
        </p>
      </div>

      <!-- 2. Top Right Actions (Xem trước, Lưu nháp, Tạo đề thi) -->
      <div class="flex items-center gap-2.5 w-full sm:w-auto justify-end">
        <Button
          variant="secondary"
          icon="eye"
          class="!rounded-xl px-4 py-2 text-xs sm:text-sm border-primary/40 text-primary hover:bg-primary/5 shadow-2xs"
          @click="isOpenPreview = true"
        >
          Xem trước
        </Button>
        <Button
          variant="secondary"
          icon="save"
          class="!rounded-xl px-4 py-2 text-xs sm:text-sm hidden md:flex"
          @click="handleSaveDraft"
        >
          Lưu nháp
        </Button>
        <Button
          variant="primary"
          icon="publish"
          class="!rounded-xl px-5 py-2 text-xs sm:text-sm"
          @click="handleCreateExam"
        >
          Tạo đề thi
        </Button>
      </div>
    </div>

    <!-- Main 2-Column Layout -->
    <div class="grid grid-cols-1 lg:grid-cols-[300px_1fr] xl:grid-cols-[330px_1fr] gap-5 items-start">
      <!-- CỘT TRÁI (3 & 4): Môn học & Nội dung kiến thức -->
      <div class="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 shadow-xs flex flex-col gap-4 min-w-0">
        <!-- 3. Môn học dropdown -->
        <div>
          <label class="text-xs font-bold text-gray-700 block mb-1.5 uppercase tracking-wide">
            Môn học
          </label>
          <DropdownFilter
            v-if="listSubjects.length > 0"
            v-model="selectedSubjectKey"
            :list="listSubjects"
            icon="book"
            class="w-full"
          />
          <div
            v-else
            class="mt-1 p-2.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 text-xs text-amber-800"
          >
            {{ isLoadingMatrix ? 'Đang tải môn học...' : 'Chưa có môn học nào trong ngân hàng câu hỏi.' }}
          </div>
        </div>

        <!-- 4. Nội dung kiến thức (Danh sách chương/bài học) -->
        <div class="flex flex-col">
          <div class="flex items-center justify-between pb-2 border-b border-gray-200">
            <span class="text-xs font-bold text-gray-700 uppercase tracking-wide">
              Nội dung kiến thức
            </span>
            <span class="text-[11px] font-semibold text-gray-400">
              {{ currentChapters.length }} chương
            </span>
          </div>

          <!-- Danh sách các chương để thêm vào ma trận -->
          <div class="flex flex-col gap-2 mt-3 max-h-[560px] overflow-y-auto custom-scrollbar pr-1">
            <div
              v-for="chap in currentChapters"
              :key="chap.id"
              class="group p-3 rounded-xl border transition-all duration-200 flex items-center justify-between gap-2.5"
              :class="
                isChapterSelected(chap.id)
                  ? 'bg-blue-50/50 border-blue-200 text-primary'
                  : 'bg-gray-50/70 border-gray-200/70 hover:bg-gray-100/70 text-gray-700'
              "
            >
              <div class="flex flex-col min-w-0">
                <span class="text-xs sm:text-[13px] font-semibold truncate" :title="chap.name">
                  {{ chap.name }}
                </span>
                <span class="text-[11px] text-gray-400 mt-0.5">
                  Kho: {{ getChapterTotalAvailable(chap) }} câu
                </span>
              </div>

              <!-- Nút [+] thêm vào ma trận -->
              <button
                type="button"
                @click="toggleChapter(chap)"
                class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-2xs"
                :class="
                  isChapterSelected(chap.id)
                    ? 'bg-primary text-white hover:bg-red-500'
                    : 'bg-white border border-gray-200 text-gray-500 hover:text-primary hover:border-primary'
                "
                :title="isChapterSelected(chap.id) ? 'Bỏ chọn khỏi ma trận' : 'Thêm vào ma trận đề thi'"
              >
                <Icon
                  :name="isChapterSelected(chap.id) ? 'check' : 'plus'"
                  size="14"
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- CỘT PHẢI (5, 6, 7, 8, 9, 10): Tên đề thi, Thời gian, Ma trận đề thi -->
      <div class="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-6 shadow-xs flex flex-col gap-5 min-w-0">
        <!-- 5 & 6: Hàng thông tin Tên đề thi, Thời gian và Số mã đề -->
        <div class="flex flex-col gap-3">
          <div class="grid grid-cols-1 sm:grid-cols-[1fr_150px_150px] gap-3.5 sm:gap-4 items-end">
            <!-- 5. Tên đề thi -->
            <div>
              <label class="text-xs font-bold text-gray-700 block mb-1.5">
                Tên đề thi <span class="text-red-500">*</span>
              </label>
              <Input
                v-model="nameExam"
                placeholder="Nhập tên đề thi (Ví dụ: Đề thi thử số 1)"
                icon="clipboard"
                class="w-full"
              />
            </div>

            <!-- 6. Thời gian (Phút) -->
            <div>
              <label class="text-xs font-bold text-gray-700 block mb-1.5">
                Thời gian (Phút) <span class="text-red-500">*</span>
              </label>
              <Input
                v-model="duration"
                type="number"
                placeholder="45"
                icon="clock"
                class="w-full"
              />
            </div>

            <!-- 6b. Số mã đề -->
            <div>
              <label class="text-xs font-bold text-gray-700 block mb-1.5">
                Số mã đề <span class="text-red-500">*</span>
              </label>
              <div
                class="mt-2 h-[42px] px-2 border border-gray-300 rounded-lg bg-primary/5 flex items-center gap-1.5 focus-within:border-blue-500 focus-within:shadow-[0_0_0_3px_rgba(59,130,246,0.1)] transition-all"
              >
                <Icon name="copy" size="18" color="gray" class="shrink-0 ml-1" />
                <button
                  type="button"
                  @click="adjustVariantCount(-1)"
                  :disabled="normalizedVariantCount <= 1"
                  class="w-7 h-7 rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title="Giảm 1 mã đề"
                >
                  −
                </button>
                <input
                  v-model.number="variantCount"
                  type="number"
                  min="1"
                  :max="MAX_VARIANT_COUNT"
                  step="1"
                  placeholder="1"
                  @wheel.prevent
                  class="outline-none w-full min-w-0 text-center font-bold text-gray-800 bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  @click="adjustVariantCount(1)"
                  :disabled="normalizedVariantCount >= MAX_VARIANT_COUNT"
                  class="w-7 h-7 rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title="Tăng 1 mã đề"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <!-- Chế độ sinh mã đề & Giới hạn tỷ lệ trùng (chỉ hiện khi Số mã đề > 1) -->
          <div
            v-if="normalizedVariantCount > 1"
            class="grid grid-cols-1 gap-3.5 sm:gap-4 p-3.5 rounded-xl bg-indigo-50/40 border border-indigo-100"
            :class="variantMode === 'max_overlap' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'"
          >
            <div>
              <label class="text-xs font-bold text-gray-700 block mb-1.5">
                Chế độ sinh mã đề
              </label>
              <DropdownFilter
                v-model="variantMode"
                :list="variantModeOptions"
                icon="settings"
                class="w-full"
                button-class="p-2 rounded-lg h-[42px]"
                menu-class="!w-full !min-w-full"
              />
            </div>

            <div v-if="variantMode === 'max_overlap'">
              <label class="text-xs font-bold text-gray-700 block mb-1.5">
                Tỷ lệ câu trùng tối đa giữa 2 mã đề
              </label>
              <DropdownFilter
                v-model="maxOverlapPercent"
                :list="maxOverlapOptions"
                icon="filter"
                class="w-full"
                button-class="p-2 rounded-lg h-[42px]"
                menu-class="!w-full !min-w-full"
              />
            </div>
          </div>

          <!-- Ghi chú trực quan chế độ sinh mã đề -->
          <div
            class="px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2 transition-colors"
            :class="variantHintToneClass"
          >
            <Icon :name="variantHintIcon" size="16" class="shrink-0 mt-0.5" />
            <div class="leading-relaxed">
              <span class="font-semibold">{{ variantHintTitle }}</span>
              <span v-if="variantHintDetail" class="ml-1">{{ variantHintDetail }}</span>
            </div>
          </div>
        </div>

        <!-- 7. Ma trận đề thi Section -->
        <div class="flex flex-col min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-base font-bold text-[#0F172A]">Ma trận đề thi</h2>
            <div class="flex flex-wrap items-center gap-3 text-xs font-semibold text-gray-500">
              <div class="flex items-center gap-1.5">
                <span>Thang điểm:</span>
                <input
                  v-model.number="totalScore"
                  type="number"
                  min="1"
                  step="1"
                  class="w-14 px-2 py-0.5 text-xs font-bold text-center border border-gray-300 rounded-md outline-none focus:border-primary text-gray-800"
                />
                <span v-if="grandTotal > 0" class="text-[11px] text-emerald-600">
                  (~{{ Number((totalScore / grandTotal).toFixed(2)) }}đ/câu)
                </span>
              </div>
              <div>
                Tổng số câu hỏi: <span class="text-primary font-bold text-sm">{{ grandTotal }}</span> câu
              </div>
            </div>
          </div>

          <!-- Table Container with horizontal scroll for mobile/tablet -->
          <div class="w-full overflow-x-auto rounded-xl border border-gray-200">
            <table class="w-full border-collapse text-left min-w-[700px]">
              <!-- Table Headers -->
              <thead>
                <!-- Hàng Header 1 -->
                <tr class="bg-[#F8FAFC] text-[#334155] text-xs font-bold uppercase tracking-wider border-b border-gray-200">
                  <th rowspan="2" class="py-3 px-2 text-center w-12 border-r border-gray-200">
                    STT
                  </th>
                  <th rowspan="2" class="py-3 px-4 text-left min-w-[170px] border-r border-gray-200">
                    NỘI DUNG KIẾN THỨC
                  </th>
                  <th colspan="4" class="py-2.5 px-3 text-center border-r border-gray-200 text-primary">
                    MỨC ĐỘ NHẬN THỨC (SỐ CÂU)
                  </th>
                  <th rowspan="2" class="py-3 px-3 text-center w-20 border-r border-gray-200">
                    TỔNG
                  </th>
                  <th rowspan="2" class="py-3 px-2 text-center w-12">
                    X
                  </th>
                </tr>

                <!-- Hàng Header 2 (Các mức độ con) -->
                <tr class="bg-[#F8FAFC] text-[#475569] text-[11px] font-semibold text-center border-b border-gray-200">
                  <th class="py-2 px-3 border-r border-gray-200 min-w-[110px]">
                    NHẬN BIẾT
                  </th>
                  <th class="py-2 px-3 border-r border-gray-200 min-w-[110px]">
                    THÔNG HIỂU
                  </th>
                  <th class="py-2 px-3 border-r border-gray-200 min-w-[110px]">
                    VẬN DỤNG
                  </th>
                  <th class="py-2 px-3 border-r border-gray-200 min-w-[110px]">
                    VẬN DỤNG CAO
                  </th>
                </tr>
              </thead>

              <!-- Table Body (Selected Matrix Rows) -->
              <tbody class="divide-y divide-gray-200 bg-white">
                <!-- Empty state khi chưa chọn chương nào -->
                <tr v-if="matrixRows.length === 0">
                  <td colspan="8" class="py-12 text-center text-gray-400 text-xs sm:text-sm">
                    <Icon name="clipboard" size="32" class="mx-auto mb-2 text-gray-300" />
                    Chưa có nội dung kiến thức nào trong ma trận.
                    <span class="block text-gray-400 text-xs mt-1">
                      Hãy nhấn nút <b class="text-primary font-bold">[+]</b> ở danh mục bên trái để thêm chương vào ma trận.
                    </span>
                  </td>
                </tr>

                <!-- 8 & 9: Các hàng dữ liệu chương đã chọn -->
                <tr
                  v-for="(row, idx) in matrixRows"
                  :key="row.id"
                  class="hover:bg-slate-50/70 transition-colors"
                >
                  <!-- STT -->
                  <td class="py-3 px-2 text-center font-medium text-xs text-gray-500 border-r border-gray-200">
                    {{ idx + 1 }}
                  </td>

                  <!-- NỘI DUNG KIẾN THỨC -->
                  <td class="py-3 px-4 font-semibold text-xs sm:text-sm text-gray-800 border-r border-gray-200">
                    {{ row.name }}
                  </td>

                  <!-- NHẬN BIẾT -->
                  <td class="py-2.5 px-2.5 text-center border-r border-gray-200">
                    <div class="flex flex-col items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        :max="row.bank.easy"
                        v-model.number="row.questions.easy"
                        placeholder="0"
                        class="w-14 h-8 text-center text-xs font-bold outline-none border border-gray-200 rounded-lg bg-white focus:border-primary text-primary shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span class="text-[10px] text-gray-400 whitespace-nowrap">
                        Kho: <strong class="text-primary font-medium">{{ row.bank.easy }}</strong> câu
                      </span>
                    </div>
                  </td>

                  <!-- THÔNG HIỂU -->
                  <td class="py-2.5 px-2.5 text-center border-r border-gray-200">
                    <div class="flex flex-col items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        :max="row.bank.medium"
                        v-model.number="row.questions.medium"
                        placeholder="0"
                        class="w-14 h-8 text-center text-xs font-bold outline-none border border-gray-200 rounded-lg bg-white focus:border-primary text-primary shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span class="text-[10px] text-gray-400 whitespace-nowrap">
                        Kho: <strong class="text-primary font-medium">{{ row.bank.medium }}</strong> câu
                      </span>
                    </div>
                  </td>

                  <!-- VẬN DỤNG -->
                  <td class="py-2.5 px-2.5 text-center border-r border-gray-200">
                    <div class="flex flex-col items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        :max="row.bank.hard"
                        v-model.number="row.questions.hard"
                        placeholder="0"
                        class="w-14 h-8 text-center text-xs font-bold outline-none border border-gray-200 rounded-lg bg-white focus:border-primary text-primary shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span class="text-[10px] text-gray-400 whitespace-nowrap">
                        Kho: <strong class="text-primary font-medium">{{ row.bank.hard }}</strong> câu
                      </span>
                    </div>
                  </td>

                  <!-- VẬN DỤNG CAO -->
                  <td class="py-2.5 px-2.5 text-center border-r border-gray-200">
                    <div class="flex flex-col items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        :max="row.bank.veryHard"
                        v-model.number="row.questions.veryHard"
                        placeholder="0"
                        class="w-14 h-8 text-center text-xs font-bold outline-none border border-gray-200 rounded-lg bg-white focus:border-primary text-primary shadow-2xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span class="text-[10px] text-gray-400 whitespace-nowrap">
                        Kho: <strong class="text-primary font-medium">{{ row.bank.veryHard }}</strong> câu
                      </span>
                    </div>
                  </td>

                  <!-- TỔNG CÂU CỦA HÀNG -->
                  <td class="py-3 px-3 text-center font-bold text-xs sm:text-sm text-gray-900 border-r border-gray-200">
                    {{ getRowTotal(row) }}
                  </td>

                  <!-- 9. NÚT XÓA HÀNG (TRASH ICON) -->
                  <td class="py-3 px-2 text-center">
                    <button
                      type="button"
                      @click="removeRow(row.id)"
                      class="w-8 h-8 inline-flex items-center justify-center shrink-0 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Xóa chương này khỏi ma trận"
                    >
                      <Icon name="trash" size="16" />
                    </button>
                  </td>
                </tr>
              </tbody>

              <!-- 10. Table Footer (TỔNG CỘNG) -->
              <tfoot v-if="matrixRows.length > 0" class="bg-[#F8FAFC] border-t-2 border-gray-200 font-bold text-xs">
                <tr>
                  <td colspan="2" class="py-3 px-4 uppercase text-gray-800 border-r border-gray-200 text-right">
                    TỔNG CỘNG
                  </td>
                  <!-- Nhận biết tổng -->
                  <td class="py-3 px-2.5 text-center border-r border-gray-200 text-primary font-bold text-xs sm:text-sm">
                    {{ totalsByLevel.easy }}
                  </td>
                  <!-- Thông hiểu tổng -->
                  <td class="py-3 px-2.5 text-center border-r border-gray-200 text-primary font-bold text-xs sm:text-sm">
                    {{ totalsByLevel.medium }}
                  </td>
                  <!-- Vận dụng tổng -->
                  <td class="py-3 px-2.5 text-center border-r border-gray-200 text-primary font-bold text-xs sm:text-sm">
                    {{ totalsByLevel.hard }}
                  </td>
                  <!-- Vận dụng cao tổng -->
                  <td class="py-3 px-2.5 text-center border-r border-gray-200 text-primary font-bold text-xs sm:text-sm">
                    {{ totalsByLevel.veryHard }}
                  </td>
                  <!-- Grand total -->
                  <td class="py-3 px-3 text-center text-primary font-bold text-sm border-r border-gray-200">
                    {{ grandTotal }}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Ghi chú chân bảng -->
          <div class="mt-3 text-[11px] text-gray-500 space-y-1">
            <p>* STT: Số thứ tự của nội dung kiến thức được chọn.</p>
            <p>* Nội dung kiến thức: Lấy từ tên Chương/Bài học có sẵn trong kho tùy theo Môn học.</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal Popup "Xem trước" (Preview) -->
    <Popup
      v-model="isOpenPreview"
      title="Xem trước cấu trúc đề thi"
      desc="Kiểm tra cấu trúc ma trận và nội dung câu hỏi được bốc ngẫu nhiên từ ngân hàng."
      icon="eye"
      width="780px"
      btnAcceptText="Tạo đề thi ngay"
      btnCancelText="Đóng"
      btnAcceptIcon="publish"
      @accept="handleCreateExam"
      @cancel="isOpenPreview = false"
    >
      <template #custom-body>
        <div class="p-5 flex flex-col gap-4 text-xs sm:text-sm">
          <!-- Thông tin tóm tắt đề thi -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
            <div>
              <span class="text-gray-400 text-xs block">Tên đề thi:</span>
              <span class="font-bold text-gray-800 truncate block">{{ nameExam || 'Chưa đặt tên' }}</span>
            </div>
            <div>
              <span class="text-gray-400 text-xs block">Môn học:</span>
              <span class="font-bold text-primary truncate block">{{ currentSubjectName }}</span>
            </div>
            <div>
              <span class="text-gray-400 text-xs block">Thời gian:</span>
              <span class="font-bold text-gray-800">{{ duration || 45 }} phút</span>
            </div>
            <div>
              <span class="text-gray-400 text-xs block">Số câu/mã đề:</span>
              <span class="font-bold text-primary">{{ grandTotal }} câu</span>
            </div>
            <div>
              <span class="text-gray-400 text-xs block">Số mã đề:</span>
              <span class="font-bold text-indigo-600 block">
                {{ normalizedVariantCount <= 1 ? '1 đề chung' : `${normalizedVariantCount} mã (101–${100 + normalizedVariantCount})` }}
              </span>
              <span v-if="normalizedVariantCount > 1" class="text-[11px] text-gray-500 block mt-0.5">
                {{ currentVariantModeShortLabel }}
              </span>
            </div>
          </div>

          <!-- Danh sách câu hỏi mẫu ngẫu nhiên mô phỏng -->
          <div>
            <span class="font-bold text-gray-800 text-xs sm:text-sm block mb-2">
              Danh sách câu hỏi dự kiến theo ma trận:
            </span>
            <div class="max-h-[300px] overflow-y-auto custom-scrollbar space-y-2.5 pr-1">
              <div
                v-for="(q, qIdx) in previewSampleQuestions"
                :key="qIdx"
                class="p-3 bg-white rounded-xl border border-gray-200 shadow-2xs"
              >
                <div class="flex items-center justify-between text-xs mb-1">
                  <span class="font-bold text-primary">Câu {{ qIdx + 1 }}: [{{ q.type }}]</span>
                  <div class="flex items-center gap-1.5">
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-600">
                      {{ q.chapter }}
                    </span>
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700">
                      {{ q.level }}
                    </span>
                  </div>
                </div>
                <p class="text-gray-700 text-xs">{{ q.content }}</p>
              </div>
            </div>
          </div>
        </div>
      </template>
    </Popup>

    <!-- Toast Message -->
    <ToastMessage
      v-model="isOpenToast"
      :type="toastType"
      :label="toastTitle"
      :content="toastMessage"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Input from '@/components/custom/Input.vue'
import Icon from '@/components/custom/Icon.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Popup from '@/components/custom/Popup.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import {
  createExamFromBankApi,
  getExamBankMatrixApi,
  type BankSubjectMatrixDto,
  type ExamVariantMode,
} from '@/api/exam.api'

const router = useRouter()

// Top form fields
const MAX_VARIANT_COUNT = 200
const nameExam = ref<string>('')
const duration = ref<number | string>(45)
const variantCount = ref<number | string>(1)
const variantMode = ref<ExamVariantMode>('auto')
const maxOverlapPercent = ref<number>(30)
const totalScore = ref<number>(10)

const variantModeOptions = [
  { key: 'auto', name: 'Tối ưu tự động (Giảm trùng thấp nhất — Khuyên dùng)' },
  { key: 'max_overlap', name: 'Giới hạn tỷ lệ trùng tối đa (%)' },
  { key: 'shuffle_only', name: 'Cùng bộ câu hỏi — chỉ đảo thứ tự (Chuẩn THPT)' },
]

const maxOverlapOptions = [
  { key: 0, name: '0% — Không trùng câu hỏi nào' },
  { key: 30, name: 'Tối đa 30% câu trùng' },
  { key: 50, name: 'Tối đa 50% câu trùng' },
  { key: 70, name: 'Tối đa 70% câu trùng' },
]

const currentVariantModeShortLabel = computed(() => {
  if (variantMode.value === 'shuffle_only') return 'Cùng câu — đảo thứ tự'
  if (variantMode.value === 'max_overlap') return `Trùng tối đa ${maxOverlapPercent.value}%`
  return 'Tối ưu tự động'
})
const selectedSubjectKey = ref<string>('')
const isLoadingMatrix = ref<boolean>(false)
const isSubmitting = ref<boolean>(false)

// Modal preview & Toast state
const isOpenPreview = ref<boolean>(false)
const isOpenToast = ref<boolean>(false)
const toastType = ref<'warning' | 'success'>('warning')
const toastTitle = ref<string>('')
const toastMessage = ref<string>('')

interface ChapterData {
  id: string
  chapterId: number
  name: string
  bank: {
    easy: number
    medium: number
    hard: number
    veryHard: number
  }
}

const subjectMatrixList = ref<BankSubjectMatrixDto[]>([])

const listSubjects = computed(() =>
  subjectMatrixList.value.map((s) => ({ key: s.key, name: s.name })),
)

const currentSubjectName = computed(() => {
  return listSubjects.value.find((s) => s.key === selectedSubjectKey.value)?.name || ''
})

// Danh sách chương của môn hiện tại
const currentChapters = computed<ChapterData[]>(() => {
  const found = subjectMatrixList.value.find((s) => s.key === selectedSubjectKey.value)
  return found ? found.chapters : []
})

// Hàng dữ liệu ma trận (các chương được chọn)
interface MatrixRow extends ChapterData {
  questions: {
    easy: number | string
    medium: number | string
    hard: number | string
    veryHard: number | string
  }
}

const matrixRows = ref<MatrixRow[]>([])

const initDefaultRows = () => {
  const ch1 = currentChapters.value[0]
  if (ch1) {
    matrixRows.value = [
      {
        ...ch1,
        questions: {
          easy: ch1.bank.easy > 0 ? 1 : '',
          medium: '',
          hard: '',
          veryHard: '',
        },
      },
    ]
  } else {
    matrixRows.value = []
  }
}

watch(selectedSubjectKey, () => {
  initDefaultRows()
})

const fetchBankMatrix = async () => {
  isLoadingMatrix.value = true
  try {
    subjectMatrixList.value = await getExamBankMatrixApi()
    if (subjectMatrixList.value[0]) {
      selectedSubjectKey.value = subjectMatrixList.value[0].key
      initDefaultRows()
    }
  } catch (error: any) {
    showToast('warning', 'Lỗi tải ngân hàng', error.message || 'Không thể tải dữ liệu ngân hàng câu hỏi')
  } finally {
    isLoadingMatrix.value = false
  }
}

onMounted(() => {
  fetchBankMatrix()
})

// Kiểm tra chương đã được thêm vào ma trận chưa
const isChapterSelected = (chapId: string) => {
  return matrixRows.value.some((r) => r.id === chapId)
}

// Bật/tắt thêm chương vào ma trận
const toggleChapter = (chap: ChapterData) => {
  const existingIdx = matrixRows.value.findIndex((r) => r.id === chap.id)
  if (existingIdx !== -1) {
    matrixRows.value.splice(existingIdx, 1)
  } else {
    matrixRows.value.push({
      ...chap,
      questions: {
        easy: '',
        medium: '',
        hard: '',
        veryHard: '',
      },
    })
  }
}

// Xóa hàng khỏi ma trận
const removeRow = (rowId: string) => {
  matrixRows.value = matrixRows.value.filter((r) => r.id !== rowId)
}

// Tính tổng số câu hỏi có sẵn trong kho của một chương
const getChapterTotalAvailable = (chap: ChapterData) => {
  const b = chap.bank
  return b.easy + b.medium + b.hard + b.veryHard
}

// Tính tổng câu trong 1 hàng
const getRowTotal = (row: MatrixRow) => {
  const q = row.questions
  return (
    (Number(q.easy) || 0) +
    (Number(q.medium) || 0) +
    (Number(q.hard) || 0) +
    (Number(q.veryHard) || 0)
  )
}

// Tính tổng theo từng mức độ cho footer
const totalsByLevel = computed(() => {
  const res = {
    easy: 0,
    medium: 0,
    hard: 0,
    veryHard: 0,
  }
  matrixRows.value.forEach((r) => {
    res.easy += Number(r.questions.easy) || 0
    res.medium += Number(r.questions.medium) || 0
    res.hard += Number(r.questions.hard) || 0
    res.veryHard += Number(r.questions.veryHard) || 0
  })
  return res
})

// Tổng cộng số câu hỏi toàn bài
const grandTotal = computed(() => {
  const t = totalsByLevel.value
  return t.easy + t.medium + t.hard + t.veryHard
})

const normalizedVariantCount = computed(() => {
  const n = Number(variantCount.value)
  return Number.isInteger(n) ? n : 0
})

const adjustVariantCount = (delta: number) => {
  const current = Number.isInteger(Number(variantCount.value)) ? Number(variantCount.value) : 1
  const next = Math.max(1, Math.min(MAX_VARIANT_COUNT, current + delta))
  variantCount.value = next
}

const binomialCapped = (n: number, k: number, cap = 1_000_000) => {
  if (k < 0 || k > n) return 0
  if (k === 0 || k === n) return 1
  const r = Math.min(k, n - k)
  let res = 1
  for (let i = 1; i <= r; i++) {
    res = Math.floor((res * (n - r + i)) / i)
    if (res >= cap) return cap
  }
  return res
}

const factorialCapped = (n: number, cap = 1_000_000) => {
  if (n <= 1) return 1
  let res = 1
  for (let i = 2; i <= n; i++) {
    res *= i
    if (res >= cap) return cap
  }
  return res
}

const variantCapacity = computed(() => {
  let maxDistinctSets = 1
  let maxDisjointVariants = Infinity
  let hasSlot = false
  for (const row of matrixRows.value) {
    const pairs: [number, number][] = [
      [row.bank.easy, Number(row.questions.easy) || 0],
      [row.bank.medium, Number(row.questions.medium) || 0],
      [row.bank.hard, Number(row.questions.hard) || 0],
      [row.bank.veryHard, Number(row.questions.veryHard) || 0],
    ]
    for (const [pool, req] of pairs) {
      if (req <= 0) continue
      hasSlot = true
      if (pool < req) {
        return {
          maxDistinctSets: 0,
          maxDistinctOrders: 0,
          maxDisjointVariants: 0,
          maxShuffleOnlyVariants: 0,
        }
      }
      maxDistinctSets = Math.min(1_000_000, maxDistinctSets * binomialCapped(pool, req))
      maxDisjointVariants = Math.min(maxDisjointVariants, Math.floor(pool / req))
    }
  }
  if (!hasSlot || grandTotal.value <= 0) {
    return {
      maxDistinctSets: 0,
      maxDistinctOrders: 0,
      maxDisjointVariants: 0,
      maxShuffleOnlyVariants: 0,
    }
  }
  const maxShuffleOnlyVariants = factorialCapped(grandTotal.value)
  const maxDistinctOrders = Math.min(1_000_000, maxDistinctSets * maxShuffleOnlyVariants)
  return {
    maxDistinctSets,
    maxDistinctOrders,
    maxDisjointVariants: Number.isFinite(maxDisjointVariants) ? maxDisjointVariants : 0,
    maxShuffleOnlyVariants,
  }
})

const variantHintState = computed(() => {
  const n = normalizedVariantCount.value
  if (n < 1 || n > MAX_VARIANT_COUNT) {
    return {
      tone: 'error' as const,
      title: `Số mã đề phải là số nguyên từ 1 đến ${MAX_VARIANT_COUNT}.`,
      detail: '',
    }
  }
  if (n === 1) {
    return {
      tone: 'neutral' as const,
      title: 'Chế độ 1 đề chung duy nhất:',
      detail: 'Tất cả học sinh trong ca thi sẽ làm chung 1 đề được bốc ngẫu nhiên từ ma trận.',
    }
  }
  if (grandTotal.value <= 0) {
    return {
      tone: 'info' as const,
      title: `Dự kiến tạo ${n} mã đề (Mã 101 – Mã ${100 + n}):`,
      detail: 'Mỗi học sinh vào thi sẽ tự động nhận 1 mã đề riêng không trùng nhau.',
    }
  }
  const { maxDistinctSets, maxDistinctOrders, maxDisjointVariants, maxShuffleOnlyVariants } =
    variantCapacity.value

  // Chế độ 3: Cùng bộ câu hỏi, chỉ đảo thứ tự
  if (variantMode.value === 'shuffle_only') {
    if (n > maxShuffleOnlyVariants) {
      return {
        tone: 'error' as const,
        title: `Với ${grandTotal.value} câu/đề, chỉ đảo được tối đa ${maxShuffleOnlyVariants} thứ tự khác nhau.`,
        detail: 'Hãy chọn thêm số câu hỏi mỗi đề hoặc giảm số mã đề.',
      }
    }
    return {
      tone: 'success' as const,
      title: `Tạo ${n} mã đề chuẩn THPT (Mã 101 – Mã ${100 + n}):`,
      detail: `Cả lớp làm chung 1 bộ ${grandTotal.value} câu hỏi (công bằng tuyệt đối về độ khó), mỗi mã có thứ tự câu khác nhau hoàn toàn.`,
    }
  }

  // Chế độ 2: Giới hạn tỷ lệ trùng tối đa (%)
  if (variantMode.value === 'max_overlap') {
    const pct = Number(maxOverlapPercent.value)
    const maxShared = Math.floor((pct / 100) * grandTotal.value)
    if (pct === 0 || maxShared === 0) {
      if (n > maxDisjointVariants) {
        return {
          tone: 'error' as const,
          title: `Để không trùng câu hỏi nào (0%), kho hiện tại chỉ tạo được tối đa ${maxDisjointVariants} mã đề.`,
          detail: 'Hãy nới tỷ lệ trùng lên 30%–50%, chuyển sang "Tối ưu tự động", hoặc bổ sung câu hỏi vào ngân hàng.',
        }
      }
      return {
        tone: 'success' as const,
        title: `Tạo ${n} mã đề tách biệt hoàn toàn 0% trùng câu (Mã 101 – Mã ${100 + n}):`,
        detail: `Mỗi mã đề sử dụng ${grandTotal.value} câu hỏi hoàn toàn riêng biệt (kho đáp ứng tối đa ${maxDisjointVariants} mã 0% trùng).`,
      }
    }
    return {
      tone: 'info' as const,
      title: `Giới hạn tối đa ${pct}% trùng lặp (≤ ${maxShared}/${grandTotal.value} câu trùng giữa 2 mã bất kỳ):`,
      detail: `Hệ thống sẽ kiểm tra từng cặp mã đề từ Mã 101 – Mã ${100 + n}. Nếu kho không đủ lớn cho ${n} mã ở mức ≤ ${pct}%, hãy tăng mức % hoặc dùng "Tối ưu tự động".`,
    }
  }

  // Chế độ 1: Tối ưu tự động
  if (n > maxDistinctOrders) {
    return {
      tone: 'error' as const,
      title: `Ngân hàng hiện tại chỉ tạo được tối đa ${maxDistinctOrders} mã đề không trùng hoàn toàn.`,
      detail: 'Hãy bổ sung thêm câu hỏi vào ngân hàng hoặc giảm số mã đề.',
    }
  }
  if (n <= maxDistinctSets) {
    return {
      tone: 'success' as const,
      title: `Tạo ${n} mã đề riêng biệt (Mã 101 – Mã ${100 + n}):`,
      detail: `Tự động phân bổ đều câu hỏi trong kho để độ trùng thấp nhất; khi thi ${n} học sinh sẽ nhận ${n} mã đề riêng.`,
    }
  }
  return {
    tone: 'warning' as const,
    title: `Tạo ${n} mã đề không trùng hoàn toàn (Mã 101 – Mã ${100 + n}):`,
    detail: `Kho hiện có tối đa ${maxDistinctSets} bộ câu hỏi khác nhau; các mã đề còn lại sẽ khác nhau về thứ tự câu hỏi.`,
  }
})

const variantHintToneClass = computed(() => {
  switch (variantHintState.value.tone) {
    case 'success':
      return 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
    case 'warning':
      return 'bg-amber-50/80 border-amber-200 text-amber-800'
    case 'error':
      return 'bg-red-50/80 border-red-200 text-red-700'
    case 'info':
      return 'bg-blue-50/70 border-blue-200 text-blue-800'
    default:
      return 'bg-slate-50 border-slate-200 text-slate-600'
  }
})

const variantHintIcon = computed(() => {
  switch (variantHintState.value.tone) {
    case 'success':
      return 'check-circle'
    case 'warning':
    case 'error':
      return 'alert'
    default:
      return 'info-circle'
  }
})

const variantHintTitle = computed(() => variantHintState.value.title)
const variantHintDetail = computed(() => variantHintState.value.detail)

interface PreviewQuestion {
  type: string
  chapter: string
  level: string
  content: string
}

// Danh sách câu hỏi mẫu mô phỏng cho Preview modal
const previewSampleQuestions = computed<PreviewQuestion[]>(() => {
  const list: PreviewQuestion[] = []
  matrixRows.value.forEach((r) => {
    const q = r.questions
    const easyCount = Number(q.easy) || 0
    for (let i = 0; i < easyCount; i++) {
      list.push({
        type: 'Trắc nghiệm',
        chapter: r.name,
        level: 'Nhận biết',
        content: `Trong ${r.name}, khái niệm cơ bản nào sau đây được sử dụng để khởi tạo và định nghĩa cấu trúc dữ liệu?`,
      })
    }

    const medCount = Number(q.medium) || 0
    for (let i = 0; i < medCount; i++) {
      list.push({
        type: 'Trắc nghiệm',
        chapter: r.name,
        level: 'Thông hiểu',
        content: `Hãy phân tích đoạn mã nguồn sau trong ${r.name} và cho biết kết quả xuất ra màn hình là gì?`,
      })
    }

    const hardCount = Number(q.hard) || 0
    for (let i = 0; i < hardCount; i++) {
      list.push({
        type: 'Trắc nghiệm',
        chapter: r.name,
        level: 'Vận dụng',
        content: `Áp dụng kiến thức ${r.name} để tối ưu hóa thời gian thực thi của thuật toán xử lý luồng dữ liệu.`,
      })
    }

    const veryHardCount = Number(q.veryHard) || 0
    for (let i = 0; i < veryHardCount; i++) {
      list.push({
        type: 'Trắc nghiệm',
        chapter: r.name,
        level: 'Vận dụng cao',
        content: `Giải quyết bài toán tối ưu hóa nâng cao và thiết kế kiến trúc chương trình áp dụng ${r.name}.`,
      })
    }
  })
  return list
})

const submitExamFromBank = async (isPublic: boolean) => {
  if (!nameExam.value.trim()) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập tên đề thi!')
    return
  }
  if (!selectedSubjectKey.value) {
    showToast('warning', 'Thiếu môn học', 'Vui lòng chọn môn học!')
    return
  }
  if (!duration.value || Number(duration.value) <= 0) {
    showToast('warning', 'Thời gian không hợp lệ', 'Vui lòng nhập thời gian làm bài lớn hơn 0 phút!')
    return
  }
  if (matrixRows.value.length === 0) {
    showToast('warning', 'Chưa chọn nội dung', 'Vui lòng thêm ít nhất 1 chương vào ma trận đề thi!')
    return
  }
  if (grandTotal.value <= 0) {
    showToast('warning', 'Chưa nhập số câu', 'Vui lòng nhập số câu hỏi cho ít nhất một chương!')
    return
  }
  const parsedVariantCount = Number(variantCount.value)
  if (
    !Number.isInteger(parsedVariantCount) ||
    parsedVariantCount < 1 ||
    parsedVariantCount > MAX_VARIANT_COUNT
  ) {
    showToast(
      'warning',
      'Số mã đề không hợp lệ',
      `Vui lòng nhập số mã đề là số nguyên từ 1 đến ${MAX_VARIANT_COUNT}!`,
    )
    return
  }
  if (parsedVariantCount > 1) {
    if (
      variantMode.value === 'shuffle_only' &&
      parsedVariantCount > variantCapacity.value.maxShuffleOnlyVariants
    ) {
      showToast(
        'warning',
        'Vượt giới hạn đảo thứ tự',
        `Với ${grandTotal.value} câu/đề chỉ đảo được tối đa ${variantCapacity.value.maxShuffleOnlyVariants} mã đề khác thứ tự!`,
      )
      return
    }
    if (
      variantMode.value === 'max_overlap' &&
      Math.floor((Number(maxOverlapPercent.value) / 100) * grandTotal.value) === 0 &&
      parsedVariantCount > variantCapacity.value.maxDisjointVariants
    ) {
      showToast(
        'warning',
        'Không đủ câu cho 0% trùng lặp',
        `Để không trùng câu nào (0%), ngân hàng hiện chỉ tạo được tối đa ${variantCapacity.value.maxDisjointVariants} mã đề!`,
      )
      return
    }
    if (
      variantMode.value === 'auto' &&
      parsedVariantCount > variantCapacity.value.maxDistinctOrders
    ) {
      showToast(
        'warning',
        'Không đủ câu hỏi tạo mã đề',
        `Ngân hàng hiện tại chỉ tạo được tối đa ${variantCapacity.value.maxDistinctOrders} mã đề không trùng hoàn toàn!`,
      )
      return
    }
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    const created = await createExamFromBankApi({
      name: nameExam.value.trim(),
      subjectId: Number(selectedSubjectKey.value),
      duration: Number(duration.value),
      totalScore: Number(totalScore.value) || 10,
      variantCount: parsedVariantCount,
      variantMode: parsedVariantCount > 1 ? variantMode.value : 'auto',
      maxOverlapPercent:
        parsedVariantCount > 1 && variantMode.value === 'max_overlap'
          ? Number(maxOverlapPercent.value)
          : undefined,
      isPublic,
      matrix: matrixRows.value.map((r) => ({
        chapterId: r.chapterId,
        chapterName: r.name,
        easy: Number(r.questions.easy) || 0,
        medium: Number(r.questions.medium) || 0,
        hard: Number(r.questions.hard) || 0,
        veryHard: Number(r.questions.veryHard) || 0,
      })),
    })

    isOpenPreview.value = false
    const createdVariantCount = Number(created?.variantCount || parsedVariantCount)
    const overlapSuffix =
      createdVariantCount > 1 && created?.overlapStats
        ? ` • Trùng TB: ${created.overlapStats.avgOverlapPercent}%`
        : ''
    const variantDesc =
      createdVariantCount > 1
        ? ` gồm ${createdVariantCount} mã đề (${grandTotal.value} câu/mã${overlapSuffix})`
        : ` gồm ${grandTotal.value} câu hỏi`
    showToast(
      'success',
      'Thành công',
      isPublic
        ? `Đã tạo đề thi '${nameExam.value}'${variantDesc} từ ngân hàng!`
        : `Đã lưu bản nháp đề thi '${nameExam.value}'${variantDesc}!`,
    )
    setTimeout(() => {
      if (created?.id) {
        router.push(`/teacher/exam-manage/${created.id}`)
      } else {
        router.push('/teacher/exam-manage')
      }
    }, 900)
  } catch (error: any) {
    showToast('warning', 'Tạo đề thất bại', error.message || 'Không thể tạo đề thi từ ngân hàng')
  } finally {
    isSubmitting.value = false
  }
}

// Lưu nháp
const handleSaveDraft = () => submitExamFromBank(false)

// Tạo đề thi
const handleCreateExam = () => submitExamFromBank(true)

const showToast = (type: 'warning' | 'success', title: string, message: string) => {
  toastType.value = type
  toastTitle.value = title
  toastMessage.value = message
  isOpenToast.value = true
}
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 5px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #cbd5e1;
  border-radius: 9999px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: #94a3b8;
}
</style>
