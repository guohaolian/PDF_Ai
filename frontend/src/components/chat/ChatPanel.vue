<template>
    <div class="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <!-- 头部 -->
        <div class="px-5 py-3 border-b border-slate-100 bg-slate-50 shrink-0">
            <h3 class="text-sm font-semibold text-slate-700">💬 论文问答</h3>
            <p class="text-xs text-slate-400 mt-0.5">基于论文内容提问，AI 会附带原文引用</p>
        </div>

        <!-- 消息列表 -->
        <div ref="scrollRef" class="flex-1 overflow-y-auto px-4 py-4 space-y-4 min-h-0">
            <!-- 空状态 -->
            <div v-if="store.messages.length === 0" class="h-full flex items-center justify-center">
                <div class="text-center text-slate-400">
                    <div class="text-4xl mb-2">💭</div>
                    <p class="text-sm">试试问：这篇论文的核心创新是什么？</p>
                </div>
            </div>

            <MessageBubble v-for="msg in store.messages" :key="msg.id" :message="msg" />

            <!-- 加载中 -->
            <div v-if="store.isChatLoading" class="flex justify-start gap-2.5">
                <div class="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center text-sm">🤖</div>
                <div class="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-sm">
                    <div class="flex gap-1 items-center h-5">
                        <span class="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style="animation-delay:0ms" />
                        <span class="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style="animation-delay:150ms" />
                        <span class="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style="animation-delay:300ms" />
                    </div>
                </div>
            </div>
        </div>

        <!-- 输入框 -->
        <ChatInput
            :disabled="false"
            :loading="store.isChatLoading"
            @send="store.ask"
            @cancel="store.cancelChat"
            class="shrink-0"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { usePaperStore } from '../../stores/paper'
import MessageBubble from './MessageBubble.vue'
import ChatInput from './ChatInput.vue'

const store = usePaperStore()
const scrollRef = ref<HTMLDivElement | null>(null)

// 消息更新后自动滚动到底部
watch(
    () => store.messages.length,
    async () => {
        await nextTick()
        if (scrollRef.value) {
            scrollRef.value.scrollTop = scrollRef.value.scrollHeight
        }
    }
)

// 流式输出时也跟随滚动
watch(
    () => store.messages.at(-1)?.content,
    async () => {
        await nextTick()
        if (scrollRef.value) {
            scrollRef.value.scrollTop = scrollRef.value.scrollHeight
        }
    }
)
</script>
