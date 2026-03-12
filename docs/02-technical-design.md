# 技术方案文档

## AI 论文阅读助手 — 技术架构设计

---

## 一、整体架构

```
┌─────────────────────────────────────────────────┐
│                  用户浏览器                        │
│                                                   │
│   Vue 3 + Vite + TypeScript + TailwindCSS        │
│   ┌──────────┐  ┌──────────────┐  ┌───────────┐ │
│   │ 上传组件  │  │  摘要展示组件 │  │ 问答组件  │ │
│   └────┬─────┘  └──────────────┘  └─────┬─────┘ │
└────────┼────────────────────────────────┼────────┘
         │  HTTP (multipart/JSON)          │
         ▼                                 ▼
┌─────────────────────────────────────────────────┐
│             Node.js + Express 后端               │
│                                                   │
│   ┌──────────┐  ┌──────────────┐  ┌───────────┐ │
│   │路由/控制层│  │ PDF解析服务  │  │ AI服务层  │ │
│   └──────────┘  └──────────────┘  └─────┬─────┘ │
│                                          │       │
└──────────────────────────────────────────┼───────┘
                                           │ HTTPS
                                           ▼
                                  ┌─────────────────┐
                                  │  OpenAI API     │
                                  │  GPT-4o / 4o-mini│
                                  └─────────────────┘
```

**设计原则：** 简单的单体应用，前后端分离，不引入数据库（MVP阶段用内存存储）。

---

## 二、前端架构

### 技术选型理由

| 技术 | 版本 | 理由 |
|------|------|------|
| Vue 3 | latest | Composition API 更现代，学习资料充足 |
| Vite | latest | 开发构建极快，配置简单 |
| TypeScript | 5.x | 类型安全，简历加分 |
| TailwindCSS | 3.x | 不需要手写 CSS，开发效率高 |
| Axios | latest | HTTP 请求，比 fetch 更易用 |
| Pinia | latest | Vue 3 官方推荐状态管理，比 Vuex 简单 |

### 页面结构（单页应用）

```
App.vue
  └── MainLayout.vue          // 整体布局
       ├── Header.vue          // 顶部导航
       ├── UploadSection.vue   // 上传区域（未上传论文时显示）
       └── PaperView.vue       // 论文解析结果页（上传后显示）
            ├── PaperInfo.vue       // 论文基本信息卡片
            ├── SummaryPanel.vue    // 结构化摘要展示
            └── ChatPanel.vue       // 问答对话区域
```

### 状态管理（Pinia Store）

```typescript
// store/paper.ts
interface PaperState {
  status: 'idle' | 'uploading' | 'parsing' | 'ready' | 'error'
  paperId: string | null        // 后端返回的论文ID
  fileName: string | null
  summary: PaperSummary | null  // 结构化摘要
  messages: ChatMessage[]       // 问答历史
  error: string | null
}
```

---

## 三、后端架构

### 技术选型理由

| 技术 | 版本 | 理由 |
|------|------|------|
| Node.js | 18+ | 与前端同语言，降低学习成本 |
| Express | 4.x | 简单成熟，适合小型项目 |
| TypeScript | 5.x | 类型安全 |
| multer | latest | Express 文件上传中间件 |
| pdf-parse | latest | Node.js PDF 文本提取，简单可靠 |
| openai | latest | OpenAI 官方 SDK |
| uuid | latest | 生成论文唯一ID |

### 内存存储方案（MVP简化设计）

```typescript
// MVP 阶段不使用数据库
// 用 Map 在内存中存储解析后的论文数据
const paperStore = new Map<string, PaperData>()

interface PaperData {
  id: string
  fileName: string
  fullText: string       // PDF 全文
  chunks: string[]       // 分块后的文本（用于问答）
  summary: PaperSummary  // 生成的摘要
  createdAt: Date
}
```

> **注意：** 服务重启后数据丢失，这对 MVP 是可接受的。简历描述时可说明"后续计划接入 MongoDB/PostgreSQL 实现持久化"。

---

## 四、PDF 处理流程

```
用户上传 PDF
     │
     ▼
multer 接收文件 → 保存到 /uploads 临时目录
     │
     ▼
pdf-parse 提取文本
  - 获得完整文本字符串
  - 获得总页数
     │
     ▼
文本预处理
  - 去除多余空白行
  - 按段落或固定token数分块（chunk）
  - 每块约 800~1200 tokens
     │
     ▼
存入内存 paperStore（Map<paperId, PaperData>）
     │
     ▼
返回 paperId 给前端
```

### 分块策略（Chunking）

MVP 阶段采用**简单固定长度分块**，不做复杂的语义分块：

```
全文按换行符分段
     │
将相邻段落合并，直到达到约 1000 个字符
     │
每个 chunk 记录其在全文中的大致位置（用于引用来源）
```

---

## 五、AI 摘要生成流程

```
获取论文全文（或前 6000 tokens）
     │
     ▼
构造 Prompt（System + User）
     │
     ▼
调用 OpenAI API（GPT-4o-mini，性价比高）
     │
     ▼
解析返回的 JSON 结构化数据
     │
     ▼
返回给前端展示
```

### Prompt 设计

```
System:
你是一名专业的学术论文分析助手。请仔细阅读以下论文内容，
并以 JSON 格式返回结构化分析结果。

User:
请分析以下论文，返回如下 JSON 格式：
{
  "title": "论文标题",
  "brief_summary": "200字以内的中文摘要",
  "research_question": "核心研究问题",
  "methodology": "核心方法/模型描述",
  "key_results": "主要实验结果和结论",
  "innovations": "相比已有工作的创新点",
  "keywords": ["关键词1", "关键词2", ...]
}

论文内容：
{paperText}
```

### Token 控制策略

- GPT-4o-mini 上下文窗口为 128K tokens
- 普通论文约 5000~12000 tokens
- 截取前 **12000 tokens**（约 4~5 页）用于摘要生成
- 这覆盖了论文的 Abstract、Introduction、Method 等核心部分

---

## 六、AI 问答流程

```
用户提交问题
     │
     ▼
从论文 chunks 中检索相关片段
（MVP：简单关键词匹配，找最相关的 3~5 个 chunk）
     │
     ▼
构造 Prompt：
  - System：你是论文问答助手
  - Context：相关 chunks 原文
  - User：用户问题
     │
     ▼
调用 OpenAI API（流式输出 stream=true 可选）
     │
     ▼
返回回答 + 引用的原文片段
```

---

## 七、"引用来源"简化方案

> 这是项目的亮点功能，但 MVP 阶段不需要做复杂的向量检索

### 简化方案：关键词匹配 + Chunk 引用

**思路：**

1. 将论文按段落分成若干 chunks，每个 chunk 标记序号
2. 问答时，用用户问题中的关键词在 chunks 中做简单匹配
3. 取相似度最高的 Top-3 chunks 作为上下文给 AI
4. 要求 AI 在回答中标注引用了哪个 chunk

**Prompt 中加入引用要求：**
```
请在回答末尾，用 [引用：第X段] 的格式注明你参考了哪些段落。
```

**更简单的备选方案（更适合 MVP）：**
- 直接把全文前 8000 tokens 塞给 AI
- 让 AI 自己找相关段落，并在回答中直接引用原文片段
- 这样不需要实现任何检索算法

### 后续升级方向（第二阶段）
- 使用 `text-embedding-ada-002` 生成向量
- 用余弦相似度做语义检索
- 可以引入轻量的本地向量库（如 `vectra` npm包）

---

## 八、安全与限制

| 问题 | 处理方式 |
|------|------|
| 文件类型校验 | multer 限制只接受 `application/pdf` |
| 文件大小限制 | multer 设置 `limits.fileSize = 20MB` |
| API Key 保护 | 存在后端 `.env` 文件，不暴露给前端 |
| 临时文件清理 | 解析完成后删除 `/uploads` 中的文件 |
| 错误处理 | 所有 API 统一错误格式返回 |
