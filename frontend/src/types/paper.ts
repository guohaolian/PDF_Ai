// 前端核心类型定义

export interface PaperSummary {
  title: string;
  briefSummary: string;
  researchQuestion: string;
  methodology: string;
  keyResults: string;
  innovations: string;
  keywords: string[];
}

export interface Citation {
  chunkIndex: number;
  text: string;
  pageHint: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

export interface PaperInfo {
  paperId: string;
  fileName: string;
  pageCount: number;
  charCount: number;
  extractedAt?: string;
}

export interface PaperHistoryItem {
  paperId: string;
  fileName: string;
  pageCount: number;
  charCount: number;
  hasSummary: boolean;
  title: string | null;
  createdAt: string;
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

export type AppStatus =
  | "idle"
  | "uploading"
  | "parsing"
  | "summarizing"
  | "ready"
  | "error";
