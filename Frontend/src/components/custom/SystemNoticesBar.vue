<template>
  <!-- 1. Chế độ Nút chuông trên Header -->
  <div v-if="mode === 'bell'" class="relative">
    <button
      type="button"
      @click="isDropdownOpen = !isDropdownOpen"
      aria-label="Thông báo hệ thống và cảnh báo bảo mật"
      title="Thông báo từ Admin &amp; Cảnh báo bảo mật"
      class="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
    >
      <Icon name="broadcast" size="20" />
      <span
        v-if="totalActiveCount > 0"
        class="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white"
      >
        {{ totalActiveCount > 9 ? '9+' : totalActiveCount }}
      </span>
    </button>

    <div
      v-if="isDropdownOpen"
      @click="isDropdownOpen = false"
      class="fixed inset-0 z-30"
    ></div>

    <div
      v-if="isDropdownOpen"
      class="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 bg-white rounded-2xl shadow-2xl border border-gray-200 z-40 overflow-hidden"
    >
      <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-slate-50/70">
        <div>
          <div class="text-sm font-bold text-gray-900">Thông báo &amp; Cảnh báo bảo mật</div>
          <div class="text-[11px] text-gray-500">Phát trực tiếp từ Hệ thống &amp; Quản trị viên</div>
        </div>
        <button
          type="button"
          @click="loadNotices"
          class="text-xs font-semibold text-primary hover:underline cursor-pointer"
        >
          Làm mới
        </button>
      </div>

      <div class="max-h-96 overflow-y-auto divide-y divide-gray-100">
        <div
          v-if="allNotices.length === 0"
          class="p-6 text-center text-xs text-gray-400"
        >
          Hiện không có cảnh báo bảo mật hoặc thông báo hệ thống nào.
        </div>

        <div
          v-for="item in allNotices"
          :key="item.uid"
          class="p-3.5 flex flex-col gap-1.5 hover:bg-slate-50/60"
        >
          <div class="flex items-center justify-between gap-2">
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-bold border"
              :class="badgeClass(item.severity)"
            >
              {{ item.badge }}
            </span>
            <span class="text-[11px] text-gray-400">{{ formatDateTime(item.createdAt) }}</span>
          </div>
          <div class="text-xs sm:text-sm font-bold text-gray-900">{{ item.title }}</div>
          <p class="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{{ item.content }}</p>
          <router-link
            v-if="item.actionUrl"
            :to="item.actionUrl"
            @click="isDropdownOpen = false"
            class="self-start mt-1 text-xs font-bold text-primary hover:underline"
          >
            {{ item.actionLabel || 'Xem chi tiết' }} →
          </router-link>
        </div>
      </div>
    </div>
  </div>

  <!-- 2. Chế độ Banner cảnh báo ngay đầu vùng nội dung -->
  <div v-else-if="visibleBannerNotices.length > 0" class="flex flex-col gap-2.5 mb-5">
    <div
      v-for="notice in visibleBannerNotices"
      :key="notice.uid"
      class="rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
      :class="bannerClass(notice.severity)"
    >
      <div class="flex items-start gap-3 min-w-0">
        <div
          class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          :class="iconBoxClass(notice.severity)"
        >
          <Icon :name="notice.severity === 'info' ? 'info-circle' : 'warning'" size="19" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border"
              :class="badgeClass(notice.severity)"
            >
              {{ notice.badge }}
            </span>
            <span class="text-sm font-bold">{{ notice.title }}</span>
          </div>
          <p class="text-xs sm:text-sm mt-1 leading-relaxed opacity-90 whitespace-pre-line">
            {{ notice.content }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <router-link
          v-if="notice.actionUrl"
          :to="notice.actionUrl"
          class="px-3.5 py-2 rounded-xl text-xs font-bold text-white whitespace-nowrap transition-colors"
          :class="
            notice.severity === 'critical'
              ? 'bg-red-600 hover:bg-red-700'
              : notice.severity === 'warning'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-sky-600 hover:bg-sky-700'
          "
        >
          {{ notice.actionLabel || 'Xử lý ngay' }}
        </router-link>
        <button
          v-if="notice.dismissible"
          type="button"
          @click="dismissNotice(notice.uid)"
          class="px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 transition-colors cursor-pointer"
          title="Ẩn tạm khỏi thanh trên cùng (vẫn xem lại được ở biểu tượng Chuông)"
        >
          Ẩn
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { getMyNoticesApi, type SystemAutoAlertDto, type UserAnnouncementItemDto } from '@/api/user.api'
import { useAuthStore } from '@/stores/authStore'

const props = withDefaults(
  defineProps<{
    mode?: 'banner' | 'bell'
  }>(),
  { mode: 'banner' },
)

const authStore = useAuthStore()
const isDropdownOpen = ref(false)

interface DisplayNotice {
  uid: string
  severity: 'info' | 'warning' | 'critical'
  badge: string
  title: string
  content: string
  actionUrl?: string
  actionLabel?: string
  createdAt?: string | null
  dismissible: boolean
}

const DISMISSED_KEY = 'oq_dismissed_notices_v1'

const readDismissed = (): Set<string> => {
  try {
    const raw = sessionStorage.getItem(DISMISSED_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

const dismissedIds = ref<Set<string>>(readDismissed())
const systemAlerts = ref<SystemAutoAlertDto[]>([])
const adminAnnouncements = ref<UserAnnouncementItemDto[]>([])

const loadNotices = async () => {
  if (!authStore.token) return
  try {
    const data = await getMyNoticesApi()
    systemAlerts.value = data.systemAlerts || []
    adminAnnouncements.value = data.adminAnnouncements || []
    if (data.securityMeta) {
      authStore.updateUser({
        two_factor_enabled: data.securityMeta.two_factor_enabled,
        password_changed_at: data.securityMeta.password_changed_at,
        daysSincePasswordChange: data.securityMeta.daysSincePasswordChange,
        passwordExpiredWarning: data.securityMeta.passwordExpiredWarning,
        require2FASetup: data.securityMeta.require2FASetup,
        ...(typeof data.securityMeta.weakPasswordWarning === 'boolean'
          ? {
              weakPasswordWarning: data.securityMeta.weakPasswordWarning,
              weakPasswordIssues: data.securityMeta.weakPasswordIssues || [],
            }
          : {}),
      })
    }
  } catch {
    // ignore background fetch error
  }
}

const allNotices = computed<DisplayNotice[]>(() => {
  const list: DisplayNotice[] = []

  for (const alert of systemAlerts.value) {
    list.push({
      uid: `sys:${alert.id}`,
      severity: alert.severity,
      badge: alert.severityLabel || 'Cảnh báo hệ thống',
      title: alert.title,
      content: alert.content,
      actionUrl: alert.actionUrl,
      actionLabel: alert.actionLabel,
      createdAt: alert.createdAt,
      dismissible: alert.id !== 'auto-password-expired-90d',
    })
  }

  for (const ann of adminAnnouncements.value) {
    list.push({
      uid: `ann:${ann.id}`,
      severity: ann.severity,
      badge: `Admin • ${ann.severityLabel}`,
      title: ann.title,
      content: ann.content,
      createdAt: ann.createdAt,
      dismissible: true,
    })
  }

  return list
})

const visibleBannerNotices = computed(() =>
  allNotices.value.filter((n) => !dismissedIds.value.has(n.uid)).slice(0, 3),
)

const totalActiveCount = computed(() => allNotices.value.length)

const dismissNotice = (uid: string) => {
  const next = new Set(dismissedIds.value)
  next.add(uid)
  dismissedIds.value = next
  try {
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(Array.from(next)))
  } catch {
    // ignore
  }
}

const bannerClass = (severity: string) => {
  if (severity === 'critical') return 'bg-red-50 border-red-200 text-red-950'
  if (severity === 'warning') return 'bg-amber-50 border-amber-200 text-amber-950'
  return 'bg-sky-50 border-sky-200 text-sky-950'
}

const iconBoxClass = (severity: string) => {
  if (severity === 'critical') return 'bg-red-100 text-red-600'
  if (severity === 'warning') return 'bg-amber-100 text-amber-700'
  return 'bg-sky-100 text-sky-700'
}

const badgeClass = (severity: string) => {
  if (severity === 'critical') return 'bg-red-100 text-red-700 border-red-200'
  if (severity === 'warning') return 'bg-amber-100 text-amber-800 border-amber-200'
  return 'bg-sky-100 text-sky-700 border-sky-200'
}

const formatDateTime = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

onMounted(() => {
  if (props.mode === 'banner' || props.mode === 'bell') {
    loadNotices()
  }
})
</script>
