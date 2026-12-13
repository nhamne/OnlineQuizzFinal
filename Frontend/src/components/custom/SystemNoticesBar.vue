<template>
  <!-- 1. Chế độ Nút chuông trên Header -->
  <div v-if="mode === 'bell'" class="relative">
    <button
      type="button"
      @click="toggleBellDropdown"
      aria-label="Trung tâm thông báo"
      title="Trung tâm thông báo"
      class="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
    >
      <Icon name="bell" size="21" />
      <span
        v-if="unreadBadgeCount > 0"
        class="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white"
      >
        {{ unreadBadgeCount > 99 ? '99+' : unreadBadgeCount }}
      </span>
    </button>

    <div
      v-if="isDropdownOpen"
      @click="isDropdownOpen = false"
      class="fixed inset-0 z-30"
    ></div>

    <div
      v-if="isDropdownOpen"
      class="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-[420px] bg-white rounded-2xl shadow-2xl border border-gray-200 z-40 overflow-hidden"
    >
      <!-- Header -->
      <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2 bg-slate-50/70">
        <div class="min-w-0">
          <div class="text-sm font-bold text-gray-900 flex items-center gap-1.5">
            <Icon name="bell" size="16" class="text-primary shrink-0" />
            <span>Trung tâm thông báo</span>
          </div>
          <div class="text-[11px] text-gray-500 truncate">
            Hệ thống, Quản trị viên, Giáo viên &amp; Báo cáo
          </div>
        </div>
        <div class="flex items-center gap-2.5 shrink-0">
          <button
            v-if="hasUnreadPersonal"
            type="button"
            @click="handleMarkAllRead"
            class="text-[11px] font-semibold text-gray-500 hover:text-primary cursor-pointer whitespace-nowrap"
          >
            Đọc tất cả
          </button>
          <button
            type="button"
            @click="loadNotices"
            class="text-xs font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap"
          >
            Làm mới
          </button>
        </div>
      </div>

      <!-- Filter Tabs -->
      <div class="px-3 py-2 border-b border-gray-100 bg-white flex items-center gap-1.5">
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          @click="activeTab = tab.key"
          :class="
            activeTab === tab.key
              ? 'bg-primary text-white font-semibold'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 font-medium'
          "
          class="px-2.5 py-1 rounded-lg text-[11px] transition-colors cursor-pointer whitespace-nowrap"
        >
          {{ tab.label }}
          <span
            v-if="tab.count > 0"
            class="ml-1 px-1.5 py-0.2 rounded-full text-[10px]"
            :class="activeTab === tab.key ? 'bg-white/25 text-white' : 'bg-white text-slate-700'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <!-- Notification List -->
      <div class="max-h-[400px] overflow-y-auto divide-y divide-gray-100 custom-scrollbar">
        <div
          v-if="filteredBellNotices.length === 0"
          class="p-8 text-center flex flex-col items-center gap-2 text-xs text-gray-400"
        >
          <Icon name="bell" size="26" class="text-gray-300" />
          <span>Hiện không có thông báo nào trong mục này.</span>
        </div>

        <div
          v-for="item in filteredBellNotices"
          :key="item.uid"
          @click="handleNotificationClick(item)"
          :class="[
            item.isUnread ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50/70',
            item.actionUrl ? 'cursor-pointer' : '',
          ]"
          class="p-3.5 flex flex-col gap-1.5 transition-colors"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span
                v-if="item.isUnread"
                class="w-2 h-2 rounded-full bg-primary shrink-0"
                title="Chưa đọc"
              ></span>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-bold border truncate"
                :class="itemBadgeClass(item)"
              >
                {{ item.badge }}
              </span>
            </div>
            <span class="text-[11px] text-gray-400 shrink-0">{{ formatDateTime(item.createdAt) }}</span>
          </div>

          <div class="text-xs sm:text-[13px] font-bold text-gray-900 leading-snug">
            {{ item.title }}
          </div>
          <p class="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
            {{ item.content }}
          </p>

          <div class="flex items-center justify-between gap-2 mt-0.5">
            <span v-if="item.senderText" class="text-[11px] text-gray-400 truncate">
              Từ: {{ item.senderText }}
            </span>
            <span
              v-if="item.actionUrl"
              class="ml-auto text-xs font-bold text-primary hover:underline whitespace-nowrap"
            >
              {{ item.actionLabel || 'Xem chi tiết' }} →
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 2. Chế độ Banner cảnh báo ngay đầu vùng nội dung (chỉ hiện Cảnh báo Hệ thống & Thông báo Admin) -->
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
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import {
  getMyNoticesApi,
  markNoticesReadApi,
  type PersonalNotificationItemDto,
  type SystemAutoAlertDto,
  type UserAnnouncementItemDto,
} from '@/api/user.api'
import { useAuthStore } from '@/stores/authStore'

const props = withDefaults(
  defineProps<{
    mode?: 'banner' | 'bell'
  }>(),
  { mode: 'banner' },
)

const router = useRouter()
const authStore = useAuthStore()
const isDropdownOpen = ref(false)
const activeTab = ref<'all' | 'admin_system' | 'activity'>('all')

interface DisplayNotice {
  uid: string
  personalId?: number
  group: 'admin_system' | 'activity'
  category?: string
  severity: 'info' | 'warning' | 'critical'
  badge: string
  title: string
  content: string
  senderText?: string
  actionUrl?: string
  actionLabel?: string
  createdAt?: string | null
  dismissible: boolean
  isUnread: boolean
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
const personalNotifications = ref<PersonalNotificationItemDto[]>([])

const loadNotices = async () => {
  if (!authStore.token) return
  try {
    const data = await getMyNoticesApi()
    systemAlerts.value = data.systemAlerts || []
    adminAnnouncements.value = data.adminAnnouncements || []
    personalNotifications.value = data.personalNotifications || []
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

const toggleBellDropdown = () => {
  isDropdownOpen.value = !isDropdownOpen.value
  if (isDropdownOpen.value) {
    loadNotices()
  }
}

const activeSystemAlerts = computed<SystemAutoAlertDto[]>(() => {
  const user = authStore.user
  return systemAlerts.value.filter((alert) => {
    if (alert.id === 'auto-weak-password' && user?.weakPasswordWarning === false) {
      return false
    }
    if (alert.id === 'auto-password-expired-90d' && user?.passwordExpiredWarning === false) {
      return false
    }
    if (alert.id === 'auto-admin-2fa' && user?.two_factor_enabled === true) {
      return false
    }
    return true
  })
})

watch(
  () => [
    authStore.user?.weakPasswordWarning,
    authStore.user?.passwordExpiredWarning,
    authStore.user?.two_factor_enabled,
  ],
  ([weakWarn, expiredWarn, twoFactorEnabled]) => {
    systemAlerts.value = systemAlerts.value.filter((alert) => {
      if (alert.id === 'auto-weak-password' && weakWarn === false) return false
      if (alert.id === 'auto-password-expired-90d' && expiredWarn === false) return false
      if (alert.id === 'auto-admin-2fa' && twoFactorEnabled === true) return false
      return true
    })
  },
)

const adminSystemNotices = computed<DisplayNotice[]>(() => {
  const list: DisplayNotice[] = []

  for (const alert of activeSystemAlerts.value) {
    list.push({
      uid: `sys:${alert.id}`,
      group: 'admin_system',
      category: 'system',
      severity: alert.severity,
      badge: alert.severityLabel || 'Cảnh báo hệ thống',
      title: alert.title,
      content: alert.content,
      senderText: 'Hệ thống bảo mật',
      actionUrl: alert.actionUrl,
      actionLabel: alert.actionLabel,
      createdAt: alert.createdAt,
      dismissible: alert.id !== 'auto-password-expired-90d',
      isUnread: true,
    })
  }

  for (const ann of adminAnnouncements.value) {
    list.push({
      uid: `ann:${ann.id}`,
      group: 'admin_system',
      category: 'admin_announcement',
      severity: ann.severity,
      badge: `Admin • ${ann.severityLabel}`,
      title: ann.title,
      content: ann.content,
      senderText: ann.authorName || 'Quản trị viên',
      createdAt: ann.createdAt,
      dismissible: true,
      isUnread: !dismissedIds.value.has(`ann:${ann.id}`),
    })
  }

  return list
})

const activityNotices = computed<DisplayNotice[]>(() =>
  personalNotifications.value.map((n) => ({
    uid: `notif:${n.id}`,
    personalId: n.id > 0 ? n.id : undefined,
    group: 'activity',
    category: n.category,
    severity: n.severity,
    badge: n.categoryLabel || 'Thông báo',
    title: n.title,
    content: n.content,
    senderText: n.senderName
      ? `${n.senderRoleLabel} ${n.senderName}`
      : n.senderRoleLabel || 'Hệ thống',
    actionUrl: n.actionUrl || undefined,
    actionLabel: n.actionLabel || undefined,
    createdAt: n.createdAt,
    dismissible: true,
    isUnread: !n.isRead,
  })),
)

const allBellNotices = computed<DisplayNotice[]>(() => {
  // Ưu tiên cảnh báo critical lên đầu, sau đó sắp xếp theo thời gian mới nhất
  const criticalSys = adminSystemNotices.value.filter((n) => n.severity === 'critical')
  const rest = [
    ...adminSystemNotices.value.filter((n) => n.severity !== 'critical'),
    ...activityNotices.value,
  ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
  return [...criticalSys, ...rest]
})

const filteredBellNotices = computed(() => {
  if (activeTab.value === 'admin_system') return adminSystemNotices.value
  if (activeTab.value === 'activity') return activityNotices.value
  return allBellNotices.value
})

const filterTabs = computed(() => [
  { key: 'all' as const, label: 'Tất cả', count: allBellNotices.value.length },
  { key: 'admin_system' as const, label: 'Admin & Hệ thống', count: adminSystemNotices.value.length },
  { key: 'activity' as const, label: 'Ca thi & Báo cáo', count: activityNotices.value.length },
])

const visibleBannerNotices = computed(() =>
  adminSystemNotices.value.filter((n) => !dismissedIds.value.has(n.uid)).slice(0, 3),
)

const hasUnreadPersonal = computed(() =>
  personalNotifications.value.some((n) => n.id > 0 && !n.isRead),
)

const unreadBadgeCount = computed(() => {
  const unreadPersonal = personalNotifications.value.filter((n) => !n.isRead).length
  const activeSys = activeSystemAlerts.value.length
  const unreadAnn = adminAnnouncements.value.filter((a) => !dismissedIds.value.has(`ann:${a.id}`)).length
  return unreadPersonal + activeSys + unreadAnn
})

const handleNotificationClick = async (item: DisplayNotice) => {
  if (item.personalId && item.isUnread) {
    const target = personalNotifications.value.find((n) => n.id === item.personalId)
    if (target) target.isRead = true
    markNoticesReadApi(item.personalId).catch(() => {})
  } else if (item.uid.startsWith('ann:')) {
    dismissNotice(item.uid)
  }

  if (item.actionUrl) {
    isDropdownOpen.value = false
    router.push(item.actionUrl)
  }
}

const handleMarkAllRead = async () => {
  personalNotifications.value = personalNotifications.value.map((n) => ({
    ...n,
    isRead: true,
  }))
  for (const ann of adminAnnouncements.value) {
    dismissNotice(`ann:${ann.id}`)
  }
  try {
    await markNoticesReadApi()
  } catch {
    // ignore
  }
}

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

const itemBadgeClass = (item: DisplayNotice) => {
  if (item.category === 'exam_session') return 'bg-indigo-100 text-indigo-700 border-indigo-200'
  if (item.category === 'report_received') return 'bg-orange-100 text-orange-800 border-orange-200'
  if (item.category === 'report_resolved') return 'bg-emerald-100 text-emerald-700 border-emerald-200'
  if (item.category === 'shared_bank') return 'bg-purple-100 text-purple-700 border-purple-200'
  return badgeClass(item.severity)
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
