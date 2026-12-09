<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      @mousedown.self="handleClose"
    >
      <div
        class="bg-white rounded-3xl shadow-2xl w-full overflow-hidden flex flex-col max-h-[92vh]"
        :class="mode === 'cover' ? 'max-w-2xl' : 'max-w-lg'"
      >
        <!-- Header -->
        <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
          <div>
            <h3 class="text-lg font-bold text-gray-900">
              {{ mode === 'cover' ? 'Cập nhật ảnh bìa' : 'Cập nhật ảnh đại diện' }}
            </h3>
            <p class="text-xs text-gray-500 mt-0.5">
              {{
                imageSrc
                  ? 'Kéo ảnh để điều chỉnh vị trí, phóng to/thu nhỏ hoặc xoay ảnh trước khi lưu'
                  : 'Chọn ảnh từ thiết bị của bạn (JPG, PNG, WebP, GIF)'
              }}
            </p>
          </div>
          <button
            type="button"
            :disabled="isSubmitting"
            @click="handleClose"
            class="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Đóng"
          >
            <Icon name="x" size="20" />
          </button>
        </div>

        <!-- Body -->
        <div class="p-6 overflow-y-auto flex flex-col gap-5">
          <!-- Hidden file input -->
          <input
            ref="fileInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            class="hidden"
            @change="onFileChange"
          />

          <!-- Error message -->
          <div
            v-if="localError"
            class="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-600 font-medium"
          >
            {{ localError }}
          </div>

          <!-- State 1: Chưa chọn ảnh mới -->
          <div v-if="!imageSrc" class="flex flex-col gap-5">
            <!-- Preview ảnh hiện tại nếu có -->
            <div v-if="currentImageUrl" class="flex flex-col items-center gap-2">
              <span class="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Ảnh hiện tại
              </span>
              <div
                v-if="mode === 'avatar'"
                class="w-32 h-32 rounded-full overflow-hidden border-4 border-primary/20 shadow-md"
              >
                <img :src="currentImageUrl" alt="Ảnh đại diện hiện tại" referrerpolicy="no-referrer" class="w-full h-full object-cover" />
              </div>
              <div
                v-else
                class="w-full aspect-[16/5] rounded-2xl overflow-hidden border border-gray-200 shadow-xs"
              >
                <img :src="currentImageUrl" alt="Ảnh bìa hiện tại" class="w-full h-full object-cover" />
              </div>
            </div>

            <!-- Dropzone chọn ảnh -->
            <div
              @click="openFilePicker"
              @dragover.prevent="isDraggingFile = true"
              @dragleave.prevent="isDraggingFile = false"
              @drop.prevent="onDropFile"
              :class="
                isDraggingFile
                  ? 'border-primary bg-blue-50/70'
                  : 'border-gray-300 bg-gray-50/70 hover:border-primary hover:bg-blue-50/40'
              "
              class="border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-all"
            >
              <div
                class="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center"
              >
                <Icon name="upload" size="28" />
              </div>
              <div>
                <p class="text-sm font-bold text-gray-800">
                  Nhấn để chọn ảnh hoặc kéo thả vào đây
                </p>
                <p class="text-xs text-gray-500 mt-1">
                  Hỗ trợ JPG, PNG, WebP, GIF • Dung lượng tối đa {{ mode === 'cover' ? '5MB' : '3MB' }}
                </p>
              </div>
            </div>
          </div>

          <!-- State 2: Đã chọn ảnh -> Chỉnh sửa vị trí, phóng to, xoay như Zalo -->
          <div v-else class="flex flex-col gap-4">
            <!-- Vùng khung cắt ảnh tương tác -->
            <div class="w-full flex justify-center">
              <div
                ref="stageRef"
                @pointerdown="onPointerDown"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp"
                @pointercancel="onPointerUp"
                @wheel.prevent="onWheelZoom"
                :style="{
                  width: `${frameWidth}px`,
                  height: `${frameHeight}px`,
                }"
                class="relative bg-slate-900 overflow-hidden select-none touch-none rounded-2xl shadow-inner"
                :class="isPanning ? 'cursor-grabbing' : 'cursor-grab'"
              >
                <img
                  v-if="imageLoaded"
                  :src="imageSrc"
                  alt="Xem trước"
                  draggable="false"
                  class="absolute top-1/2 left-1/2 max-w-none max-h-none pointer-events-none select-none"
                  :style="imageTransformStyle"
                />

                <!-- Lớp phủ mặt nạ hình tròn cho ảnh đại diện -->
                <div
                  v-if="mode === 'avatar'"
                  class="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <div
                    class="w-[240px] h-[240px] rounded-full border-2 border-white/95 shadow-[0_0_0_9999px_rgba(15,23,42,0.58)]"
                  ></div>
                </div>

                <!-- Khung viền cho ảnh bìa -->
                <div
                  v-else
                  class="pointer-events-none absolute inset-0 border-2 border-white/85 rounded-2xl"
                ></div>

                <!-- Nhãn hướng dẫn kéo -->
                <div
                  class="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 text-white text-[11px] font-medium backdrop-blur-xs whitespace-nowrap"
                >
                  Kéo ảnh để di chuyển • Cuộn chuột để thu phóng
                </div>
              </div>
            </div>

            <!-- Thanh điều khiển Zoom + Xoay + Đặt lại + Chọn ảnh khác -->
            <div class="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  @click="adjustZoom(-0.15)"
                  class="w-8 h-8 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold text-base flex items-center justify-center cursor-pointer shrink-0"
                  title="Thu nhỏ"
                >
                  −
                </button>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.01"
                  :value="zoom"
                  @input="onZoomSliderInput"
                  class="flex-1 accent-primary cursor-pointer"
                />
                <button
                  type="button"
                  @click="adjustZoom(0.15)"
                  class="w-8 h-8 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold text-base flex items-center justify-center cursor-pointer shrink-0"
                  title="Phóng to"
                >
                  +
                </button>
                <span class="text-xs font-bold text-gray-600 w-11 text-right shrink-0">
                  {{ Math.round(zoom * 100) }}%
                </span>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="rotateImage"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition-colors cursor-pointer"
                  >
                    <Icon name="reload" size="14" />
                    <span>Xoay 90°</span>
                  </button>
                  <button
                    type="button"
                    @click="resetTransform"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition-colors cursor-pointer"
                  >
                    <span>Đặt lại</span>
                  </button>
                </div>

                <button
                  type="button"
                  @click="openFilePicker"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-xs font-semibold text-primary transition-colors cursor-pointer"
                >
                  <Icon name="upload" size="14" />
                  <span>Chọn ảnh khác</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div
          class="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <button
              v-if="currentImageUrl"
              type="button"
              :disabled="isSubmitting"
              @click="handleRemove"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Icon name="trash" size="16" />
              <span>{{ mode === 'cover' ? 'Xóa ảnh bìa' : 'Xóa ảnh đại diện' }}</span>
            </button>
          </div>

          <div class="flex items-center gap-2.5 ml-auto">
            <Button variant="secondary" :disabled="isSubmitting" @click="handleClose">
              Hủy
            </Button>
            <Button
              v-if="imageSrc"
              variant="primary"
              icon="save"
              :disabled="isSubmitting || !imageLoaded"
              @click="handleSaveCropped"
            >
              {{ isSubmitting ? 'Đang lưu...' : 'Lưu ảnh' }}
            </Button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    mode: 'avatar' | 'cover'
    currentImageUrl?: string
    isSubmitting?: boolean
  }>(),
  {
    currentImageUrl: '',
    isSubmitting: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [dataUrl: string]
  remove: []
}>()

const fileInputRef = ref<HTMLInputElement | null>(null)
const stageRef = ref<HTMLDivElement | null>(null)

const imageSrc = ref('')
const imageLoaded = ref(false)
const naturalWidth = ref(0)
const naturalHeight = ref(0)
const loadedImageEl = ref<HTMLImageElement | null>(null)

const zoom = ref(1)
const rotation = ref(0)
const offsetX = ref(0)
const offsetY = ref(0)

const isPanning = ref(false)
const panStartX = ref(0)
const panStartY = ref(0)
const panOriginX = ref(0)
const panOriginY = ref(0)

const isDraggingFile = ref(false)
const localError = ref('')

// Kích thước vùng hiển thị crop (avatar: 280x280 với vòng tròn cắt 240x240; cover: 560x175 tỉ lệ 16:5)
const frameWidth = computed(() => {
  if (props.mode === 'avatar') return 280
  if (typeof window !== 'undefined' && window.innerWidth < 640) {
    return Math.max(280, window.innerWidth - 80)
  }
  return 560
})

const frameHeight = computed(() => {
  if (props.mode === 'avatar') return 280
  return Math.round((frameWidth.value * 5) / 16)
})

const cropAreaWidth = computed(() => (props.mode === 'avatar' ? 240 : frameWidth.value))
const cropAreaHeight = computed(() => (props.mode === 'avatar' ? 240 : frameHeight.value))

const effectiveDims = computed(() => {
  const isRotated90 = Math.abs(rotation.value % 180) === 90
  return {
    w: isRotated90 ? naturalHeight.value : naturalWidth.value,
    h: isRotated90 ? naturalWidth.value : naturalHeight.value,
  }
})

const baseScale = computed(() => {
  const { w, h } = effectiveDims.value
  if (!w || !h) return 1
  return Math.max(cropAreaWidth.value / w, cropAreaHeight.value / h)
})

const totalScale = computed(() => baseScale.value * zoom.value)

const clampOffsets = (x: number, y: number) => {
  const { w, h } = effectiveDims.value
  const scaledW = w * totalScale.value
  const scaledH = h * totalScale.value
  const maxX = Math.max(0, (scaledW - cropAreaWidth.value) / 2)
  const maxY = Math.max(0, (scaledH - cropAreaHeight.value) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, x)),
    y: Math.min(maxY, Math.max(-maxY, y)),
  }
}

const imageTransformStyle = computed(() => ({
  width: `${naturalWidth.value}px`,
  height: `${naturalHeight.value}px`,
  transform: `translate(calc(-50% + ${offsetX.value}px), calc(-50% + ${offsetY.value}px)) rotate(${rotation.value}deg) scale(${totalScale.value})`,
  transformOrigin: 'center center',
}))

const resetAllState = () => {
  imageSrc.value = ''
  imageLoaded.value = false
  loadedImageEl.value = null
  naturalWidth.value = 0
  naturalHeight.value = 0
  zoom.value = 1
  rotation.value = 0
  offsetX.value = 0
  offsetY.value = 0
  localError.value = ''
  isDraggingFile.value = false
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      resetAllState()
    }
  },
)

const openFilePicker = () => {
  fileInputRef.value?.click()
}

const processSelectedFile = (file: File) => {
  localError.value = ''
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowedTypes.includes(file.type)) {
    localError.value = 'Chỉ hỗ trợ file ảnh JPG, PNG, WebP hoặc GIF.'
    return
  }

  const maxMb = props.mode === 'cover' ? 5 : 3
  if (file.size > maxMb * 1024 * 1024) {
    localError.value = `Dung lượng file gốc tối đa là ${maxMb}MB.`
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : ''
    if (!dataUrl) return

    const img = new Image()
    img.onload = () => {
      loadedImageEl.value = img
      naturalWidth.value = img.naturalWidth
      naturalHeight.value = img.naturalHeight
      imageSrc.value = dataUrl
      zoom.value = 1
      rotation.value = 0
      offsetX.value = 0
      offsetY.value = 0
      imageLoaded.value = true
    }
    img.onerror = () => {
      localError.value = 'Không thể đọc file ảnh này. Vui lòng chọn ảnh khác.'
    }
    img.src = dataUrl
  }
  reader.readAsDataURL(file)
}

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) processSelectedFile(file)
}

const onDropFile = (event: DragEvent) => {
  isDraggingFile.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) processSelectedFile(file)
}

const onPointerDown = (event: PointerEvent) => {
  if (!imageLoaded.value) return
  isPanning.value = true
  panStartX.value = event.clientX
  panStartY.value = event.clientY
  panOriginX.value = offsetX.value
  panOriginY.value = offsetY.value
  ;(event.currentTarget as HTMLElement)?.setPointerCapture?.(event.pointerId)
}

const onPointerMove = (event: PointerEvent) => {
  if (!isPanning.value) return
  const dx = event.clientX - panStartX.value
  const dy = event.clientY - panStartY.value
  const clamped = clampOffsets(panOriginX.value + dx, panOriginY.value + dy)
  offsetX.value = clamped.x
  offsetY.value = clamped.y
}

const onPointerUp = () => {
  isPanning.value = false
}

const setZoom = (next: number) => {
  zoom.value = Math.min(3, Math.max(1, Number(next.toFixed(2))))
  const clamped = clampOffsets(offsetX.value, offsetY.value)
  offsetX.value = clamped.x
  offsetY.value = clamped.y
}

const onZoomSliderInput = (event: Event) => {
  const val = Number((event.target as HTMLInputElement).value)
  setZoom(val)
}

const adjustZoom = (delta: number) => {
  setZoom(zoom.value + delta)
}

const onWheelZoom = (event: WheelEvent) => {
  if (!imageLoaded.value) return
  const delta = event.deltaY < 0 ? 0.1 : -0.1
  setZoom(zoom.value + delta)
}

const rotateImage = () => {
  rotation.value = (rotation.value + 90) % 360
  const clamped = clampOffsets(offsetX.value, offsetY.value)
  offsetX.value = clamped.x
  offsetY.value = clamped.y
}

const resetTransform = () => {
  zoom.value = 1
  rotation.value = 0
  offsetX.value = 0
  offsetY.value = 0
}

const handleClose = () => {
  if (props.isSubmitting) return
  emit('update:modelValue', false)
}

const handleRemove = () => {
  if (props.isSubmitting) return
  emit('remove')
}

const handleSaveCropped = () => {
  if (!loadedImageEl.value || !imageLoaded.value) return

  const outW = props.mode === 'avatar' ? 512 : 1200
  const outH = props.mode === 'avatar' ? 512 : 375

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const ratioX = outW / cropAreaWidth.value
  const ratioY = outH / cropAreaHeight.value
  const ratio = (ratioX + ratioY) / 2

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, outW, outH)

  ctx.save()
  ctx.translate(outW / 2 + offsetX.value * ratio, outH / 2 + offsetY.value * ratio)
  ctx.rotate((rotation.value * Math.PI) / 180)
  ctx.scale(totalScale.value * ratio, totalScale.value * ratio)
  ctx.drawImage(
    loadedImageEl.value,
    -naturalWidth.value / 2,
    -naturalHeight.value / 2,
  )
  ctx.restore()

  // Tự động nén thích ứng để ảnh sau giải mã luôn <= 460KB (đáp ứng giới hạn 500KB lưu bền vững trong DB)
  const MAX_DECODED_BYTES = 460 * 1024
  const estimateDecodedBytes = (dataUrl: string) => {
    const base64 = dataUrl.split(',')[1] || ''
    return Math.floor((base64.length * 3) / 4)
  }

  let outputDataUrl = canvas.toDataURL('image/webp', 0.88)
  if (!outputDataUrl.startsWith('data:image/webp') || estimateDecodedBytes(outputDataUrl) > MAX_DECODED_BYTES) {
    const candidates: Array<[string, number]> = [
      ['image/webp', 0.78],
      ['image/webp', 0.68],
      ['image/webp', 0.55],
      ['image/jpeg', 0.82],
      ['image/jpeg', 0.7],
      ['image/jpeg', 0.55],
    ]
    for (const [mime, quality] of candidates) {
      const next = canvas.toDataURL(mime, quality)
      outputDataUrl = next
      if (estimateDecodedBytes(next) <= MAX_DECODED_BYTES) break
    }
  }
  emit('save', outputDataUrl)
}
</script>
