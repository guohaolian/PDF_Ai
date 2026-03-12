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

export type AppStatus =
  | "idle"
  | "uploading"
  | "parsing"
  | "summarizing"
  | "ready"
  | "error";
