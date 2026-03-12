// 内存数据存储 —— MVP 阶段用 Map 替代数据库
import { PaperData } from "../types/paper.types";

const store = new Map<string, PaperData>();

export const paperStore = {
  set(id: string, data: PaperData): void {
    store.set(id, data);
  },

  get(id: string): PaperData | undefined {
    return store.get(id);
  },

  delete(id: string): boolean {
    return store.delete(id);
  },

  has(id: string): boolean {
    return store.has(id);
  },
};
