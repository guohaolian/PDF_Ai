<template>
  <div
    class="relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200"
    :class="isDragging ? 'border-blue-400 bg-blue-50' : 'border-slate-300 hover:border-blue-300 hover:bg-slate-50'"
    @dragover.prevent="isDragging = true"
    @dragleave.prevent="isDragging = false"
    @drop.prevent="onDrop"
    @click="fileInput?.click()"
  >
    <input
      ref="fileInput"
      type="file"
      accept="application/pdf"
      class="hidden"
      @change="onFileChange"
    />

    <div v-if="!uploading">
      <div class="text-5xl mb-4">📄</div>
      <p class="text-lg font-semibold text-slate-700">拖拽 PDF 到此处</p>
      <p class="text-sm text-slate-400 mt-1">或点击选择文件（最大 20MB）</p>
    </div>

    <div v-else class="flex flex-col items-center gap-3">
      <LoadingSpinner :text="statusText" />
    </div>
  </div>

  <ErrorAlert :msg="localError" @dismiss="localError = null" class="mt-3" />
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import LoadingSpinner from '../common/LoadingSpinner.vue'
import ErrorAlert from '../common/ErrorAlert.vue'
import { usePaperStore } from '../../stores/paper'

const store = usePaperStore()
const fileInput = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const localError = ref<string | null>(null)

const uploading = computed(() =>
  store.status === 'uploading' || store.status === 'summarizing'
)

const statusText = computed(() =>
  store.status === 'uploading' ? '正在上传并解析 PDF...' : 'AI 正在分析论文，请稍候...'
)

function onDrop(e: DragEvent) {
  isDragging.value = false
  const file = e.dataTransfer?.files[0]
  if (file) handleFile(file)
}

function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) handleFile(file)
}

function handleFile(file: File) {
  localError.value = null
  if (file.type !== 'application/pdf') {
    localError.value = '只支持 PDF 文件'
    return
  }
  if (file.size > 20 * 1024 * 1024) {
    localError.value = '文件大小超过 20MB 限制'
    return
  }
  store.upload(file)
}
</script>
