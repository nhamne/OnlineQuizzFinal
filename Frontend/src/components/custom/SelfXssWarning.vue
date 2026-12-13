<template></template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { isDevToolsShortcut, printSelfXssConsoleWarning } from '@/utils/selfXssGuard'

let resizeCheckTimer: ReturnType<typeof setTimeout> | null = null
let wasDevToolsOpen = false

const DEVTOOLS_DIMENSION_THRESHOLD = 160

const handleKeydown = (e: KeyboardEvent) => {
  if (!isDevToolsShortcut(e)) return
  printSelfXssConsoleWarning(true)
}

const checkDockedDevToolsOpen = () => {
  if (typeof window === 'undefined') return
  const widthDiff = window.outerWidth - window.innerWidth
  const heightDiff = window.outerHeight - window.innerHeight
  const isOpenNow =
    widthDiff > DEVTOOLS_DIMENSION_THRESHOLD || heightDiff > DEVTOOLS_DIMENSION_THRESHOLD

  if (isOpenNow && !wasDevToolsOpen) {
    printSelfXssConsoleWarning(false)
  }
  wasDevToolsOpen = isOpenNow
}

const handleResize = () => {
  if (resizeCheckTimer) clearTimeout(resizeCheckTimer)
  resizeCheckTimer = setTimeout(checkDockedDevToolsOpen, 250)
}

onMounted(() => {
  printSelfXssConsoleWarning(true)

  const widthDiff = window.outerWidth - window.innerWidth
  const heightDiff = window.outerHeight - window.innerHeight
  wasDevToolsOpen =
    widthDiff > DEVTOOLS_DIMENSION_THRESHOLD || heightDiff > DEVTOOLS_DIMENSION_THRESHOLD

  window.addEventListener('keydown', handleKeydown, false)
  window.addEventListener('resize', handleResize, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, false)
  window.removeEventListener('resize', handleResize)
  if (resizeCheckTimer) clearTimeout(resizeCheckTimer)
})
</script>
