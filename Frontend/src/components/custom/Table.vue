<template>
  <table class="w-full text-left">
    <thead>
      <tr class="uppercase text-xs text-gray-400 font-semibold [&>th]:px-2 [&>th]:pb-2">
        <th class="w-12 p-4 text-center">
          <input
            type="checkbox"
            :checked="isAllSelected"
            :indeterminate.prop="isSomeSelected"
            @change="toggleSelectAll"
            class="w-4 h-4 cursor-pointer accent-primary rounded border-gray-300"
          />
        </th>
        <th :class="customClassTitle">STT</th>
        <th v-for="item in listTitle" :key="item.key" :class="[customClassTitle, item.thClass]">
          {{ item.title }}
        </th>
      </tr>
    </thead>
    <tbody>
      <!-- duyệt qua từng hàng dữ liệu-->
      <tr
        v-for="(item, index) in listBody"
        :key="item.id"
        class="hover:bg-primary/5 [&>td]:px-2 cursor-pointer transition-all duration-200"
        :class="[customClassBody, selectedIds.includes(item.id) ? 'bg-blue-50/70' : '']"
      >
        <td class="w-12 p-4 text-center" @click.stop>
          <input
            type="checkbox"
            :checked="selectedIds.includes(item.id)"
            @change="toggleRow(item.id)"
            class="w-4 h-4 cursor-pointer accent-primary rounded border-gray-300"
          />
        </td>
        <td class="py-4 text-medium">{{ index + 1 }}</td>

        <!--duyệt qua từng cột dữ liệu trong item, nó sẽ là dữ liệu của cột đó-->
        <td
          v-for="col in listTitle"
          :key="col.key"
          class="py-4 text-medium text-black/80"
          :class="col.tdClass"
        >
          <slot :name="col.key" :item="item">
            <span>{{ item[col.key] }}</span>
          </slot>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface TableColumn {
  title: string
  key: string
  thClass?: string
  tdClass?: string
}

interface TableData {
  id: number
  [key: string]: any
}

const props = withDefaults(
  defineProps<{
    customClassTitle?: string
    customClassBody?: string
    listBody?: TableData[]
    listTitle?: TableColumn[]
    selectedIds?: number[]
  }>(),
  {
    listBody: () => [],
    listTitle: () => [],
    selectedIds: () => [],
  },
)

const emit = defineEmits<{
  'update:selectedIds': [ids: number[]]
}>()

const isAllSelected = computed(
  () =>
    props.listBody.length > 0 &&
    props.listBody.every((item) => props.selectedIds.includes(item.id)),
)

const isSomeSelected = computed(
  () =>
    props.listBody.some((item) => props.selectedIds.includes(item.id)) && !isAllSelected.value,
)

const toggleSelectAll = () => {
  if (isAllSelected.value) {
    const visibleIds = new Set(props.listBody.map((item) => item.id))
    emit(
      'update:selectedIds',
      props.selectedIds.filter((id) => !visibleIds.has(id)),
    )
  } else {
    const merged = Array.from(new Set([...props.selectedIds, ...props.listBody.map((i) => i.id)]))
    emit('update:selectedIds', merged)
  }
}

const toggleRow = (id: number) => {
  if (props.selectedIds.includes(id)) {
    emit(
      'update:selectedIds',
      props.selectedIds.filter((x) => x !== id),
    )
  } else {
    emit('update:selectedIds', [...props.selectedIds, id])
  }
}
</script>
