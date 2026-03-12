<template>
  <div v-if="msg" class="rounded-lg bg-red-50 border border-red-200 p-4 flex items-start gap-3">
    <span class="text-red-500 text-lg leading-none mt-0.5">✕</span>
    <div class="flex-1 min-w-0">
      <p class="text-red-700 text-sm">{{ msg }}</p>
    </div>
    <button @click="$emit('dismiss')" class="text-red-400 hover:text-red-600 text-sm shrink-0">关闭</button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ msg: string | null }>()
defineEmits<{ dismiss: [] }>()
</script>
