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
            <div v-if="store.status === 'idle' || store.status === 'error'"
                class="max-w-xl mx-auto pt-10 h-full overflow-y-auto pb-10">
                <UploadZone />
                <ErrorAlert v-if="store.status === 'error'" :msg="store.errorMsg" @dismiss="store.reset()"
                    class="mt-4" />

                <!-- 历史记录（第二阶段） -->
                <div class="mt-8">
                    <div class="flex items-center justify-between">
                        <h2 class="text-sm font-semibold text-slate-700">🕘 历史记录</h2>
                        <button @click="store.refreshHistory" :disabled="store.isHistoryLoading"
                            class="text-xs text-slate-500 hover:text-slate-700 disabled:opacity-50">
                            刷新
                        </button>
                    </div>

                    <div v-if="store.isHistoryLoading" class="mt-3 text-xs text-slate-400">
                        正在加载历史记录...
                    </div>

                    <div v-else-if="store.history.length === 0" class="mt-3 text-xs text-slate-400">
                        暂无历史记录
                    </div>

                    <div v-else class="mt-3 space-y-2">
                        <div v-for="item in store.history" :key="item.paperId"
                            class="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-start gap-3">
                            <input type="checkbox" class="mt-1" :checked="store.compareSelected.includes(item.paperId)"
                                @click.stop @change.stop="store.toggleCompareSelect(item.paperId)" />

                            <button type="button" @click="store.openFromHistory(item)"
                                class="flex-1 min-w-0 text-left hover:bg-blue-50/30 rounded-lg -mx-2 px-2 py-1 transition-colors">
                                <div class="flex items-start justify-between gap-3">
                                    <div class="min-w-0 flex-1">
                                        <div class="text-sm font-medium text-slate-800 truncate">
                                            {{ item.title || item.fileName }}
                                        </div>
                                        <div class="text-xs text-slate-400 mt-1">
                                            {{ item.pageCount }} 页 · {{ formatChars(item.charCount) }} · {{
                                                formatDate(item.createdAt) }}
                                        </div>
                                    </div>
                                    <span class="shrink-0 text-xs"
                                        :class="item.hasSummary ? 'text-emerald-600' : 'text-slate-400'">
                                        {{ item.hasSummary ? '可直接查看' : '待生成摘要' }}
                                    </span>
                                </div>
                            </button>

                            <button type="button" @click.stop.prevent="store.deleteFromHistory(item.paperId)"
                                class="shrink-0 self-center h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-red-500 hover:border-red-300 hover:bg-red-50 transition-colors">
                                删除
                            </button>
                        </div>
                    </div>

                    <!-- 多论文对比（第二阶段） -->
                    <div v-if="store.history.length >= 2"
                        class="mt-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div class="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 class="text-sm font-semibold text-slate-700">🆚 多论文对比</h3>
                                <p class="text-xs text-slate-400 mt-0.5">从上方勾选两篇论文，然后点击对比</p>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-xs text-slate-500">已选 {{ store.compareSelected.length }}/2</span>
                                <button @click="store.clearCompareSelection"
                                    :disabled="store.compareSelected.length === 0 || store.isCompareLoading"
                                    class="text-xs text-slate-500 hover:text-slate-700 disabled:opacity-50">
                                    清空
                                </button>
                            </div>
                        </div>

                        <div class="px-5 py-4">
                            <div class="flex items-center gap-2">
                                <button @click="store.runCompare"
                                    :disabled="store.compareSelected.length !== 2 || store.isCompareLoading"
                                    class="px-3 py-2 rounded-lg text-sm border border-slate-200 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50 disabled:hover:bg-transparent">
                                    {{ store.isCompareLoading ? '对比中...' : '开始对比' }}
                                </button>
                                <span v-if="store.compareError" class="text-xs text-red-500">{{ store.compareError
                                }}</span>
                            </div>

                            <div v-if="store.compareResult" class="mt-4 space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                                <div>
                                    <p class="text-xs text-slate-400 mb-1 font-medium uppercase tracking-wide">概览</p>
                                    <p class="text-sm text-slate-700 leading-relaxed">{{ store.compareResult.overview }}
                                    </p>
                                </div>

                                <div v-if="store.compareResult.similarities?.length">
                                    <p class="text-xs text-slate-400 mb-1 font-medium uppercase tracking-wide">相同点</p>
                                    <ul class="text-sm text-slate-700 list-disc pl-5 space-y-1">
                                        <li v-for="(s, i) in store.compareResult.similarities" :key="i">{{ s }}</li>
                                    </ul>
                                </div>

                                <div v-if="store.compareResult.differences?.length">
                                    <p class="text-xs text-slate-400 mb-2 font-medium uppercase tracking-wide">差异点</p>
                                    <div class="space-y-2">
                                        <div v-for="(d, i) in store.compareResult.differences" :key="i"
                                            class="border border-slate-200 rounded-xl p-3">
                                            <div class="text-sm font-semibold text-slate-700">{{ d.dimension }}</div>
                                            <div
                                                class="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-slate-600">
                                                <div class="bg-slate-50 rounded-lg p-2">
                                                    <div class="text-xs text-slate-400 mb-1">论文A</div>
                                                    <div class="leading-relaxed whitespace-pre-wrap">{{ d.paperA }}
                                                    </div>
                                                </div>
                                                <div class="bg-slate-50 rounded-lg p-2">
                                                    <div class="text-xs text-slate-400 mb-1">论文B</div>
                                                    <div class="leading-relaxed whitespace-pre-wrap">{{ d.paperB }}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div v-if="store.compareResult.takeaways">
                                    <p class="text-xs text-slate-400 mb-1 font-medium uppercase tracking-wide">要点</p>
                                    <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{{
                                        store.compareResult.takeaways }}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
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
                    <!-- 关键词高亮（第二阶段） -->
                    <div ref="highlightsRef"
                        class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div
                            class="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-start justify-between gap-3">
                            <div>
                                <h3 class="text-sm font-semibold text-slate-700">🔦 关键词高亮</h3>
                                <p class="text-xs text-slate-400 mt-0.5">基于摘要关键词从原文片段中定位相关段落</p>
                            </div>
                            <button @click="store.loadHighlights()" :disabled="store.isHighlightsLoading"
                                class="text-xs text-slate-500 hover:text-slate-700 disabled:opacity-50 shrink-0">
                                刷新
                            </button>
                        </div>

                        <div class="px-5 py-4">
                            <div v-if="store.isHighlightsLoading" class="text-xs text-slate-400">
                                正在加载高亮...
                            </div>
                            <div v-else-if="store.highlightsError" class="text-xs text-red-500">
                                {{ store.highlightsError }}
                            </div>
                            <div v-else-if="!store.highlights || store.highlights.length === 0"
                                class="text-xs text-slate-400">
                                暂无高亮结果
                            </div>

                            <div v-else class="space-y-3">
                                <div v-if="allHighlightMiss"
                                    class="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                    关键词在原文中未命中：若摘要关键词为中文而原文为英文，可能匹配不到。可点击“刷新”重试（已优化让关键词更偏英文术语）。
                                </div>

                                <div v-for="h in store.highlights" :key="h.keyword"
                                    class="border border-slate-200 rounded-xl overflow-hidden">
                                    <button @click="toggleKeyword(h.keyword)"
                                        class="w-full flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50 transition-colors">
                                        <div class="flex items-center gap-2 min-w-0">
                                            <span class="text-sm font-semibold text-slate-700 truncate">{{ h.keyword
                                            }}</span>
                                            <span class="text-xs text-slate-400">{{ h.matches.length }} 处</span>
                                        </div>
                                        <span class="text-xs text-slate-400">{{ expandedKeywords[h.keyword] ? '▲' : '▼'
                                        }}</span>
                                    </button>
                                    <div v-if="expandedKeywords[h.keyword]" class="px-4 py-3 bg-slate-50 space-y-2">
                                        <div v-if="h.matches.length === 0" class="text-xs text-slate-400">未命中</div>
                                        <div v-for="m in h.matches" :key="m.chunkIndex"
                                            class="bg-white border border-slate-200 rounded-lg px-3 py-2">
                                            <div class="text-xs text-slate-400 mb-1">第{{ m.chunkIndex + 1 }}段 · {{
                                                m.pageHint }}</div>
                                            <div class="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{{
                                                m.excerpt }}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- 摘要卡片 -->
                    <SummaryCard v-if="store.summary" :summary="store.summary" @reset="store.reset()"
                        @export="store.exportMarkdown" @keyword-click="onKeywordClick" class="shrink-0" />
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
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { usePaperStore } from '../stores/paper'
import UploadZone from '../components/upload/UploadZone.vue'
import SummaryCard from '../components/summary/SummaryCard.vue'
import ChatPanel from '../components/chat/ChatPanel.vue'
import ErrorAlert from '../components/common/ErrorAlert.vue'

const store = usePaperStore()

const highlightsRef = ref<HTMLElement | null>(null)

const expandedKeywords = reactive<Record<string, boolean>>({})

const allHighlightMiss = computed(() => {
    if (!store.highlights || store.highlights.length === 0) return false
    return store.highlights.every(h => (h.matches?.length ?? 0) === 0)
})

function toggleKeyword(keyword: string) {
    expandedKeywords[keyword] = !expandedKeywords[keyword]
}

async function onKeywordClick(keyword: string) {
    // 点击摘要关键词：滚动到“关键词高亮”，并展开对应关键词
    await nextTick()
    highlightsRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })

    if (store.status !== 'ready') return

    // 若还没加载/加载失败，针对该关键词拉一次高亮
    if (!store.highlights || store.highlightsError) {
        await store.loadHighlights([keyword])
    }

    // 确保展开该关键词（若当前 highlights 返回的是子集，也能生效）
    expandedKeywords[keyword] = true
}

onMounted(() => {
    store.refreshHistory()
})

watch(
    () => store.highlights,
    (hs) => {
        if (!hs || hs.length === 0) return
        const first = hs[0]
        if (first && expandedKeywords[first.keyword] === undefined) {
            expandedKeywords[first.keyword] = true
        }
    },
    { deep: false }
)

function formatChars(n?: number): string {
    if (!n) return ''
    return n > 1000 ? `${(n / 1000).toFixed(1)}k 字符` : `${n} 字符`
}

function formatDate(iso: string): string {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString()
}
</script>
