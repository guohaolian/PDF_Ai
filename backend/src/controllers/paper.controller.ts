// 论文相关控制器
import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";
import { paperStore } from "../store/paper.store";
import { parsePDF } from "../services/pdf.service";
import {
  comparePapers,
  generateSummary,
  streamAnswer,
} from "../services/ai.service";
import { success, fail } from "../utils/response";
import { ChatMessage } from "../types/paper.types";

// GET /api/papers
export function listPapers(_req: Request, res: Response): void {
  const items = paperStore.list().map((p) => ({
    paperId: p.id,
    fileName: p.fileName,
    pageCount: p.pageCount,
    charCount: p.charCount,
    hasSummary: p.summary !== null,
    title: p.summary?.title ?? null,
    createdAt: p.createdAt.toISOString(),
  }));
  success(res, { items });
}

// POST /api/papers/compare
export async function compareTwoPapers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { paperIds } = req.body as { paperIds?: string[] };
    if (!Array.isArray(paperIds) || paperIds.length !== 2) {
      fail(res, "INVALID_PARAMS", "paperIds 必须是长度为 2 的数组");
      return;
    }

    const [aId, bId] = paperIds;
    const paperA = paperStore.get(aId);
    const paperB = paperStore.get(bId);
    if (!paperA || !paperB) {
      fail(res, "PAPER_NOT_FOUND", "对比的论文不存在，请检查 paperId", 404);
      return;
    }

    const comparison = await comparePapers({
      paperA: {
        titleHint: paperA.fileName,
        summary: paperA.summary,
        fullText: paperA.fullText,
      },
      paperB: {
        titleHint: paperB.fileName,
        summary: paperB.summary,
        fullText: paperB.fullText,
      },
    });

    success(res, { paperIds: [aId, bId], comparison });
  } catch (err) {
    next(err);
  }
}

// GET /api/papers/:id/highlights?keywords=xxx,yyy
export function getKeywordHighlights(req: Request, res: Response): void {
  const paper = paperStore.get(req.params["id"] as string);
  if (!paper) {
    fail(res, "PAPER_NOT_FOUND", "找不到指定论文", 404);
    return;
  }

  const keywordsParam = (req.query["keywords"] as string | undefined) ?? "";
  const keywords = keywordsParam
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  const finalKeywords = keywords.length
    ? keywords
    : (paper.summary?.keywords?.filter(Boolean) ?? []);

  if (finalKeywords.length === 0) {
    fail(res, "NO_KEYWORDS", "未提供关键词，且摘要中也没有 keywords", 400);
    return;
  }

  const highlights = finalKeywords.map((keyword) => ({
    keyword,
    matches: findMatches(paper.chunks, keyword, 5),
  }));

  success(res, { paperId: paper.id, highlights });
}

function findMatches(
  chunks: { index: number; text: string; pageHint: string }[],
  keyword: string,
  limit: number,
): Array<{ chunkIndex: number; pageHint: string; excerpt: string }> {
  const lowerKeyword = keyword.toLowerCase();
  const results: Array<{
    chunkIndex: number;
    pageHint: string;
    excerpt: string;
  }> = [];

  for (const c of chunks) {
    const lower = c.text.toLowerCase();
    const pos = lower.indexOf(lowerKeyword);
    if (pos === -1) continue;

    const start = Math.max(0, pos - 60);
    const end = Math.min(c.text.length, pos + keyword.length + 120);
    const excerpt = c.text.slice(start, end).replace(/\s+/g, " ").trim();
    results.push({ chunkIndex: c.index, pageHint: c.pageHint, excerpt });
    if (results.length >= limit) break;
  }

  return results;
}

// POST /api/papers/upload
export async function uploadPaper(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const file = req.file;
    if (!file) {
      fail(res, "NO_FILE", "请上传 PDF 文件");
      return;
    }

    let parseResult;
    try {
      parseResult = await parsePDF(file.path);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "EMPTY_PDF") {
        fail(
          res,
          "EMPTY_PDF",
          "无法从该 PDF 提取文本，可能是扫描版图片 PDF，暂不支持",
        );
        return;
      }
      throw err;
    }

    const paperId = uuidv4();
    paperStore.set(paperId, {
      id: paperId,
      fileName: file.originalname,
      pageCount: parseResult.pageCount,
      charCount: parseResult.charCount,
      fullText: parseResult.fullText,
      chunks: parseResult.chunks,
      summary: null,
      createdAt: new Date(),
    });

    success(res, {
      paperId,
      fileName: file.originalname,
      pageCount: parseResult.pageCount,
      charCount: parseResult.charCount,
      extractedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/papers/:id/summary
export async function getPaperSummary(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const paper = paperStore.get(req.params["id"] as string);
    if (!paper) {
      fail(res, "PAPER_NOT_FOUND", "找不到指定论文，请重新上传", 404);
      return;
    }

    // 命中缓存则直接返回
    if (paper.summary) {
      success(res, { paperId: paper.id, cached: true, summary: paper.summary });
      return;
    }

    const summary = await generateSummary(paper.fullText);
    paper.summary = summary;
    paperStore.set(paper.id, paper);

    success(res, { paperId: paper.id, cached: false, summary });
  } catch (err) {
    next(err);
  }
}

// POST /api/papers/:id/chat  (SSE 流式)
export async function chatWithPaper(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const paper = paperStore.get(req.params["id"] as string);
    if (!paper) {
      fail(res, "PAPER_NOT_FOUND", "找不到指定论文，请重新上传", 404);
      return;
    }

    const { question, history = [] } = req.body as {
      question: string;
      history: ChatMessage[];
    };

    if (!question || !question.trim()) {
      fail(res, "EMPTY_QUESTION", "问题不能为空");
      return;
    }

    // 设置 SSE 响应头
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const citations = await streamAnswer(
      paper.chunks,
      question,
      history,
      (token) => {
        res.write(
          `data: ${JSON.stringify({ type: "delta", content: token })}\n\n`,
        );
      },
    );

    res.write(`data: ${JSON.stringify({ type: "citations", citations })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
  } catch (err) {
    // 若流还未发送头部则走统一错误处理，否则直接关流
    if (!res.headersSent) {
      next(err);
    } else {
      res.write(
        `data: ${JSON.stringify({ type: "error", message: "流式输出异常" })}\n\n`,
      );
      res.end();
    }
  }
}

// GET /api/papers/:id
export function getPaperInfo(req: Request, res: Response): void {
  const paper = paperStore.get(req.params["id"] as string);
  if (!paper) {
    fail(res, "PAPER_NOT_FOUND", "找不到指定论文", 404);
    return;
  }
  success(res, {
    paperId: paper.id,
    fileName: paper.fileName,
    pageCount: paper.pageCount,
    charCount: paper.charCount,
    hasSummary: paper.summary !== null,
    createdAt: paper.createdAt.toISOString(),
  });
}

// DELETE /api/papers/:id
export function deletePaper(req: Request, res: Response): void {
  const deleted = paperStore.delete(req.params["id"] as string);
  if (!deleted) {
    fail(res, "PAPER_NOT_FOUND", "找不到指定论文", 404);
    return;
  }
  success(res, { message: "论文数据已清除" });
}
