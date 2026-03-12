// PDF 解析与文本分块服务
import fs from "fs";
import path from "path";
// 直接引用内部实现文件，绕过 index.js 中会触发 debug 模式的 !module.parent 逻辑
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse: (
  buf: Buffer,
) => Promise<{
  text: string;
  numpages: number;
}> = require("pdf-parse/lib/pdf-parse.js");
import { TextChunk } from "../types/paper.types";

const CHUNK_SIZE = 1000; // 每块约 1000 字符

export interface ParseResult {
  fullText: string;
  chunks: TextChunk[];
  pageCount: number;
  charCount: number;
}

export async function parsePDF(filePath: string): Promise<ParseResult> {
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);

  // 解析完成后删除临时文件
  try {
    fs.unlinkSync(filePath);
  } catch {
    // 忽略删除失败
  }

  const fullText = data.text.trim();

  if (!fullText) {
    throw new Error("EMPTY_PDF");
  }

  const chunks = splitIntoChunks(fullText, data.numpages);

  return {
    fullText,
    chunks,
    pageCount: data.numpages,
    charCount: fullText.length,
  };
}

function splitIntoChunks(text: string, totalPages: number): TextChunk[] {
  // 按段落分割，然后合并到约 CHUNK_SIZE 字符一块
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: TextChunk[] = [];
  let buffer = "";
  let chunkIndex = 0;

  for (const para of paragraphs) {
    if (buffer.length + para.length > CHUNK_SIZE && buffer.length > 0) {
      chunks.push(
        makeChunk(chunkIndex++, buffer, chunks.length, text.length, totalPages),
      );
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }

  if (buffer.trim()) {
    chunks.push(
      makeChunk(chunkIndex, buffer, chunks.length, text.length, totalPages),
    );
  }

  return chunks;
}

function makeChunk(
  index: number,
  text: string,
  chunksSoFar: number,
  totalChars: number,
  totalPages: number,
): TextChunk {
  // 根据当前文本位置估算页码
  const offset = chunksSoFar * CHUNK_SIZE;
  const estimatedPage = Math.max(
    1,
    Math.round((offset / totalChars) * totalPages),
  );
  return {
    index,
    text: text.trim(),
    pageHint: `约第 ${estimatedPage} 页`,
  };
}
