<template>
  <div class="w-full min-h-dvh flex flex-col lg:flex-row bg-slate-50 lg:bg-white">
    <!-- Mobile & Tablet Compact Brand Header (< 1024px) -->
    <div
      class="lg:hidden w-full bg-auth-grid px-5 py-4 sm:px-8 sm:py-5 text-white flex items-center justify-between gap-3 shrink-0"
    >
      <div class="min-w-0">
        <div class="text-[11px] font-semibold uppercase tracking-[2px] text-[#A5F3FC]">
          {{ layoutContent.subtitle }}
        </div>
        <div class="text-base sm:text-lg font-bold text-white truncate mt-0.5">
          OnlineQuizz — {{ layoutContent.role }}
        </div>
      </div>
      <div
        class="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0"
      >
        <Icon name="check-shield" color="#BEF264" size="20" />
      </div>
    </div>

    <!-- Desktop Left Hero Panel (>= 1024px) -->
    <div
      class="hidden lg:flex lg:flex-col lg:justify-between lg:items-start px-10 xl:px-16 2xl:px-20 py-14 xl:py-24 bg-auth-grid lg:w-1/2 lg:min-h-dvh border-r border-zinc-800 shrink-0"
    >
      <div class="flex flex-col items-start gap-5">
        <h3 class="text-[#A5F3FC] font-semibold text-xs uppercase tracking-[3px]">
          {{ layoutContent.subtitle }}
        </h3>
        <div class="text-4xl xl:text-5xl 2xl:text-6xl font-bold text-white leading-tight">
          {{ layoutContent.title }}
        </div>
        <p class="text-white/90 text-base xl:text-lg leading-relaxed max-w-xl">
          {{ layoutContent.description }}
        </p>
      </div>
      <div
        class="flex px-5 py-5 items-center gap-3 w-fit border border-gray-500/80 rounded-2xl bg-gray-500/35 backdrop-blur-xs"
      >
        <Icon name="check-shield" color="#BEF264" size="20" class="shrink-0" />
        <span class="text-sm text-white font-semibold"
          >Đăng nhập an toàn cho {{ layoutContent.role }} với xác thực phiên bằng cookie.</span
        >
      </div>
    </div>

    <!-- Form Container (Full-width centered card on Mobile/Tablet, Right half on Desktop) -->
    <div
      class="w-full lg:w-1/2 flex-1 flex justify-center items-center px-4 py-6 sm:px-8 sm:py-10 lg:min-h-dvh lg:overflow-y-auto"
    >
      <router-view></router-view>
    </div>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/custom/Icon.vue'
import { ref, provide, computed } from 'vue'

const currentRole = ref<'student' | 'teacher'>('student')

provide('authrole', currentRole)

const layoutContent = computed(() => {
  if (currentRole.value === 'student') {
    return {
      subtitle: 'Student Workspace',
      title: 'Không gian học tập tập trung',
      description: 'Làm bài thi, theo dõi tiến độ và phát triển năng lực học tập mỗi ngày.',
      role: 'Học sinh',
    }
  } else {
    return {
      subtitle: 'Teacher Workspace',
      title: 'Không gian giảng dạy hiện đại',
      description:
        'Tạo đề thi, quản lý lớp học và theo dõi tiến trình học sinh trong một hệ thống duy nhất.',
      role: 'Giáo viên',
    }
  }
})
</script>
