<template>
  <div class="flex h-screen">
    <!-- Sidebar Desktop -->
    <Sidebar :listMenu="menu" class="hidden md:flex" />

    <!-- Main Container -->
    <div class="flex flex-col flex-1 min-w-0 bg-[#f5f6fb] relative">
      <!-- Top Header -->
      <div
        class="px-4 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-6 bg-white shadow-sm border-b border-gray-100 flex items-center justify-between gap-3 shrink-0 relative z-20"
      >
        <div class="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            @click="isMobileMenuOpen = !isMobileMenuOpen"
            class="md:hidden w-9 h-9 inline-flex items-center justify-center -ml-1 text-gray-700 hover:text-secondary hover:bg-gray-100 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Toggle navigation menu"
          >
            <Icon :name="isMobileMenuOpen ? 'x' : 'menu'" size="24" />
          </button>
          <span class="text-lg sm:text-xl font-semibold truncate text-gray-800">{{
            $route.meta.title || 'Quản trị hệ thống'
          }}</span>
        </div>

        <div class="flex items-center gap-3">
          <SystemNoticesBar mode="bell" />
          <div class="hidden sm:flex flex-col items-end">
            <span class="text-sm font-semibold text-gray-800">{{ adminName }}</span>
            <span class="text-xs text-gray-500">{{ adminEmail }}</span>
          </div>
          <router-link
            to="/admin/profile"
            class="border border-gray-200 bg-gray-100 w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer shrink-0 hover:bg-gray-200 transition-colors overflow-hidden"
          >
            <img
              v-if="headerAvatarUrl"
              :src="headerAvatarUrl"
              alt="Avatar"
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover"
            />
            <Icon v-else name="user" size="24" />
          </router-link>
        </div>
      </div>

      <!-- Mobile Drawer Backdrop -->
      <div
        v-if="isMobileMenuOpen"
        @click="isMobileMenuOpen = false"
        class="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-xs transition-opacity duration-300"
      ></div>

      <!-- Mobile Drawer Sidebar -->
      <div
        class="md:hidden fixed inset-y-0 left-0 z-50 w-72 sm:w-80 bg-primary-bg text-white flex flex-col py-6 px-4 shadow-2xl transition-transform duration-300 ease-in-out"
        :class="isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'"
      >
        <div class="flex items-center justify-between px-2 py-2">
          <div class="flex items-center gap-3">
            <Icon name="education" size="36" color="white" class="shrink-0" />
            <span class="font-bold text-2xl whitespace-nowrap">Admin Portal</span>
          </div>
          <button
            @click="isMobileMenuOpen = false"
            class="w-9 h-9 inline-flex items-center justify-center shrink-0 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            aria-label="Close menu"
          >
            <Icon name="x" size="24" color="white" />
          </button>
        </div>

        <div class="flex flex-col gap-3 mt-8">
          <router-link
            v-for="item in menu"
            :key="item.key"
            :to="item.route"
            @click="isMobileMenuOpen = false"
            class="flex items-center gap-4 p-3.5 hover:bg-white/10 transition-colors duration-200 cursor-pointer rounded-xl outline-none"
            :class="
              checkActive(item)
                ? 'bg-white/20 border border-white/30 shadow-lg font-bold'
                : 'font-medium'
            "
          >
            <Icon :name="item.icon" size="28" color="white" class="shrink-0" />
            <span class="text-base whitespace-nowrap">{{ item.title }}</span>
          </router-link>
        </div>

        <div
          @click="handleLogout"
          class="flex items-center gap-4 p-3.5 mt-auto mb-4 hover:bg-white/10 transition-colors duration-200 cursor-pointer rounded-xl"
        >
          <Icon name="arrow-out-right" size="28" color="white" class="shrink-0" />
          <span class="font-medium text-base whitespace-nowrap">Đăng xuất</span>
        </div>
      </div>

      <!-- Main Scroll Area -->
      <div
        id="main-scroll-area"
        class="w-full py-4 sm:py-6 lg:py-8 mx-auto overflow-y-auto custom-scrollbar flex-1 min-h-0"
      >
        <div class="w-full px-4 sm:px-6 md:w-[92%] lg:w-[88%] xl:w-[85%] mx-auto">
          <router-view :key="$route.fullPath"></router-view>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Sidebar, { type MenuItem } from '@/components/custom/Sidebar.vue'
import SystemNoticesBar from '@/components/custom/SystemNoticesBar.vue'
import Icon from '@/components/custom/Icon.vue'
import { useAuthStore } from '@/stores/authStore'
import { logoutApi } from '@/api/auth.api'
import { getProfileApi, resolveMediaUrl } from '@/api/user.api'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const isMobileMenuOpen = ref<boolean>(false)
const headerAvatarUrl = computed(() => resolveMediaUrl(authStore.user?.avatar_url))

const adminName = computed(() => {
  const u = authStore.user
  const full = [u?.last_name, u?.first_name].filter(Boolean).join(' ').trim()
  return full || 'Quản trị viên'
})

const adminEmail = computed(() => authStore.user?.email || '')

onMounted(async () => {
  try {
    const profile = await getProfileApi()
    authStore.updateUser({
      first_name: profile.first_name,
      last_name: profile.last_name,
      email: profile.email,
      avatar_url: profile.avatar_url,
      cover_url: profile.cover_url,
      two_factor_enabled: profile.two_factor_enabled,
      password_changed_at: profile.password_changed_at,
      daysSincePasswordChange: profile.daysSincePasswordChange,
      passwordExpiredWarning: profile.passwordExpiredWarning,
      require2FASetup: profile.require2FASetup,
    })
    if (profile.require2FASetup && !profile.two_factor_enabled && route.path !== '/admin/profile') {
      router.replace('/admin/profile?tab=security&force2fa=1')
    }
  } catch {
    // ignore background sync failure
  }
})

const checkActive = (menuItem: MenuItem) => {
  return route.path.startsWith(menuItem.route)
}

const handleLogout = async () => {
  isMobileMenuOpen.value = false
  try {
    await logoutApi()
  } catch {
    // ignore
  } finally {
    authStore.reset()
    router.push('/auth/system-admin/login')
  }
}

const menu: MenuItem[] = [
  { key: 'dashboard', title: 'Tổng quan', icon: 'dashboard', route: '/admin/dashboard' },
  {
    key: 'users',
    title: 'Quản lý người dùng',
    icon: 'community',
    route: '/admin/users',
  },
  {
    key: 'announcements',
    title: 'Thông báo hệ thống',
    icon: 'broadcast',
    route: '/admin/announcements',
  },
  {
    key: 'reports',
    title: 'Báo cáo học liệu',
    icon: 'flag',
    route: '/admin/reports',
  },
  {
    key: 'audit-logs',
    title: 'Giám sát & Nhật ký',
    icon: 'check-shield',
    route: '/admin/audit-logs',
  },
]
</script>
