# 开发任务拆解

## AI 论文阅读助手 — 开发路线图

---

## 任务总览

| 任务编号 | 任务名称 | 预估工时 | 依赖 |
|---------|---------|---------|------|
| Task 01 | 项目初始化与工程搭建 | 2~3h | 无 |
| Task 02 | 后端基础框架 + 健康检查 | 2~3h | Task 01 |
| Task 03 | PDF 上传与文本解析 | 3~4h | Task 02 |
| Task 04 | AI 摘要生成服务 | 3~4h | Task 03 |
| Task 05 | AI 问答服务 | 3~4h | Task 03、04 |
| Task 06 | 前端基础布局与上传功能 | 3~4h | Task 03 |
| Task 07 | 前端摘要展示页面 | 2~3h | Task 04、06 |
| Task 08 | 前端问答交互界面 | 3~4h | Task 05、07 |
| Task 09 | 联调、错误处理与体验优化 | 3~4h | Task 06~08 |
| Task 10 | 整理文档、测试、准备演示 | 2~3h | Task 09 |

**总预估：约 26~36 小时（1~2 周，每天 3~4 小时）**

---

## 详细任务说明

---

### Task 01：项目初始化与工程搭建

**目标：** 把前后端两个项目的空架子建起来，能跑起来。

**后端步骤：**
```bash
mkdir backend && cd backend
npm init -y
npm install express cors multer dotenv uuid openai pdf-parse
npm install -D typescript ts-node nodemon @types/express @types/cors @types/multer @types/uuid @types/node
npx tsc --init
```

**前端步骤：**
```bash
npm create vite@latest frontend -- --template vue-ts
cd frontend
npm install
npm install axios pinia @vueuse/core
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

**验收标准：**
- [ ] `cd backend && npm run dev` → 控制台无报错
- [ ] `cd frontend && npm run dev` → 浏览器打开 `localhost:5173` 显示页面

---

### Task 02：后端基础框架 + 健康检查

**目标：** 搭好 Express 框架，写 `app.ts`、`server.ts`，配好中间件，实现 `/api/health` 接口。

**主要工作：**
1. 编写 `src/app.ts`：注册 cors、json 解析、路由
2. 编写 `src/server.ts`：读取PORT环境变量，启动监听
3. 编写 `src/utils/response.ts`：统一的 `success()` 和 `fail()` 响应函数
4. 编写 `src/middlewares/error.middleware.ts`：全局错误捕获
5. 实现 `GET /api/health`

**验收标准：**
- [ ] `curl http://localhost:3000/api/health` 返回 `{"success":true,...}`
- [ ] 主动抛出错误时，能被全局错误中间件捕获并返回统一格式

---

### Task 03：PDF 上传与文本解析

**目标：** 实现 PDF 上传接口，能解析出文本并存入内存。

**主要工作：**
1. 编写 `src/middlewares/upload.middleware.ts`：配置 multer（只接受 PDF，限制 20MB）
2. 编写 `src/services/pdf.service.ts`：
   - 用 `pdf-parse` 提取文本
   - 实现文本分块函数（按段落分块，每块约 1000 字符）
   - 解析完成后删除临时文件
3. 编写 `src/store/paper.store.ts`：Map 存储结构及 CRUD 操作
4. 实现 `POST /api/papers/upload` 控制器

**验收标准：**
- [ ] 上传一篇论文 PDF，接口返回 `paperId` 和 `pageCount`
- [ ] 上传非 PDF 文件，返回 `INVALID_FILE_TYPE` 错误
- [ ] 上传后临时目录中的文件被自动删除

---

### Task 04：AI 摘要生成服务

**目标：** 接入 OpenAI API，实现论文结构化摘要生成。

**主要工作：**
1. 配置 `.env`，填入 `OPENAI_API_KEY`
2. 编写 `src/services/ai.service.ts` 的 `generateSummary` 函数：
   - 从论文全文截取前 12000 tokens 的内容
   - 设计中文结构化 Prompt
   - 调用 OpenAI chat completion
   - 解析返回的 JSON 字符串，处理解析失败的情况
3. 实现 `POST /api/papers/:id/summary` 控制器
   - 检查是否已有缓存摘要，有则直接返回

**Prompt 关键设计点：**
- System 提示词指定返回 JSON 格式
- 使用 `response_format: { type: "json_object" }` 确保 OpenAI 返回合法 JSON
- 字段：`title`、`briefSummary`、`researchQuestion`、`methodology`、`keyResults`、`innovations`、`keywords`

**验收标准：**
- [ ] 上传论文后调用摘要接口，10~30s 内返回 JSON 格式摘要
- [ ] 摘要中七个字段都有非空内容
- [ ] 重复调用返回缓存结果（`cached: true`），不再消耗 token

---

### Task 05：AI 问答服务

**目标：** 实现基于论文内容的问答，回答附带原文引用。

**主要工作：**
1. 在 `src/services/ai.service.ts` 中实现 `answerQuestion` 函数：
   - 接收问题和论文 chunks
   - 简单关键词匹配，找出最相关的 Top-3 chunks
   - 构造包含上下文的 Prompt（含多轮历史）
   - 要求 AI 回答时用 `[引用：第X段]` 格式标注
   - 返回回答文本和引用片段列表
2. 实现 `POST /api/papers/:id/chat` 控制器
3. 定义请求体验证（question 不能为空）

**关键词匹配简化实现：**
```typescript
// 把问题分词，在每个chunk中统计词频，取 Top-3
function findRelevantChunks(chunks: string[], question: string): RelevantChunk[] {
  const words = question.split(/\s+/).filter(w => w.length > 2)
  return chunks
    .map((chunk, index) => ({
      index,
      chunk,
      score: words.filter(w => chunk.toLowerCase().includes(w.toLowerCase())).length
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
}
```

**验收标准：**
- [ ] 提问后 AI 能基于论文内容回答，不瞎编
- [ ] 回答中包含引用段落信息
- [ ] 支持多轮连续提问（历史记录传递）

---

### Task 06：前端基础布局与上传功能

**目标：** 搭好 Vue 前端整体页面框架，实现 PDF 上传交互。

**主要工作：**
1. 配置 TailwindCSS、Pinia
2. 编写 `src/stores/paper.ts` Pinia store
3. 编写 `src/api/paper.ts` 接口请求函数
4. 实现 `UploadZone.vue` 组件：
   - 支持点击/拖拽上传 PDF
   - 文件类型和大小前端验证
   - 显示上传进度/loading状态
   - 上传成功后触发状态更新
5. 设计整体 `HomeView.vue` 布局（两栏：左侧上传/信息，右侧内容）

**验收标准：**
- [ ] 拖拽 PDF 文件到上传区，触发上传请求
- [ ] 上传中显示 loading
- [ ] 上传成功后跳转到论文分析页面状态

---

### Task 07：前端摘要展示页面

**目标：** 上传成功后自动请求并展示结构化摘要。

**主要工作：**
1. 实现 `SummaryCard.vue` 和 `SummaryField.vue` 组件
2. 摘要各字段用不同图标和颜色区分（研究问题、方法、结果、创新点）
3. 首次进入自动触发摘要生成请求
4. 显示摘要生成中的 loading 状态（"AI 正在分析论文..."）
5. 关键词以标签形式展示
6. 添加"清除重新上传"按钮

**设计参考：**
```
┌─────────────────────────────────────┐
│  📄 Attention Is All You Need        │
│  关键词：[Transformer] [NLP] [注意力] │
├─────────────────────────────────────┤
│  🔍 研究问题                          │
│  能否用纯注意力机制替代RNN...           │
├─────────────────────────────────────┤
│  🛠 核心方法                          │
│  提出多头自注意力机制和...              │
├─────────────────────────────────────┤
│  📊 实验结果                          │
│  BLEU 28.4，提升2个点...              │
├─────────────────────────────────────┤
│  💡 创新点                            │
│  1. 完全基于注意力...                  │
└─────────────────────────────────────┘
```

**验收标准：**
- [ ] 上传后自动触发摘要生成
- [ ] 4个结构化字段正确展示
- [ ] 关键词标签显示
- [ ] 点击"重新上传"清空数据返回初始状态

---

### Task 08：前端问答交互界面

**目标：** 实现类 ChatGPT 风格的问答界面。

**主要工作：**
1. 实现 `ChatPanel.vue`、`MessageBubble.vue`、`ChatInput.vue`
2. 消息气泡：用户消息靠右，AI 回答靠左
3. 实现 `CitationBlock.vue`：展示引用原文片段（折叠展开）
4. 问答历史滚动到底部（`scrollIntoView`）
5. 发送消息时禁用输入框，展示打字中动画
6. 支持 Enter 键发送，Shift+Enter 换行

**验收标准：**
- [ ] 输入问题回车发送，展示 AI 回答
- [ ] 引用片段可展开查看
- [ ] 多轮对话历史正常显示

---

### Task 09：联调、错误处理与体验优化

**目标：** 端到端联调，完善错误处理和用户体验细节。

**主要工作：**
1. **错误处理完善**
   - 后端所有接口错误统一返回格式
   - 前端 `ErrorAlert.vue` 展示友好错误提示
   - 网络超时处理（AI 接口可能较慢）
2. **边界情况处理**
   - 扫描版 PDF（无法提取文本）给出明确提示
   - 论文 ID 不存在时前端自动清空状态
3. **体验优化**
   - 摘要和问答界面加载骨架屏
   - 论文基本信息展示（文件名、页数、字数）
   - Vite 代理配置，开发环境无跨域问题
4. **安全加固**
   - 确认 `.env` 中 API Key 不会泄露到前端
   - 文件类型校验（前端 + 后端双重验证）

**验收标准：**
- [ ] 完整流程走通：上传 → 摘要 → 问答
- [ ] 各种错误场景有友好提示
- [ ] 无控制台报错

---

### Task 10：整理文档、测试与演示准备

**目标：** 项目收尾，整理好对外展示内容。

**主要工作：**
1. **完善 README.md**
   - 项目介绍与截图
   - 安装运行步骤
   - 功能演示 GIF（可用 ScreenToGif 录制）
   - 技术栈说明
2. **整理 .env.example**，确保他人能按文档配置运行
3. **测试**：用几篇不同领域论文完整测试一遍
4. **代码整理**：删除调试 console.log，检查 TODO 注释
5. **简历描述草稿**：准备好用于简历的项目描述文本

**简历描述参考：**
```
AI 论文阅读助手 | 个人项目 | 2026.03
• 使用 Vue 3 + Node.js + OpenAI API 开发论文智能分析工具
• 实现 PDF 文本提取、结构化摘要生成（研究问题/方法/结果/创新点）
• 基于论文内容的多轮问答，回答附带原文引用段落定位
• 使用 Pinia 状态管理和 TailwindCSS 构建响应式前端界面
• 设计 RESTful API，前后端分离架构，TypeScript 全栈开发
```

**验收标准：**
- [ ] README 有截图或 GIF 演示
- [ ] 他人按 README 可以在 10 分钟内跑起来项目
- [ ] 准备好 2~3 个演示用的论文 PDF

---

## 开发建议

### 推荐开发顺序

```
Task01 → Task02 → Task03 → Task04 → Task05
                                         ↓
Task10 ← Task09 ← Task08 ← Task07 ← Task06
```

先把后端完整跑通（任务1-5），用 Postman/curl 验证每个接口，再开发前端（任务6-8）。

### 常见坑提前避免

1. **pdf-parse 处理扫描版 PDF 返回空字符串** → 需要检测 `data.text.trim()` 是否为空
2. **OpenAI 返回 JSON 字段名可能不稳定** → 用 try/catch 解析，失败给默认值
3. **multer 临时文件路径在 Windows 上用反斜杠** → 用 `path.join()` 处理路径
4. **前端上传 FormData 时不要设置 Content-Type 头** → 让浏览器自动设置（含boundary）
5. **AI 问答超时** → Axios timeout 设置为 60s，展示"AI 正在思考"等待状态
