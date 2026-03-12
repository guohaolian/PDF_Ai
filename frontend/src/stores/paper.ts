import { defineStore } from "pinia";
import { ref } from "vue";
import type {
  PaperInfo,
  PaperSummary,
  ChatMessage,
  AppStatus,
} from "../types/paper";
import {
  uploadPDF,
  fetchSummary,
  streamQuestion,
  deletePaper,
} from "../api/paper";
import { nanoid } from "../utils/nanoid";

export const usePaperStore = defineStore("paper", () => {
  const status = ref<AppStatus>("idle");
  const errorMsg = ref<string | null>(null);
  const paperInfo = ref<PaperInfo | null>(null);
  const summary = ref<PaperSummary | null>(null);
  const messages = ref<ChatMessage[]>([]);
  const isChatLoading = ref(false);

  async function upload(file: File) {
    status.value = "uploading";
    errorMsg.value = null;
    try {
      const info = await uploadPDF(file);
      paperInfo.value = info;
      status.value = "summarizing";
      const s = await fetchSummary(info.paperId);
      summary.value = s;
      status.value = "ready";
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "上传失败，请重试";
      errorMsg.value = getApiError(e) || msg;
      status.value = "error";
    }
  }

  async function ask(question: string) {
    if (!paperInfo.value || isChatLoading.value) return;
    isChatLoading.value = true;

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
      );
    } catch (e: unknown) {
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
    }
  }

  async function reset() {
    if (paperInfo.value) {
      try {
        await deletePaper(paperInfo.value.paperId);
      } catch {
        /* ignore */
      }
    }
    status.value = "idle";
    errorMsg.value = null;
    paperInfo.value = null;
    summary.value = null;
    messages.value = [];
    isChatLoading.value = false;
  }

  return {
    status,
    errorMsg,
    paperInfo,
    summary,
    messages,
    isChatLoading,
    upload,
    ask,
    reset,
  };
});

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
