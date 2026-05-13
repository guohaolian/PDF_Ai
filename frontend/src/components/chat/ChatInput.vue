<template>
  <div class="flex gap-2 p-3 bg-white border-t border-slate-200">
    <textarea
      ref="textareaRef"
      v-model="input"
      :disabled="disabled || loading"
      placeholder="基于论文内容提问，按 Enter 发送，Shift+Enter 换行..."
      rows="1"
      class="flex-1 resize-none rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent disabled:bg-slate-50 disabled:cursor-not-allowed transition-shadow"
      style="max-height: 120px; overflow-y: auto;"
      @keydown.enter.exact.prevent="submit"
      @input="autoResize"
    />
    <button
      v-if="!loading"
      @click="submit"
      :disabled="disabled || !input.trim()"
      class="shrink-0 w-10 h-10 self-end rounded-xl bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
      aria-label="发送"
      title="发送"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
      </svg>
    </button>

    <button
      v-else
      @click="cancel"
      :disabled="disabled"
      class="shrink-0 w-10 h-10 self-end rounded-xl bg-slate-600 text-white flex items-center justify-center hover:bg-slate-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
      aria-label="停止生成"
      title="停止生成"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
        <path d="M6 6h12v12H6z" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

const props = defineProps<{ disabled?: boolean; loading?: boolean }>()
const emit = defineEmits<{ send: [question: string]; cancel: [] }>()

const loading = computed(() => props.loading ?? false)

const input = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)

function submit() {
  const q = input.value.trim()
  if (!q || props.disabled || loading.value) return
  emit('send', q)
  input.value = ''
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto'
  }
}

function cancel() {
  if (props.disabled) return
  emit('cancel')
}

function autoResize() {
  if (!textareaRef.value) return
  textareaRef.value.style.height = 'auto'
  textareaRef.value.style.height = textareaRef.value.scrollHeight + 'px'
}
</script>
