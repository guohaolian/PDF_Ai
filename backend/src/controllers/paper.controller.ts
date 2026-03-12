// 论文相关控制器
import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";
import { paperStore } from "../store/paper.store";
import { parsePDF } from "../services/pdf.service";
import { generateSummary, streamAnswer } from "../services/ai.service";
import { success, fail } from "../utils/response";
import { ChatMessage } from "../types/paper.types";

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
