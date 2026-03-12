<template>
  <!-- 用户消息 -->
  <div v-if="message.role === 'user'" class="flex justify-end">
    <div class="max-w-[75%] bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed shadow-sm">
      {{ message.content }}
    </div>
  </div>

  <!-- AI 回答 -->
  <div v-else class="flex justify-start gap-2.5">
    <div class="shrink-0 w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center text-sm mt-0.5">🤖</div>
    <div class="max-w-[80%] space-y-2">
      <div class="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm text-slate-700 leading-relaxed shadow-sm whitespace-pre-line">
        {{ message.content }}
      </div>
      <!-- 引用片段 -->
      <CitationBlock v-if="message.citations?.length" :citations="message.citations" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ChatMessage } from '../../types/paper'
import CitationBlock from './CitationBlock.vue'

defineProps<{ message: ChatMessage }>()
</script>
