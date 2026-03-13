<template>
  <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
    <!-- 标题行 -->
    <div class="px-5 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-slate-100">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-lg font-bold text-slate-800 leading-tight truncate">{{ summary.title }}</h2>
          <div class="flex flex-wrap gap-1.5 mt-2">
            <button
              v-for="kw in summary.keywords"
              :key="kw"
              type="button"
              @click="$emit('keywordClick', kw)"
              class="inline-block px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700 font-medium hover:bg-blue-200 transition-colors"
            >{{ kw }}</button>
          </div>
        </div>
        <div class="shrink-0 flex items-center gap-2">
          <button
            @click="$emit('export')"
            class="text-xs text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 px-3 py-1.5 rounded-lg transition-colors"
          >
            导出笔记
          </button>
          <button
            @click="$emit('reset')"
            class="text-xs text-slate-400 hover:text-red-500 border border-slate-200 hover:border-red-300 px-3 py-1.5 rounded-lg transition-colors"
          >
            换一篇
          </button>
        </div>
      </div>
    </div>

    <!-- 摘要字段 -->
    <div class="divide-y divide-slate-100">
      <SummaryField icon="🔍" label="研究问题" :content="summary.researchQuestion" />
      <SummaryField icon="🛠" label="核心方法" :content="summary.methodology" />
      <SummaryField icon="📊" label="实验结果" :content="summary.keyResults" />
      <SummaryField icon="💡" label="创新点" :content="summary.innovations" />
    </div>

    <!-- 简明摘要 -->
    <div class="px-5 py-4 bg-slate-50 border-t border-slate-100">
      <p class="text-xs text-slate-400 mb-1 font-medium uppercase tracking-wide">AI 摘要</p>
      <p class="text-sm text-slate-600 leading-relaxed">{{ summary.briefSummary }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PaperSummary } from '../../types/paper'
import SummaryField from './SummaryField.vue'

defineProps<{ summary: PaperSummary }>()
defineEmits<{ reset: []; export: []; keywordClick: [keyword: string] }>()
</script>
