<template>
  <div class="w-full h-full pb-8 sm:pb-10 relative">
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Lớp phủ nền đen mờ khi nhấn giữ trên mobile -->
    <div
      v-if="activeSessionId !== null"
      @click="activeSessionId = null"
      class="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 transition-opacity duration-200"
    ></div>

    <div class="w-full flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div class="flex flex-col gap-1">
        <span class="text-2xl sm:text-3xl font-semibold text-primary-bg">Danh sách ca thi</span>
        <span class="text-sm text-gray-500"
          >Tổng số ca thi:
          <span class="font-semibold text-black/80">{{ filteredSessions.length }}</span></span
        >
      </div>
      <Button class="w-full sm:w-auto" icon="plus" @click="openCreateModal">Tạo ca thi mới</Button>
    </div>
    <div class="mt-4 w-full flex items-center justify-between gap-1.5 sm:gap-4">
      <!-- Tìm kiếm -->
      <Search v-model="searchQuery" class="flex-1 min-w-0 sm:min-w-[180px]" placeholder="Tìm kiếm ca thi" />

      <!-- Lọc theo trạng thái -->
      <DropdownFilter
        class="w-[110px] sm:w-[25%] lg:w-[22%] shrink-0"
        icon="hourglass"
        v-model="selectedStatus"
        :list="listStatus"
      />

      <!-- Lọc theo các thuộc tính khác -->
      <DropdownFilter
        class="w-[110px] sm:w-[25%] lg:w-[22%] shrink-0"
        icon="slider"
        v-model="selectedSort"
        :list="listSort"
      />
      <Button
        variant="secondary"
        custom-class="w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center"
        @click="resetFilters"
        title="Tải lại"
      >
        <Icon name="reload" size="20"></Icon>
      </Button>
    </div>
    <!--Danh sách ca thi-->
    <div class="mt-6 sm:mt-8 md:mt-10 pb-6 flex flex-col lg:flex-row gap-6">
      <div class="flex flex-col gap-3 sm:gap-4 flex-1">
        <!-- Gợi ý thao tác trên mobile -->
        <div
          class="md:hidden flex items-center gap-2 text-xs text-blue-700 bg-blue-50/90 px-3.5 py-2.5 rounded-xl border border-blue-200"
        >
          <Icon name="info-circle" size="16" class="shrink-0 text-blue-500"></Icon>
          <span>Nhấn giữ ca thi để mở menu thao tác (Mã QR, sửa, xóa)</span>
        </div>

        <!-- Header -->
        <div
          class="grid grid-cols-[1.5fr_2fr_auto] md:grid-cols-[2fr_4fr_2fr_1.5fr] gap-3 sm:gap-4 px-4 sm:px-6 text-[11px] uppercase text-gray-500 font-bold tracking-wider"
        >
          <div>Tên ca thi</div>
          <div>Lớp học</div>
          <div class="text-right md:text-left">Trạng thái</div>
          <div class="text-center hidden md:block">Thao tác</div>
        </div>

        <!-- Rows -->
        <div v-if="isLoading" class="bg-white rounded-2xl p-10 text-center text-sm text-gray-400 shadow">
          Đang tải danh sách ca thi...
        </div>
        <div
          v-else-if="filteredSessions.length === 0"
          class="bg-white rounded-2xl p-10 text-center text-sm text-gray-400 shadow"
        >
          {{ listSession.length === 0 ? 'Chưa có ca thi nào. Hãy tạo ca thi đầu tiên!' : 'Không tìm thấy ca thi phù hợp.' }}
        </div>
        <div v-else class="flex flex-col gap-3 sm:gap-4">
          <div
            v-for="item in filteredSessions"
            :key="item.id"
            @click="handleRowClick(item)"
            @touchstart="handleTouchStart(item, $event)"
            @touchmove="handleTouchMove($event)"
            @touchend="handleTouchEnd"
            @contextmenu.prevent="handleContextMenu(item, $event)"
            :class="[
              activeSessionId === item.id
                ? 'z-50 relative ring-2 ring-primary/80 shadow-2xl scale-[1.01] bg-white'
                : 'z-0 bg-white shadow hover:shadow-md hover:-translate-y-0.5',
            ]"
            class="relative grid grid-cols-[1.5fr_2fr_auto] md:grid-cols-[2fr_4fr_2fr_1.5fr] gap-3 sm:gap-4 items-center px-4 py-4 sm:px-6 sm:py-6 md:px-7 md:py-8 rounded-2xl transition-all duration-200 cursor-pointer select-none"
          >
            <!-- Tên ca thi -->
            <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                class="text-blue-500 shrink-0 bg-blue-50 w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-lg"
              >
                <Icon name="calendar-alt"></Icon>
              </div>
              <span class="text-black/80 text-sm sm:text-[15px] font-bold truncate">{{
                item.nameSession
              }}</span>
            </div>

            <!-- Lớp học -->
            <div class="min-w-0">
              <span class="text-black/70 text-xs sm:text-[14px] font-semibold truncate block">{{
                item.nameClass
              }}</span>
            </div>

            <!-- Trạng thái -->
            <div class="text-right md:text-left shrink-0">
              <span
                class="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap inline-block"
                :class="{
                  'bg-green-100 text-green-700': item.status === 'Đang diễn ra',
                  'bg-yellow-100 text-yellow-600': item.status === 'Sắp diễn ra',
                  'bg-gray-100 text-gray-500': item.status === 'Đã kết thúc',
                }"
                >{{ item.status }}</span
              >
            </div>

            <!-- Hành động trên Desktop -->
            <div class="hidden md:flex justify-center items-center gap-1.5">
              <button
                type="button"
                @click.stop="openQrDrawer(item)"
                class="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                title="Mã QR"
              >
                <Icon name="qr-scan" size="20"></Icon>
              </button>
              <button
                type="button"
                @click.stop="openAnswerVisibilityModal(item)"
                :class="
                  item.canViewAnswersNow
                    ? 'text-emerald-600 hover:bg-emerald-50 cursor-pointer'
                    : item.answerViewMode === 'after_session_end'
                      ? 'text-amber-600 hover:bg-amber-50 cursor-pointer'
                      : 'text-gray-500 hover:text-primary hover:bg-blue-50 cursor-pointer'
                "
                class="p-1.5 rounded-lg transition-colors"
                :title="`Cài đặt hiển thị đáp án (${item.answerViewModeLabel || (item.showAnswers ? 'Hiển thị' : 'Ẩn đáp án')})`"
              >
                <Icon :name="item.canViewAnswersNow ? 'eye' : 'eye-slash'" size="20"></Icon>
              </button>
              <button
                type="button"
                @click.stop="handleActionEdit(item)"
                :class="
                  canEditSession(item)
                    ? 'text-gray-500 hover:text-yellow-600 hover:bg-yellow-50 cursor-pointer'
                    : 'text-gray-300 cursor-not-allowed'
                "
                class="p-1.5 rounded-lg transition-colors"
                :title="getEditDisabledReason(item) || 'Chỉnh sửa'"
              >
                <Icon name="edit" size="20"></Icon>
              </button>
              <button
                type="button"
                @click.stop="handleDeleteSession(item.id)"
                :class="
                  canDeleteSession(item)
                    ? 'text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer'
                    : 'text-gray-300 cursor-not-allowed'
                "
                class="p-1.5 rounded-lg transition-colors"
                :title="getDeleteDisabledReason(item) || 'Xóa'"
              >
                <Icon name="trash" size="20"></Icon>
              </button>
            </div>

            <!-- Ô Dropdown ở phía dưới bên phải cách ô div 5px trên Mobile -->
            <div
              v-if="activeSessionId === item.id"
              class="absolute right-0 sm:right-2 top-[calc(100%+5px)] z-50 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden md:hidden animate-in fade-in zoom-in-95 duration-150"
              :class="activeModalType === 'qr' ? 'w-[290px] xs:w-[320px] p-4' : 'w-44 py-1.5'"
              @click.stop
            >
              <!-- Chế độ 1: Menu các action -->
              <div v-if="activeModalType === 'menu'" class="flex flex-col">
                <button
                  type="button"
                  @click.stop="openMobileQr(item)"
                  class="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                >
                  <Icon name="qr-scan" size="18" class="text-blue-500 shrink-0"></Icon>
                  <span class="font-medium">Mã QR</span>
                </button>
                <button
                  type="button"
                  @click.stop="openAnswerVisibilityModal(item)"
                  class="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
                >
                  <Icon
                    :name="item.canViewAnswersNow ? 'eye' : 'eye-slash'"
                    size="18"
                    :class="item.canViewAnswersNow ? 'text-emerald-600' : 'text-gray-500'"
                    class="shrink-0"
                  ></Icon>
                  <span class="font-medium">Hiển thị đáp án</span>
                </button>
                <button
                  type="button"
                  @click.stop="handleActionEdit(item)"
                  :class="
                    canEditSession(item)
                      ? 'text-gray-700 hover:bg-yellow-50 hover:text-yellow-700 cursor-pointer'
                      : 'text-gray-400 opacity-60 cursor-not-allowed'
                  "
                  class="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm transition-colors"
                >
                  <Icon
                    name="edit"
                    size="18"
                    :class="canEditSession(item) ? 'text-yellow-500' : 'text-gray-400'"
                    class="shrink-0"
                  ></Icon>
                  <span class="font-medium">Chỉnh sửa</span>
                </button>
                <div class="border-t border-gray-100 my-1"></div>
                <button
                  type="button"
                  @click.stop="handleActionDelete(item)"
                  :class="
                    canDeleteSession(item)
                      ? 'text-red-600 hover:bg-red-50 cursor-pointer'
                      : 'text-gray-400 opacity-60 cursor-not-allowed'
                  "
                  class="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm transition-colors"
                >
                  <Icon
                    name="trash"
                    size="18"
                    :class="canDeleteSession(item) ? 'text-red-500' : 'text-gray-400'"
                    class="shrink-0"
                  ></Icon>
                  <span class="font-medium">Xóa ca thi</span>
                </button>
              </div>

              <!-- Chế độ 2: Dropdown hiển thị Mã QR ca thi trên mobile -->
              <div v-else-if="activeModalType === 'qr'" class="flex flex-col gap-3">
                <!-- Header -->
                <div class="flex items-center justify-between pb-2 border-b border-gray-100">
                  <div class="flex items-center gap-2 text-primary font-bold text-sm truncate">
                    <Icon name="qr-scan" size="18" class="shrink-0"></Icon>
                    <span class="truncate">Mã QR: {{ item.nameSession }}</span>
                  </div>
                  <button
                    type="button"
                    @click.stop="activeSessionId = null"
                    class="text-gray-400 hover:text-gray-700 p-1 -mr-1 rounded-full cursor-pointer"
                  >
                    <Icon name="x" size="16"></Icon>
                  </button>
                </div>

                <!-- Khung QR code -->
                <div
                  class="mobile-qr-box p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col items-center justify-center"
                >
                  <QRCodeVue3 :value="linkQR" :size="140" level="H" />
                  <span class="text-[11px] text-gray-500 mt-1.5 font-medium"
                    >Quét để vào phòng thi</span
                  >
                </div>

                <!-- Nút tải ảnh mã QR trên Mobile -->
                <button
                  type="button"
                  @click.stop="downloadQr(item)"
                  class="w-full py-2 px-3 text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 active:scale-98 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-primary/20 shadow-xs"
                >
                  <Icon name="download" size="16"></Icon>
                  <span>Tải ảnh mã QR</span>
                </button>

                <!-- Link ca thi & nút copy -->
                <div class="flex flex-col gap-1">
                  <div class="text-[11px] font-semibold text-gray-600">Link tham gia:</div>
                  <div class="flex gap-1.5 items-center">
                    <input
                      type="text"
                      readonly
                      :value="linkQR"
                      class="p-2 text-xs border border-gray-300 rounded-lg flex-1 min-w-0 bg-gray-50 text-gray-700 outline-none select-all"
                    />
                    <button
                      type="button"
                      @click.stop="copyLink"
                      :class="copied ? 'bg-green-600' : 'bg-primary'"
                      class="px-2.5 py-2 text-xs font-semibold text-white rounded-lg hover:brightness-110 active:scale-95 transition-all shrink-0 flex items-center justify-center cursor-pointer"
                      :title="copied ? 'Đã sao chép' : 'Sao chép link'"
                    >
                      <Icon :name="copied ? 'check' : 'copy'" size="16"></Icon>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <!-- QR code and Link session trên Desktop -->

      <div
        v-show="isOpenDrawerQr === true"
        class="hidden lg:block p-5 sm:p-6 border border-primary/40 h-fit rounded-2xl bg-blue-50 w-96 shrink-0 shadow-md"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-primary">
            <Icon name="share" size="24"></Icon>
            <span class="font-bold text-xl">Chia sẻ ca thi</span>
          </div>
          <Icon
            @click="isOpenDrawerQr = false"
            name="x"
            class="text-gray-500 hover:text-gray-900 transition-all duration-200 cursor-pointer"
          ></Icon>
        </div>
        <!-- Tạo link ca thi -->
        <div class="flex-1 p-3 rounded-lg bg-white text-black/80 mt-4">
          <div class="text-sm font-normal">Link thi:</div>
          <div class="w-full flex gap-2 items-center mt-2">
            <input
              type="text"
              readonly
              :value="linkQR"
              class="p-2 text-xs sm:text-sm border-2 border-primary/80 rounded-xl flex-1 min-w-0 bg-gray-50 outline-none select-all"
            />
            <Button
              :icon="copied ? 'check' : 'copy'"
              customClass="shrink-0 whitespace-nowrap"
              :class="copied ? '!bg-green-600 !text-white' : ''"
              @click="copyLink"
            >
              {{ copied ? 'Đã sao chép' : 'Copy link' }}
            </Button>
          </div>
        </div>
        <!--QR ca thi-->
        <div
          class="desktop-qr-box flex-1 p-3 rounded-lg bg-white text-black/80 mt-4 border-2 border-blue-300"
        >
          <div class="text-base font-normal text-center">Mã QR ca thi:</div>
          <div class="w-full flex flex-col gap-3 items-center mt-2">
            <QRCodeVue3 :value="linkQR" :size="200" level="H" />
            <Button icon="download" @click="downloadDesktopQr">Tải mã QR</Button>
          </div>
        </div>
        <div class="p-3 rounded-lg bg-orange-50 border border-orange-300 text-amber-800 mt-4">
          <div class="text-sm font-semibold">Lưu ý cho học sinh:</div>
          <div class="text-sm font-normal">• Truy cập link hoặc quét mã QR để vào phòng thi</div>
          <div class="text-sm font-normal">• Nhập mật khẩu giáo viên cung cấp</div>
          <div class="text-sm font-normal">• Làm bài trong khung thời gian quy định</div>
        </div>
      </div>

      <!-- Detail exam session-->
      <!-- <div
        v-show="isOpenDrawerDetail === true"
        class="flex-1 p-6 border border-primary/40 rounded-lg bg-blue-50"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-primary">
            <Icon name="calendar-alt" size="24"></Icon>
            <span class="font-bold text-xl">Thông tin ca thi</span>
          </div>
          <Icon
            @click="isOpenDrawerDetail = false"
            name="x"
            class="text-gray-500 hover:text-gray-900 transition-all duration-200 cursor-pointer"
          ></Icon>
        </div>
        <div class="mt-4 h-fit">
          <div class="flex flex-col gap-4">
            <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
              <div class="text-sm font-normal">Tên ca thi:</div>
              <div class="text-base font-semibold">Test 01</div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Môn thi:</div>
                <div class="text-[15px] font-medium">Lập trình Web nâng cao</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Đề thi:</div>
                <div class="text-[15px] font-medium">Đề thi 01</div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-4">
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Mật khẩu:</div>
                <div class="text-[15px] font-medium">123456</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Thời gian làm bài:</div>
                <div class="text-[15px] font-medium">60 phút</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Số câu hỏi:</div>
                <div class="text-[15px] font-medium">40</div>
              </div>
            </div>
            <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
              <div class="text-sm font-normal">Lớp học:</div>
              <div class="text-[15px] font-medium">D18CNPM1</div>
            </div>
            <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
              <div class="text-sm font-normal">Ngày thi:</div>
              <div class="text-[15px] font-medium">20/10/2023</div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Giờ bắt đầu:</div>
                <div class="text-[15px] font-medium">08:00</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Giờ kết thúc:</div>
                <div class="text-[15px] font-medium">123456</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Giờ bắt đầu:</div>
                <div class="text-[15px] font-medium">08:00</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Giờ kết thúc:</div>
                <div class="text-[15px] font-medium">123456</div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Xem lời giải và đáp án:</div>
                <div class="text-[15px] font-medium">Hiển thị</div>
              </div>
              <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
                <div class="text-sm font-normal">Đảo câu hỏi và đáp án:</div>
                <div class="text-[15px] font-medium">Có</div>
              </div>
            </div>
            <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
              <div class="text-sm font-normal">Ghi chú:</div>
              <div class="text-[15px] font-medium">...</div>
            </div>
            <div class="flex-1 p-3 rounded-lg bg-white text-black/80">
              <div class="text-sm font-normal">Trạng thái:</div>
              <div class="text-[15px] font-medium">Sắp diễn ra</div>
            </div>
          </div>
        </div>
      </div> -->
    </div>
    <Popup
      v-model="isOpen"
      :title="editingSessionId ? 'Chỉnh sửa ca thi' : 'Tạo ca thi mới'"
      width="800px"
      icon="calendar-alt"
      :btnAcceptText="isSubmitting ? 'Đang lưu...' : editingSessionId ? 'Lưu thay đổi' : 'Tạo ca thi'"
      @accept="handleSaveSession"
    >
      <template #custom-body>
        <div class="w-full max-h-[72vh] sm:max-h-[calc(100vh-250px)] overflow-y-auto custom-scrollbar px-4 py-5 sm:px-6 sm:py-7">
          <!--Thông tin cơ bản-->
          <div class="flex items-center gap-2 text-secondary">
            <Icon name="info-circle-fill" size="18"></Icon>
            <span class="uppercase text-xs sm:text-sm font-bold tracking-wide">Thông tin cơ bản</span>
          </div>
          <div class="mt-3">
            <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
              >Tên ca thi <span class="text-red-600">*</span></span
            >
            <Input v-model="nameSession" variant="required" class="rounded-lg" placeholder="Ví dụ: Kiểm tra cuối kỳ" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mt-3">
            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5">Môn thi</span>
              <DropdownFilter v-model="selectedSubject" :list="listSubject" />
            </div>
            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5">Đề thi <span class="text-red-600">*</span></span>
              <DropdownFilter
                v-model="selectedExam"
                :list="listExam"
                placeholder="Chọn đề thi từ thư viện"
              />
            </div>
            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5">Lớp thi <span class="text-red-600">*</span></span>
              <DropdownFilter
                v-model="selectedClassIds"
                :list="listClass"
                multiple
                placeholder="Chọn lớp học"
                menu-class="!min-w-[220px]"
              />
            </div>
          </div>
          <div class="flex items-center gap-2 text-secondary mt-6 sm:mt-8">
            <Icon name="alarm-fill" size="18"></Icon>
            <span class="uppercase text-xs sm:text-sm font-bold tracking-wide">Thời gian</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-3">
            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5">Giờ bắt đầu <span class="text-red-600">*</span></span>
              <DatePicker v-model="startTime" placeholder="dd/mm/yyyy HH:mm" />
            </div>
            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5">Giờ kết thúc <span class="text-red-600">*</span></span>
              <DatePicker v-model="endTime" placeholder="dd/mm/yyyy HH:mm" />
            </div>
          </div>
          <div class="flex items-center gap-2 text-secondary mt-6 sm:mt-8">
            <Icon name="lock-fill" size="18"></Icon>
            <span class="uppercase text-xs sm:text-sm font-bold tracking-wide">Bảo mật và hiển thị</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 mt-3">
            <div class="flex flex-col gap-3.5">
              <div>
                <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
                  >Mật khẩu ca thi (tùy chọn)</span
                >
                <Input v-model="sessionPassword" placeholder="Nhập mã bảo mật" />
              </div>

              <div>
                <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
                  >Chế độ hiển thị đáp án</span
                >
                <DropdownFilter
                  v-model="answerViewMode"
                  :list="listAnswerViewModes"
                  :icon="answerViewMode === 'never' ? 'eye-slash' : 'eye'"
                />
                <p class="mt-1.5 text-[11px] leading-relaxed text-gray-500">
                  <template v-if="answerViewMode === 'after_session_end'">
                    Ẩn đáp án trong lúc lớp đang thi để chống lộ đề, tự động mở đồng loạt sau khi kết thúc giờ thi.
                  </template>
                  <template v-else-if="answerViewMode === 'after_submit'">
                    Học sinh xem được đáp án đúng ngay sau khi bấm nộp bài (phù hợp bài ôn luyện).
                  </template>
                  <template v-else>
                    Ẩn đáp án sau khi thi. Bạn vẫn có thể chủ động mở công bố đáp án lại bất cứ lúc nào sau khi kết thúc ca thi.
                  </template>
                </p>
              </div>
            </div>

            <div>
              <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
                >Cấu hình ca thi</span
              >
              <div
                class="mt-1 flex flex-col gap-2.5 bg-primary/5 p-3.5 sm:px-4 sm:py-3 rounded-2xl border border-gray-200"
              >
                <Checkbox v-model="isShuffled">Đảo câu hỏi và đáp án</Checkbox>
                <Checkbox v-model="allowRetake">Cho phép thi lại</Checkbox>

                <!-- Tùy chọn số lần làm bài tối đa khi bật Cho phép thi lại -->
                <div
                  v-if="allowRetake"
                  class="ml-1 pl-3 border-l-2 border-primary/30 flex flex-col gap-2 py-1"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-gray-700">Số lần làm tối đa:</span>
                    <div
                      class="inline-flex items-center rounded-xl border border-gray-300 bg-white overflow-hidden"
                      :class="isUnlimitedAttempts ? 'opacity-50 pointer-events-none' : ''"
                    >
                      <button
                        type="button"
                        class="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-100 font-bold cursor-pointer disabled:opacity-40"
                        :disabled="maxAttempts <= 2"
                        @click="adjustMaxAttempts(-1)"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="2"
                        max="20"
                        :value="maxAttempts"
                        @wheel.prevent
                        @input="handleMaxAttemptsInput"
                        @blur="normalizeMaxAttempts"
                        class="w-12 h-8 text-center text-sm font-bold text-gray-800 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        class="w-8 h-8 flex items-center justify-center text-gray-600 hover:bg-gray-100 font-bold cursor-pointer disabled:opacity-40"
                        :disabled="maxAttempts >= 20"
                        @click="adjustMaxAttempts(1)"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <Checkbox v-model="isUnlimitedAttempts">
                    <span class="text-xs">Không giới hạn số lần làm (ôn luyện)</span>
                  </Checkbox>
                  <p class="text-[11px] text-gray-500 leading-snug">
                    <template v-if="selectedExamVariantCount > 1">
                      Đề đang chọn có <strong>{{ selectedExamVariantCount }} mã đề</strong> — học sinh thi lại sẽ ưu tiên nhận mã đề khác lượt trước.
                    </template>
                    <template v-else>
                      {{ isUnlimitedAttempts ? 'Học sinh có thể làm lại nhiều lần trong khung giờ mở ca.' : `Mỗi học sinh được làm tối đa ${maxAttempts} lượt (2–20 lượt).` }}
                    </template>
                  </p>
                </div>

                <Checkbox v-if="editingSessionId === null" v-model="sendEmailNotification">
                  Gửi Email thông báo ca thi cho học sinh
                </Checkbox>
              </div>
            </div>
          </div>
          <div class="flex flex-col mt-5 sm:mt-6">
            <span class="text-xs sm:text-[13px] font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
              >Ghi chú (tùy chọn)</span
            >
            <textarea
              v-model="note"
              class="mt-1 h-24 sm:h-26 outline-none p-3 text-xs sm:text-sm border border-gray-300 rounded-xl bg-primary/5 focus-within:border-blue-500 focus-within:shadow-[0_0_0_3px_rgba(59,130,246,0.1),0_0_20px_rgba(59,130,246,0.15)] focus-within:bg-white transition-all resize-none"
              placeholder="Ví dụ: Học sinh được phép sử dụng máy tính bỏ túi..."
            />
          </div>
        </div>
      </template>
    </Popup>

    <PopupConfirm
      v-model="isOpenPopupConfirm"
      variant="warning"
      :message="`Bạn có chắc chắn muốn xóa ca thi &quot;${deletingSessionName}&quot; không?`"
      title="Xóa ca thi"
      @confirm="confirmDeleteSession"
    ></PopupConfirm>

    <!-- Popup chỉnh sửa nhanh chế độ hiển thị đáp án (dùng được cho cả ca đang thi & đã kết thúc) -->
    <Popup
      v-model="isOpenAnswerVisibilityPopup"
      title="Cài đặt hiển thị đáp án"
      :desc="answerVisibilityTarget ? `Ca thi: ${answerVisibilityTarget.nameSession}` : ''"
      width="500px"
      icon="eye"
      :btnAcceptText="isSavingAnswerVisibility ? 'Đang lưu...' : 'Lưu cài đặt'"
      @accept="handleSaveAnswerVisibility"
    >
      <template #custom-body>
        <div class="p-5 sm:p-6 flex flex-col gap-3">
          <p class="text-xs sm:text-sm text-gray-600 leading-relaxed">
            Bạn có thể bật hoặc tắt quyền xem đáp án chi tiết cho học sinh bất cứ lúc nào — kể cả sau khi ca thi đã kết thúc — mà không làm thay đổi đề thi hay bảng điểm đã chấm.
          </p>

          <div class="flex flex-col gap-2.5 mt-1">
            <label
              v-for="opt in answerVisibilityCards"
              :key="opt.key"
              class="flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer"
              :class="
                editingAnswerViewMode === opt.key
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              "
            >
              <input
                type="radio"
                name="session-answer-visibility-mode"
                :value="opt.key"
                v-model="editingAnswerViewMode"
                class="mt-1 accent-primary cursor-pointer"
              />
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-gray-900">{{ opt.title }}</span>
                <span class="text-xs text-gray-500 leading-relaxed">{{ opt.desc }}</span>
              </div>
            </label>
          </div>
        </div>
      </template>
    </Popup>

    <!-- Popup chia sẻ Link & Mã QR ngay sau khi tạo ca thi thành công -->
    <Popup
      v-model="isOpenCreatedSharePopup"
      title="Tạo ca thi thành công!"
      :desc="createdSessionInfo ? `Ca thi: ${createdSessionInfo.nameSession}` : ''"
      width="500px"
      icon="check-circle"
      btnAcceptText="Hoàn tất"
      @accept="isOpenCreatedSharePopup = false"
    >
      <template #custom-body>
        <div class="p-5 sm:p-6 flex flex-col gap-4">
          <div
            v-if="createdSessionInfo?.notificationSummary && createdSessionInfo.notificationSummary.notifiedStudentCount > 0"
            class="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800"
          >
            <Icon name="bell" size="16" class="text-blue-600 shrink-0 mt-0.5" />
            <span>
              Đã gửi thông báo trong hệ thống tới
              <strong>{{ createdSessionInfo.notificationSummary.notifiedStudentCount }} học sinh</strong>
              <template v-if="createdSessionInfo.notificationSummary.emailScheduled">
                và đang tự động gửi <strong>Email thông báo</strong>.
              </template>
              <template v-else>.</template>
            </span>
          </div>

          <div
            v-if="createdSessionInfo?.password"
            class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-800"
          >
            <span class="font-medium">Mật khẩu vào phòng thi:</span>
            <span class="font-bold font-mono text-amber-900 select-all">{{ createdSessionInfo.password }}</span>
          </div>

          <!-- Link tham gia -->
          <div class="flex flex-col gap-1.5">
            <label class="text-xs font-semibold uppercase tracking-wider text-gray-600">
              Link gửi học sinh
            </label>
            <div class="w-full flex gap-2 items-center">
              <input
                type="text"
                readonly
                :value="linkQR"
                class="p-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl flex-1 min-w-0 bg-gray-50 text-gray-700 outline-none select-all"
              />
              <Button
                :icon="copied ? 'check' : 'copy'"
                customClass="shrink-0 whitespace-nowrap"
                :class="copied ? '!bg-green-600 !text-white' : ''"
                @click="copyLink"
              >
                {{ copied ? 'Đã sao chép' : 'Copy link' }}
              </Button>
            </div>
          </div>

          <!-- Mã QR -->
          <div
            class="created-qr-box p-4 rounded-2xl bg-blue-50/70 border border-blue-200 flex flex-col items-center gap-3"
          >
            <span class="text-sm font-semibold text-primary">Mã QR vào phòng thi</span>
            <div class="p-2.5 bg-white rounded-xl shadow-xs">
              <QRCodeVue3 :value="linkQR" :size="180" level="H" />
            </div>
            <Button variant="secondary" icon="download" @click="downloadCreatedQr">
              Tải ảnh mã QR
            </Button>
          </div>
        </div>
      </template>
    </Popup>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from '@/components/custom/Button.vue'
import Search from '@/components/custom/Search.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import Popup from '@/components/custom/Popup.vue'
import Input from '@/components/custom/Input.vue'
import DatePicker from '@/components/custom/DatePicker.vue'
import Checkbox from '@/components/custom/Checkbox.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import QRCodeVue3 from 'qrcode.vue'
import {
  createSessionApi,
  deleteSessionApi,
  getSessionFormOptionsApi,
  getSessionsApi,
  updateSessionAnswerVisibilityApi,
  updateSessionApi,
  type AnswerViewMode,
  type SessionFormOptionsDto,
  type SessionItemDto,
} from '@/api/session.api'

const router = useRouter()
const activeSessionId = ref<number | null>(null)
const activeModalType = ref<'menu' | 'qr'>('menu')
const copied = ref(false)
let longPressTimer: any = null
let isLongPress = false
let startX = 0
let startY = 0

const copyLink = () => {
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(linkQR.value)
  }
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

const downloadQr = (item?: any) => {
  const container = document.querySelector('.mobile-qr-box')
  const canvas = (
    container ? container.querySelector('canvas') : document.querySelector('canvas')
  ) as HTMLCanvasElement
  if (canvas) {
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = `ma-qr-${item?.nameSession || 'ca-thi'}.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
}

const downloadDesktopQr = () => {
  const container = document.querySelector('.desktop-qr-box')
  const canvas = (
    container ? container.querySelector('canvas') : document.querySelector('canvas')
  ) as HTMLCanvasElement
  if (canvas) {
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = `ma-qr-ca-thi.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
}

const openMobileQr = (item: SessionItemDto) => {
  linkQR.value = `${window.location.origin}/student/my-sessions/${item.id}`
  activeModalType.value = 'qr'
}

const handleTouchStart = (item: any, event: TouchEvent) => {
  isLongPress = false
  const touch = event.touches[0]
  if (!touch) return
  startX = touch.clientX
  startY = touch.clientY

  longPressTimer = setTimeout(() => {
    isLongPress = true
    activeSessionId.value = item.id
    activeModalType.value = 'menu'
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate(50)
      } catch (e) {}
    }
  }, 450)
}

const handleTouchMove = (event: TouchEvent) => {
  const touch = event.touches[0]
  if (!touch) return
  if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) {
    clearTimeout(longPressTimer)
  }
}

const handleTouchEnd = () => {
  clearTimeout(longPressTimer)
}

const handleContextMenu = (item: any, event: MouseEvent) => {
  event.preventDefault()
  activeSessionId.value = item.id
  activeModalType.value = 'menu'
}

const handleRowClick = (item: any) => {
  if (isLongPress) {
    isLongPress = false
    return
  }
  if (activeSessionId.value !== null) {
    activeSessionId.value = null
    return
  }
  router.push(`/teacher/session-manage/${item.id}`)
}

const openQrDrawer = (item: SessionItemDto) => {
  activeSessionId.value = null
  linkQR.value = `${window.location.origin}/student/my-sessions/${item.id}`
  isOpenDrawerQr.value = true
}

const canEditSession = (item: SessionItemDto) => item.statusKey === 'upcoming'

const canDeleteSession = (item: SessionItemDto) =>
  item.statusKey === 'upcoming' ||
  (item.statusKey === 'finished' && (item.participantCount ?? 0) === 0)

const getEditDisabledReason = (item: SessionItemDto) => {
  if (item.statusKey === 'running') return 'Không thể chỉnh sửa ca thi đang diễn ra'
  if (item.statusKey === 'finished') return 'Không thể chỉnh sửa ca thi đã kết thúc'
  return ''
}

const getDeleteDisabledReason = (item: SessionItemDto) => {
  if (item.statusKey === 'running') return 'Không thể xóa ca thi đang diễn ra'
  if (item.statusKey === 'finished' && (item.participantCount ?? 0) > 0) {
    return 'Không thể xóa ca thi đã có học sinh tham gia làm bài'
  }
  return ''
}

const handleActionEdit = (item: SessionItemDto) => {
  activeSessionId.value = null
  if (!canEditSession(item)) {
    showToast('warning', 'Không thể chỉnh sửa', getEditDisabledReason(item))
    return
  }
  editingSessionId.value = item.id
  nameSession.value = item.nameSession
  selectedSubject.value = item.subjectId ? String(item.subjectId) : 'all'
  selectedExam.value = item.examId ? String(item.examId) : ''
  selectedClassIds.value = Array.isArray(item.classIds) ? [...item.classIds] : []
  startTime.value = item.startTime ? new Date(item.startTime) : null
  endTime.value = item.endTime ? new Date(item.endTime) : null
  sessionPassword.value = item.password || ''
  answerViewMode.value = item.answerViewMode || (item.showAnswers ? 'after_submit' : 'never')
  isShuffled.value = item.isShuffled
  allowRetake.value = item.allowRetake
  isUnlimitedAttempts.value = Boolean(item.isUnlimitedAttempts || item.maxAttempts === 0)
  maxAttempts.value = item.maxAttempts && item.maxAttempts >= 2 ? item.maxAttempts : 2
  note.value = item.note || ''
  isOpen.value = true
}

// Quick popup đổi chế độ hiển thị đáp án (kể cả ca đang thi hoặc đã kết thúc)
const isOpenAnswerVisibilityPopup = ref(false)
const isSavingAnswerVisibility = ref(false)
const answerVisibilityTarget = ref<SessionItemDto | null>(null)
const editingAnswerViewMode = ref<AnswerViewMode>('never')

const answerVisibilityCards: { key: AnswerViewMode; title: string; desc: string }[] = [
  {
    key: 'never',
    title: 'Ẩn đáp án',
    desc: 'Học sinh chỉ xem được điểm tổng và phương án mình đã chọn.',
  },
  {
    key: 'after_session_end',
    title: 'Hiển thị sau khi ca thi kết thúc',
    desc: 'Tự động ẩn trong lúc lớp đang thi để chống lộ đề; tự động mở cho cả lớp ngay khi hết giờ ca thi.',
  },
  {
    key: 'after_submit',
    title: 'Hiển thị ngay sau khi nộp bài',
    desc: 'Công bố đáp án chi tiết ngay lập tức cho học sinh đã nộp bài (phù hợp ôn luyện hoặc mở đáp án ngay sau thi).',
  },
]

const openAnswerVisibilityModal = (item: SessionItemDto) => {
  activeSessionId.value = null
  answerVisibilityTarget.value = item
  editingAnswerViewMode.value =
    item.answerViewMode || (item.showAnswers ? 'after_submit' : 'never')
  isOpenAnswerVisibilityPopup.value = true
}

const handleSaveAnswerVisibility = async () => {
  if (!answerVisibilityTarget.value || isSavingAnswerVisibility.value) return
  isSavingAnswerVisibility.value = true
  try {
    const res = await updateSessionAnswerVisibilityApi(
      answerVisibilityTarget.value.id,
      editingAnswerViewMode.value,
    )
    isOpenAnswerVisibilityPopup.value = false
    showToast('success', 'Đã cập nhật hiển thị đáp án', res.message)
    await fetchSessions()
  } catch (error: any) {
    showToast(
      'error',
      'Cập nhật thất bại',
      error.message || 'Không thể cập nhật chế độ hiển thị đáp án',
    )
  } finally {
    isSavingAnswerVisibility.value = false
  }
}

const handleActionDelete = (item: SessionItemDto) => {
  activeSessionId.value = null
  handleDeleteSession(item.id)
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

const linkQR = ref('')
const searchQuery = ref('')
const selectedStatus = ref<string>('all')
const selectedSort = ref<string>('newest')
const isLoading = ref(false)
const isSubmitting = ref(false)
const isOpenDrawerQr = ref<boolean>(false)

const listStatus = [
  { name: 'Tất cả trạng thái', key: 'all' },
  { name: 'Sắp diễn ra', key: 'upcoming' },
  { name: 'Đang diễn ra', key: 'running' },
  { name: 'Đã kết thúc', key: 'finished' },
]

const listSort = [
  { name: 'Mới nhất', key: 'newest' },
  { name: 'Cũ nhất', key: 'oldest' },
  { name: 'Tên A-Z', key: 'atoz' },
  { name: 'Nhiều bài nộp nhất', key: 'much' },
  { name: 'Ít bài nộp nhất', key: 'little' },
]

const listSession = ref<SessionItemDto[]>([])
const formOptions = ref<SessionFormOptionsDto>({
  subjects: [],
  exams: [],
  classes: [],
})

const fetchSessions = async () => {
  isLoading.value = true
  try {
    listSession.value = await getSessionsApi()
  } catch (error: any) {
    showToast('error', 'Tải dữ liệu thất bại', error.message || 'Không thể tải danh sách ca thi')
  } finally {
    isLoading.value = false
  }
}

const fetchFormOptions = async () => {
  try {
    formOptions.value = await getSessionFormOptionsApi()
  } catch {
    // Keep empty options if failed
  }
}

onMounted(() => {
  fetchSessions()
  fetchFormOptions()
})

const filteredSessions = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  const filtered = listSession.value.filter((item) => {
    if (selectedStatus.value !== 'all' && item.statusKey !== selectedStatus.value) {
      return false
    }
    if (kw) {
      const matchName = item.nameSession.toLowerCase().includes(kw)
      const matchClass = item.nameClass.toLowerCase().includes(kw)
      const matchExam = item.examName.toLowerCase().includes(kw)
      if (!matchName && !matchClass && !matchExam) return false
    }
    return true
  })

  const sorted = [...filtered]
  if (selectedSort.value === 'oldest') {
    sorted.sort((a, b) => a.id - b.id)
  } else if (selectedSort.value === 'atoz') {
    sorted.sort((a, b) => a.nameSession.localeCompare(b.nameSession, 'vi'))
  } else if (selectedSort.value === 'much') {
    sorted.sort((a, b) => b.submittedCount - a.submittedCount)
  } else if (selectedSort.value === 'little') {
    sorted.sort((a, b) => a.submittedCount - b.submittedCount)
  } else {
    sorted.sort((a, b) => b.id - a.id)
  }
  return sorted
})

const resetFilters = () => {
  searchQuery.value = ''
  selectedStatus.value = 'all'
  selectedSort.value = 'newest'
  fetchSessions()
}

// Create / Edit modal state
const isOpen = ref(false)
const editingSessionId = ref<number | null>(null)
const nameSession = ref<string>('')
const selectedSubject = ref<string>('all')
const selectedExam = ref<string>('')
const selectedClassIds = ref<number[]>([])
const startTime = ref<Date | string | null>(null)
const endTime = ref<Date | string | null>(null)
const sessionPassword = ref<string>('')
const answerViewMode = ref<AnswerViewMode>('never')
const isShuffled = ref<boolean>(false)
const allowRetake = ref<boolean>(false)
const maxAttempts = ref<number>(2)
const isUnlimitedAttempts = ref<boolean>(false)
const sendEmailNotification = ref<boolean>(true)
const note = ref<string>('')

const listAnswerViewModes = [
  { key: 'never', name: 'Ẩn đáp án' },
  { key: 'after_session_end', name: 'Sau khi ca thi kết thúc' },
  { key: 'after_submit', name: 'Ngay sau khi nộp bài' },
]

const selectedExamVariantCount = computed(() => {
  const found = formOptions.value.exams.find((e) => String(e.id) === selectedExam.value)
  return found?.variantCount || 1
})

const adjustMaxAttempts = (delta: number) => {
  const next = Math.min(20, Math.max(2, (Number(maxAttempts.value) || 2) + delta))
  maxAttempts.value = next
}

const handleMaxAttemptsInput = (e: Event) => {
  const raw = (e.target as HTMLInputElement).value
  if (!raw) return
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isNaN(parsed)) {
    maxAttempts.value = Math.min(20, Math.max(1, parsed))
  }
}

const normalizeMaxAttempts = () => {
  const parsed = Number.parseInt(String(maxAttempts.value), 10)
  if (Number.isNaN(parsed) || parsed < 2) {
    maxAttempts.value = 2
  } else if (parsed > 20) {
    maxAttempts.value = 20
  } else {
    maxAttempts.value = parsed
  }
}

const listSubject = computed(() => [
  { key: 'all', name: 'Tất cả môn học' },
  ...formOptions.value.subjects.map((s) => ({ key: String(s.id), name: s.name })),
])

const listExam = computed(() => {
  const publishedExams = formOptions.value.exams.filter((e) => e.isPublic)
  const exams =
    selectedSubject.value === 'all'
      ? publishedExams
      : publishedExams.filter((e) => String(e.subjectId) === selectedSubject.value)
  return exams.map((e) => ({
    key: String(e.id),
    name:
      (e.variantCount || 1) > 1
        ? `${e.name} (${e.variantCount} mã đề • ${e.questionCount} câu - ${e.duration} phút)`
        : `${e.name} (${e.questionCount} câu - ${e.duration} phút)`,
  }))
})

const listClass = computed(() =>
  formOptions.value.classes.map((c) => ({
    key: c.id,
    name: `${c.name} (${c.studentCount} SV)`,
  })),
)

watch(selectedSubject, () => {
  if (
    selectedExam.value &&
    !listExam.value.some((item) => item.key === selectedExam.value)
  ) {
    selectedExam.value = ''
  }
})

const openCreateModal = () => {
  editingSessionId.value = null
  nameSession.value = ''
  selectedSubject.value = 'all'
  selectedExam.value = ''
  selectedClassIds.value = []
  const now = new Date()
  const defaultStart = new Date(now.getTime() + 5 * 60 * 1000)
  const defaultEnd = new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000)
  startTime.value = defaultStart
  endTime.value = defaultEnd
  sessionPassword.value = ''
  answerViewMode.value = 'after_session_end'
  isShuffled.value = false
  allowRetake.value = false
  maxAttempts.value = 2
  isUnlimitedAttempts.value = false
  sendEmailNotification.value = true
  note.value = ''
  isOpen.value = true
}

const isOpenCreatedSharePopup = ref(false)
const createdSessionInfo = ref<SessionItemDto | null>(null)

const downloadCreatedQr = () => {
  const container = document.querySelector('.created-qr-box')
  const canvas = (
    container ? container.querySelector('canvas') : document.querySelector('canvas')
  ) as HTMLCanvasElement
  if (canvas) {
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = `ma-qr-${createdSessionInfo.value?.nameSession || 'ca-thi'}.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
}

const handleSaveSession = async () => {
  if (!nameSession.value.trim()) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập tên ca thi!')
    return
  }
  if (!selectedExam.value) {
    showToast('warning', 'Thiếu đề thi', 'Vui lòng chọn đề thi cho ca thi!')
    return
  }
  if (selectedClassIds.value.length === 0) {
    showToast('warning', 'Thiếu lớp thi', 'Vui lòng chọn ít nhất một lớp học tham gia ca thi!')
    return
  }
  if (!startTime.value || !endTime.value) {
    showToast('warning', 'Thiếu thời gian', 'Vui lòng chọn thời gian bắt đầu và kết thúc!')
    return
  }
  const startDate = new Date(startTime.value)
  const endDate = new Date(endTime.value)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    showToast('warning', 'Thời gian không hợp lệ', 'Vui lòng chọn thời gian bắt đầu và kết thúc hợp lệ!')
    return
  }
  if (endDate <= startDate) {
    showToast('warning', 'Thời gian không hợp lệ', 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu!')
    return
  }

  const now = new Date()
  if (editingSessionId.value === null) {
    if (startDate < now) {
      showToast('warning', 'Thời gian không hợp lệ', 'Thời gian bắt đầu không được ở trong quá khứ!')
      return
    }
    if (endDate < now) {
      showToast('warning', 'Thời gian không hợp lệ', 'Thời gian kết thúc không được ở trong quá khứ!')
      return
    }
  } else {
    const existing = listSession.value.find((s) => s.id === editingSessionId.value)
    const startChanged =
      !existing || Math.abs(startDate.getTime() - new Date(existing.startTime).getTime()) > 1000
    const endChanged =
      !existing || Math.abs(endDate.getTime() - new Date(existing.endTime).getTime()) > 1000
    if (startChanged && startDate < now) {
      showToast('warning', 'Thời gian không hợp lệ', 'Thời gian bắt đầu không được ở trong quá khứ!')
      return
    }
    if (endChanged && endDate < now) {
      showToast('warning', 'Thời gian không hợp lệ', 'Thời gian kết thúc không được ở trong quá khứ!')
      return
    }
  }

  const selectedExamInfo = formOptions.value.exams.find((e) => e.id === Number(selectedExam.value))
  const sessionMinutes = Math.floor((endDate.getTime() - startDate.getTime()) / 60000)
  if (selectedExamInfo && sessionMinutes < selectedExamInfo.duration) {
    showToast(
      'warning',
      'Thời gian ca thi quá ngắn',
      `Tổng thời gian ca thi (${sessionMinutes} phút) không được nhỏ hơn thời gian làm bài của đề thi (${selectedExamInfo.duration} phút)!`,
    )
    return
  }

  const conflictSession = listSession.value.find((s) => {
    if (editingSessionId.value !== null && s.id === editingSessionId.value) return false
    const hasCommonClass = s.classIds.some((cid) => selectedClassIds.value.includes(cid))
    if (!hasCommonClass) return false
    const sStart = new Date(s.startTime)
    const sEnd = new Date(s.endTime)
    return startDate < sEnd && endDate > sStart
  })
  if (conflictSession) {
    const conflictClassIds = conflictSession.classIds.filter((cid) =>
      selectedClassIds.value.includes(cid),
    )
    const conflictClassNames = conflictClassIds
      .map((cid) => formOptions.value.classes.find((c) => c.id === cid)?.name)
      .filter(Boolean)
      .join(', ')
    const classLabel = conflictClassNames ? `Lớp ${conflictClassNames}` : 'Lớp học'
    showToast(
      'warning',
      'Trùng lịch ca thi',
      `${classLabel} đã có ca thi "${conflictSession.nameSession}" trùng trong khoảng thời gian này!`,
    )
    return
  }

  const startIso = startDate.toISOString()
  const endIso = endDate.toISOString()

  isSubmitting.value = true
  try {
    if (allowRetake.value && !isUnlimitedAttempts.value) {
      normalizeMaxAttempts()
    }

    const payload = {
      name: nameSession.value.trim(),
      examId: Number(selectedExam.value),
      classIds: selectedClassIds.value,
      startTime: startIso,
      endTime: endIso,
      password: sessionPassword.value.trim() || undefined,
      showAnswers: answerViewMode.value === 'after_submit',
      answerViewMode: answerViewMode.value,
      isShuffled: isShuffled.value,
      allowRetake: allowRetake.value,
      maxAttempts: allowRetake.value ? (isUnlimitedAttempts.value ? 0 : maxAttempts.value) : 1,
      isUnlimitedAttempts: allowRetake.value && isUnlimitedAttempts.value,
      note: note.value.trim() || undefined,
      ...(editingSessionId.value === null
        ? { sendEmailNotification: sendEmailNotification.value }
        : {}),
    }

    if (editingSessionId.value !== null) {
      await updateSessionApi(editingSessionId.value, payload)
      showToast('success', 'Thành công', 'Đã cập nhật thông tin ca thi!')
      isOpen.value = false
    } else {
      const created = await createSessionApi(payload)
      isOpen.value = false
      createdSessionInfo.value = created
      linkQR.value = `${window.location.origin}/student/my-sessions/${created.id}`
      isOpenCreatedSharePopup.value = true
      const notifyCount = created.notificationSummary?.notifiedStudentCount || 0
      const emailSent = Boolean(created.notificationSummary?.emailScheduled)
      showToast(
        'success',
        'Thành công',
        notifyCount > 0
          ? emailSent
            ? `Đã tạo ca thi mới, gửi thông báo hệ thống & Email tới ${notifyCount} học sinh!`
            : `Đã tạo ca thi mới và gửi thông báo trong hệ thống tới ${notifyCount} học sinh!`
          : 'Đã tạo ca thi mới!',
      )
    }

    await fetchSessions()
  } catch (error: any) {
    showToast('error', 'Lưu ca thi thất bại', error.message || 'Không thể lưu ca thi')
  } finally {
    isSubmitting.value = false
  }
}

// Delete session
const isOpenPopupConfirm = ref<boolean>(false)
const deletingSessionId = ref<number | null>(null)
const deletingSessionName = ref<string>('')

const handleDeleteSession = (id: number) => {
  const session = listSession.value.find((item) => item.id === id)
  if (session && !canDeleteSession(session)) {
    showToast('warning', 'Không thể xóa ca thi', getDeleteDisabledReason(session))
    return
  }
  deletingSessionId.value = id
  deletingSessionName.value = session?.nameSession || ''
  isOpenPopupConfirm.value = true
}

const confirmDeleteSession = async () => {
  if (deletingSessionId.value === null) return
  try {
    await deleteSessionApi(deletingSessionId.value)
    showToast('success', 'Đã xóa', `Đã xóa ca thi "${deletingSessionName.value}".`)
    deletingSessionId.value = null
    await fetchSessions()
  } catch (error: any) {
    showToast('error', 'Xóa thất bại', error.message || 'Không thể xóa ca thi')
  }
}
</script>
