import http from "./index";
import type {
  PaperInfo,
  PaperSummary,
  Citation,
  ChatMessage,
} from "../types/paper";

export async function uploadPDF(file: File): Promise<PaperInfo> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await http.post("/papers/upload", form);
  return data.data as PaperInfo;
}

export async function fetchSummary(paperId: string): Promise<PaperSummary> {
  const { data } = await http.post(`/papers/${paperId}/summary`);
  return data.data.summary as PaperSummary;
}

export async function streamQuestion(
  paperId: string,
  question: string,
  history: ChatMessage[],
  onDelta: (token: string) => void,
  onCitations: (citations: Citation[]) => void,
): Promise<void> {
  const resp = await fetch(`/api/papers/${paperId}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      history: history.map((m) => ({ role: m.role, content: m.content })),
    }),
  });

  if (!resp.ok) {
    let errMsg = `请求失败 ${resp.status}`;
    try {
      const json = await resp.json();
      errMsg = json?.error?.message ?? errMsg;
    } catch {
      // 非 JSON，保留默认信息
    }
    throw new Error(errMsg);
  }

  const reader = resp.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      if (!part.startsWith("data: ")) continue;
      const event = JSON.parse(part.slice(6)) as {
        type: string;
        content?: string;
        citations?: Citation[];
        message?: string;
      };
      if (event.type === "delta" && event.content) {
        onDelta(event.content);
      } else if (event.type === "citations" && event.citations) {
        onCitations(event.citations);
      } else if (event.type === "error") {
        throw new Error(event.message ?? "流式输出异常");
      }
    }
  }
}

export async function deletePaper(paperId: string): Promise<void> {
  await http.delete(`/papers/${paperId}`);
}
