<template>
    <div class="h-screen bg-gradient-to-br from-slate-100 to-blue-50 flex flex-col overflow-hidden">
        <!-- 顶栏 -->
        <header class="bg-white border-b border-slate-200 px-6 py-4 shrink-0">
            <div class="max-w-7xl mx-auto flex items-center gap-3">
                <span class="text-2xl">📚</span>
                <div>
                    <h1 class="text-lg font-bold text-slate-800 leading-none">AI 论文阅读助手</h1>
                    <p class="text-xs text-slate-400 mt-0.5">上传 PDF，快速理解论文核心</p>
                </div>
            </div>
        </header>

        <!-- 主体 -->
        <main class="flex-1 min-h-0 overflow-hidden max-w-7xl w-full mx-auto px-4 py-6">

            <!-- 上传状态：闲置或错误 -->
            <div v-if="store.status === 'idle' || store.status === 'error'" class="max-w-xl mx-auto pt-10">
                <UploadZone />
                <ErrorAlert v-if="store.status === 'error'" :msg="store.errorMsg" @dismiss="store.reset()"
                    class="mt-4" />
            </div>

            <!-- 上传/解析中：在 UploadZone 内部已有显示，整页不需额外处理 -->
            <div v-else-if="store.status === 'uploading' || store.status === 'summarizing'"
                class="max-w-xl mx-auto pt-10">
                <UploadZone />
            </div>

            <!-- Ready：两栏布局 -->
            <div v-else-if="store.status === 'ready'" class="flex flex-col lg:flex-row gap-6 h-full">
                <!-- 左栏：论文信息 + 摘要 -->
                <div class="lg:w-[45%] flex flex-col gap-4 overflow-y-auto min-h-0">
                    <!-- 文件基本信息 -->
                    <div
                        class="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3 flex items-center gap-3 text-sm text-slate-600 shrink-0">
                        <span class="text-xl">📄</span>
                        <div class="min-w-0 flex-1 truncate">
                            <span class="font-medium text-slate-800">{{ store.paperInfo?.fileName }}</span>
                            <span class="text-slate-400 ml-2">{{ store.paperInfo?.pageCount }} 页 · {{
                                formatChars(store.paperInfo?.charCount) }}</span>
                        </div>
                    </div>
                    <!-- 摘要卡片 -->
                    <SummaryCard v-if="store.summary" :summary="store.summary" @reset="store.reset()"
                        class="shrink-0" />
                </div>

                <!-- 右栏：问答 -->
                <div class="lg:flex-1 min-h-0">
                    <ChatPanel />
                </div>
            </div>

        </main>
    </div>
</template>

<script setup lang="ts">
import { usePaperStore } from '../stores/paper'
import UploadZone from '../components/upload/UploadZone.vue'
import SummaryCard from '../components/summary/SummaryCard.vue'
import ChatPanel from '../components/chat/ChatPanel.vue'
import ErrorAlert from '../components/common/ErrorAlert.vue'

const store = usePaperStore()

function formatChars(n?: number): string {
    if (!n) return ''
    return n > 1000 ? `${(n / 1000).toFixed(1)}k 字符` : `${n} 字符`
}
</script>
