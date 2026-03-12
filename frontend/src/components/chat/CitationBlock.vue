<template>
  <div class="text-xs space-y-1">
    <button
      @click="expanded = !expanded"
      class="text-slate-400 hover:text-blue-500 flex items-center gap-1 transition-colors"
    >
      <span>📎 {{ citations.length }} 处引用</span>
      <span>{{ expanded ? '▲' : '▼' }}</span>
    </button>
    <div v-if="expanded" class="space-y-1.5 mt-1">
      <div
        v-for="c in citations"
        :key="c.chunkIndex"
        class="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-slate-600"
      >
        <p class="font-medium text-amber-700 mb-1">第{{ c.chunkIndex + 1 }}段 · {{ c.pageHint }}</p>
        <p class="leading-relaxed line-clamp-4">{{ c.text }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Citation } from '../../types/paper'

defineProps<{ citations: Citation[] }>()
const expanded = ref(false)
</script>
