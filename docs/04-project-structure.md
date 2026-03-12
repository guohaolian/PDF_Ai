# 项目目录结构

## AI 论文阅读助手 — 前后端目录设计

---

## 一、整体仓库结构

```
PDF_Ai/                          # 项目根目录
├── frontend/                    # Vue 3 前端项目
├── backend/                     # Node.js 后端项目
├── docs/                        # 项目文档（当前目录）
│   ├── 01-product-plan.md
│   ├── 02-technical-design.md
│   ├── 03-api-design.md
│   ├── 04-project-structure.md
│   └── 05-dev-tasks.md
└── README.md                    # 项目总说明
```

---

## 二、前端目录结构（Vue 3 + Vite）

```
frontend/
├── public/
│   └── favicon.ico
│
├── src/
│   ├── main.ts                  # 应用入口，注册 Vue、Pinia、Router
│   ├── App.vue                  # 根组件
│   │
│   ├── api/                     # API 请求封装
│   │   ├── index.ts             # Axios 实例配置（baseURL、拦截器）
│   │   └── paper.ts             # 论文相关接口（upload、summary、chat）
│   │
│   ├── stores/                  # Pinia 状态管理
│   │   └── paper.ts             # 论文状态（上传状态、摘要数据、问答历史）
│   │
│   ├── components/              # 可复用 UI 组件
│   │   ├── common/
│   │   │   ├── LoadingSpinner.vue   # 加载动画
│   │   │   └── ErrorAlert.vue       # 错误提示
│   │   │
│   │   ├── upload/
│   │   │   └── UploadZone.vue       # PDF 拖拽上传区域
│   │   │
│   │   ├── summary/
│   │   │   ├── SummaryCard.vue      # 整体摘要卡片容器
│   │   │   └── SummaryField.vue     # 单个字段展示（研究问题、方法等）
│   │   │
│   │   └── chat/
│   │       ├── ChatPanel.vue        # 问答面板容器
│   │       ├── MessageBubble.vue    # 单条消息气泡
│   │       ├── CitationBlock.vue    # 引用片段展示块
│   │       └── ChatInput.vue        # 问题输入框
│   │
│   ├── views/                   # 页面级组件
│   │   └── HomeView.vue         # 主页面（包含上传+摘要+问答）
│   │
│   ├── types/                   # TypeScript 类型定义
│   │   └── paper.ts             # PaperSummary、ChatMessage 等接口类型
│   │
│   └── utils/                   # 工具函数
│       └── format.ts            # 文件大小格式化等辅助函数
│
├── index.html
├── vite.config.ts               # Vite 配置（含代理，转发 /api 到后端）
├── tailwind.config.js
├── tsconfig.json
├── package.json
└── .env.development             # 开发环境变量（VITE_API_BASE_URL）
```

### 关键文件说明

**`vite.config.ts`** — 开发代理配置（解决跨域）：
```typescript
server: {
  proxy: {
    '/api': 'http://localhost:3000'
  }
}
```

**`src/api/index.ts`** — Axios 基础配置：
```typescript
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 60000,   // AI 接口需要较长超时时间
})
```

**`src/types/paper.ts`** — 核心数据类型：
```typescript
interface PaperSummary {
  title: string
  briefSummary: string
  researchQuestion: string
  methodology: string
  keyResults: string
  innovations: string
  keywords: string[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: Citation[]
  createdAt: Date
}

interface Citation {
  chunkIndex: number
  text: string
  pageHint: string
}
```

---

## 三、后端目录结构（Node.js + Express）

```
backend/
├── src/
│   ├── app.ts                   # Express 应用配置（中间件注册）
│   ├── server.ts                # 服务启动入口（监听端口）
│   │
│   ├── routes/                  # 路由定义层
│   │   └── paper.routes.ts      # /api/papers/* 路由注册
│   │
│   ├── controllers/             # 控制器层（处理请求/响应）
│   │   └── paper.controller.ts  # upload、summary、chat 控制函数
│   │
│   ├── services/                # 业务逻辑层
│   │   ├── pdf.service.ts       # PDF 解析、文本分块
│   │   └── ai.service.ts        # OpenAI API 调用（摘要生成、问答）
│   │
│   ├── store/                   # 内存数据存储
│   │   └── paper.store.ts       # Map<paperId, PaperData> 及操作方法
│   │
│   ├── types/                   # TypeScript 类型定义
│   │   └── paper.types.ts       # PaperData、PaperSummary 等后端类型
│   │
│   ├── middlewares/             # Express 中间件
│   │   ├── upload.middleware.ts  # multer 文件上传配置
│   │   └── error.middleware.ts   # 全局错误处理中间件
│   │
│   └── utils/
│       └── response.ts          # 统一响应格式工具函数
│
├── uploads/                     # 临时文件目录（已加入 .gitignore）
├── .env                         # 环境变量（OPENAI_API_KEY、PORT 等）
├── .env.example                 # 环境变量模板（提交到 git）
├── tsconfig.json
├── package.json
└── nodemon.json                 # 开发热重载配置
```

### 关键文件说明

**`.env.example`** — 环境变量模板（提交 git，不含真实 Key）：
```
PORT=3000
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o-mini
MAX_FILE_SIZE_MB=20
```

**`src/app.ts`** — Express 中间件配置：
```typescript
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())
app.use('/api/papers', paperRoutes)
app.use(errorMiddleware)  // 全局错误处理放最后
```

**`src/services/pdf.service.ts`** — 核心服务示意：
```typescript
export async function parsePDF(filePath: string): Promise<ParseResult> {
  // 1. pdf-parse 提取文本
  // 2. 文本分块（每块约1000字符）
  // 3. 删除临时文件
  // 4. 返回 { fullText, chunks, pageCount }
}
```

**`src/services/ai.service.ts`** — AI 服务示意：
```typescript
export async function generateSummary(text: string): Promise<PaperSummary> {
  // 调用 OpenAI，返回结构化摘要
}

export async function answerQuestion(
  chunks: string[],
  question: string,
  history: Message[]
): Promise<{ answer: string; citations: Citation[] }> {
  // 检索相关 chunks，构造 prompt，调用 OpenAI
}
```

---

## 四、.gitignore 关键配置

```gitignore
# 依赖
node_modules/

# 环境变量（含 API Key，绝对不提交）
backend/.env
frontend/.env.local

# 临时上传文件
backend/uploads/*
!backend/uploads/.gitkeep

# 构建产物
dist/
```

---

## 五、两个项目的 package.json 脚本对比

```json
// frontend/package.json
"scripts": {
  "dev": "vite",
  "build": "vue-tsc && vite build",
  "preview": "vite preview"
}

// backend/package.json
"scripts": {
  "dev": "nodemon src/server.ts",
  "build": "tsc",
  "start": "node dist/server.js"
}
```
