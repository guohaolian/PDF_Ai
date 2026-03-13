// 后端核心数据类型定义
export interface PaperSummary {
  title: string;
  briefSummary: string;
  researchQuestion: string;
  methodology: string;
  keyResults: string;
  innovations: string;
  keywords: string[];
}

export interface TextChunk {
  index: number;
  text: string;
  // 大致页面位置（按字符偏移量估算）
  pageHint: string;
}

export interface PaperData {
  id: string;
  fileName: string;
  pageCount: number;
  charCount: number;
  fullText: string;
  chunks: TextChunk[];
  summary: PaperSummary | null;
  createdAt: Date;
}

export interface Citation {
  chunkIndex: number;
  text: string;
  pageHint: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface PaperComparison {
  overview: string;
  similarities: string[];
  differences: Array<{
    dimension: string;
    paperA: string;
    paperB: string;
  }>;
  takeaways: string;
}

export interface HighlightMatch {
  chunkIndex: number;
  pageHint: string;
  excerpt: string;
}

export interface KeywordHighlight {
  keyword: string;
  matches: HighlightMatch[];
}
