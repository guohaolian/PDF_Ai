// OpenAI AI 服务 —— 摘要生成 + 论文问答
import OpenAI from "openai";
import {
  PaperSummary,
  TextChunk,
  Citation,
  ChatMessage,
} from "../types/paper.types";

// 懒初始化，避免模块加载时 dotenv 还未运行
let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: process.env.OPENAI_BASE_URL || "https://api.deepseek.com",
    });
  }
  return _client;
}
const MODEL = () => process.env.OPENAI_MODEL || "deepseek-chat";

const SUMMARY_MAX_CHARS = 24000;
const TOP_K_CHUNKS = 3;

export async function generateSummary(fullText: string): Promise<PaperSummary> {
  const text = fullText.slice(0, SUMMARY_MAX_CHARS);
  const completion = await getClient().chat.completions.create({
    model: MODEL(),
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "你是一名专业的学术论文分析助手，擅长阅读英文论文并用中文进行精准概括。请严格按照用户要求的 JSON 格式返回结果，所有字段值均用中文。",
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
  "keywords": ["关键词1", "关键词2", "关键词3"]
}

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
    return {
      title: parsed.title || "未能提取标题",
      briefSummary: parsed.briefSummary || "未能生成摘要",
      researchQuestion: parsed.researchQuestion || "未能提取研究问题",
      methodology: parsed.methodology || "未能提取核心方法",
      keyResults: parsed.keyResults || "未能提取实验结果",
      innovations: parsed.innovations || "未能提取创新点",
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    };
  } catch {
    throw new Error("AI 返回格式解析失败");
  }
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

  const stream = await getClient().chat.completions.create({
    model: MODEL(),
    messages,
    temperature: 0.3,
    stream: true,
  });

  for await (const chunk of stream) {
    const token = chunk.choices[0]?.delta?.content ?? "";
    if (token) onDelta(token);
  }

  return relevantChunks.map((c) => ({
    chunkIndex: c.index,
    text: c.text.slice(0, 300) + (c.text.length > 300 ? "..." : ""),
    pageHint: c.pageHint,
  }));
}

function findRelevantChunks(
  chunks: TextChunk[],
  question: string,
): TextChunk[] {
  const words = question
    .toLowerCase()
    .split(/[\s，。？！,?.!]+/)
    .filter((w) => w.length > 1);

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
  if (!hasMatch) return chunks.slice(0, TOP_K_CHUNKS);

  return sorted.slice(0, TOP_K_CHUNKS).map((s) => s.chunk);
}
