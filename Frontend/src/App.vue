<template>
  <div id="app">
    <router-view></router-view>
    <AccountLockedModal />
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import AccountLockedModal from '@/components/custom/AccountLockedModal.vue'
import { useAuthStore } from '@/stores/authStore'
import { startSessionEventStream, stopSessionEventStream } from '@/utils/sessionEvents'

const authStore = useAuthStore()

watch(
  [() => authStore.token, () => authStore.user?.id],
  ([token]) => {
    if (token) {
      startSessionEventStream()
    } else {
      stopSessionEventStream()
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  stopSessionEventStream()
})
</script>
