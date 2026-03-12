<template>
  <div class="px-5 py-4">
    <div class="flex items-center gap-2 mb-1.5">
      <span class="text-base">{{ icon }}</span>
      <span class="text-xs font-semibold text-slate-500 uppercase tracking-wide">{{ label }}</span>
    </div>
    <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{{ content }}</p>
  </div>
</template>

<script setup lang="ts">
defineProps<{ icon: string; label: string; content: string }>()
</script>
