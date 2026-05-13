import { defineStore } from "pinia";
import { ref } from "vue";
import type {
  PaperInfo,
  PaperSummary,
  ChatMessage,
  AppStatus,
  PaperHistoryItem,
  KeywordHighlight,
  PaperComparison,
} from "../types/paper";
import {
  uploadPDF,
  listPapers,
  fetchPaperInfo,
  fetchSummary,
  fetchHighlights,
  comparePapers,
  streamQuestion,
  deletePaper,
} from "../api/paper";
import { nanoid } from "../utils/nanoid";

const LAST_OPENED_PAPER_ID_KEY = "pdf-ai:lastPaperId";

export const usePaperStore = defineStore("paper", () => {
  const status = ref<AppStatus>("idle");
  const errorMsg = ref<string | null>(null);
  const paperInfo = ref<PaperInfo | null>(null);
  const summary = ref<PaperSummary | null>(null);
  const messages = ref<ChatMessage[]>([]);
  const isChatLoading = ref(false);
  const chatAbortController = ref<AbortController | null>(null);
  const history = ref<PaperHistoryItem[]>([]);
  const isHistoryLoading = ref(false);

  const highlights = ref<KeywordHighlight[] | null>(null);
  const isHighlightsLoading = ref(false);
  const highlightsError = ref<string | null>(null);

  const compareSelected = ref<string[]>([]);
  const compareResult = ref<PaperComparison | null>(null);
  const isCompareLoading = ref(false);
  const compareError = ref<string | null>(null);

  async function refreshHistory() {
    isHistoryLoading.value = true;
    try {
      history.value = await listPapers();
    } catch {
      // 历史记录获取失败不影响主流程
    } finally {
      isHistoryLoading.value = false;
    }
  }

  async function deleteFromHistory(paperId: string) {
    // 仅删除历史记录条目，不影响当前正在查看的论文（除非就是当前这篇）。
    try {
      await deletePaper(paperId);
    } catch {
      // 删除失败不阻断 UI，后续刷新可反映真实状态
    }

    // 同步移除对比选择
    if (compareSelected.value.includes(paperId)) {
      compareSelected.value = compareSelected.value.filter(
        (id) => id !== paperId,
      );
      compareResult.value = null;
      compareError.value = null;
    }

    // 若删除的是当前正在查看的论文，则回到首页
    if (paperInfo.value?.paperId === paperId) {
      chatAbortController.value?.abort();
      chatAbortController.value = null;
      try {
        localStorage.removeItem(LAST_OPENED_PAPER_ID_KEY);
      } catch {
        // 忽略存储异常
      }
      status.value = "idle";
      errorMsg.value = null;
      paperInfo.value = null;
      summary.value = null;
      messages.value = [];
      isChatLoading.value = false;
      highlights.value = null;
      highlightsError.value = null;
      isHighlightsLoading.value = false;
    }

    await refreshHistory();
  }

  async function openFromHistory(item: PaperHistoryItem) {
    status.value = "summarizing";
    errorMsg.value = null;
    try {
      localStorage.setItem(LAST_OPENED_PAPER_ID_KEY, item.paperId);
    } catch {
      // 忽略存储异常
    }
    paperInfo.value = {
      paperId: item.paperId,
      fileName: item.fileName,
      pageCount: item.pageCount,
      charCount: item.charCount,
      extractedAt: item.createdAt,
    };
    summary.value = null;
    messages.value = [];
    highlights.value = null;
    highlightsError.value = null;
    try {
      const s = await fetchSummary(item.paperId);
      summary.value = s;
      status.value = "ready";
      void loadHighlights();
    } catch (e: unknown) {
      errorMsg.value =
        getApiError(e) || (e instanceof Error ? e.message : "加载失败");
      status.value = "error";
    }
  }

  async function upload(file: File) {
    status.value = "uploading";
    errorMsg.value = null;
    try {
      const info = await uploadPDF(file);
      try {
        localStorage.setItem(LAST_OPENED_PAPER_ID_KEY, info.paperId);
      } catch {
        // 忽略存储异常
      }
      paperInfo.value = info;
      status.value = "summarizing";
      const s = await fetchSummary(info.paperId);
      summary.value = s;
      status.value = "ready";
      void loadHighlights();
      await refreshHistory();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "上传失败，请重试";
      errorMsg.value = getApiError(e) || msg;
      status.value = "error";
    }
  }

  async function ask(question: string) {
    if (!paperInfo.value || isChatLoading.value) return;
    isChatLoading.value = true;

    // 新一轮对话开始前，确保没有残留的取消控制器
    chatAbortController.value?.abort();
    const abortController = new AbortController();
    chatAbortController.value = abortController;

    messages.value.push({ id: nanoid(), role: "user", content: question });

    // 先推一条空的 assistant 消息，流式更新其内容
    const assistantId = nanoid();
    messages.value.push({ id: assistantId, role: "assistant", content: "" });

    try {
      await streamQuestion(
        paperInfo.value.paperId,
        question,
        messages.value.slice(0, -2), // 去掉空 assistant 消息和刚推入的 user 消息（question 单独传）
        (token) => {
          const msg = messages.value.find((m) => m.id === assistantId);
          if (msg) msg.content += token;
        },
        (citations) => {
          const msg = messages.value.find((m) => m.id === assistantId);
          if (msg) msg.citations = citations;
        },
        abortController.signal,
      );
    } catch (e: unknown) {
      // 用户主动“停止生成”属于正常流程：保留已生成内容，不提示错误
      if (abortController.signal.aborted) return;
      const msg = messages.value.find((m) => m.id === assistantId);
      const errText =
        "抱歉，问答请求失败：" +
        (getApiError(e) || (e instanceof Error ? e.message : "未知错误"));
      if (msg) {
        msg.content = errText;
      } else {
        messages.value.push({
          id: nanoid(),
          role: "assistant",
          content: errText,
        });
      }
    } finally {
      isChatLoading.value = false;
      if (chatAbortController.value === abortController) {
        chatAbortController.value = null;
      }
    }
  }

  function cancelChat(): void {
    chatAbortController.value?.abort();
  }

  async function reset() {
    // “换一篇/返回首页”仅重置前端状态，不应删除历史记录。
    // 删除由单独的“删除历史记录”能力触发（如需）。
    chatAbortController.value?.abort();
    chatAbortController.value = null;
    try {
      localStorage.removeItem(LAST_OPENED_PAPER_ID_KEY);
    } catch {
      // 忽略存储异常
    }
    status.value = "idle";
    errorMsg.value = null;
    paperInfo.value = null;
    summary.value = null;
    messages.value = [];
    isChatLoading.value = false;
    highlights.value = null;
    highlightsError.value = null;
    isHighlightsLoading.value = false;

    compareSelected.value = [];
    compareResult.value = null;
    compareError.value = null;
    isCompareLoading.value = false;
    await refreshHistory();
  }

  async function restoreLastOpened(): Promise<boolean> {
    let paperId: string | null = null;
    try {
      paperId = localStorage.getItem(LAST_OPENED_PAPER_ID_KEY);
    } catch {
      paperId = null;
    }

    if (!paperId) return false;

    status.value = "summarizing";
    errorMsg.value = null;
    paperInfo.value = null;
    summary.value = null;
    messages.value = [];
    isChatLoading.value = false;
    highlights.value = null;
    highlightsError.value = null;
    isHighlightsLoading.value = false;

    try {
      const info = await fetchPaperInfo(paperId);
      paperInfo.value = info;
      const s = await fetchSummary(paperId);
      summary.value = s;
      status.value = "ready";
      void loadHighlights();
      return true;
    } catch (e: unknown) {
      try {
        localStorage.removeItem(LAST_OPENED_PAPER_ID_KEY);
      } catch {
        // 忽略存储异常
      }
      errorMsg.value =
        getApiError(e) || (e instanceof Error ? e.message : "加载失败");
      status.value = "error";
      return false;
    }
  }

  async function bootstrap(): Promise<void> {
    await refreshHistory();
    await restoreLastOpened();
  }

  async function loadHighlights(keywords?: string[]) {
    if (!paperInfo.value) return;
    isHighlightsLoading.value = true;
    highlightsError.value = null;
    try {
      highlights.value = await fetchHighlights(
        paperInfo.value.paperId,
        keywords,
      );
    } catch (e: unknown) {
      highlightsError.value =
        getApiError(e) || (e instanceof Error ? e.message : "高亮加载失败");
      highlights.value = null;
    } finally {
      isHighlightsLoading.value = false;
    }
  }

  function toggleCompareSelect(paperId: string) {
    compareError.value = null;
    compareResult.value = null;
    if (compareSelected.value.includes(paperId)) {
      compareSelected.value = compareSelected.value.filter(
        (id) => id !== paperId,
      );
      return;
    }
    if (compareSelected.value.length >= 2) return;
    compareSelected.value = [...compareSelected.value, paperId];
  }

  function clearCompareSelection() {
    compareSelected.value = [];
    compareResult.value = null;
    compareError.value = null;
  }

  async function runCompare() {
    if (compareSelected.value.length !== 2) return;
    isCompareLoading.value = true;
    compareError.value = null;
    compareResult.value = null;
    try {
      const [a, b] = compareSelected.value as [string, string];
      compareResult.value = await comparePapers([a, b]);
    } catch (e: unknown) {
      compareError.value =
        getApiError(e) || (e instanceof Error ? e.message : "对比失败");
    } finally {
      isCompareLoading.value = false;
    }
  }

  function exportMarkdown(): void {
    if (!paperInfo.value || !summary.value) return;

    const title = summary.value.title || paperInfo.value.fileName;
    const lines: string[] = [];

    lines.push(`# ${title}`);
    lines.push("");
    lines.push(`- 文件名：${paperInfo.value.fileName}`);
    lines.push(`- 页数：${paperInfo.value.pageCount}`);
    lines.push(`- 字符数：${paperInfo.value.charCount}`);
    if (paperInfo.value.extractedAt)
      lines.push(`- 解析时间：${paperInfo.value.extractedAt}`);
    lines.push(`- 导出时间：${new Date().toISOString()}`);
    lines.push("");

    lines.push("## 结构化摘要");
    lines.push("");
    lines.push("### AI 摘要");
    lines.push(summary.value.briefSummary);
    lines.push("");
    lines.push("### 研究问题");
    lines.push(summary.value.researchQuestion);
    lines.push("");
    lines.push("### 核心方法");
    lines.push(summary.value.methodology);
    lines.push("");
    lines.push("### 实验结果");
    lines.push(summary.value.keyResults);
    lines.push("");
    lines.push("### 创新点");
    lines.push(summary.value.innovations);
    lines.push("");
    if (summary.value.keywords?.length) {
      lines.push("### 关键词");
      lines.push(summary.value.keywords.map((k) => `- ${k}`).join("\n"));
      lines.push("");
    }

    lines.push("## 问答记录");
    lines.push("");
    if (messages.value.length === 0) {
      lines.push("（暂无问答）");
    } else {
      for (const m of messages.value) {
        if (m.role === "user") {
          lines.push(`### Q: ${m.content}`);
          lines.push("");
        } else {
          lines.push(`**A:** ${m.content}`);
          lines.push("");
          if (m.citations?.length) {
            lines.push("引用：");
            for (const c of m.citations) {
              lines.push(
                `- 第${c.chunkIndex + 1}段（${c.pageHint}）：${c.text}`,
              );
            }
            lines.push("");
          }
        }
      }
    }

    const md = lines.join("\n");
    const fileName = sanitizeFileName(title || "paper") + ".md";
    downloadText(fileName, md, "text/markdown;charset=utf-8");
  }

  return {
    status,
    errorMsg,
    paperInfo,
    summary,
    messages,
    isChatLoading,
    history,
    isHistoryLoading,
    highlights,
    isHighlightsLoading,
    highlightsError,

    compareSelected,
    compareResult,
    isCompareLoading,
    compareError,
    upload,
    ask,
    cancelChat,
    reset,
    exportMarkdown,
    refreshHistory,
    openFromHistory,
    deleteFromHistory,

    restoreLastOpened,
    bootstrap,

    loadHighlights,
    toggleCompareSelect,
    clearCompareSelection,
    runCompare,
  };
});

function sanitizeFileName(name: string): string {
  return name
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 80);
}

function downloadText(fileName: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// 从 axios 错误中提取后端 error.message
function getApiError(e: unknown): string | null {
  if (
    e !== null &&
    typeof e === "object" &&
    "response" in e &&
    (e as { response?: { data?: { error?: { message?: string } } } }).response
      ?.data?.error?.message
  ) {
    return (e as { response: { data: { error: { message: string } } } })
      .response.data.error.message;
  }
  return null;
}
