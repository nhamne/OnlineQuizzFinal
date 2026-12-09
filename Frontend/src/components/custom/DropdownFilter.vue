<template>
  <div class="relative" ref="dropdownRef" :type="type">
    <!-- ref="dropdownRef" này để khai báo toàn bộ cái div bao bọc component đó tên là dropdownRef -->
    <slot name="button" :toggle="toggleDropdown" :isOpen="isOpenFilter" :label="renderItem">
      <div
        @click="toggleDropdown"
        :class="[
          isOpenFilter == true
            ? 'border-blue-500 shadow-[0_0_0_3px_rgba(59,130,246,0.1),0_0_20px_rgba(59,130,246,0.15)]'
            : 'border-gray-300',
          buttonClass || 'p-2 mt-2 rounded-lg',
        ]"
        class="flex items-center justify-between border cursor-pointer bg-white transition-all"
      >
        <div class="flex items-center gap-2 overflow-hidden mr-1 min-w-0">
          <Icon v-if="icon" :name="icon" size="20" class="shrink-0"></Icon>
          <span
            class="truncate min-w-0"
            :class="textClass || 'text-[15px] font-normal text-gray-500'"
            :title="renderItem"
          >{{ renderItem }}</span>
        </div>
        <Icon
          name="chevron-down"
          :size="iconSize"
          class="shrink-0"
          :custom-class="isOpenFilter ? 'rotate-180' : ''"
        />
      </div>
    </slot>
    <div
      v-if="isOpenFilter"
      class="absolute z-50 mt-2 w-full min-w-[150px] right-0 bg-white shadow-lg rounded-md border border-gray-300 overflow-y-auto max-h-60 custom-scrollbar"
      :class="menuClass"
    >
      <div
        v-if="multiple && list.length > 1"
        @click.stop="toggleSelectAll"
        class="px-4 py-2 border-b border-gray-100 hover:bg-primary/10 transition-colors duration-200 cursor-pointer flex items-center gap-2.5 text-xs font-semibold text-primary"
      >
        <input
          type="checkbox"
          :checked="isAllSelected"
          class="w-4 h-4 accent-primary rounded pointer-events-none shrink-0"
        />
        <span>{{ isAllSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả' }}</span>
      </div>
      <div
        v-if="list.length === 0"
        class="px-4 py-3 text-xs text-gray-400 text-center"
      >
        Không có dữ liệu
      </div>
      <div
        v-for="item in list"
        :key="item.key"
        @click="handleSelect(item.key)"
        class="px-4 py-2 hover:bg-primary/10 hover:text-black transition-colors duration-200 cursor-pointer flex items-center gap-2 min-w-0"
        :class="
          !multiple && model === item.key && props.type === 'filter'
            ? 'bg-dropdownitem! text-white!'
            : multiple && isSelected(item.key)
              ? 'bg-primary/5 text-primary font-medium'
              : ''
        "
      >
        <input
          v-if="multiple"
          type="checkbox"
          :checked="isSelected(item.key)"
          class="w-4 h-4 accent-primary rounded pointer-events-none shrink-0"
        />
        <slot name="icon">
          <Icon v-if="item.icon" :name="item.icon" size="18" class="shrink-0"></Icon>
        </slot>
        <span class="text-base truncate min-w-0" :title="item.name">{{ item.name }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import Icon from '@/components/custom/Icon.vue'

const props = withDefaults(
  defineProps<{
    list: any[] //list là 1 mảng dữ liệu truyền vào
    menuClass?: string
    buttonClass?: string
    textClass?: string
    placeholder?: string
    iconSize?: string | number
    type?: 'filter' | 'action'
    icon?: string
    multiple?: boolean
  }>(),
  {
    type: 'filter',
    iconSize: 16,
    multiple: false,
  },
)
const model = defineModel<string | number | boolean | (string | number)[]>() //model là giá trị hiện tại được chọn

const isOpenFilter = ref<boolean>(false)
const dropdownRef = ref<HTMLElement | null>(null)

const toggleDropdown = () => {
  isOpenFilter.value = !isOpenFilter.value
}

const isSelected = (key: string | number) => {
  if (!Array.isArray(model.value)) return false
  return model.value.includes(key)
}

const isAllSelected = computed(() => {
  if (!props.multiple || props.list.length === 0 || !Array.isArray(model.value)) return false
  return props.list.every((item) => model.value && (model.value as (string | number)[]).includes(item.key))
})

const toggleSelectAll = () => {
  if (!props.multiple) return
  if (isAllSelected.value) {
    model.value = []
  } else {
    model.value = props.list.map((item) => item.key)
  }
}

const handleSelect = (key: string | number | boolean) => {
  if (props.multiple) {
    const current = Array.isArray(model.value) ? [...model.value] : []
    const itemKey = key as string | number
    const idx = current.indexOf(itemKey)
    if (idx === -1) {
      current.push(itemKey)
    } else {
      current.splice(idx, 1)
    }
    model.value = current
    return
  }
  model.value = key // Gán giá trị mới, Vue tự động báo cho cha biết
  isOpenFilter.value = false // Đóng menu
}

//hàm này để kiểm tra xem có click vào bên ngoài dropdown không, nếu có thì đóng dropdown lại
const handleClickOutside = (event: MouseEvent) => {
  //nếu dropdownRef có giá trị và không chứa (contains) sự kiện click (tức là click ra bên ngoài)
  if (dropdownRef.value && !dropdownRef.value.contains(event.target as Node)) {
    isOpenFilter.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})

const renderItem = computed(() => {
  if (props.multiple) {
    const selectedKeys = Array.isArray(model.value) ? model.value : []
    if (selectedKeys.length === 0) return props.placeholder || 'Chọn mục...'
    const selectedNames = props.list
      .filter((item) => selectedKeys.includes(item.key))
      .map((item) => item.name)
    if (selectedNames.length === 0) return props.placeholder || 'Chọn mục...'
    if (selectedNames.length === 1) return selectedNames[0]
    return `Đã chọn ${selectedNames.length}: ${selectedNames.join(', ')}`
  }
  const activeItem = props.list.find((item) => item.key === model.value)
  return activeItem ? activeItem.name : props.placeholder || props.list[0]?.name || ''
})
</script>
