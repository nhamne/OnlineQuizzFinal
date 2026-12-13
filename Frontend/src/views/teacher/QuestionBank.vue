<template>
  <div
    class="w-full h-[calc(100dvh-92px)] flex flex-col md:flex-row border-t border-gray-200 overflow-hidden relative"
  >
    <!-- Toast Notification -->
    <Teleport to="body">
      <ToastMessage
        v-model="toastState.isOpen"
        :type="toastState.type"
        :label="toastState.label"
        :content="toastState.content"
        class="!fixed !top-5 !right-5 !z-[70]"
      />
    </Teleport>

    <!-- Desktop Left Sidebar (Danh mục kho câu hỏi & Chương) -->
    <div
      class="hidden md:flex flex-col w-72 lg:w-80 bg-white border-r border-gray-200 shrink-0 h-full overflow-hidden"
    >
      <div
        class="w-full md:h-20 px-4 lg:px-5 bg-white border-b border-gray-200 flex items-center shrink-0"
      >
        <div class="flex flex-col gap-0.5 min-w-0">
          <span class="text-lg lg:text-xl font-bold text-primary-bg truncate"
            >Danh mục kho câu hỏi</span
          >
          <p class="text-xs sm:text-sm text-gray-500 truncate">
            Tổng số câu hỏi:
            <span class="font-semibold text-primary">{{ listQuestionBank.length }}</span>
          </p>
        </div>
      </div>

      <!-- Chia 2 nửa 50% / 50% độc lập cho Kho chia sẻ và Kho của tôi -->
      <div class="flex-1 min-h-0 flex flex-col">
        <!-- Kho chia sẻ (50% chiều cao, cuộn riêng khi dài) -->
        <div class="basis-1/2 min-h-0 flex flex-col px-2.5 pt-3 pb-2">
          <div class="flex items-center justify-between ml-2 mr-1 mb-1.5 shrink-0">
            <div class="text-[11px] uppercase font-bold tracking-wider text-emerald-700 flex items-center gap-1">
              <Icon name="share" size="12" />
              <span>Kho chia sẻ</span>
            </div>
            <span class="text-[10px] font-medium text-gray-400">Thư viện chung</span>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5 pb-2">

        <div
          @click="selectSharedScope(null)"
          :class="
            activeBankScope === 'shared' && selectedSharedSubjectId === null
              ? 'bg-emerald-50 text-emerald-700 font-bold'
              : 'text-gray-700 hover:bg-gray-50 font-medium'
          "
          class="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all text-xs lg:text-sm"
        >
          <div class="flex items-center gap-2 min-w-0">
            <Icon name="community" size="16" class="shrink-0" />
            <span class="truncate">Tất cả kho chia sẻ</span>
          </div>
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
            {{ sharedQuestions.length }}
          </span>
        </div>

        <div
          v-if="sharedSubjects.length === 0"
          class="mx-1 mt-1.5 p-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 text-center text-[11px] text-gray-400"
        >
          Chưa có môn học nào được chia sẻ
        </div>

        <div v-for="shSubj in sharedSubjects" :key="`shared-${shSubj.id}`" class="mt-0.5 relative">
          <div
            @click="toggleOrSelectSharedSubject(shSubj.id)"
            :class="[
              activeBankScope === 'shared' &&
              selectedSharedSubjectId === shSubj.id &&
              selectedSharedChapterId === null
                ? 'bg-emerald-50 text-emerald-700 font-bold'
                : activeBankScope === 'shared' && selectedSharedSubjectId === shSubj.id
                  ? 'bg-emerald-50/60 text-emerald-700 font-semibold'
                  : 'text-gray-700 hover:bg-gray-50 font-medium',
            ]"
            class="group flex items-center justify-between gap-1.5 p-2 rounded-xl cursor-pointer transition-all text-xs lg:text-sm"
          >
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <Icon
                name="chevron-right"
                size="14"
                class="shrink-0 text-gray-400 transition-transform duration-200"
                :class="expandedSharedSubjectIds.includes(shSubj.id) ? 'rotate-90 text-emerald-600' : ''"
              />
              <Icon name="book-mark" size="16" class="shrink-0 text-emerald-600" />
              <div class="min-w-0 flex-1">
                <div class="truncate" :title="shSubj.name">{{ shSubj.name }}</div>
                <div class="text-[10px] text-gray-400 truncate">
                  {{ shSubj.isOwn ? 'Của bạn' : `GV: ${shSubj.authorName}` }}
                </div>
              </div>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <button
                v-if="!shSubj.isOwn && shSubj.questionCount > 0"
                type="button"
                @click.stop="openCloneSubjectModal(shSubj)"
                class="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 w-6 h-6 inline-flex items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-100 transition-all cursor-pointer"
                title="Lưu cả môn học về kho của tôi"
              >
                <Icon name="download" size="13" />
              </button>
              <span class="text-[11px] text-gray-400 font-medium px-1 shrink-0">
                {{ shSubj.questionCount }}
              </span>
            </div>
          </div>

          <!-- Chapters Tree under Shared Subject -->
          <div
            v-if="expandedSharedSubjectIds.includes(shSubj.id)"
            class="ml-5 pl-2.5 border-l-2 border-emerald-200/80 my-1 space-y-0.5"
          >
            <div
              v-for="chap in shSubj.chapters"
              :key="`shared-chap-${chap.id}`"
              @click="selectSharedChapter(shSubj.id, chap.id)"
              :class="
                activeBankScope === 'shared' &&
                selectedSharedSubjectId === shSubj.id &&
                selectedSharedChapterId === chap.id
                  ? 'bg-emerald-50 text-emerald-700 font-semibold'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              "
              class="group/chap flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors text-xs"
            >
              <span class="truncate" :title="chap.name">{{ chap.name }}</span>
              <div class="flex items-center gap-0.5 shrink-0">
                <button
                  v-if="!shSubj.isOwn && (chap.questionCount ?? 0) > 0"
                  type="button"
                  @click.stop="openCloneChapterModal(shSubj, chap)"
                  class="opacity-100 lg:opacity-0 lg:group-hover/chap:opacity-100 w-5 h-5 inline-flex items-center justify-center rounded text-emerald-700 hover:bg-emerald-100 transition-all cursor-pointer"
                  title="Lưu cả chương về kho của tôi"
                >
                  <Icon name="download" size="12" />
                </button>
                <span class="text-[10px] text-gray-400 shrink-0 px-0.5">
                  {{ chap.questionCount ?? 0 }}
                </span>
              </div>
            </div>

            <div
              v-if="shSubj.chapters.length === 0"
              class="px-2.5 py-1.5 text-[11px] text-gray-400 italic"
            >
              Chưa có chương nào
            </div>
          </div>
        </div>
          </div>
        </div>

        <!-- Kho của tôi (50% chiều cao, cuộn riêng khi dài) -->
        <div class="basis-1/2 min-h-0 flex flex-col px-2.5 pt-3 pb-2 border-t border-gray-200">
          <div class="flex items-center justify-between ml-2 mr-1 mb-1.5 shrink-0">
            <div class="text-[11px] uppercase font-bold tracking-wider text-primary flex items-center gap-1">
              <Icon name="folder" size="12" />
              <span>Kho của tôi</span>
            </div>
            <button
              type="button"
              @click="openAddSubjectModal"
              class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              + Kho mới
            </button>
          </div>

          <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5 pb-10">

        <!-- Tất cả kho của tôi -->
        <div
          @click="selectSubject('')"
          :class="
            activeBankScope === 'mine' && selectedSubject === ''
              ? 'bg-primary/10 text-primary font-bold'
              : 'text-gray-700 hover:bg-gray-50 font-medium'
          "
          class="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all text-xs lg:text-sm"
        >
          <div class="flex items-center gap-2 min-w-0">
            <Icon name="book" size="16" class="shrink-0" />
            <span class="truncate">Tất cả kho của tôi</span>
          </div>
          <span
            class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600"
          >
            {{ listQuestionBank.length }}
          </span>
        </div>

        <div
          v-if="listSubject.length === 0"
          class="mx-1 mt-2 p-3.5 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 text-center"
        >
          <p class="text-xs text-gray-500">Chưa có môn học nào</p>
          <button
            type="button"
            @click="isOpenAddSubject = true"
            class="mt-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            + Tạo môn học đầu tiên
          </button>
        </div>

        <div v-for="subject in sortedSubjects" :key="subject.key" class="mt-0.5 relative">
          <div
            @click="toggleOrSelectSubject(subject.name)"
            :class="[
              activeBankScope === 'mine' && selectedSubject === subject.name && selectedChapter === ''
                ? 'bg-primary/10 text-primary font-bold'
                : activeBankScope === 'mine' && selectedSubject === subject.name
                  ? 'bg-primary/5 text-primary font-semibold'
                  : 'text-gray-700 hover:bg-gray-50 font-medium',
              openActionMenu?.type === 'subject' && openActionMenu.id === subject.id
                ? 'bg-gray-50'
                : '',
            ]"
            class="group relative flex items-center justify-between gap-1.5 p-2 rounded-xl cursor-pointer transition-all text-xs lg:text-sm"
          >
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <Icon
                name="chevron-right"
                size="14"
                class="shrink-0 text-gray-400 transition-transform duration-200"
                :class="expandedSubjects.includes(subject.name) ? 'rotate-90 text-primary' : ''"
              />
              <Icon name="book-mark" size="17" class="shrink-0" />
              <input
                v-if="renamingTarget?.type === 'subject' && renamingTarget.id === subject.id"
                v-focus
                v-model="renameInputValue"
                type="text"
                @click.stop
                @keydown="handleRenameKeydown($event)"
                @blur="commitRename()"
                class="w-full min-w-0 bg-white border border-primary/40 rounded px-1.5 py-0.5 text-xs lg:text-sm font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-primary/20"
              />
              <span v-else class="truncate" :title="subject.name">{{ subject.name }}</span>
              <Icon
                v-if="isSubjectPinned(subject.id)"
                name="star"
                size="12"
                class="shrink-0 text-amber-500"
                title="Đã ghim"
              />
              <Icon
                v-if="subject.isShared"
                name="share"
                size="12"
                class="shrink-0 text-emerald-600"
                title="Đang chia sẻ lên Kho chung"
              />
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                @click.stop="startInlineAddChapter(subject.name, 'desktop')"
                :class="
                  openActionMenu?.type === 'subject' && openActionMenu.id === subject.id
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'
                "
                class="w-6 h-6 inline-flex items-center justify-center rounded-md text-gray-400 hover:text-primary hover:bg-white transition-all cursor-pointer shrink-0"
                title="Thêm chương mới vào môn này"
              >
                <Icon name="plus" size="14" />
              </button>
              <button
                type="button"
                @click.stop="toggleActionMenu('subject', subject.id)"
                :class="
                  openActionMenu?.type === 'subject' && openActionMenu.id === subject.id
                    ? 'opacity-100 bg-white text-primary'
                    : 'opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-700 hover:bg-white'
                "
                class="w-6 h-6 inline-flex items-center justify-center rounded-md transition-all cursor-pointer shrink-0"
                title="Tùy chọn môn học"
              >
                <Icon name="dots-menu" size="14" />
              </button>
              <span class="text-[11px] text-gray-400 font-medium px-1">
                {{ getSubjectQuestionCount(subject.name) }}
              </span>
            </div>

            <!-- Notion-style Action Dropdown for Subject -->
            <div
              v-if="openActionMenu?.type === 'subject' && openActionMenu.id === subject.id"
              @click.stop
              class="absolute right-1 top-[calc(100%+4px)] z-50 w-44 bg-white rounded-xl shadow-xl border border-gray-200/90 py-1.5 text-xs animate-in fade-in zoom-in-95 duration-100"
            >
              <button
                type="button"
                @click="togglePinSubject(subject.id)"
                class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <Icon
                  name="star"
                  size="15"
                  :class="isSubjectPinned(subject.id) ? 'text-amber-500' : 'text-gray-400'"
                />
                <span class="font-medium">{{
                  isSubjectPinned(subject.id) ? 'Bỏ ghim' : 'Ghim lên đầu'
                }}</span>
              </button>
              <button
                type="button"
                @click="handleToggleShareSubject(subject)"
                class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <Icon
                  name="share"
                  size="15"
                  :class="subject.isShared ? 'text-emerald-600' : 'text-gray-400'"
                />
                <span class="font-medium">{{
                  subject.isShared ? 'Ngừng chia sẻ' : 'Chia sẻ lên kho chung'
                }}</span>
              </button>
              <button
                type="button"
                @click="startRename('subject', subject.id, subject.name)"
                class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <Icon name="edit" size="15" class="text-gray-400" />
                <span class="font-medium">Đổi tên</span>
              </button>
              <div class="my-1 border-t border-gray-100"></div>
              <button
                type="button"
                @click="promptDeleteSubject(subject)"
                class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Icon name="trash" size="15" class="text-red-500" />
                <span class="font-medium">Xóa môn học</span>
              </button>
            </div>
          </div>

          <!-- Chapters Tree under Subject -->
          <div
            v-if="expandedSubjects.includes(subject.name)"
            class="ml-5 pl-2.5 border-l-2 border-gray-200/80 my-1 space-y-0.5"
          >
            <div
              v-for="chap in getSortedChaptersForSubject(subject.name)"
              :key="chap.id"
              @click="selectChapter(subject.name, chap.name)"
              :class="[
                selectedSubject === subject.name && selectedChapter === chap.name
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                openActionMenu?.type === 'chapter' && openActionMenu.id === chap.id
                  ? 'bg-gray-50'
                  : '',
              ]"
              class="group/chap relative flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors text-xs"
            >
              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                <input
                  v-if="renamingTarget?.type === 'chapter' && renamingTarget.id === chap.id"
                  v-focus
                  v-model="renameInputValue"
                  type="text"
                  @click.stop
                  @keydown="handleRenameKeydown($event)"
                  @blur="commitRename()"
                  class="w-full min-w-0 bg-white border border-primary/40 rounded px-1.5 py-0.5 text-xs font-medium text-gray-800 outline-none focus:ring-2 focus:ring-primary/20"
                />
                <span v-else class="truncate" :title="chap.name">{{ chap.name }}</span>
                <Icon
                  v-if="isChapterPinned(chap.id)"
                  name="star"
                  size="11"
                  class="shrink-0 text-amber-500"
                  title="Đã ghim"
                />
              </div>
              <div class="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  @click.stop="toggleActionMenu('chapter', chap.id)"
                  :class="
                    openActionMenu?.type === 'chapter' && openActionMenu.id === chap.id
                      ? 'opacity-100 bg-white text-primary'
                      : 'opacity-0 group-hover/chap:opacity-100 text-gray-400 hover:text-gray-700 hover:bg-white'
                  "
                  class="w-5 h-5 inline-flex items-center justify-center rounded transition-all cursor-pointer shrink-0"
                  title="Tùy chọn chương"
                >
                  <Icon name="dots-menu" size="13" />
                </button>
                <span class="text-[10px] text-gray-400 shrink-0 px-0.5">
                  {{ getChapterQuestionCount(subject.name, chap.name) }}
                </span>
              </div>

              <!-- Notion-style Action Dropdown for Chapter -->
              <div
                v-if="openActionMenu?.type === 'chapter' && openActionMenu.id === chap.id"
                @click.stop
                class="absolute right-1 top-[calc(100%+4px)] z-50 w-44 bg-white rounded-xl shadow-xl border border-gray-200/90 py-1.5 text-xs animate-in fade-in zoom-in-95 duration-100"
              >
                <button
                  type="button"
                  @click="togglePinChapter(chap.id)"
                  class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Icon
                    name="star"
                    size="15"
                    :class="isChapterPinned(chap.id) ? 'text-amber-500' : 'text-gray-400'"
                  />
                  <span class="font-medium">{{
                    isChapterPinned(chap.id) ? 'Bỏ ghim' : 'Ghim lên đầu'
                  }}</span>
                </button>
                <button
                  type="button"
                  @click="startRename('chapter', chap.id, chap.name)"
                  class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Icon name="edit" size="15" class="text-gray-400" />
                  <span class="font-medium">Đổi tên</span>
                </button>
                <div class="my-1 border-t border-gray-100"></div>
                <button
                  type="button"
                  @click="promptDeleteChapter(chap, subject.name)"
                  class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Icon name="trash" size="15" class="text-red-500" />
                  <span class="font-medium">Xóa chương</span>
                </button>
              </div>
            </div>

            <div
              v-if="
                inlineAddingTarget?.scope === 'desktop' &&
                inlineAddingTarget.subject === subject.name
              "
              @click.stop
              class="flex items-center gap-1 px-2 py-1 rounded-lg bg-primary/5 border border-primary/25"
            >
              <input
                v-focus
                v-model="inlineChapterName"
                type="text"
                placeholder="Nhập tên chương..."
                @keydown="handleInlineChapterKeydown($event, subject.name)"
                @blur="handleInlineChapterBlur(subject.name)"
                class="w-full min-w-0 bg-transparent border-0 p-0 text-xs font-medium text-gray-800 placeholder:text-gray-400 outline-none focus:outline-none focus:ring-0 shadow-none"
              />
              <button
                type="button"
                @mousedown.prevent
                @click="commitInlineChapter(subject.name)"
                class="w-5 h-5 inline-flex items-center justify-center rounded text-emerald-600 hover:bg-emerald-100 shrink-0 cursor-pointer"
                title="Lưu chương"
              >
                <Icon name="check" size="13" />
              </button>
              <button
                type="button"
                @mousedown.prevent
                @click="cancelInlineChapter"
                class="w-5 h-5 inline-flex items-center justify-center rounded text-gray-400 hover:bg-gray-200 shrink-0 cursor-pointer"
                title="Hủy"
              >
                <Icon name="x" size="13" />
              </button>
            </div>
            <button
              v-else
              type="button"
              @click.stop="startInlineAddChapter(subject.name, 'desktop')"
              class="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-primary/80 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
            >
              <Icon name="plus" size="13" />
              <span>Thêm chương mới</span>
            </button>
          </div>
        </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Mobile Left Sidebar Drawer (Teleported) -->
    <Teleport to="body">
      <div v-if="isOpenMobileSidebar" class="fixed inset-0 z-50 md:hidden flex">
        <!-- Backdrop -->
        <div
          class="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
          @click="isOpenMobileSidebar = false"
        ></div>

        <!-- Drawer Content -->
        <div
          class="relative w-[300px] max-w-[85vw] h-full bg-white shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200"
        >
          <!-- Drawer Header -->
          <div
            class="h-16 px-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/70 shrink-0"
          >
            <div class="flex items-center gap-2">
              <div
                class="w-8 h-8 rounded-lg bg-secondary/10 text-secondary flex items-center justify-center"
              >
                <Icon name="folder" size="18" />
              </div>
              <div>
                <span class="text-sm font-bold text-black">Danh mục câu hỏi</span>
                <p class="text-[11px] text-gray-500">{{ listQuestionBank.length }} câu hỏi</p>
              </div>
            </div>
            <button
              type="button"
              @click="isOpenMobileSidebar = false"
              class="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <Icon name="x" size="20" />
            </button>
          </div>

          <!-- Drawer Body (chia 50% Kho chia sẻ / 50% Kho của tôi) -->
          <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
            <!-- Kho chia sẻ (Mobile - 50%) -->
            <div class="basis-1/2 min-h-0 flex flex-col p-3 pb-2">
              <div class="flex items-center justify-between ml-2 mr-1 mb-1.5 shrink-0">
                <div class="text-[11px] uppercase font-bold tracking-wider text-emerald-700 flex items-center gap-1">
                  <Icon name="share" size="12" />
                  <span>Kho chia sẻ</span>
                </div>
                <span class="text-[10px] font-medium text-gray-400">Thư viện chung</span>
              </div>
              <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5 pb-1">
              <div
                @click="() => { selectSharedScope(null); isOpenMobileSidebar = false }"
                :class="
                  activeBankScope === 'shared' && selectedSharedSubjectId === null
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                "
                class="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all text-sm"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <Icon name="community" size="16" class="shrink-0" />
                  <span class="truncate">Tất cả kho chia sẻ</span>
                </div>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                  {{ sharedQuestions.length }}
                </span>
              </div>
              <div v-for="shSubj in sharedSubjects" :key="`m-shared-${shSubj.id}`" class="mt-0.5">
                <div
                  @click="toggleOrSelectSharedSubject(shSubj.id)"
                  :class="
                    activeBankScope === 'shared' &&
                    selectedSharedSubjectId === shSubj.id &&
                    selectedSharedChapterId === null
                      ? 'bg-emerald-50 text-emerald-700 font-bold'
                      : activeBankScope === 'shared' && selectedSharedSubjectId === shSubj.id
                        ? 'bg-emerald-50/60 text-emerald-700 font-semibold'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                  "
                  class="flex items-center justify-between gap-2 p-2 rounded-xl cursor-pointer transition-all text-sm"
                >
                  <div class="flex items-center gap-2 min-w-0 flex-1">
                    <Icon
                      name="chevron-right"
                      size="14"
                      class="shrink-0 text-gray-400 transition-transform duration-200"
                      :class="expandedSharedSubjectIds.includes(shSubj.id) ? 'rotate-90 text-emerald-600' : ''"
                    />
                    <Icon name="book-mark" size="16" class="shrink-0 text-emerald-600" />
                    <div class="min-w-0 flex-1">
                      <div class="truncate">{{ shSubj.name }}</div>
                      <div class="text-[10px] text-gray-400 truncate">
                        {{ shSubj.isOwn ? 'Của bạn' : `GV: ${shSubj.authorName}` }}
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      v-if="!shSubj.isOwn && shSubj.questionCount > 0"
                      type="button"
                      @click.stop="
                        () => {
                          isOpenMobileSidebar = false
                          openCloneSubjectModal(shSubj)
                        }
                      "
                      class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                      title="Lưu cả môn học về kho của tôi"
                    >
                      <Icon name="download" size="14" />
                    </button>
                    <span class="text-[11px] text-gray-400 font-medium shrink-0">{{ shSubj.questionCount }}</span>
                  </div>
                </div>
                <div
                  v-if="expandedSharedSubjectIds.includes(shSubj.id)"
                  class="ml-5 pl-2.5 border-l-2 border-emerald-200/80 my-1 space-y-0.5"
                >
                  <div
                    v-for="chap in shSubj.chapters"
                    :key="`m-shared-chap-${chap.id}`"
                    @click="selectMobileSharedChapter(shSubj.id, chap.id)"
                    :class="
                      activeBankScope === 'shared' &&
                      selectedSharedSubjectId === shSubj.id &&
                      selectedSharedChapterId === chap.id
                        ? 'bg-emerald-50 text-emerald-700 font-semibold'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    "
                    class="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors text-xs"
                  >
                    <span class="truncate">{{ chap.name }}</span>
                    <div class="flex items-center gap-1 shrink-0">
                      <button
                        v-if="!shSubj.isOwn && (chap.questionCount ?? 0) > 0"
                        type="button"
                        @click.stop="
                          () => {
                            isOpenMobileSidebar = false
                            openCloneChapterModal(shSubj, chap)
                          }
                        "
                        class="w-6 h-6 inline-flex items-center justify-center rounded text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        title="Lưu cả chương về kho của tôi"
                      >
                        <Icon name="download" size="12" />
                      </button>
                      <span class="text-[10px] text-gray-400 shrink-0">{{ chap.questionCount ?? 0 }}</span>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>

            <!-- Kho của tôi (Mobile - 50%) -->
            <div class="basis-1/2 min-h-0 flex flex-col p-3 pt-3 border-t border-gray-200">
              <div class="flex items-center justify-between ml-2 mr-1 mb-1.5 shrink-0">
                <div class="text-[11px] uppercase font-bold tracking-wider text-primary flex items-center gap-1">
                  <Icon name="folder" size="12" />
                  <span>Kho của tôi</span>
                </div>
                <div
                  @click="
                    () => {
                      isOpenMobileSidebar = false
                      openAddSubjectModal()
                    }
                  "
                  class="p-1 rounded-md text-gray-400 hover:text-secondary hover:bg-gray-100 cursor-pointer flex items-center justify-center"
                  title="Thêm kho mới"
                >
                  <Icon name="folder-plus" size="16" />
                </div>
              </div>
              <div class="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5 pb-8">
              <div
                @click="selectMobileSubject('')"
                :class="
                  activeBankScope === 'mine' && selectedSubject === ''
                    ? 'bg-primary/10 text-primary font-bold'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                "
                class="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all text-sm"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <Icon name="book" size="16" class="shrink-0" />
                  <span>Tất cả kho của tôi</span>
                </div>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                  {{ listQuestionBank.length }}
                </span>
              </div>
              <div
                v-if="listSubject.length === 0"
                class="mt-2 p-3.5 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 text-center"
              >
                <p class="text-xs text-gray-500">Chưa có môn học nào</p>
                <button
                  type="button"
                  @click="
                    () => {
                      isOpenMobileSidebar = false
                      isOpenAddSubject = true
                    }
                  "
                  class="mt-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Tạo môn học đầu tiên
                </button>
              </div>
              <div v-for="subject in sortedSubjects" :key="subject.key" class="mt-1">
                <div
                  @click="toggleOrSelectSubject(subject.name)"
                  :class="
                    selectedSubject === subject.name
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-gray-700 hover:bg-gray-50 font-medium'
                  "
                  class="relative flex items-center justify-between gap-2 p-2.5 rounded-xl cursor-pointer transition-all text-sm"
                >
                  <div class="flex items-center gap-2 min-w-0 flex-1">
                    <Icon
                      name="chevron-right"
                      size="14"
                      class="shrink-0 transition-transform duration-200"
                      :class="
                        expandedSubjects.includes(subject.name)
                          ? 'rotate-90 text-primary'
                          : 'text-gray-400'
                      "
                    />
                    <Icon name="book-mark" size="17" class="shrink-0" />
                    <input
                      v-if="renamingTarget?.type === 'subject' && renamingTarget.id === subject.id"
                      v-focus
                      v-model="renameInputValue"
                      type="text"
                      @click.stop
                      @keydown="handleRenameKeydown($event)"
                      @blur="commitRename()"
                      class="w-full min-w-0 bg-white border border-primary/40 rounded px-1.5 py-0.5 text-sm font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    <span v-else class="truncate">{{ subject.name }}</span>
                    <Icon
                      v-if="isSubjectPinned(subject.id)"
                      name="star"
                      size="12"
                      class="shrink-0 text-amber-500"
                    />
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      @click.stop="startInlineAddChapter(subject.name, 'mobile')"
                      class="w-7 h-7 inline-flex items-center justify-center rounded-md text-primary hover:bg-primary/10 shrink-0"
                      title="Thêm chương"
                    >
                      <Icon name="plus" size="14" />
                    </button>
                    <button
                      type="button"
                      @click.stop="toggleActionMenu('subject', subject.id)"
                      class="w-7 h-7 inline-flex items-center justify-center rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 shrink-0"
                      title="Tùy chọn môn học"
                    >
                      <Icon name="dots-menu" size="15" />
                    </button>
                  </div>

                  <div
                    v-if="openActionMenu?.type === 'subject' && openActionMenu.id === subject.id"
                    @click.stop
                    class="absolute right-1 top-[calc(100%+4px)] z-50 w-44 bg-white rounded-xl shadow-xl border border-gray-200/90 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      @click="togglePinSubject(subject.id)"
                      class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                    >
                      <Icon
                        name="star"
                        size="15"
                        :class="isSubjectPinned(subject.id) ? 'text-amber-500' : 'text-gray-400'"
                      />
                      <span class="font-medium">{{
                        isSubjectPinned(subject.id) ? 'Bỏ ghim' : 'Ghim lên đầu'
                      }}</span>
                    </button>
                    <button
                      type="button"
                      @click="startRename('subject', subject.id, subject.name)"
                      class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                    >
                      <Icon name="edit" size="15" class="text-gray-400" />
                      <span class="font-medium">Đổi tên</span>
                    </button>
                    <div class="my-1 border-t border-gray-100"></div>
                    <button
                      type="button"
                      @click="promptDeleteSubject(subject)"
                      class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 hover:bg-red-50"
                    >
                      <Icon name="trash" size="15" class="text-red-500" />
                      <span class="font-medium">Xóa môn học</span>
                    </button>
                  </div>
                </div>

                <div
                  v-if="expandedSubjects.includes(subject.name)"
                  class="ml-5 pl-2.5 border-l-2 border-gray-200 my-1 space-y-1"
                >
                  <div
                    v-for="chap in getSortedChaptersForSubject(subject.name)"
                    :key="chap.id"
                    @click="selectMobileChapter(subject.name, chap.name)"
                    :class="
                      selectedSubject === subject.name && selectedChapter === chap.name
                        ? 'bg-primary/10 text-primary font-semibold'
                        : 'text-gray-600'
                    "
                    class="relative flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                  >
                    <div class="flex items-center gap-1.5 min-w-0 flex-1">
                      <input
                        v-if="renamingTarget?.type === 'chapter' && renamingTarget.id === chap.id"
                        v-focus
                        v-model="renameInputValue"
                        type="text"
                        @click.stop
                        @keydown="handleRenameKeydown($event)"
                        @blur="commitRename()"
                        class="w-full min-w-0 bg-white border border-primary/40 rounded px-1.5 py-0.5 text-xs font-medium text-gray-800 outline-none focus:ring-2 focus:ring-primary/20"
                      />
                      <span v-else class="truncate">{{ chap.name }}</span>
                      <Icon
                        v-if="isChapterPinned(chap.id)"
                        name="star"
                        size="11"
                        class="shrink-0 text-amber-500"
                      />
                    </div>
                    <button
                      type="button"
                      @click.stop="toggleActionMenu('chapter', chap.id)"
                      class="w-6 h-6 inline-flex items-center justify-center rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 shrink-0"
                      title="Tùy chọn chương"
                    >
                      <Icon name="dots-menu" size="13" />
                    </button>

                    <div
                      v-if="openActionMenu?.type === 'chapter' && openActionMenu.id === chap.id"
                      @click.stop
                      class="absolute right-1 top-[calc(100%+4px)] z-50 w-44 bg-white rounded-xl shadow-xl border border-gray-200/90 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        @click="togglePinChapter(chap.id)"
                        class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                      >
                        <Icon
                          name="star"
                          size="15"
                          :class="isChapterPinned(chap.id) ? 'text-amber-500' : 'text-gray-400'"
                        />
                        <span class="font-medium">{{
                          isChapterPinned(chap.id) ? 'Bỏ ghim' : 'Ghim lên đầu'
                        }}</span>
                      </button>
                      <button
                        type="button"
                        @click="startRename('chapter', chap.id, chap.name)"
                        class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 hover:bg-gray-50"
                      >
                        <Icon name="edit" size="15" class="text-gray-400" />
                        <span class="font-medium">Đổi tên</span>
                      </button>
                      <div class="my-1 border-t border-gray-100"></div>
                      <button
                        type="button"
                        @click="promptDeleteChapter(chap, subject.name)"
                        class="w-full flex items-center gap-2.5 px-3 py-2 text-left text-red-600 hover:bg-red-50"
                      >
                        <Icon name="trash" size="15" class="text-red-500" />
                        <span class="font-medium">Xóa chương</span>
                      </button>
                    </div>
                  </div>
                  <div
                    v-if="
                      inlineAddingTarget?.scope === 'mobile' &&
                      inlineAddingTarget.subject === subject.name
                    "
                    @click.stop
                    class="flex items-center gap-1 px-2 py-1 rounded-lg bg-primary/5 border border-primary/25"
                  >
                    <input
                      v-focus
                      v-model="inlineChapterName"
                      type="text"
                      placeholder="Nhập tên chương..."
                      @keydown="handleInlineChapterKeydown($event, subject.name)"
                      @blur="handleInlineChapterBlur(subject.name)"
                      class="w-full min-w-0 bg-transparent border-0 p-0 text-xs font-medium text-gray-800 placeholder:text-gray-400 outline-none focus:outline-none focus:ring-0 shadow-none"
                    />
                    <button
                      type="button"
                      @mousedown.prevent
                      @click="commitInlineChapter(subject.name)"
                      class="w-5 h-5 inline-flex items-center justify-center rounded text-emerald-600 hover:bg-emerald-100 shrink-0 cursor-pointer"
                      title="Lưu chương"
                    >
                      <Icon name="check" size="13" />
                    </button>
                    <button
                      type="button"
                      @mousedown.prevent
                      @click="cancelInlineChapter"
                      class="w-5 h-5 inline-flex items-center justify-center rounded text-gray-400 hover:bg-gray-200 shrink-0 cursor-pointer"
                      title="Hủy"
                    >
                      <Icon name="x" size="13" />
                    </button>
                  </div>
                  <button
                    v-else
                    type="button"
                    @click.stop="startInlineAddChapter(subject.name, 'mobile')"
                    class="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-primary/80 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                  >
                    <Icon name="plus" size="13" />
                    <span>Thêm chương mới</span>
                  </button>
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Main Content Area (Right) -->
    <div class="flex-1 h-full overflow-hidden flex flex-col">
      <!-- Main Header -->
      <div
        class="w-full md:h-20 bg-white px-4 py-3 md:py-0 sm:px-6 border-b border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 sm:gap-4 shrink-0"
      >
        <div class="flex flex-col gap-0.5 min-w-0">
          <div class="flex items-center gap-2">
            <!-- Mobile drawer trigger button -->
            <button
              type="button"
              @click="isOpenMobileSidebar = true"
              class="md:hidden p-1.5 -ml-1 text-gray-600 hover:text-secondary rounded-lg hover:bg-gray-100 transition-colors"
              title="Danh mục câu hỏi"
            >
              <Icon name="folder" size="22" />
            </button>
            <span class="text-lg lg:text-xl font-bold text-primary-bg truncate">
              {{ activeBankScope === 'shared' ? 'Kho chia sẻ câu hỏi' : 'Ngân hàng câu hỏi' }}
            </span>
          </div>
          <p class="text-xs sm:text-sm text-gray-500 truncate">
            Tổng số câu hỏi:
            <span class="font-semibold text-primary">{{ filteredQuestions.length }}</span>
            <span v-if="activeBankScope === 'mine' && selectedSubject" class="text-secondary font-medium">
              • {{ selectedSubject }}</span
            >
            <span v-if="activeBankScope === 'mine' && selectedChapter" class="text-gray-700 font-medium">
              • {{ selectedChapter }}</span
            >
            <span v-if="activeBankScope === 'shared' && activeSharedSubject" class="text-emerald-700 font-medium">
              • {{ activeSharedSubject.name }} ({{ activeSharedSubject.authorName }})</span
            >
            <span v-if="activeBankScope === 'shared' && activeSharedChapter" class="text-gray-700 font-medium">
              • {{ activeSharedChapter.name }}</span
            >
          </p>
        </div>

        <div
          v-if="activeBankScope === 'mine'"
          class="w-full sm:w-auto shrink-0"
        >
          <Button
            icon="plus"
            class="w-full sm:w-auto text-xs sm:text-sm py-2 sm:py-2.5 cursor-pointer"
            @click="openAddQuestionModal"
          >
            Thêm câu hỏi
          </Button>
        </div>
        <div
          v-else-if="activeSharedSubject && !activeSharedSubject.isOwn"
          class="w-full sm:w-auto flex flex-wrap items-center gap-2 shrink-0"
        >
          <Button
            v-if="activeSharedChapter && (activeSharedChapter.questionCount ?? 0) > 0"
            variant="primary"
            icon="download"
            class="w-full sm:w-auto text-xs sm:text-sm py-2 sm:py-2.5 cursor-pointer"
            @click="openCloneChapterModal(activeSharedSubject, activeSharedChapter)"
          >
            Lưu cả chương ({{ activeSharedChapter.questionCount }} câu)
          </Button>
          <Button
            v-else-if="!activeSharedChapter && activeSharedSubject.questionCount > 0"
            variant="primary"
            icon="download"
            class="w-full sm:w-auto text-xs sm:text-sm py-2 sm:py-2.5 cursor-pointer"
            @click="openCloneSubjectModal(activeSharedSubject)"
          >
            Lưu cả kho môn này ({{ activeSharedSubject.questionCount }} câu)
          </Button>
        </div>
      </div>

      <!-- Scrollable Questions Container -->
      <div class="overflow-y-auto custom-scrollbar px-3 py-3 sm:px-6 sm:py-4 flex-1">
        <!-- Toolbar Actions: Search, Chapter Filter (when subject selected), Level Filter, Reload -->
        <div class="w-full flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <!-- Search input -->
          <Search
            v-model="searchQuery"
            class="flex-1 min-w-[200px]"
            placeholder="Tìm theo nội dung, môn học, chương..."
          />

          <div class="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <!-- Chapter Filter Dropdown (when subject is selected in mine or shared) -->
            <DropdownFilter
              v-if="activeBankScope === 'mine' && selectedSubject"
              class="flex-1 sm:w-48 lg:w-56 shrink-0 min-w-0"
              icon="folder"
              v-model="selectedChapterFilterModel"
              :list="chapterFilterOptions"
            />
            <DropdownFilter
              v-else-if="activeBankScope === 'shared' && activeSharedSubject"
              class="flex-1 sm:w-48 lg:w-56 shrink-0 min-w-0"
              icon="folder"
              v-model="selectedSharedChapterFilterModel"
              :list="sharedChapterFilterOptions"
            />

            <!-- Level filter dropdown -->
            <DropdownFilter
              class="flex-1 sm:w-44 lg:w-52 shrink-0 min-w-0"
              icon="tachometer"
              v-model="selectedSort"
              :list="listSort"
            />

            <!-- Mobile drawer shortcut button -->
            <Button
              variant="secondary"
              custom-class="md:hidden w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center cursor-pointer"
              @click="isOpenMobileSidebar = true"
              title="Danh mục môn học"
            >
              <Icon name="folder" size="20" />
            </Button>

            <!-- Reload button -->
            <Button
              variant="secondary"
              custom-class="w-[42px] h-[42px] p-0 shrink-0 mt-2 flex items-center justify-center cursor-pointer"
              @click="resetFilter"
              title="Tải lại"
            >
              <Icon name="reload" size="18" />
            </Button>
          </div>
        </div>

        <!-- Active Filter Badges (Subject & Chapter) -->
        <div
          v-if="
            (activeBankScope === 'mine' && (selectedSubject || selectedChapter)) ||
            (activeBankScope === 'shared' && (activeSharedSubject || activeSharedChapter))
          "
          class="mt-3 flex flex-wrap items-center gap-2"
        >
          <span class="text-xs text-gray-500">Đang lọc:</span>
          <template v-if="activeBankScope === 'mine'">
            <div
              v-if="selectedSubject"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700"
            >
              <span>Kho: {{ selectedSubject }}</span>
              <Icon
                name="x"
                size="14"
                class="cursor-pointer hover:text-red-500 transition-colors"
                @click="selectSubject('')"
              />
            </div>
            <div
              v-if="selectedChapter"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200/80 text-slate-800"
            >
              <span>{{ selectedChapter }}</span>
              <Icon
                name="x"
                size="14"
                class="cursor-pointer hover:text-red-500 transition-colors"
                @click="selectedChapter = ''"
              />
            </div>
          </template>
          <template v-else>
            <div
              v-if="activeSharedSubject"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700"
            >
              <span>Kho chia sẻ: {{ activeSharedSubject.name }}</span>
              <Icon
                name="x"
                size="14"
                class="cursor-pointer hover:text-red-500 transition-colors"
                @click="selectSharedScope(null)"
              />
            </div>
            <div
              v-if="activeSharedChapter"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200/80 text-slate-800"
            >
              <span>{{ activeSharedChapter.name }}</span>
              <Icon
                name="x"
                size="14"
                class="cursor-pointer hover:text-red-500 transition-colors"
                @click="selectedSharedChapterId = null"
              />
            </div>
          </template>
        </div>

        <!-- Result count -->
        <div class="mt-3.5 sm:mt-4 text-xs sm:text-sm text-gray-500 font-medium">
          Hiển thị {{ filteredQuestions.length }}/{{
            activeBankScope === 'shared' ? sharedQuestions.length : listQuestionBank.length
          }} câu hỏi
        </div>

        <!-- Empty State -->
        <div
          v-if="filteredQuestions.length === 0"
          class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 mt-4 shadow-sm"
        >
          <div
            class="w-12 h-12 rounded-full bg-gray-100 mx-auto flex items-center justify-center text-gray-400 mb-2"
          >
            <Icon :name="activeBankScope === 'mine' && listSubject.length === 0 ? 'folder-plus' : 'search'" size="22" />
          </div>
          <p class="text-sm font-medium text-gray-600">
            {{
              activeBankScope === 'shared'
                ? 'Chưa có câu hỏi nào trong kho chia sẻ'
                : listSubject.length === 0
                  ? 'Chưa có môn học nào trong kho của bạn'
                  : 'Không tìm thấy câu hỏi phù hợp'
            }}
          </p>
          <p class="text-xs text-gray-400 mt-1">
            {{
              activeBankScope === 'shared'
                ? 'Thử chọn môn khác hoặc bật chia sẻ kho trong mục Kho của tôi.'
                : listSubject.length === 0
                  ? 'Tạo môn học đầu tiên và thêm chương để bắt đầu.'
                  : 'Thử đổi bộ lọc hoặc thêm câu hỏi mới.'
            }}
          </p>
          <div class="flex items-center justify-center gap-2.5 mt-4">
            <template v-if="activeBankScope === 'mine' && listSubject.length === 0">
              <Button
                variant="primary"
                icon="folder-plus"
                class="text-xs cursor-pointer"
                @click="openAddSubjectModal"
                >Tạo môn học mới</Button
              >
            </template>
            <template v-else>
              <Button variant="secondary" class="text-xs cursor-pointer" @click="resetFilter"
                >Đặt lại bộ lọc</Button
              >
              <Button
                v-if="activeBankScope === 'mine'"
                variant="primary"
                icon="plus"
                class="text-xs cursor-pointer"
                @click="openAddQuestionModal"
                >Thêm câu hỏi</Button
              >
            </template>
          </div>
        </div>

        <!-- Question Cards List -->
        <div class="w-full pb-8">
          <div
            @click="handleSelectQuestion(item.id)"
            class="group p-3.5 sm:p-5 mt-3 sm:mt-4 bg-white rounded-2xl border border-gray-200 hover:shadow-md hover:border-primary/40 transition-all duration-200 cursor-pointer"
            v-for="item in filteredQuestions"
            :key="item.id"
          >
            <div class="w-full flex justify-between items-start gap-2">
              <!-- Subject, Chapter & Level Tags -->
              <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <div
                  class="flex gap-1.5 font-medium items-center text-blue-700 bg-blue-50 border border-blue-200/60 px-2.5 py-0.5 sm:py-1 rounded-full text-xs"
                >
                  <Icon name="book-open" size="13" />
                  <span>{{ item.subject }}</span>
                </div>
                <div
                  v-if="item.chapter"
                  class="flex gap-1.5 font-medium items-center text-slate-700 bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 sm:py-1 rounded-full text-xs"
                >
                  <Icon name="folder" size="13" class="text-slate-500" />
                  <span>{{ item.chapter }}</span>
                </div>
                <div
                  :class="
                    item.level === 'Dễ'
                      ? 'text-green-700 bg-green-50 border border-green-200'
                      : item.level === 'Trung bình'
                        ? 'text-yellow-700 bg-yellow-50 border border-yellow-200'
                        : item.level === 'Khó'
                          ? 'text-orange-700 bg-orange-50 border border-orange-200'
                          : 'text-red-700 bg-red-50 border border-red-200'
                  "
                  class="font-medium px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs"
                >
                  {{ item.level }}
                </div>
              </div>

              <!-- Action Icons -->
              <div
                v-if="activeBankScope === 'mine'"
                class="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-200 flex items-center gap-1 sm:gap-2 shrink-0"
                :class="item.isShared ? '!opacity-100' : ''"
              >
                <button
                  type="button"
                  @click.stop="handleToggleShareQuestion(item)"
                  :class="
                    item.isShared
                      ? 'text-emerald-600 bg-emerald-50 border border-emerald-200'
                      : 'text-gray-400 hover:text-emerald-600 hover:bg-emerald-50'
                  "
                  class="px-2 h-8 inline-flex items-center justify-center gap-1 shrink-0 rounded-lg transition-colors cursor-pointer text-xs font-semibold"
                  :title="item.isShared ? 'Đang chia sẻ lên Kho chung (bấm để tắt)' : 'Chia sẻ câu hỏi lên Kho chung'"
                >
                  <Icon name="share" size="15" />
                  <span v-if="item.isShared" class="hidden sm:inline">Đang chia sẻ</span>
                </button>
                <button
                  type="button"
                  @click.stop="openEditQuestionModal(item)"
                  class="w-8 h-8 inline-flex items-center justify-center shrink-0 text-gray-400 hover:text-secondary hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                  title="Chỉnh sửa"
                >
                  <Icon name="edit" size="18" />
                </button>
                <button
                  type="button"
                  @click.stop="handleDelete(item.id)"
                  class="w-8 h-8 inline-flex items-center justify-center shrink-0 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  title="Xóa"
                >
                  <Icon name="trash" size="18" />
                </button>
              </div>
              <div v-else class="flex items-center gap-2 shrink-0">
                <span
                  v-if="item.authorName"
                  :class="
                    item.isOwn
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-gray-100 text-gray-600'
                  "
                  class="inline-flex items-center px-2 py-1 rounded-lg text-[11px] font-medium"
                >
                  {{ item.isOwn ? 'Của bạn' : `GV: ${item.authorName}` }}
                </span>
                <span
                  v-if="!item.isOwn && item.isAlreadySaved"
                  class="inline-flex items-center px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold"
                >
                  Đã lưu
                </span>
                <button
                  v-if="item.isOwn"
                  type="button"
                  @click.stop="handleToggleShareQuestion(item)"
                  class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-red-50 hover:text-red-600 text-xs font-semibold transition-all cursor-pointer"
                >
                  <span>Ngừng chia sẻ</span>
                </button>
                <template v-else>
                  <button
                    type="button"
                    @click.stop="openReportSharedQuestion(item)"
                    class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/80 text-amber-700 hover:bg-amber-100 text-xs font-semibold transition-all cursor-pointer"
                    title="Báo lỗi câu hỏi / sai đáp án cho tác giả hoặc Admin"
                  >
                    <Icon name="flag" size="13" />
                    <span class="hidden sm:inline">Báo lỗi</span>
                  </button>
                  <button
                    type="button"
                    @click.stop="openCloneModal(item.id)"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white hover:brightness-110 text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                  >
                    <Icon name="download" size="14" color="white" />
                    <span>{{ item.isAlreadySaved ? 'Lưu thêm' : 'Lưu về kho' }}</span>
                  </button>
                </template>
              </div>
            </div>

            <!-- Question name & content -->
            <div class="mt-2.5 text-sm sm:text-base text-black/85 font-medium leading-snug">
              <span class="font-bold text-primary">{{ item.name }}:</span> {{ item.content }}
            </div>

            <!-- Tap hint -->
            <div class="mt-2 flex items-center gap-1 text-[11px] sm:text-xs text-gray-400">
              <Icon name="info-circle" size="14" />
              <span>{{
                selectedQuestion.includes(item.id) ? 'Thu gọn đáp án' : 'Xem các đáp án'
              }}</span>
            </div>

            <!-- Expanded Answers -->
            <div
              v-if="selectedQuestion.includes(item.id)"
              class="mt-3 pt-3 border-t border-gray-100 space-y-2"
            >
              <div
                v-for="(answer, aIdx) in item.answers"
                :key="answer.id"
                :class="
                  answer.isCorrect
                    ? 'bg-green-50/80 border-green-300 text-green-900 font-medium'
                    : 'bg-gray-50 border-gray-200 text-gray-700'
                "
                class="text-xs sm:text-sm p-2.5 rounded-xl border flex items-center gap-2.5 transition-all"
              >
                <span
                  :class="
                    answer.isCorrect
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-200 text-gray-600 font-bold'
                  "
                  class="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-bold"
                >
                  {{ ['A', 'B', 'C', 'D'][aIdx] || aIdx + 1 }}
                </span>
                <span class="flex-1">{{ answer.text }}</span>
                <span v-if="answer.isCorrect" class="text-xs text-green-600 font-bold shrink-0"
                  >Đáp án đúng</span
                >
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Confirm Delete Popup (Question / Subject / Chapter) -->
    <PopupConfirm
      v-model="isOpenPopupConfirm"
      variant="warning"
      :message="confirmDeleteMessage"
      :title="confirmDeleteTitle"
      @confirm="confirmDeleteAction"
    />

    <!-- Add / Edit Question Popup -->
    <Popup
      v-model="isOpenAddQuestion"
      :title="editingQuestionId ? 'Chỉnh sửa câu hỏi' : 'Thêm câu hỏi mới'"
      :desc="
        editingQuestionId
          ? 'Cập nhật môn học, chương, nội dung và đáp án'
          : addQuestionMode === 'paste'
            ? `Dán văn bản kiểu Azota/Word để tách tự động (${parsedQuestions.length} câu hợp lệ)`
            : `Nhập thủ công nhiều câu hỏi cùng lúc (${bulkQuestions.length} câu)`
      "
      :width="editingQuestionId ? '620px' : '900px'"
      :icon="editingQuestionId ? 'edit' : 'folder-plus'"
      :btnAcceptText="
        editingQuestionId
          ? 'Lưu thay đổi'
          : addQuestionMode === 'paste'
            ? `Lưu ${parsedQuestions.length} câu hỏi`
            : bulkQuestions.length > 1
              ? `Lưu ${bulkQuestions.length} câu hỏi`
              : 'Lưu câu hỏi'
      "
      btnAcceptIcon="save"
      @accept="saveQuestion"
    >
      <template #custom-body>
        <div class="p-4 sm:p-6 space-y-4 overflow-y-auto custom-scrollbar max-h-[70vh]">
          <!-- Mode Tabs (chỉ hiện khi Thêm mới) -->
          <div
            v-if="editingQuestionId === null"
            class="flex items-center gap-1.5 p-1 rounded-xl bg-gray-100 w-fit"
          >
            <button
              type="button"
              @click="addQuestionMode = 'manual'"
              :class="
                addQuestionMode === 'manual'
                  ? 'bg-white text-primary shadow-xs font-bold'
                  : 'text-gray-600 hover:text-gray-900 font-medium'
              "
              class="px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Icon name="edit" size="14" />
              <span>Nhập thủ công</span>
            </button>
            <button
              type="button"
              @click="addQuestionMode = 'paste'"
              :class="
                addQuestionMode === 'paste'
                  ? 'bg-white text-primary shadow-xs font-bold'
                  : 'text-gray-600 hover:text-gray-900 font-medium'
              "
              class="px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Icon name="magic" size="14" />
              <span>Nhập văn bản hàng loạt</span>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <!-- Môn học -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-semibold uppercase tracking-wider text-black/80"
                  >Môn học <span class="text-red-500">*</span></span
                >
                <button
                  type="button"
                  @click="isOpenAddSubject = true"
                  class="text-xs font-semibold text-primary hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Icon name="plus" size="13" />
                  <span>Tạo môn mới</span>
                </button>
              </div>
              <DropdownFilter
                v-if="subjectDropdownOptions.length > 0"
                v-model="questionForm.subject"
                :list="subjectDropdownOptions"
                icon="book-mark"
              />
              <div
                v-else
                class="mt-2 p-2.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 text-xs text-amber-800 flex items-center justify-between gap-2"
              >
                <span>Chưa có môn học nào.</span>
                <button
                  type="button"
                  @click="isOpenAddSubject = true"
                  class="font-bold text-primary hover:underline cursor-pointer shrink-0"
                >
                  + Tạo môn ngay
                </button>
              </div>
            </div>

            <!-- Chương trong môn học -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-semibold uppercase tracking-wider text-black/80"
                  >Chương / Chủ đề <span class="text-red-500">*</span></span
                >
                <button
                  type="button"
                  @click="openAddChapterModal(questionForm.subject)"
                  class="text-xs font-semibold text-primary hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Icon name="plus" size="13" />
                  <span>Tạo chương mới</span>
                </button>
              </div>
              <DropdownFilter
                v-if="modalChapterOptions.length > 0"
                v-model="questionForm.chapter"
                :list="modalChapterOptions"
                icon="folder"
              />
              <div
                v-else
                class="mt-2 p-2.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 text-xs text-amber-800 flex items-center justify-between gap-2"
              >
                <span>Môn học này chưa có chương nào.</span>
                <button
                  type="button"
                  @click="openAddChapterModal(questionForm.subject)"
                  class="font-bold text-primary hover:underline cursor-pointer shrink-0"
                >
                  + Tạo chương ngay
                </button>
              </div>
            </div>
          </div>

          <!-- Chế độ 1: DÁN VĂN BẢN NHANH KIỂU AZOTA -->
          <template v-if="editingQuestionId === null && addQuestionMode === 'paste'">
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1 border-t border-gray-100">
              <!-- Cột trái: Ô dán văn bản -->
              <div class="flex flex-col gap-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold uppercase tracking-wider text-black/80">
                    Nội dung văn bản thô
                  </span>
                  <div class="flex items-center gap-2">
                    <button
                      v-if="rawPasteText"
                      type="button"
                      @click="rawPasteText = ''"
                      class="text-[11px] font-medium text-gray-500 hover:text-red-600 cursor-pointer"
                    >
                      Xóa trắng
                    </button>
                    <button
                      type="button"
                      @click="fillSampleAzotaText"
                      class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Chèn đề mẫu
                    </button>
                  </div>
                </div>

                <textarea
                  v-model="rawPasteText"
                  rows="12"
                  placeholder="Dán danh sách câu hỏi từ Word / PDF / ChatGPT vào đây...
Ví dụ:
Câu 1: [Dễ] Thủ đô của Việt Nam là gì?
*A. Hà Nội
B. TP.HCM
C. Đà Nẵng
D. Hải Phòng

Câu 2: [Trung bình] Nội dung câu hỏi...
Câu 3: [Khó] Nội dung câu hỏi...
Câu 4: [Rất khó] Nội dung câu hỏi...

(Hoặc thêm bảng 'Đáp án: 1.A 2.C...' ở cuối)"
                  class="w-full flex-1 min-h-[260px] p-3 text-xs sm:text-[13px] leading-relaxed font-mono border border-gray-300 rounded-xl bg-gray-50/60 focus:bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 resize-y"
                ></textarea>

                <div
                  class="text-[11px] text-gray-600 bg-blue-50/70 border border-blue-100 rounded-lg px-3 py-2 space-y-1 leading-relaxed"
                >
                  <div>
                    <strong>Đáp án đúng:</strong> Đặt
                    <code class="text-primary font-bold">*</code> trước đáp án (<code
                      class="text-primary font-bold"
                      >*A.</code
                    >) hoặc ghi bảng <code class="text-primary font-bold">Đáp án: 1.A 2.B</code> ở
                    cuối.
                  </div>
                  <div class="flex flex-wrap items-center gap-1">
                    <strong>Định dạng mức độ:</strong>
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
                    <span class="text-gray-500"
                      >(VD: <code class="text-primary font-semibold">Câu 1: [Khó] ...</code>)</span
                    >
                  </div>
                </div>
              </div>

              <!-- Cột phải: Xem trước (Preview) -->
              <div class="flex flex-col gap-2 min-w-0">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold uppercase tracking-wider text-black/80">
                    Xem trước ({{ parsedQuestions.length }} câu nhận diện được)
                  </span>
                  <span
                    v-if="parseWarnings.length > 0"
                    class="text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full"
                  >
                    {{ parseWarnings.length }} cảnh báo
                  </span>
                </div>

                <div
                  v-if="parseWarnings.length > 0"
                  class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 space-y-0.5 max-h-24 overflow-y-auto"
                >
                  <div v-for="(w, wIdx) in parseWarnings" :key="wIdx">• {{ w }}</div>
                </div>

                <div
                  v-if="parsedQuestions.length === 0"
                  class="flex-1 min-h-[260px] rounded-xl border border-dashed border-gray-300 bg-gray-50/50 flex flex-col items-center justify-center p-6 text-center text-gray-400"
                >
                  <Icon name="document" size="28" class="mb-2 text-gray-300" />
                  <p class="text-xs font-medium text-gray-500">Chưa có câu hỏi nào được bóc tách</p>
                  <p class="text-[11px] text-gray-400 mt-1">
                    Hãy dán đề thi vào khung bên trái hoặc bấm "Chèn đề mẫu" để xem thử
                  </p>
                </div>

                <div v-else class="flex-1 min-h-[260px] lg:relative">
                  <div
                    class="max-h-[340px] lg:max-h-none lg:absolute lg:inset-0 overflow-y-auto custom-scrollbar space-y-2.5 pr-1"
                  >
                    <div
                      v-for="(pq, pIdx) in parsedQuestions"
                      :key="pq.localId"
                      class="p-3 rounded-xl border bg-white space-y-2"
                      :class="
                        pq.hasExplicitCorrect
                          ? 'border-gray-200'
                          : 'border-amber-300 bg-amber-50/20'
                      "
                    >
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5">
                          <span
                            class="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-bold"
                          >
                            Câu {{ pIdx + 1 }}
                          </span>
                          <span
                            v-if="!pq.hasExplicitCorrect"
                            class="text-[10px] font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded"
                            title="Chưa có dấu * hoặc bảng đáp án, mặc định chọn A"
                          >
                            Chưa đánh dấu đúng
                          </span>
                        </div>
                        <div class="flex items-center gap-1">
                          <DropdownFilter
                            v-model="pq.level"
                            :list="levelDropdownOptions"
                            button-class="mt-0 px-1.5 py-0.5 rounded-md bg-gray-50 border-gray-200 gap-1"
                            text-class="text-[11px] font-medium text-gray-700"
                            menu-class="!min-w-[125px] text-xs"
                            :icon-size="12"
                          />
                        </div>
                      </div>

                      <p class="text-xs font-medium text-gray-800 leading-snug">{{ pq.content }}</p>

                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <button
                          v-for="(ans, aIdx) in pq.answers"
                          :key="ans.id"
                          type="button"
                          @click="setParsedCorrectAnswer(pIdx, ans.id)"
                          :class="
                            ans.isCorrect
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                              : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                          "
                          class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left text-[11px] transition-colors cursor-pointer"
                          title="Click để chọn đáp án đúng"
                        >
                          <span
                            :class="
                              ans.isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-gray-200 text-gray-700'
                            "
                            class="w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0"
                          >
                            {{ ['A', 'B', 'C', 'D'][aIdx] }}
                          </span>
                          <span class="truncate">{{ ans.text }}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- Chế độ 2: SỬA 1 câu hỏi -->
          <template v-else-if="editingQuestionId !== null">
            <div>
              <span class="text-xs font-semibold uppercase tracking-wider text-black/80 block mb-1"
                >Mức độ <span class="text-red-500">*</span></span
              >
              <DropdownFilter
                v-model="questionForm.level"
                :list="levelDropdownOptions"
                icon="tachometer"
              />
            </div>

            <!-- Nội dung câu hỏi -->
            <div>
              <span
                class="text-xs font-semibold uppercase tracking-wider text-black/80 block mb-1.5"
                >Nội dung câu hỏi <span class="text-red-500">*</span></span
              >
              <textarea
                v-model="questionForm.content"
                rows="3"
                class="w-full outline-none p-3 text-xs sm:text-sm border border-gray-300 rounded-xl bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 resize-y"
                placeholder="Nhập nội dung câu hỏi..."
              ></textarea>
            </div>

            <!-- 4 Phương án trả lời -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-black/80"
                  >Các đáp án <span class="text-red-500">*</span></span
                >
                <span class="text-[11px] text-gray-500"
                  >Click chữ cái A/B/C/D để đặt làm đáp án đúng</span
                >
              </div>
              <div class="space-y-2">
                <div
                  v-for="(ans, idx) in questionForm.answers"
                  :key="ans.id"
                  :class="[
                    'flex items-center gap-2.5 p-2 rounded-xl border transition-all',
                    ans.isCorrect
                      ? 'border-emerald-400 bg-emerald-50/40'
                      : 'border-gray-200 bg-white',
                  ]"
                >
                  <button
                    type="button"
                    @click="setCorrectAnswer(ans.id)"
                    :class="[
                      'w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                      ans.isCorrect
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                    ]"
                    title="Đặt làm đáp án đúng"
                  >
                    {{ ['A', 'B', 'C', 'D'][idx] }}
                  </button>
                  <input
                    v-model="ans.text"
                    type="text"
                    :placeholder="`Nhập đáp án ${['A', 'B', 'C', 'D'][idx]}...`"
                    class="flex-1 min-w-0 text-xs sm:text-sm bg-transparent outline-none text-gray-800 py-1"
                  />
                  <span
                    v-if="ans.isCorrect"
                    class="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0"
                  >
                    Đúng
                  </span>
                </div>
              </div>
            </div>
          </template>

          <!-- Chế độ THÊM HÀNG LOẠT câu hỏi -->
          <template v-else>
            <div class="flex items-center justify-between pt-1 border-t border-gray-100">
              <div class="text-xs font-semibold uppercase tracking-wider text-black/80">
                Danh sách câu hỏi cần thêm ({{ bulkQuestions.length }})
              </div>
              <button
                type="button"
                @click="addBulkQuestionItem"
                class="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:bg-primary/10 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Icon name="plus" size="14" />
                <span>Thêm câu hỏi</span>
              </button>
            </div>

            <div class="space-y-4">
              <div
                v-for="(qItem, qIdx) in bulkQuestions"
                :key="qItem.localId"
                class="p-3.5 sm:p-4 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span
                      class="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-bold"
                    >
                      Câu {{ qIdx + 1 }}
                    </span>
                    <div class="flex items-center gap-1">
                      <button
                        v-for="lvl in levelDropdownOptions"
                        :key="lvl.key"
                        type="button"
                        @click="qItem.level = lvl.key"
                        :class="
                          qItem.level === lvl.key
                            ? 'bg-primary text-white border-primary'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                        "
                        class="px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        {{ lvl.name }}
                      </button>
                    </div>
                  </div>
                  <div class="flex items-center gap-1">
                    <button
                      type="button"
                      @click="duplicateBulkQuestionItem(qIdx)"
                      class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-primary hover:bg-white transition-colors cursor-pointer"
                      title="Nhân bản câu hỏi này"
                    >
                      <Icon name="copy" size="15" />
                    </button>
                    <button
                      v-if="bulkQuestions.length > 1"
                      type="button"
                      @click="removeBulkQuestionItem(qIdx)"
                      class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Xóa câu hỏi này"
                    >
                      <Icon name="trash" size="15" />
                    </button>
                  </div>
                </div>

                <textarea
                  v-model="qItem.content"
                  rows="2"
                  class="w-full outline-none p-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 resize-y"
                  :placeholder="`Nhập nội dung câu hỏi ${qIdx + 1}...`"
                ></textarea>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    v-for="(ans, aIdx) in qItem.answers"
                    :key="ans.id"
                    :class="[
                      'flex items-center gap-2 p-1.5 rounded-xl border transition-all',
                      ans.isCorrect
                        ? 'border-emerald-400 bg-emerald-50/50'
                        : 'border-gray-200 bg-white',
                    ]"
                  >
                    <button
                      type="button"
                      @click="setBulkCorrectAnswer(qIdx, ans.id)"
                      :class="[
                        'w-6 h-6 rounded-md font-bold text-[11px] flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                        ans.isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                      ]"
                      title="Đặt làm đáp án đúng"
                    >
                      {{ ['A', 'B', 'C', 'D'][aIdx] }}
                    </button>
                    <input
                      v-model="ans.text"
                      type="text"
                      :placeholder="`Đáp án ${['A', 'B', 'C', 'D'][aIdx]}...`"
                      class="flex-1 min-w-0 text-xs bg-transparent outline-none text-gray-800 py-1"
                    />
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              @click="addBulkQuestionItem"
              class="w-full py-2.5 rounded-xl border-2 border-dashed border-primary/30 text-primary hover:bg-primary/5 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Icon name="plus" size="15" />
              <span>+ Thêm câu hỏi khác</span>
            </button>
          </template>
        </div>
      </template>
    </Popup>

    <!-- Add Subject Popup -->
    <Popup
      v-model="isOpenAddSubject"
      v-model:inputValue="newSubjectName"
      title="Thêm kho mới"
      desc="Tạo kho / môn học mới trong Kho của tôi. Bạn có thể bật chia sẻ bất cứ lúc nào."
      icon="folder-plus"
      labelInput="Tên kho / môn học"
      placeholder="Ví dụ: Cấu trúc dữ liệu và giải thuật"
      btnAcceptText="Thêm kho mới"
      btnAcceptIcon="plus"
      @accept="handleAddSubject"
    />

    <!-- Add Chapter Popup -->
    <Popup
      v-model="isOpenAddChapter"
      title="Tạo chương mới"
      desc="Thêm chương / chủ đề mới vào môn học."
      width="480px"
      icon="folder-plus"
      btnAcceptText="Tạo chương"
      btnAcceptIcon="plus"
      @accept="handleAddChapter"
    >
      <template #custom-body>
        <div class="p-4 sm:p-6 space-y-4">
          <div>
            <label class="text-xs font-semibold uppercase tracking-wider text-black/80 block mb-1.5">
              Thuộc môn học <span class="text-red-500">*</span>
            </label>
            <DropdownFilter
              v-model="chapterForm.subject"
              :list="chapterSubjectOptions"
              placeholder="-- Chọn môn học --"
              icon="book"
              button-class="px-3.5 py-2.5 rounded-xl h-[42px]"
              text-class="text-xs sm:text-sm font-normal text-gray-800"
            />
          </div>
          <div>
            <label class="text-xs font-semibold uppercase tracking-wider text-black/80 block mb-1.5">
              Tên chương <span class="text-red-500">*</span>
            </label>
            <input
              v-focus
              v-model="chapterForm.name"
              type="text"
              placeholder="Ví dụ: Chương 4: Học tăng cường"
              class="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
              @keyup.enter="handleAddChapter"
            />
          </div>
        </div>
      </template>
    </Popup>

    <!-- Clone Shared Question / Chapter / Subject to My Bank Popup -->
    <Popup
      v-model="isOpenCloneModal"
      :title="cloneModalTitle"
      :desc="cloneModalDesc"
      width="520px"
      icon="download"
      :btnAcceptText="isCloning ? 'Đang lưu...' : 'Lưu về kho'"
      btnAcceptIcon="download"
      @accept="confirmCloneToMyBank"
    >
      <template #custom-body>
        <div class="p-4 sm:p-6 space-y-4">
          <!-- Tóm tắt nguồn đang nhân bản (khi lưu cả môn hoặc cả chương) -->
          <div
            v-if="cloneMode !== 'single'"
            class="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 space-y-1"
          >
            <div class="font-bold flex items-center gap-1.5">
              <Icon name="book-mark" size="15" class="text-emerald-700" />
              <span>{{ cloneSourceSummaryTitle }}</span>
            </div>
            <div class="text-emerald-800">
              Tổng cộng <strong>{{ cloneTotalCandidateCount }}</strong> câu hỏi
              <span v-if="cloneAlreadySavedCount > 0">
                (trong đó <strong>{{ cloneAlreadySavedCount }}</strong> câu đã từng lưu,
                <strong>{{ cloneUnsavedCount }}</strong> câu mới)
              </span>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs font-semibold uppercase tracking-wider text-black/80">
                Môn học đích <span class="text-red-500">*</span>
              </span>
              <button
                v-if="listSubject.length > 0"
                type="button"
                @click="cloneCreateNewSubject = !cloneCreateNewSubject"
                class="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {{ cloneCreateNewSubject ? 'Chọn môn có sẵn' : '+ Tạo môn mới' }}
              </button>
            </div>
            <input
              v-if="cloneCreateNewSubject || listSubject.length === 0"
              v-model="cloneNewSubjectName"
              type="text"
              placeholder="Nhập tên môn học mới..."
              class="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            />
            <DropdownFilter
              v-else
              v-model="cloneTargetSubjectName"
              :list="subjectDropdownOptions"
              icon="book-mark"
            />
          </div>

          <!-- Tùy chọn giữ nguyên cấu trúc các chương gốc khi lưu cả Môn học -->
          <div
            v-if="cloneMode === 'subject'"
            class="p-3 rounded-xl bg-blue-50/60 border border-blue-200/80"
          >
            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                v-model="clonePreserveChapters"
                type="checkbox"
                class="mt-0.5 w-4 h-4 accent-primary cursor-pointer shrink-0"
              />
              <div class="text-xs leading-relaxed text-slate-700">
                <div class="font-semibold text-slate-900">
                  Giữ nguyên cấu trúc các chương gốc
                </div>
                <div class="text-slate-500">
                  Tự động tạo hoặc ghép đúng tên từng chương trong môn học chia sẻ sang môn học đích của bạn.
                </div>
              </div>
            </label>
          </div>

          <div v-if="!(cloneMode === 'subject' && clonePreserveChapters)">
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs font-semibold uppercase tracking-wider text-black/80">
                Chương đích <span class="text-red-500">*</span>
              </span>
              <button
                v-if="!cloneCreateNewSubject && listSubject.length > 0 && cloneChapterOptions.length > 0"
                type="button"
                @click="cloneCreateNewChapter = !cloneCreateNewChapter"
                class="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {{ cloneCreateNewChapter ? 'Chọn chương có sẵn' : '+ Tạo chương mới' }}
              </button>
            </div>
            <input
              v-if="cloneCreateNewSubject || cloneCreateNewChapter || listSubject.length === 0 || cloneChapterOptions.length === 0"
              v-model="cloneNewChapterName"
              type="text"
              placeholder="Ví dụ: Chương 1: Tổng quan"
              class="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            />
            <DropdownFilter
              v-else
              v-model="cloneTargetChapterName"
              :list="cloneChapterOptions"
              icon="folder"
            />
          </div>

          <!-- Chống trùng lặp câu hỏi đã lưu trước đó khi lưu hàng loạt -->
          <label
            v-if="cloneMode !== 'single'"
            class="flex items-center gap-2.5 pt-1 cursor-pointer select-none text-xs text-slate-700"
          >
            <input
              v-model="cloneSkipAlreadySaved"
              type="checkbox"
              class="w-4 h-4 accent-primary cursor-pointer shrink-0"
            />
            <span>Bỏ qua các câu hỏi đã lưu trước đó để tránh trùng lặp</span>
          </label>
        </div>
      </template>
    </Popup>
    <!-- Report Shared Question Modal -->
    <ReportModal
      v-model="isOpenReportSharedModal"
      sourceType="shared_bank"
      :questionId="reportingSharedQuestion?.id ?? null"
      :contextTitle="
        reportingSharedQuestion
          ? `Kho chia sẻ • ${reportingSharedQuestion.subject} (GV: ${reportingSharedQuestion.authorName || ''})`
          : 'Báo lỗi câu hỏi kho chia sẻ'
      "
      :questionPreview="reportingSharedQuestion?.content || ''"
      @submitted="(msg) => showToast('success', 'Đã gửi báo cáo', msg)"
    />
  </div>
</template>

<script lang="ts" setup>
import Button from '@/components/custom/Button.vue'
import DropdownFilter from '@/components/custom/DropdownFilter.vue'
import Icon from '@/components/custom/Icon.vue'
import Search from '@/components/custom/Search.vue'
import PopupConfirm from '@/components/custom/PopupConfirm.vue'
import Popup from '@/components/custom/Popup.vue'
import ToastMessage from '@/components/custom/ToastMessage.vue'
import ReportModal from '@/components/custom/ReportModal.vue'
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import {
  parseQuestionsFromText,
  SAMPLE_AZOTA_TEXT,
  type ParsedQuestion,
} from '@/utils/questionParser'
import {
  cloneSharedQuestionsApi,
  createBulkQuestionsApi,
  createChapterApi,
  createSubjectApi,
  deleteChapterApi,
  deleteQuestionApi,
  deleteSubjectApi,
  getQuestionBankApi,
  toggleShareQuestionApi,
  toggleShareSubjectApi,
  updateChapterApi,
  updateQuestionApi,
  updateSubjectApi,
  type ChapterDto,
  type QuestionDto,
  type SharedQuestionDto,
  type SharedSubjectDto,
  type SubjectDto,
} from '@/api/questionBank.api'

interface SubjectItem {
  id: number
  key: string
  name: string
  isShared?: boolean
}

interface ChapterItem {
  id: number
  name: string
  subjectId: number
}

interface AnswerOption {
  id: string
  text: string
  isCorrect: boolean
}

interface BankQuestion {
  id: number
  name: string
  subjectId: number
  subject: string
  chapterId: number
  chapter: string
  level: string
  type: string
  content: string
  isShared?: boolean
  isOwn?: boolean
  authorName?: string
  isAlreadySaved?: boolean
  answers: AnswerOption[]
  createdAt: string
}

// Toast state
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

const EXPANDED_SUBJECTS_KEY = 'qb_expanded_subjects'
const EXPANDED_SHARED_SUBJECTS_KEY = 'qb_expanded_shared_subjects'

const loadExpandedSubjects = (): string[] | null => {
  try {
    const raw = localStorage.getItem(EXPANDED_SUBJECTS_KEY)
    if (raw === null) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : null
  } catch {
    return null
  }
}

const loadExpandedSharedSubjectIds = (): number[] => {
  try {
    const raw = localStorage.getItem(EXPANDED_SHARED_SUBJECTS_KEY)
    if (raw === null) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(Number).filter((x) => Number.isInteger(x) && x > 0) : []
  } catch {
    return []
  }
}

// Navigation & Filters
const activeBankScope = ref<'mine' | 'shared'>('mine')
const selectedSharedSubjectId = ref<number | null>(null)
const selectedSharedChapterId = ref<number | null>(null)
const selectedSubject = ref('')
const selectedChapter = ref('')
const expandedSubjects = ref<string[]>(loadExpandedSubjects() ?? [])
const expandedSharedSubjectIds = ref<number[]>(loadExpandedSharedSubjectIds())

watch(
  expandedSharedSubjectIds,
  (val) => {
    try {
      localStorage.setItem(EXPANDED_SHARED_SUBJECTS_KEY, JSON.stringify(val))
    } catch {
      // Ignore storage quota errors
    }
  },
  { deep: true },
)

watch(
  expandedSubjects,
  (val) => {
    try {
      localStorage.setItem(EXPANDED_SUBJECTS_KEY, JSON.stringify(val))
    } catch {
      // Ignore storage quota errors
    }
  },
  { deep: true },
)
const selectedSort = ref('all')
const searchQuery = ref('')
const isOpenMobileSidebar = ref(false)
const isLoading = ref(false)
const isSubmitting = ref(false)

// Computed model for toolbar Chapter DropdownFilter
const selectedChapterFilterModel = computed({
  get: () => selectedChapter.value || 'all',
  set: (val: string) => {
    selectedChapter.value = val === 'all' ? '' : val
  },
})

// Subjects List & Chapters Map (loaded from API)
const listSubject = ref<SubjectItem[]>([])
const chapterSubjectOptions = computed(() =>
  listSubject.value.map((subj) => ({ key: subj.name, name: subj.name })),
)
const chaptersBySubject = ref<Record<string, ChapterItem[]>>({})
const listQuestionBank = ref<BankQuestion[]>([])
const sharedSubjects = ref<SharedSubjectDto[]>([])
const sharedQuestions = ref<SharedQuestionDto[]>([])

const activeSharedSubject = computed(
  () => sharedSubjects.value.find((s) => s.id === selectedSharedSubjectId.value) || null,
)

const activeSharedChapter = computed(() => {
  if (!activeSharedSubject.value || selectedSharedChapterId.value === null) return null
  return (
    activeSharedSubject.value.chapters.find((c) => c.id === selectedSharedChapterId.value) || null
  )
})

const selectedSharedChapterFilterModel = computed({
  get: () => (selectedSharedChapterId.value !== null ? String(selectedSharedChapterId.value) : 'all'),
  set: (val: string) => {
    selectedSharedChapterId.value = val === 'all' ? null : Number(val)
  },
})

const sharedChapterFilterOptions = computed(() => {
  const chaps = activeSharedSubject.value?.chapters || []
  return [
    { key: 'all', name: 'Tất cả các chương' },
    ...chaps.map((c) => ({ key: String(c.id), name: c.name })),
  ]
})

const mapQuestionDto = (dto: QuestionDto): BankQuestion => ({
  id: dto.id,
  name: 'Câu hỏi',
  subjectId: dto.subjectId,
  subject: dto.subject,
  chapterId: dto.chapterId,
  chapter: dto.chapter,
  level: dto.level,
  type: dto.type,
  content: dto.content,
  isShared: Boolean(dto.isShared),
  answers: (dto.answers || []).map((a, idx) => ({
    id: String(a.id ?? idx + 1),
    text: a.text,
    isCorrect: a.isCorrect,
  })),
  createdAt: dto.createdAt,
})

const numberedQuestions = computed<BankQuestion[]>(() => {
  const counters = new Map<string, number>()
  const numberById = new Map<number, number>()
  const asc = [...listQuestionBank.value].sort((a, b) => a.id - b.id)

  for (const q of asc) {
    const scopeKey = q.chapterId ? `c-${q.chapterId}` : `s-${q.subjectId ?? 0}`
    const nextNum = (counters.get(scopeKey) || 0) + 1
    counters.set(scopeKey, nextNum)
    numberById.set(q.id, nextNum)
  }

  return listQuestionBank.value.map((q) => ({
    ...q,
    name: `Câu hỏi ${numberById.get(q.id) ?? 1}`,
  }))
})

const fetchQuestionBank = async () => {
  isLoading.value = true
  try {
    const data = await getQuestionBankApi()
    listSubject.value = data.subjects.map((s: SubjectDto) => ({
      id: s.id,
      key: String(s.id),
      name: s.name,
      isShared: Boolean(s.isShared),
    }))
    sharedSubjects.value = data.sharedSubjects || []
    sharedQuestions.value = data.sharedQuestions || []

    const chapMap: Record<string, ChapterItem[]> = {}
    for (const s of data.subjects) {
      chapMap[s.name] = (s.chapters || []).map((c) => ({
        id: c.id,
        name: c.name,
        subjectId: c.subjectId,
      }))
    }
    chaptersBySubject.value = chapMap

    const validSubjectNames = new Set(listSubject.value.map((s) => s.name))
    const storedExpanded = loadExpandedSubjects()
    if (storedExpanded === null) {
      if (listSubject.value[0]) {
        expandedSubjects.value = [listSubject.value[0].name]
      }
    } else {
      expandedSubjects.value = storedExpanded.filter((name) => validSubjectNames.has(name))
    }

    listQuestionBank.value = (data.questions || []).map(mapQuestionDto)
  } catch (error: any) {
    showToast('error', 'Tải dữ liệu thất bại', error.message || 'Không thể tải ngân hàng câu hỏi')
  } finally {
    isLoading.value = false
  }
}

const closeActionMenu = () => {
  openActionMenu.value = null
}

onMounted(() => {
  fetchQuestionBank()
  document.addEventListener('click', closeActionMenu)
})

onUnmounted(() => {
  document.removeEventListener('click', closeActionMenu)
})

// Pinning & Notion-style 3-dot Action Menu (Subject & Chapter)
const loadPinnedIds = (storageKey: string): number[] => {
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const pinnedSubjectIds = ref<number[]>(loadPinnedIds('qb_pinned_subjects'))
const pinnedChapterIds = ref<number[]>(loadPinnedIds('qb_pinned_chapters'))
const openActionMenu = ref<{ type: 'subject' | 'chapter'; id: number } | null>(null)
const renamingTarget = ref<{ type: 'subject' | 'chapter'; id: number; oldName: string } | null>(
  null,
)
const renameInputValue = ref('')

const isSubjectPinned = (id: number) => pinnedSubjectIds.value.includes(id)
const isChapterPinned = (id: number) => pinnedChapterIds.value.includes(id)

const sortedSubjects = computed(() => {
  return [...listSubject.value].sort((a, b) => {
    const aPinned = isSubjectPinned(a.id) ? 1 : 0
    const bPinned = isSubjectPinned(b.id) ? 1 : 0
    return bPinned - aPinned
  })
})

const getSortedChaptersForSubject = (subjectName: string): ChapterItem[] => {
  const chaps = chaptersBySubject.value[subjectName] || []
  return [...chaps].sort((a, b) => {
    const aPinned = isChapterPinned(a.id) ? 1 : 0
    const bPinned = isChapterPinned(b.id) ? 1 : 0
    return bPinned - aPinned
  })
}

const toggleActionMenu = (type: 'subject' | 'chapter', id: number) => {
  if (openActionMenu.value?.type === type && openActionMenu.value.id === id) {
    openActionMenu.value = null
  } else {
    openActionMenu.value = { type, id }
  }
}

const togglePinSubject = (id: number) => {
  if (isSubjectPinned(id)) {
    pinnedSubjectIds.value = pinnedSubjectIds.value.filter((item) => item !== id)
    showToast('info', 'Đã bỏ ghim', 'Đã bỏ ghim môn học')
  } else {
    pinnedSubjectIds.value.push(id)
    showToast('success', 'Đã ghim', 'Đã ghim môn học lên đầu danh sách')
  }
  localStorage.setItem('qb_pinned_subjects', JSON.stringify(pinnedSubjectIds.value))
  openActionMenu.value = null
}

const togglePinChapter = (id: number) => {
  if (isChapterPinned(id)) {
    pinnedChapterIds.value = pinnedChapterIds.value.filter((item) => item !== id)
    showToast('info', 'Đã bỏ ghim', 'Đã bỏ ghim chương')
  } else {
    pinnedChapterIds.value.push(id)
    showToast('success', 'Đã ghim', 'Đã ghim chương lên đầu danh sách')
  }
  localStorage.setItem('qb_pinned_chapters', JSON.stringify(pinnedChapterIds.value))
  openActionMenu.value = null
}

const startRename = (type: 'subject' | 'chapter', id: number, currentName: string) => {
  openActionMenu.value = null
  renamingTarget.value = { type, id, oldName: currentName }
  renameInputValue.value = currentName
}

const cancelRename = () => {
  renamingTarget.value = null
  renameInputValue.value = ''
}

const commitRename = async () => {
  const target = renamingTarget.value
  if (!target) return
  const newName = renameInputValue.value.trim()
  cancelRename()

  if (!newName || newName === target.oldName) return

  try {
    if (target.type === 'subject') {
      const updated = await updateSubjectApi(target.id, newName)
      const subj = listSubject.value.find((s) => s.id === target.id)
      if (subj) subj.name = updated.name
      const oldChapters = chaptersBySubject.value[target.oldName]
      if (oldChapters) {
        chaptersBySubject.value[updated.name] = oldChapters
        delete chaptersBySubject.value[target.oldName]
      }
      expandedSubjects.value = expandedSubjects.value.map((s) =>
        s === target.oldName ? updated.name : s,
      )
      if (selectedSubject.value === target.oldName) {
        selectedSubject.value = updated.name
      }
      listQuestionBank.value.forEach((q) => {
        if (q.subjectId === target.id) q.subject = updated.name
      })
      showToast('success', 'Đã đổi tên', `Đã đổi tên môn học thành "${updated.name}"`)
    } else {
      const updated = await updateChapterApi(target.id, newName)
      for (const chaps of Object.values(chaptersBySubject.value)) {
        const chap = chaps.find((c) => c.id === target.id)
        if (chap) {
          chap.name = updated.name
          break
        }
      }
      if (selectedChapter.value === target.oldName) {
        selectedChapter.value = updated.name
      }
      listQuestionBank.value.forEach((q) => {
        if (q.chapterId === target.id) q.chapter = updated.name
      })
      showToast('success', 'Đã đổi tên', `Đã đổi tên chương thành "${updated.name}"`)
    }
  } catch (error: any) {
    showToast('error', 'Đổi tên thất bại', error.message || 'Không thể đổi tên')
  }
}

const handleRenameKeydown = (e: KeyboardEvent) => {
  if (e.isComposing) return
  if (e.key === 'Enter') {
    e.preventDefault()
    commitRename()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelRename()
  }
}

const subjectDropdownOptions = computed(() =>
  listSubject.value.map((s) => ({
    key: s.name,
    name: s.name,
  })),
)

const getChaptersForSubject = (subjectName: string): ChapterItem[] => {
  return chaptersBySubject.value[subjectName] || []
}

const chapterFilterOptions = computed(() => {
  const chaps = getChaptersForSubject(selectedSubject.value)
  return [
    { key: 'all', name: 'Tất cả các chương' },
    ...chaps.map((c) => ({ key: c.name, name: c.name })),
  ]
})

const listSort = [
  { key: 'all', name: 'Tất cả mức độ' },
  { key: 'Dễ', name: 'Dễ' },
  { key: 'Trung bình', name: 'Trung bình' },
  { key: 'Khó', name: 'Khó' },
  { key: 'Rất khó', name: 'Rất khó' },
]

const levelDropdownOptions = listSort.slice(1)

// Sidebar & Tree Helpers
const getSubjectQuestionCount = (subjectName: string) => {
  return listQuestionBank.value.filter((q) => q.subject === subjectName).length
}

const getChapterQuestionCount = (subjectName: string, chapterName: string) => {
  return listQuestionBank.value.filter(
    (q) => q.subject === subjectName && q.chapter === chapterName,
  ).length
}

const selectSubject = (name: string) => {
  activeBankScope.value = 'mine'
  selectedSharedSubjectId.value = null
  selectedSharedChapterId.value = null
  selectedSubject.value = name
  selectedChapter.value = ''
}

const selectSharedScope = (subjectId: number | null) => {
  activeBankScope.value = 'shared'
  selectedSharedSubjectId.value = subjectId
  selectedSharedChapterId.value = null
  selectedSubject.value = ''
  selectedChapter.value = ''
}

const toggleOrSelectSharedSubject = (subjectId: number) => {
  activeBankScope.value = 'shared'
  selectedSubject.value = ''
  selectedChapter.value = ''
  if (selectedSharedSubjectId.value === subjectId) {
    if (expandedSharedSubjectIds.value.includes(subjectId)) {
      expandedSharedSubjectIds.value = expandedSharedSubjectIds.value.filter((id) => id !== subjectId)
    } else {
      expandedSharedSubjectIds.value.push(subjectId)
    }
    selectedSharedChapterId.value = null
  } else {
    selectedSharedSubjectId.value = subjectId
    selectedSharedChapterId.value = null
    if (!expandedSharedSubjectIds.value.includes(subjectId)) {
      expandedSharedSubjectIds.value.push(subjectId)
    }
  }
}

const selectSharedChapter = (subjectId: number, chapterId: number) => {
  activeBankScope.value = 'shared'
  selectedSubject.value = ''
  selectedChapter.value = ''
  selectedSharedSubjectId.value = subjectId
  selectedSharedChapterId.value = chapterId
  if (!expandedSharedSubjectIds.value.includes(subjectId)) {
    expandedSharedSubjectIds.value.push(subjectId)
  }
}

const selectMobileSharedChapter = (subjectId: number, chapterId: number) => {
  selectSharedChapter(subjectId, chapterId)
  isOpenMobileSidebar.value = false
}

const toggleOrSelectSubject = (name: string) => {
  activeBankScope.value = 'mine'
  selectedSharedSubjectId.value = null
  selectedSharedChapterId.value = null
  if (selectedSubject.value === name) {
    // Toggle collapse/expand when clicking already-selected subject
    if (expandedSubjects.value.includes(name)) {
      expandedSubjects.value = expandedSubjects.value.filter((s) => s !== name)
    } else {
      expandedSubjects.value.push(name)
    }
    selectedChapter.value = ''
  } else {
    selectedSubject.value = name
    selectedChapter.value = ''
    if (!expandedSubjects.value.includes(name)) {
      expandedSubjects.value.push(name)
    }
  }
}

const selectChapter = (subjectName: string, chapterName: string) => {
  activeBankScope.value = 'mine'
  selectedSharedSubjectId.value = null
  selectedSharedChapterId.value = null
  selectedSubject.value = subjectName
  selectedChapter.value = chapterName
  if (!expandedSubjects.value.includes(subjectName)) {
    expandedSubjects.value.push(subjectName)
  }
}

const selectMobileSubject = (name: string) => {
  selectSubject(name)
  isOpenMobileSidebar.value = false
}

const selectMobileChapter = (subjectName: string, chapterName: string) => {
  selectChapter(subjectName, chapterName)
  isOpenMobileSidebar.value = false
}

const resetFilter = () => {
  selectedSubject.value = ''
  selectedChapter.value = ''
  selectedSharedSubjectId.value = null
  selectedSharedChapterId.value = null
  selectedSort.value = 'all'
  searchQuery.value = ''
  fetchQuestionBank()
}

// Filtering Computed
const filteredQuestions = computed<BankQuestion[]>(() => {
  if (activeBankScope.value === 'shared') {
    const counters = new Map<string, number>()
    const numberById = new Map<number, number>()
    const asc = [...sharedQuestions.value].sort((a, b) => a.id - b.id)
    for (const q of asc) {
      const scopeKey = q.chapterId ? `c-${q.chapterId}` : `s-${q.subjectId ?? 0}`
      const nextNum = (counters.get(scopeKey) || 0) + 1
      counters.set(scopeKey, nextNum)
      numberById.set(q.id, nextNum)
    }

    const baseShared = sharedQuestions.value.filter((item) => {
      if (selectedSharedSubjectId.value !== null && item.subjectId !== selectedSharedSubjectId.value) {
        return false
      }
      if (selectedSharedChapterId.value !== null && item.chapterId !== selectedSharedChapterId.value) {
        return false
      }
      if (selectedSort.value && selectedSort.value !== 'all' && item.level !== selectedSort.value) {
        return false
      }
      if (searchQuery.value.trim()) {
        const q = searchQuery.value.toLowerCase().trim()
        const matchContent = item.content.toLowerCase().includes(q)
        const matchSubject = item.subject.toLowerCase().includes(q)
        const matchChapter = (item.chapter || '').toLowerCase().includes(q)
        const matchAuthor = (item.authorName || '').toLowerCase().includes(q)
        if (!matchContent && !matchSubject && !matchChapter && !matchAuthor) {
          return false
        }
      }
      return true
    })

    return baseShared.map((item) => ({
      id: item.id,
      name: `Câu hỏi ${numberById.get(item.id) ?? 1}`,
      subjectId: item.subjectId,
      subject: item.subject,
      chapterId: item.chapterId,
      chapter: item.chapter,
      level: item.level,
      type: item.type,
      content: item.content,
      isShared: true,
      isOwn: Boolean(item.isOwn),
      authorName: item.authorName,
      isAlreadySaved: item.isAlreadySaved,
      answers: (item.answers || []).map((a, aIdx) => ({
        id: String(a.id ?? aIdx + 1),
        text: a.text,
        isCorrect: a.isCorrect,
      })),
      createdAt: item.createdAt,
    }))
  }

  return numberedQuestions.value.filter((item) => {
    if (selectedSubject.value && item.subject !== selectedSubject.value) {
      return false
    }
    if (selectedChapter.value && item.chapter !== selectedChapter.value) {
      return false
    }
    if (selectedSort.value && selectedSort.value !== 'all') {
      if (item.level !== selectedSort.value) {
        return false
      }
    }
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase().trim()
      const matchName = item.name.toLowerCase().includes(q)
      const matchContent = item.content.toLowerCase().includes(q)
      const matchSubject = item.subject.toLowerCase().includes(q)
      const matchChapter = (item.chapter || '').toLowerCase().includes(q)
      if (!matchName && !matchContent && !matchSubject && !matchChapter) {
        return false
      }
    }
    return true
  })
})

// Share Subject / Question & Clone Shared Questions
const handleToggleShareSubject = async (subject: SubjectItem) => {
  openActionMenu.value = null
  try {
    const res = await toggleShareSubjectApi(subject.id, !subject.isShared)
    showToast('success', 'Thành công', res.message)
    await fetchQuestionBank()
  } catch (error: any) {
    showToast('error', 'Thao tác thất bại', error.message || 'Không thể cập nhật chia sẻ môn học')
  }
}

const handleToggleShareQuestion = async (item: BankQuestion) => {
  try {
    const res = await toggleShareQuestionApi(item.id, !item.isShared)
    showToast('success', 'Thành công', res.message)
    await fetchQuestionBank()
  } catch (error: any) {
    showToast('error', 'Thao tác thất bại', error.message || 'Không thể cập nhật chia sẻ câu hỏi')
  }
}

const isOpenCloneModal = ref(false)
const isOpenReportSharedModal = ref(false)
const reportingSharedQuestion = ref<BankQuestion | null>(null)

const openReportSharedQuestion = (item: BankQuestion) => {
  reportingSharedQuestion.value = item
  isOpenReportSharedModal.value = true
}
const cloningQuestionIds = ref<number[]>([])
const cloneMode = ref<'single' | 'chapter' | 'subject'>('single')
const cloneSourceSubject = ref<SharedSubjectDto | null>(null)
const cloneSourceChapter = ref<ChapterDto | null>(null)
const clonePreserveChapters = ref(true)
const cloneSkipAlreadySaved = ref(true)
const isCloning = ref(false)
const cloneCreateNewSubject = ref(false)
const cloneCreateNewChapter = ref(false)
const cloneTargetSubjectName = ref('')
const cloneTargetChapterName = ref('')
const cloneNewSubjectName = ref('')
const cloneNewChapterName = ref('')

const cloneModalTitle = computed(() => {
  if (cloneMode.value === 'subject') return 'Lưu cả kho môn học về kho của tôi'
  if (cloneMode.value === 'chapter') return 'Lưu cả chương về kho của tôi'
  return 'Lưu câu hỏi về kho của tôi'
})

const cloneModalDesc = computed(() => {
  if (cloneMode.value === 'subject') {
    return 'Nhân bản toàn bộ câu hỏi trong môn học chia sẻ sang kho cá nhân của bạn.'
  }
  if (cloneMode.value === 'chapter') {
    return 'Nhân bản toàn bộ câu hỏi trong chương chia sẻ sang kho cá nhân của bạn.'
  }
  return 'Chọn môn học và chương đích để nhân bản câu hỏi từ kho chia sẻ về kho cá nhân.'
})

const cloneSourceSummaryTitle = computed(() => {
  if (cloneMode.value === 'subject' && cloneSourceSubject.value) {
    return `Môn: ${cloneSourceSubject.value.name} (${cloneSourceSubject.value.chapters.length} chương • GV: ${cloneSourceSubject.value.authorName})`
  }
  if (cloneMode.value === 'chapter' && cloneSourceSubject.value && cloneSourceChapter.value) {
    return `${cloneSourceSubject.value.name} › ${cloneSourceChapter.value.name} (GV: ${cloneSourceSubject.value.authorName})`
  }
  return ''
})

const cloneCandidateQuestions = computed(() => {
  if (cloneMode.value === 'subject' && cloneSourceSubject.value) {
    return sharedQuestions.value.filter(
      (q) => !q.isOwn && q.subjectId === cloneSourceSubject.value!.id,
    )
  }
  if (cloneMode.value === 'chapter' && cloneSourceSubject.value && cloneSourceChapter.value) {
    return sharedQuestions.value.filter(
      (q) =>
        !q.isOwn &&
        q.subjectId === cloneSourceSubject.value!.id &&
        q.chapterId === cloneSourceChapter.value!.id,
    )
  }
  return sharedQuestions.value.filter((q) => cloningQuestionIds.value.includes(q.id))
})

const cloneTotalCandidateCount = computed(() => cloneCandidateQuestions.value.length)
const cloneAlreadySavedCount = computed(
  () => cloneCandidateQuestions.value.filter((q) => q.isAlreadySaved).length,
)
const cloneUnsavedCount = computed(
  () => cloneTotalCandidateCount.value - cloneAlreadySavedCount.value,
)

const cloneChapterOptions = computed(() => {
  const chaps = getChaptersForSubject(cloneTargetSubjectName.value)
  return chaps.map((c) => ({ key: c.name, name: c.name }))
})

watch(cloneTargetSubjectName, (subjName) => {
  const chaps = getChaptersForSubject(subjName)
  if (!chaps.some((c) => c.name === cloneTargetChapterName.value)) {
    cloneTargetChapterName.value = chaps[0]?.name || ''
  }
})

const openCloneModal = (questionId: number) => {
  cloneMode.value = 'single'
  cloneSourceSubject.value = null
  cloneSourceChapter.value = null
  clonePreserveChapters.value = false
  cloneSkipAlreadySaved.value = false
  cloningQuestionIds.value = [questionId]
  cloneCreateNewSubject.value = listSubject.value.length === 0
  cloneCreateNewChapter.value = false
  cloneTargetSubjectName.value = listSubject.value[0]?.name || ''
  const firstChaps = getChaptersForSubject(cloneTargetSubjectName.value)
  cloneTargetChapterName.value = firstChaps[0]?.name || ''
  cloneNewSubjectName.value = ''
  cloneNewChapterName.value = ''
  isOpenCloneModal.value = true
}

const openCloneSubjectModal = (shSubj: SharedSubjectDto) => {
  if (shSubj.isOwn) return
  cloneMode.value = 'subject'
  cloneSourceSubject.value = shSubj
  cloneSourceChapter.value = null
  cloningQuestionIds.value = []
  clonePreserveChapters.value = true
  cloneSkipAlreadySaved.value = true

  const matchedOwnSubj = listSubject.value.find(
    (s) => s.name.trim().toLowerCase() === shSubj.name.trim().toLowerCase(),
  )
  if (matchedOwnSubj) {
    cloneCreateNewSubject.value = false
    cloneTargetSubjectName.value = matchedOwnSubj.name
    cloneNewSubjectName.value = shSubj.name
  } else {
    cloneCreateNewSubject.value = true
    cloneTargetSubjectName.value = listSubject.value[0]?.name || ''
    cloneNewSubjectName.value = shSubj.name
  }

  const chaps = getChaptersForSubject(cloneTargetSubjectName.value)
  cloneCreateNewChapter.value = chaps.length === 0
  cloneTargetChapterName.value = chaps[0]?.name || ''
  cloneNewChapterName.value = shSubj.chapters[0]?.name || 'Chương 1'
  isOpenCloneModal.value = true
}

const openCloneChapterModal = (shSubj: SharedSubjectDto, chap: ChapterDto) => {
  if (shSubj.isOwn) return
  cloneMode.value = 'chapter'
  cloneSourceSubject.value = shSubj
  cloneSourceChapter.value = chap
  cloningQuestionIds.value = []
  clonePreserveChapters.value = false
  cloneSkipAlreadySaved.value = true

  const matchedOwnSubj = listSubject.value.find(
    (s) => s.name.trim().toLowerCase() === shSubj.name.trim().toLowerCase(),
  )
  if (matchedOwnSubj) {
    cloneCreateNewSubject.value = false
    cloneTargetSubjectName.value = matchedOwnSubj.name
    cloneNewSubjectName.value = shSubj.name
    const ownChaps = getChaptersForSubject(matchedOwnSubj.name)
    const matchedOwnChap = ownChaps.find(
      (c) => c.name.trim().toLowerCase() === chap.name.trim().toLowerCase(),
    )
    if (matchedOwnChap) {
      cloneCreateNewChapter.value = false
      cloneTargetChapterName.value = matchedOwnChap.name
      cloneNewChapterName.value = chap.name
    } else {
      cloneCreateNewChapter.value = true
      cloneTargetChapterName.value = ownChaps[0]?.name || ''
      cloneNewChapterName.value = chap.name
    }
  } else {
    cloneCreateNewSubject.value = true
    cloneTargetSubjectName.value = listSubject.value[0]?.name || ''
    cloneNewSubjectName.value = shSubj.name
    cloneCreateNewChapter.value = true
    cloneTargetChapterName.value = ''
    cloneNewChapterName.value = chap.name
  }

  isOpenCloneModal.value = true
}

const confirmCloneToMyBank = async () => {
  if (isCloning.value) return
  if (cloneMode.value === 'single' && cloningQuestionIds.value.length === 0) return
  if (cloneMode.value === 'subject' && !cloneSourceSubject.value) return
  if (cloneMode.value === 'chapter' && (!cloneSourceSubject.value || !cloneSourceChapter.value)) return

  const preserveChapters = cloneMode.value === 'subject' && clonePreserveChapters.value
  const usingNewSubj = cloneCreateNewSubject.value || listSubject.value.length === 0
  const usingNewChap =
    !preserveChapters &&
    (usingNewSubj || cloneCreateNewChapter.value || cloneChapterOptions.value.length === 0)

  if (usingNewSubj && !cloneNewSubjectName.value.trim()) {
    showToast('warning', 'Thiếu môn học', 'Vui lòng nhập tên môn học mới!')
    return
  }
  if (!usingNewSubj && !cloneTargetSubjectName.value) {
    showToast('warning', 'Thiếu môn học', 'Vui lòng chọn môn học đích!')
    return
  }
  if (!preserveChapters && usingNewChap && !cloneNewChapterName.value.trim()) {
    showToast('warning', 'Thiếu chương', 'Vui lòng nhập tên chương mới!')
    return
  }
  if (!preserveChapters && !usingNewChap && !cloneTargetChapterName.value) {
    showToast('warning', 'Thiếu chương', 'Vui lòng chọn chương đích!')
    return
  }

  const targetSubj = listSubject.value.find((s) => s.name === cloneTargetSubjectName.value)
  const targetChap = getChaptersForSubject(cloneTargetSubjectName.value).find(
    (c) => c.name === cloneTargetChapterName.value,
  )

  isCloning.value = true
  try {
    const res = await cloneSharedQuestionsApi({
      ...(cloneMode.value === 'single' ? { questionIds: cloningQuestionIds.value } : {}),
      ...(cloneMode.value === 'subject' && cloneSourceSubject.value
        ? { sourceSubjectId: cloneSourceSubject.value.id }
        : {}),
      ...(cloneMode.value === 'chapter' && cloneSourceSubject.value && cloneSourceChapter.value
        ? {
            sourceSubjectId: cloneSourceSubject.value.id,
            sourceChapterId: cloneSourceChapter.value.id,
          }
        : {}),
      preserveChapters,
      skipAlreadySaved: cloneMode.value !== 'single' && cloneSkipAlreadySaved.value,
      ...(usingNewSubj
        ? { newSubjectName: cloneNewSubjectName.value.trim() }
        : { targetSubjectId: targetSubj?.id }),
      ...(!preserveChapters
        ? usingNewChap
          ? { newChapterName: cloneNewChapterName.value.trim() }
          : { targetChapterId: targetChap?.id }
        : {}),
    })
    isOpenCloneModal.value = false
    if (res.clonedCount === 0 && (res.skippedCount ?? 0) > 0) {
      showToast(
        'info',
        'Đã có sẵn trong kho',
        `Tất cả ${res.skippedCount} câu hỏi trong mục này đã được lưu trước đó!`,
      )
    } else {
      const skippedText =
        (res.skippedCount ?? 0) > 0 ? ` (bỏ qua ${res.skippedCount} câu đã lưu)` : ''
      showToast(
        'success',
        'Đã lưu về kho',
        `Đã lưu ${res.clonedCount} câu hỏi vào "${res.targetSubjectName}" (${res.targetChapterName})${skippedText}!`,
      )
    }
    await fetchQuestionBank()
  } catch (error: any) {
    showToast('error', 'Lưu câu hỏi thất bại', error.message || 'Không thể lưu câu hỏi về kho')
  } finally {
    isCloning.value = false
  }
}

// Expand/Collapse Answers
const selectedQuestion = ref<number[]>([])

const handleSelectQuestion = (id: number) => {
  if (selectedQuestion.value.includes(id)) {
    selectedQuestion.value = selectedQuestion.value.filter((item) => item !== id)
  } else {
    selectedQuestion.value.push(id)
  }
}

// Add Subject Logic
const isOpenAddSubject = ref(false)
const newSubjectName = ref('')

const openAddSubjectModal = () => {
  newSubjectName.value = ''
  isOpenAddSubject.value = true
}

const handleAddSubject = async () => {
  const trimmed = newSubjectName.value.trim()
  if (!trimmed) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng nhập tên kho / môn học mới!')
    return
  }
  if (isSubmitting.value) return

  isSubmitting.value = true
  try {
    const created = await createSubjectApi(trimmed, false)
    listSubject.value.push({
      id: created.id,
      key: String(created.id),
      name: created.name,
      isShared: false,
    })
    chaptersBySubject.value = {
      ...chaptersBySubject.value,
      [created.name]: [],
    }
    expandedSubjects.value.push(created.name)
    if (isOpenAddQuestion.value) {
      questionForm.value.subject = created.name
    } else {
      activeBankScope.value = 'mine'
      selectedSubject.value = created.name
      selectedChapter.value = ''
    }
    if (isOpenAddChapter.value) {
      chapterForm.value.subject = created.name
    }
    newSubjectName.value = ''
    isOpenAddSubject.value = false
    showToast(
      'success',
      'Thành công',
      `Đã thêm kho "${created.name}". Hãy tạo các chương cho kho này!`,
    )
  } catch (error: any) {
    showToast('error', 'Tạo kho thất bại', error.message || 'Không thể tạo kho mới')
  } finally {
    isSubmitting.value = false
  }
}

// Add Chapter Logic
const vFocus = {
  mounted: (el: HTMLElement) => {
    nextTick(() => el.focus())
  },
}

const isOpenAddChapter = ref(false)
const chapterForm = ref({
  subject: '',
  name: '',
})
const inlineAddingTarget = ref<{ scope: 'desktop' | 'mobile'; subject: string } | null>(null)
const inlineChapterName = ref('')

const openAddChapterModal = (subjectName?: string) => {
  if (listSubject.value.length === 0) {
    showToast('warning', 'Chưa có môn học', 'Vui lòng tạo kho / môn học trước khi tạo chương!')
    return
  }
  const hasMatch = (name?: string) => Boolean(name && listSubject.value.some((s) => s.name === name))
  const defaultSubject = hasMatch(subjectName)
    ? (subjectName as string)
    : hasMatch(selectedSubject.value)
      ? selectedSubject.value
      : listSubject.value[0]?.name || ''
  chapterForm.value = {
    subject: defaultSubject,
    name: '',
  }
  isOpenAddChapter.value = true
}

const startInlineAddChapter = (subjectName: string, scope: 'desktop' | 'mobile' = 'desktop') => {
  if (!expandedSubjects.value.includes(subjectName)) {
    expandedSubjects.value.push(subjectName)
  }
  inlineAddingTarget.value = { scope, subject: subjectName }
  inlineChapterName.value = ''
}

const cancelInlineChapter = () => {
  inlineAddingTarget.value = null
  inlineChapterName.value = ''
}

const addChapterToSubject = async (subjectName: string, rawName: string): Promise<boolean> => {
  const chapName = rawName.trim()
  if (!subjectName) {
    showToast('warning', 'Thiếu thông tin', 'Vui lòng chọn môn học!')
    return false
  }
  if (!chapName) {
    showToast('warning', 'Thiếu tên chương', 'Vui lòng nhập tên chương!')
    return false
  }
  const subjectObj = listSubject.value.find((s) => s.name === subjectName)
  if (!subjectObj) {
    showToast('warning', 'Không tìm thấy', 'Môn học không hợp lệ!')
    return false
  }
  if (isSubmitting.value) return false

  isSubmitting.value = true
  try {
    const created = await createChapterApi(subjectObj.id, chapName)
    const prevList = chaptersBySubject.value[subjectName] || []
    chaptersBySubject.value = {
      ...chaptersBySubject.value,
      [subjectName]: [
        ...prevList,
        {
          id: created.id,
          name: created.name,
          subjectId: created.subjectId,
        },
      ],
    }
    const sharedSubjMatch = sharedSubjects.value.find((s) => s.id === subjectObj.id)
    if (sharedSubjMatch && !sharedSubjMatch.chapters.some((c) => c.id === created.id)) {
      sharedSubjMatch.chapters.push({
        id: created.id,
        name: created.name,
        subjectId: created.subjectId,
        questionCount: 0,
      })
    }
    if (!expandedSubjects.value.includes(subjectName)) {
      expandedSubjects.value.push(subjectName)
    }
    if (isOpenAddQuestion.value && questionForm.value.subject === subjectName) {
      questionForm.value.chapter = created.name
    }
    showToast('success', 'Thành công', `Đã thêm "${created.name}" vào môn ${subjectName}!`)
    return true
  } catch (error: any) {
    showToast('error', 'Tạo chương thất bại', error.message || 'Không thể tạo chương')
    return false
  } finally {
    isSubmitting.value = false
  }
}

const commitInlineChapter = async (subjectName: string) => {
  if (inlineAddingTarget.value?.subject !== subjectName) return
  if (!inlineChapterName.value.trim()) {
    cancelInlineChapter()
    return
  }
  if (await addChapterToSubject(subjectName, inlineChapterName.value)) {
    cancelInlineChapter()
  }
}

const handleInlineChapterBlur = async (subjectName: string) => {
  if (inlineAddingTarget.value?.subject !== subjectName) return
  if (isSubmitting.value) return
  if (!inlineChapterName.value.trim()) {
    cancelInlineChapter()
    return
  }
  if (await addChapterToSubject(subjectName, inlineChapterName.value)) {
    cancelInlineChapter()
  }
}

const handleInlineChapterKeydown = (e: KeyboardEvent, subjectName: string) => {
  if (e.isComposing) return
  if (e.key === 'Enter') {
    e.preventDefault()
    commitInlineChapter(subjectName)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelInlineChapter()
  }
}

const handleAddChapter = async () => {
  if (await addChapterToSubject(chapterForm.value.subject, chapterForm.value.name)) {
    isOpenAddChapter.value = false
  }
}

// Add / Edit Question Logic
const isOpenAddQuestion = ref(false)
const editingQuestionId = ref<number | null>(null)
const addQuestionMode = ref<'paste' | 'manual'>('manual')
const rawPasteText = ref('')
const pasteDefaultLevel = ref('Dễ')
const parsedQuestions = ref<ParsedQuestion[]>([])
const parseWarnings = ref<string[]>([])

watch(
  [rawPasteText, pasteDefaultLevel],
  ([text, defLevel]) => {
    const result = parseQuestionsFromText(text, defLevel)
    parsedQuestions.value = result.questions
    parseWarnings.value = result.warnings
  },
  { immediate: true },
)

const fillSampleAzotaText = () => {
  rawPasteText.value = SAMPLE_AZOTA_TEXT
}

const setParsedCorrectAnswer = (qIdx: number, answerId: string) => {
  const target = parsedQuestions.value[qIdx]
  if (!target) return
  target.hasExplicitCorrect = true
  target.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const createEmptyQuestionForm = () => {
  const defaultSubj = selectedSubject.value || listSubject.value[0]?.name || ''
  const defaultChapters = getChaptersForSubject(defaultSubj)
  const defaultChap =
    selectedChapter.value && defaultSubj === selectedSubject.value
      ? selectedChapter.value
      : defaultChapters[0]?.name || ''
  return {
    subject: defaultSubj,
    chapter: defaultChap,
    level: 'Dễ',
    content: '',
    answers: [
      { id: '1', text: '', isCorrect: true },
      { id: '2', text: '', isCorrect: false },
      { id: '3', text: '', isCorrect: false },
      { id: '4', text: '', isCorrect: false },
    ],
  }
}

const questionForm = ref(createEmptyQuestionForm())

const modalChapterOptions = computed(() => {
  return getChaptersForSubject(questionForm.value.subject).map((c) => ({
    key: c.name,
    name: c.name,
  }))
})

// Auto-update chapter option when changing subject inside Add Question Modal
watch(
  () => questionForm.value.subject,
  (newSubj) => {
    const chaps = getChaptersForSubject(newSubj)
    if (!chaps.some((c) => c.name === questionForm.value.chapter)) {
      questionForm.value.chapter = chaps[0]?.name || ''
    }
  },
)

const openAddQuestionModal = () => {
  editingQuestionId.value = null
  addQuestionMode.value = 'manual'
  rawPasteText.value = ''
  pasteDefaultLevel.value = 'Dễ'
  questionForm.value = createEmptyQuestionForm()
  if (activeBankScope.value === 'shared' && activeSharedSubject.value?.isOwn) {
    questionForm.value.subject = activeSharedSubject.value.name
    const chaps = getChaptersForSubject(activeSharedSubject.value.name)
    questionForm.value.chapter = activeSharedChapter.value?.name || chaps[0]?.name || ''
  }
  bulkQuestions.value = [createBulkDraftItem()]
  isOpenAddQuestion.value = true
}

interface BulkQuestionDraft {
  localId: string
  level: string
  content: string
  answers: AnswerOption[]
}

const createBulkDraftItem = (level = 'Dễ'): BulkQuestionDraft => ({
  localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  level,
  content: '',
  answers: [
    { id: '1', text: '', isCorrect: true },
    { id: '2', text: '', isCorrect: false },
    { id: '3', text: '', isCorrect: false },
    { id: '4', text: '', isCorrect: false },
  ],
})

const bulkQuestions = ref<BulkQuestionDraft[]>([createBulkDraftItem()])

const addBulkQuestionItem = () => {
  const lastLevel = bulkQuestions.value[bulkQuestions.value.length - 1]?.level || 'Dễ'
  bulkQuestions.value.push(createBulkDraftItem(lastLevel))
}

const duplicateBulkQuestionItem = (idx: number) => {
  const source = bulkQuestions.value[idx]
  if (!source) return
  bulkQuestions.value.splice(idx + 1, 0, {
    localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    level: source.level,
    content: source.content,
    answers: source.answers.map((a) => ({ ...a })),
  })
}

const removeBulkQuestionItem = (idx: number) => {
  if (bulkQuestions.value.length <= 1) return
  bulkQuestions.value.splice(idx, 1)
}

const setBulkCorrectAnswer = (qIdx: number, answerId: string) => {
  const target = bulkQuestions.value[qIdx]
  if (!target) return
  target.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const openEditQuestionModal = (item: BankQuestion) => {
  editingQuestionId.value = item.id
  questionForm.value = {
    subject: item.subject,
    chapter: item.chapter || '',
    level: item.level,
    content: item.content,
    answers: item.answers.map((a) => ({ ...a })),
  }
  isOpenAddQuestion.value = true
}

const setCorrectAnswer = (answerId: string) => {
  questionForm.value.answers.forEach((a) => {
    a.isCorrect = a.id === answerId
  })
}

const saveQuestion = async () => {
  if (!questionForm.value.subject) {
    showToast('warning', 'Thiếu môn học', 'Vui lòng chọn môn học!')
    return
  }
  if (!questionForm.value.chapter) {
    showToast('warning', 'Thiếu chương', 'Vui lòng chọn hoặc tạo chương cho câu hỏi!')
    return
  }

  const subjectObj = listSubject.value.find((s) => s.name === questionForm.value.subject)
  const chapterObj = getChaptersForSubject(questionForm.value.subject).find(
    (c) => c.name === questionForm.value.chapter,
  )
  if (!subjectObj || !chapterObj) {
    showToast('warning', 'Dữ liệu không hợp lệ', 'Vui lòng chọn lại môn học và chương!')
    return
  }
  if (isSubmitting.value) return

  if (editingQuestionId.value !== null) {
    if (!questionForm.value.content.trim()) {
      showToast('warning', 'Thiếu nội dung', 'Vui lòng nhập nội dung câu hỏi!')
      return
    }
    if (questionForm.value.answers.some((a) => !a.text.trim())) {
      showToast('warning', 'Thiếu đáp án', 'Vui lòng nhập đầy đủ cả 4 phương án A, B, C, D!')
      return
    }

    isSubmitting.value = true
    try {
      const updated = await updateQuestionApi(editingQuestionId.value, {
        subjectId: subjectObj.id,
        chapterId: chapterObj.id,
        level: questionForm.value.level,
        content: questionForm.value.content.trim(),
        answers: questionForm.value.answers.map((a) => ({
          text: a.text.trim(),
          isCorrect: a.isCorrect,
        })),
      })
      const mapped = mapQuestionDto(updated)
      const idx = listQuestionBank.value.findIndex((q) => q.id === editingQuestionId.value)
      if (idx !== -1) {
        listQuestionBank.value[idx] = mapped
      }
      const updatedName =
        numberedQuestions.value.find((q) => q.id === updated.id)?.name || mapped.name
      showToast('success', 'Đã cập nhật', `Cập nhật ${updatedName} thành công!`)
      isOpenAddQuestion.value = false
    } catch (error: any) {
      showToast('error', 'Lưu câu hỏi thất bại', error.message || 'Không thể lưu câu hỏi')
    } finally {
      isSubmitting.value = false
    }
    return
  }

  if (addQuestionMode.value === 'paste') {
    if (parsedQuestions.value.length === 0) {
      showToast(
        'warning',
        'Chưa có câu hỏi hợp lệ',
        'Vui lòng dán văn bản câu hỏi đúng định dạng (Câu 1: ... A. ... B. ... C. ... D. ...)!',
      )
      return
    }

    isSubmitting.value = true
    try {
      const createdList = await createBulkQuestionsApi({
        subjectId: subjectObj.id,
        chapterId: chapterObj.id,
        questions: parsedQuestions.value.map((item) => ({
          level: item.level,
          content: item.content.trim(),
          answers: item.answers.map((a) => ({
            text: a.text.trim(),
            isCorrect: a.isCorrect,
          })),
        })),
      })
      const mappedList = createdList.map(mapQuestionDto)
      listQuestionBank.value.unshift(...mappedList.reverse())
      showToast(
        'success',
        'Thành công',
        `Đã thêm ${mappedList.length} câu hỏi vào ${questionForm.value.chapter}!`,
      )
      isOpenAddQuestion.value = false
    } catch (error: any) {
      showToast('error', 'Lưu câu hỏi thất bại', error.message || 'Không thể thêm câu hỏi')
    } finally {
      isSubmitting.value = false
    }
    return
  }

  for (let i = 0; i < bulkQuestions.value.length; i++) {
    const item = bulkQuestions.value[i]
    if (!item) continue
    if (!item.content.trim()) {
      showToast(
        'warning',
        `Thiếu nội dung (Câu ${i + 1})`,
        `Vui lòng nhập nội dung cho Câu ${i + 1}!`,
      )
      return
    }
    if (item.answers.some((a) => !a.text.trim())) {
      showToast(
        'warning',
        `Thiếu đáp án (Câu ${i + 1})`,
        `Vui lòng nhập đầy đủ cả 4 phương án A, B, C, D cho Câu ${i + 1}!`,
      )
      return
    }
  }

  isSubmitting.value = true
  try {
    const createdList = await createBulkQuestionsApi({
      subjectId: subjectObj.id,
      chapterId: chapterObj.id,
      questions: bulkQuestions.value.map((item) => ({
        level: item.level,
        content: item.content.trim(),
        answers: item.answers.map((a) => ({
          text: a.text.trim(),
          isCorrect: a.isCorrect,
        })),
      })),
    })
    const mappedList = createdList.map(mapQuestionDto)
    listQuestionBank.value.unshift(...mappedList.reverse())
    showToast(
      'success',
      'Thành công',
      `Đã thêm ${mappedList.length} câu hỏi vào ${questionForm.value.chapter}!`,
    )
    isOpenAddQuestion.value = false
  } catch (error: any) {
    showToast('error', 'Lưu câu hỏi thất bại', error.message || 'Không thể thêm câu hỏi')
  } finally {
    isSubmitting.value = false
  }
}

// Unified Delete Confirm Logic (Question / Subject / Chapter)
const isOpenPopupConfirm = ref(false)
const deleteTarget = ref<{
  type: 'question' | 'subject' | 'chapter'
  id: number
  name: string
  subjectName?: string
} | null>(null)

const confirmDeleteTitle = computed(() => {
  if (deleteTarget.value?.type === 'subject') return 'Xóa môn học'
  if (deleteTarget.value?.type === 'chapter') return 'Xóa chương'
  return 'Xóa câu hỏi'
})

const confirmDeleteMessage = computed(() => {
  if (!deleteTarget.value) return ''
  if (deleteTarget.value.type === 'subject') {
    return `Bạn có chắc chắn muốn xóa môn học "${deleteTarget.value.name}" và toàn bộ chương, câu hỏi bên trong?`
  }
  if (deleteTarget.value.type === 'chapter') {
    return `Bạn có chắc chắn muốn xóa chương "${deleteTarget.value.name}" và toàn bộ câu hỏi thuộc chương này?`
  }
  return `Bạn có chắc chắn muốn xóa ${deleteTarget.value.name} khỏi ngân hàng?`
})

const handleDelete = (id: number) => {
  const qName = numberedQuestions.value.find((item) => item.id === id)?.name || ''
  deleteTarget.value = { type: 'question', id, name: qName }
  isOpenPopupConfirm.value = true
}

const promptDeleteSubject = (subject: SubjectItem) => {
  openActionMenu.value = null
  deleteTarget.value = { type: 'subject', id: subject.id, name: subject.name }
  isOpenPopupConfirm.value = true
}

const promptDeleteChapter = (chap: ChapterItem, subjectName: string) => {
  openActionMenu.value = null
  deleteTarget.value = { type: 'chapter', id: chap.id, name: chap.name, subjectName }
  isOpenPopupConfirm.value = true
}

const confirmDeleteAction = async () => {
  const target = deleteTarget.value
  if (!target || isSubmitting.value) return

  isSubmitting.value = true
  try {
    if (target.type === 'question') {
      await deleteQuestionApi(target.id)
      listQuestionBank.value = listQuestionBank.value.filter((q) => q.id !== target.id)
      showToast('success', 'Đã xóa', `Đã xóa ${target.name} khỏi ngân hàng câu hỏi.`)
    } else if (target.type === 'subject') {
      await deleteSubjectApi(target.id)
      listSubject.value = listSubject.value.filter((s) => s.id !== target.id)
      delete chaptersBySubject.value[target.name]
      listQuestionBank.value = listQuestionBank.value.filter((q) => q.subjectId !== target.id)
      if (selectedSubject.value === target.name) {
        selectedSubject.value = ''
        selectedChapter.value = ''
      }
      showToast('success', 'Đã xóa', `Đã xóa môn học "${target.name}".`)
    } else if (target.type === 'chapter') {
      await deleteChapterApi(target.id)
      const currentChapters = target.subjectName
        ? chaptersBySubject.value[target.subjectName]
        : undefined
      if (target.subjectName && currentChapters) {
        chaptersBySubject.value[target.subjectName] = currentChapters.filter(
          (c) => c.id !== target.id,
        )
      }
      listQuestionBank.value = listQuestionBank.value.filter((q) => q.chapterId !== target.id)
      if (selectedChapter.value === target.name) {
        selectedChapter.value = ''
      }
      showToast('success', 'Đã xóa', `Đã xóa chương "${target.name}".`)
    }
    deleteTarget.value = null
  } catch (error: any) {
    showToast('error', 'Xóa thất bại', error.message || 'Không thể xóa mục đã chọn')
  } finally {
    isSubmitting.value = false
  }
}
</script>
