<template>
  <div v-if="password.length > 0" class="w-full mt-1.5 space-y-1.5">
    <div class="flex items-center gap-2">
      <div class="flex-1 grid grid-cols-4 gap-1">
        <div
          v-for="seg in 4"
          :key="seg"
          class="h-1.5 rounded-full transition-colors duration-200"
          :class="seg <= score ? barColorClass : 'bg-gray-200'"
        ></div>
      </div>
      <span class="text-[11px] font-semibold shrink-0" :class="labelColorClass">
        {{ strengthLabel }}
      </span>
    </div>

    <div class="flex flex-wrap gap-x-3 gap-y-1">
      <span
        v-for="rule in rules"
        :key="rule.key"
        class="inline-flex items-center gap-1 text-[11px]"
        :class="rule.passed ? 'text-emerald-600 font-medium' : 'text-gray-400'"
      >
        <span>{{ rule.passed ? '✓' : '○' }}</span>
        <span>{{ rule.label }}</span>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getPasswordPolicyRules } from '@/utils/passwordPolicy'

const props = withDefaults(
  defineProps<{
    password: string
    role?: string
  }>(),
  {
    role: 'student',
  },
)

const rules = computed(() => getPasswordPolicyRules(props.password, props.role))

const score = computed(() => {
  const pwd = props.password || ''
  if (!pwd) return 0
  let pts = 0
  const minLen = props.role === 'admin' ? 12 : 8
  if (pwd.length >= minLen) pts += 1
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) pts += 1
  else if (/[A-Za-z]/.test(pwd) && props.role !== 'admin') pts += 1
  if (/\d/.test(pwd)) pts += 1
  if (/[^A-Za-z0-9]/.test(pwd) || pwd.length >= minLen + 4) pts += 1
  return Math.max(1, Math.min(4, pts))
})

const strengthLabel = computed(() => {
  if (score.value <= 1) return 'Yếu'
  if (score.value === 2) return 'Trung bình'
  if (score.value === 3) return 'Khá'
  return 'Mạnh'
})

const barColorClass = computed(() => {
  if (score.value <= 1) return 'bg-red-500'
  if (score.value === 2) return 'bg-amber-500'
  if (score.value === 3) return 'bg-sky-500'
  return 'bg-emerald-500'
})

const labelColorClass = computed(() => {
  if (score.value <= 1) return 'text-red-600'
  if (score.value === 2) return 'text-amber-600'
  if (score.value === 3) return 'text-sky-600'
  return 'text-emerald-600'
})
</script>
