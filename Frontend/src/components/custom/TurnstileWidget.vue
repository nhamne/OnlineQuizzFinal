<template>
  <div v-if="isTurnstileEnabled" class="w-full">
    <div
      ref="containerRef"
      class="w-full min-h-[65px] flex items-center justify-center"
    ></div>
    <p v-if="widgetError" class="mt-1.5 text-xs text-red-600 text-center">
      {{ widgetError }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  TURNSTILE_SITE_KEY,
  isTurnstileEnabled,
  loadTurnstileScript,
} from '@/utils/turnstile'

interface Props {
  action?: string
}

const props = withDefaults(defineProps<Props>(), {
  action: 'auth',
})

const token = defineModel<string>({ default: '' })
const containerRef = ref<HTMLElement | null>(null)
const widgetError = ref('')
let widgetId: string | null = null
let isDestroyed = false

const renderWidget = async () => {
  if (!isTurnstileEnabled || !containerRef.value) return
  widgetError.value = ''

  try {
    const turnstile = await loadTurnstileScript()
    if (isDestroyed || !containerRef.value) return

    widgetId = turnstile.render(containerRef.value, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'light',
      size: 'flexible',
      language: 'vi',
      action: props.action,
      callback: (verifiedToken: string) => {
        token.value = verifiedToken
        widgetError.value = ''
      },
      'expired-callback': () => {
        token.value = ''
      },
      'timeout-callback': () => {
        token.value = ''
      },
      'error-callback': () => {
        token.value = ''
        widgetError.value = 'Không thể xác minh bảo mật. Vui lòng thử lại.'
      },
    })
  } catch (err: any) {
    if (!isDestroyed) {
      token.value = ''
      widgetError.value = err?.message || 'Không thể tải xác minh bảo mật (CAPTCHA).'
    }
  }
}

const reset = () => {
  token.value = ''
  widgetError.value = ''
  const api = (window as any).turnstile
  if (widgetId && api?.reset) {
    try {
      api.reset(widgetId)
    } catch {
      // ignore reset errors if widget was unmounted
    }
  }
}

onMounted(() => {
  void renderWidget()
})

onUnmounted(() => {
  isDestroyed = true
  token.value = ''
  const api = (window as any).turnstile
  if (widgetId && api?.remove) {
    try {
      api.remove(widgetId)
    } catch {
      // ignore
    }
  }
  widgetId = null
})

defineExpose({ reset })
</script>
