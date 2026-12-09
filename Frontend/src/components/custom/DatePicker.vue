<template>
  <div class="w-full">
    <VueDatePicker
      :key="pickerKey"
      v-model="date"
      :time-config="{ enableTimePicker: props.enableTimePicker }"
      :formats="{ input: props.enableTimePicker ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy' }"
      :teleport="true"
      auto-apply
      :placeholder="placeholder"
      @overlay-toggle="handleOverlayToggle"
      @closed="handleMenuClosed"
    >
      <template #dp-input="{ value }">
        <div
          class="mt-2 px-3 py-2 pr-8 border border-gray-300 rounded-lg bg-primary/5 flex items-center gap-2 focus-within:border-blue-500 focus-within:shadow-[0_0_0_3px_rgba(59,130,246,0.1),0_0_20px_rgba(59,130,246,0.15)] focus-within:bg-primary/5 cursor-pointer"
        >
          <Icon name="calendar" size="20" color="#62738b" class="shrink-0"></Icon>
          <input
            type="text"
            :value="value"
            :placeholder="placeholder"
            readonly
            class="outline-none w-full bg-transparent cursor-pointer text-[#62738b]"
          />
        </div>
      </template>
    </VueDatePicker>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { VueDatePicker } from '@vuepic/vue-datepicker'
import '@vuepic/vue-datepicker/dist/main.css'
import Icon from './Icon.vue'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    enableTimePicker?: boolean
  }>(),
  {
    enableTimePicker: true,
  },
)

const date = defineModel<Date | string | null>({ default: null })

// Workaround cho bug @vuepic/vue-datepicker v14:
// Khi mở overlay chọn giờ/tháng/năm rồi bấm ra ngoài đóng menu, `state.arrowNavigationLevel`
// không được reset về 0 khiến DpCalendar bị gắn `inert` ở lần mở tiếp theo.
const pickerKey = ref(0)
let hasToggledOverlay = false

const handleOverlayToggle = (payload: { open: boolean }) => {
  if (payload?.open) {
    hasToggledOverlay = true
  }
}

const handleMenuClosed = () => {
  if (hasToggledOverlay) {
    hasToggledOverlay = false
    pickerKey.value += 1
  }
}
</script>
