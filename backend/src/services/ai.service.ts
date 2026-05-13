// OpenAI AI 服务 —— 摘要生成 + 论文问答
import OpenAI from "openai";
import {
  PaperSummary,
  TextChunk,
  Citation,
  ChatMessage,
  PaperComparison,
} from "../types/paper.types";

// 懒初始化，避免模块加载时 dotenv 还未运行
let _client: OpenAI | null = null;

function normalizeBaseUrl(raw?: string): string {
  const input = (raw || "").trim();
  const base = input || "https://api.deepseek.com";
  // OpenAI-compatible APIs 通常以 /v1 作为前缀；用户若已配置则不改动
  if (base.endsWith("/v1")) return base;
  // 若已有路径但不是 /v1，保持原样（避免破坏自定义代理路径）
  try {
    const u = new URL(base);
    if (u.pathname && u.pathname !== "/" && !u.pathname.endsWith("/v1")) {
      return base;
    }
  } catch {
    // 非法 URL 直接原样返回，后续由 SDK 抛错
    return base;
  }
  return base.replace(/\/+$/, "") + "/v1";
}

function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: normalizeBaseUrl(process.env.OPENAI_BASE_URL),
    });
  }
  return _client;
}
const MODEL = () => process.env.OPENAI_MODEL || "deepseek-chat";

const SUMMARY_MAX_CHARS = 24000;
const TOP_K_CHUNKS = 3;

const COMPARE_MAX_CHARS = 18000;

export async function generateSummary(fullText: string): Promise<PaperSummary> {
  const text = fullText.slice(0, SUMMARY_MAX_CHARS);
  const completion = await getClient().chat.completions.create({
    model: MODEL(),
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "你是一名专业的学术论文分析助手，擅长阅读英文论文并用中文进行精准概括。请严格按照用户要求的 JSON 格式返回结果。除 keywords 外，其他字段值均用中文；keywords 请优先使用论文中的英文术语/缩写（便于在原文中检索高亮）。",
      },
      {
        role: "user",
        content: `请仔细阅读以下论文内容，返回如下 JSON 格式的分析结果：
{
  "title": "论文标题（中文翻译或英文原题）",
  "briefSummary": "200字以内的中文摘要，简明概括论文核心内容",
  "researchQuestion": "论文试图解决的核心研究问题",
  "methodology": "论文提出的核心方法或模型的简要描述",
  "keyResults": "主要实验结果和关键结论",
  "innovations": "相比已有工作的主要创新点，可以用1.2.3.列举",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

要求：
1. keywords 请给出 3~8 个，优先使用论文中的英文术语/缩写（如模型名、方法名、数据集名、指标名）
2. 除 keywords 外，其他字段请用中文

论文内容如下：
---
${text}
---`,
      },
    ],
    temperature: 0.3,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(raw) as PaperSummary;
    const modelKeywords = Array.isArray(parsed.keywords)
      ? parsed.keywords
          .filter((k) => typeof k === "string" && k.trim())
          .map((k) => k.trim())
      : [];
    const keywords = modelKeywords.length
      ? modelKeywords.slice(0, 12)
      : extractFallbackKeywords(fullText, 6);
    return {
      title: parsed.title || "未能提取标题",
      briefSummary: parsed.briefSummary || "未能生成摘要",
      researchQuestion: parsed.researchQuestion || "未能提取研究问题",
      methodology: parsed.methodology || "未能提取核心方法",
      keyResults: parsed.keyResults || "未能提取实验结果",
      innovations: parsed.innovations || "未能提取创新点",
      keywords,
    };
  } catch {
    throw new Error("AI 返回格式解析失败");
  }
}

function extractFallbackKeywords(text: string, limit: number): string[] {
  // 简单英文关键词兜底：抽取字母数字连词，按频次取 Top-N
  const stop = new Set([
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "these",
    "those",
    "are",
    "is",
    "was",
    "were",
    "be",
    "been",
    "being",
    "we",
    "our",
    "you",
    "your",
    "they",
    "their",
    "it",
    "its",
    "in",
    "on",
    "at",
    "to",
    "of",
    "a",
    "an",
    "as",
    "by",
    "or",
    "not",
    "can",
    "may",
    "also",
    "using",
    "use",
    "used",
    "based",
    "approach",
    "method",
    "model",
    "paper",
    "results",
    "data",
    "dataset",
  ]);

  const tokens = (text.match(/[A-Za-z][A-Za-z0-9-]{2,}/g) ?? []).map((t) =>
    t.toLowerCase(),
  );
  const freq = new Map<string, number>();
  for (const t of tokens) {
    if (stop.has(t)) continue;
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const sorted = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t);
  return sorted.slice(0, Math.max(0, limit));
}

export async function answerQuestion(
  chunks: TextChunk[],
  question: string,
  history: ChatMessage[],
): Promise<{ answer: string; citations: Citation[] }> {
  const relevantChunks = findRelevantChunks(chunks, question);
  const contextText = relevantChunks
    .map((c) => `[第${c.index + 1}段 / ${c.pageHint}]:\n${c.text}`)
    .join("\n\n---\n\n");

  const systemPrompt = `你是一名论文阅读助手。用户会基于一篇学术论文向你提问，你需要：
1. 基于提供的论文原文片段进行回答，用中文回答
2. 如实引用原文，不要编造论文中没有的内容
3. 在回答末尾用 [引用：第X段] 格式注明参考了哪些段落
4. 如果提供的片段不足以回答问题，请如实说明`;

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `以下是论文的相关片段，请基于这些内容回答后续问题：\n\n${contextText}`,
    },
    { role: "assistant", content: "好的，我已阅读这些论文片段，请提问。" },
    ...history.slice(-6).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: question },
  ];

  const completion = await getClient().chat.completions.create({
    model: MODEL(),
    messages,
    temperature: 0.3,
  });

  const answer =
    completion.choices[0]?.message?.content ?? "抱歉，未能生成回答。";
  const citations: Citation[] = relevantChunks.map((c) => ({
    chunkIndex: c.index,
    text: c.text.slice(0, 300) + (c.text.length > 300 ? "..." : ""),
    pageHint: c.pageHint,
  }));
  return { answer, citations };
}

/** 流式问答：逐 token 回调，结束后返回引用列表 */
export async function streamAnswer(
  chunks: TextChunk[],
  question: string,
  history: ChatMessage[],
  onDelta: (token: string) => void,
  signal?: AbortSignal,
): Promise<Citation[]> {
  const relevantChunks = findRelevantChunks(chunks, question);
  const contextText = relevantChunks
    .map((c) => `[第${c.index + 1}段 / ${c.pageHint}]:\n${c.text}`)
    .join("\n\n---\n\n");

  const systemPrompt = `你是一名论文阅读助手。用户会基于一篇学术论文向你提问，你需要：
1. 基于提供的论文原文片段进行回答，用中文回答
2. 如实引用原文，不要编造论文中没有的内容
3. 在回答末尾用 [引用：第X段] 格式注明参考了哪些段落
4. 如果提供的片段不足以回答问题，请如实说明`;

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `以下是论文的相关片段，请基于这些内容回答后续问题：\n\n${contextText}`,
    },
    { role: "assistant", content: "好的，我已阅读这些论文片段，请提问。" },
    ...history.slice(-6).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: question },
  ];

  const stream = await getClient().chat.completions.create(
    {
      model: MODEL(),
      messages,
      temperature: 0.3,
      stream: true,
    },
    signal ? { signal } : undefined,
  );

  try {
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const token = chunk.choices[0]?.delta?.content ?? "";
      if (token) onDelta(token);
    }
  } catch (err: unknown) {
    // 客户端主动取消/断连时，OpenAI SDK 通常会抛 AbortError
    const name =
      err && typeof err === "object" && "name" in err
        ? String((err as { name?: unknown }).name)
        : "";
    if (signal?.aborted || name === "AbortError") {
      // 取消属于正常控制流：直接结束
    } else {
      throw err;
    }
  }

  return relevantChunks.map((c) => ({
    chunkIndex: c.index,
    text: c.text.slice(0, 300) + (c.text.length > 300 ? "..." : ""),
    pageHint: c.pageHint,
  }));
}

export async function comparePapers(input: {
  paperA: {
    titleHint?: string;
    summary?: PaperSummary | null;
    fullText: string;
  };
  paperB: {
    titleHint?: string;
    summary?: PaperSummary | null;
    fullText: string;
  };
}): Promise<PaperComparison> {
  const aText = (
    input.paperA.summary
      ? `标题：${input.paperA.summary.title}\n摘要：${input.paperA.summary.briefSummary}\n研究问题：${input.paperA.summary.researchQuestion}\n方法：${input.paperA.summary.methodology}\n结果：${input.paperA.summary.keyResults}\n创新点：${input.paperA.summary.innovations}`
      : input.paperA.fullText.slice(0, COMPARE_MAX_CHARS)
  ).trim();
  const bText = (
    input.paperB.summary
      ? `标题：${input.paperB.summary.title}\n摘要：${input.paperB.summary.briefSummary}\n研究问题：${input.paperB.summary.researchQuestion}\n方法：${input.paperB.summary.methodology}\n结果：${input.paperB.summary.keyResults}\n创新点：${input.paperB.summary.innovations}`
      : input.paperB.fullText.slice(0, COMPARE_MAX_CHARS)
  ).trim();

  const completion = await getClient().chat.completions.create({
    model: MODEL(),
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "你是一名严谨的学术论文对比助手。你会对比两篇论文的研究问题、方法、实验/结论与创新点，用中文输出，避免编造。请严格返回 JSON。",
      },
      {
        role: "user",
        content: `请对比两篇论文，返回如下 JSON：
{
  "overview": "1~3 句话概括两篇论文主题与关系",
  "similarities": ["相同点1", "相同点2"],
  "differences": [
    {"dimension": "研究问题", "paperA": "...", "paperB": "..."},
    {"dimension": "核心方法", "paperA": "...", "paperB": "..."},
    {"dimension": "实验/结果", "paperA": "...", "paperB": "..."},
    {"dimension": "创新点", "paperA": "...", "paperB": "..."}
  ],
  "takeaways": "给读者的要点/如何选择阅读顺序/适用场景"
}

论文A内容：
---
${aText}
---

论文B内容：
---
${bText}
---`,
      },
    ],
    temperature: 0.2,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(raw) as PaperComparison;
    return {
      overview: parsed.overview || "",
      similarities: Array.isArray(parsed.similarities)
        ? parsed.similarities
        : [],
      differences: Array.isArray(parsed.differences) ? parsed.differences : [],
      takeaways: parsed.takeaways || "",
    };
  } catch {
    throw new Error("AI 返回格式解析失败");
  }
}

function findRelevantChunks(
  chunks: TextChunk[],
  question: string,
): TextChunk[] {
  const q = question.toLowerCase();
  const words = q.split(/[\s，。？！,?.!]+/).filter((w) => w.length > 1);

  const scored = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    const score = words.reduce(
      (acc, w) => acc + (lower.includes(w) ? 1 : 0),
      0,
    );
    return { chunk, score };
  });

  const sorted = scored.sort((a, b) => b.score - a.score);
  const hasMatch = sorted[0]?.score > 0;

  // 若问题在问“结论/总结/局限/未来工作”，优先从论文末尾挑上下文
  const isConclusionIntent =
    /结论|总结|小结|future\s*work|conclusion|discussion|limitations?|局限/.test(
      q,
    );
  if (isConclusionIntent) {
    if (!hasMatch) return chunks.slice(-TOP_K_CHUNKS);

    const top = sorted
      .slice(0, Math.max(1, TOP_K_CHUNKS - 1))
      .map((s) => s.chunk);
    const tail = chunks.length ? chunks[chunks.length - 1] : undefined;
    if (!tail) return top;

    const merged = [...top, tail];
    const unique = Array.from(
      new Map(merged.map((c) => [c.index, c])).values(),
    );
    return unique.slice(0, TOP_K_CHUNKS);
  }

  if (!hasMatch) return chunks.slice(0, TOP_K_CHUNKS);

  return sorted.slice(0, TOP_K_CHUNKS).map((s) => s.chunk);
}
