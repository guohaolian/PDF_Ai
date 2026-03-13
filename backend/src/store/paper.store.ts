// 内存数据存储 + 轻量磁盘持久化（第二阶段：历史记录）
import fs from "fs";
import path from "path";
import { PaperData } from "../types/paper.types";

const store = new Map<string, PaperData>();

type PaperDataSerialized = Omit<PaperData, "createdAt"> & { createdAt: string };

const DATA_DIR = path.resolve(process.cwd(), "data", "papers");

function ensureDataDir(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // ignore
  }
}

function paperPath(id: string): string {
  return path.join(DATA_DIR, `${id}.json`);
}

function serializePaper(paper: PaperData): PaperDataSerialized {
  return {
    ...paper,
    createdAt: paper.createdAt.toISOString(),
  };
}

function deserializePaper(raw: PaperDataSerialized): PaperData {
  return {
    ...raw,
    createdAt: new Date(raw.createdAt),
  };
}

function persistPaper(id: string, paper: PaperData): void {
  ensureDataDir();
  try {
    fs.writeFileSync(
      paperPath(id),
      JSON.stringify(serializePaper(paper)),
      "utf8",
    );
  } catch {
    // best-effort: 不因持久化失败阻塞主流程
  }
}

function removePersistedPaper(id: string): void {
  try {
    fs.unlinkSync(paperPath(id));
  } catch {
    // ignore
  }
}

function loadAllFromDisk(): void {
  ensureDataDir();
  let files: string[] = [];
  try {
    files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return;
  }

  for (const file of files) {
    try {
      const full = path.join(DATA_DIR, file);
      const rawText = fs.readFileSync(full, "utf8");
      const parsed = JSON.parse(rawText) as PaperDataSerialized;
      const paper = deserializePaper(parsed);
      store.set(paper.id, paper);
    } catch {
      // ignore bad files
    }
  }
}

export const paperStore = {
  /** 启动时调用：从磁盘恢复历史记录 */
  init(): void {
    loadAllFromDisk();
  },

  set(id: string, data: PaperData): void {
    store.set(id, data);
    persistPaper(id, data);
  },

  get(id: string): PaperData | undefined {
    return store.get(id);
  },

  list(): PaperData[] {
    return Array.from(store.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  },

  delete(id: string): boolean {
    const deleted = store.delete(id);
    if (deleted) removePersistedPaper(id);
    return deleted;
  },

  has(id: string): boolean {
    return store.has(id);
  },
};
