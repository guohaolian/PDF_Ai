# AI 论文阅读助手

> 一个帮助研究生快速理解学术论文的 AI 工具

---

## 项目简介

上传一篇论文 PDF，AI 自动帮你提取核心内容，并支持基于论文内容的智能问答。

**核心功能：**
- 📤 **上传 PDF** — 支持拖拽上传，自动解析文本
- 🧠 **结构化摘要** — AI 提取研究问题、核心方法、实验结果、创新点
- 💬 **论文问答** — 用自然语言提问，AI 基于论文内容回答，附带原文引用

---

## 技术栈

| 端 | 技术 |
|----|------|
| 前端 | Vue 3 + Vite + TypeScript + TailwindCSS + Pinia |
| 后端 | Node.js + Express + TypeScript |
| AI | OpenAI API (DeepSeek) |
| PDF | pdf-parse |

---

## 快速开始

### 环境要求

- Node.js >= 18
- DeepSeek API Key（[申请地址](https://platform.deepseek.com/)）

### 安装运行

```bash
# 1. 克隆项目
git clone <repo-url>
cd PDF_Ai

# 2. 启动后端
cd backend
npm install
cp .env.example .env
# 编辑 .env，填入你的 OPENAI_API_KEY（DeepSeek Key）
npm run dev        # http://localhost:3000

# 3. 启动前端（新开终端）
cd ../frontend
npm install
npm run dev        # http://localhost:5173
```

打开浏览器访问 `http://localhost:5173`

### 使用说明

1. 拖拽或点击上传 PDF 论文（最大 20MB）
2. 等待 AI 自动生成结构化摘要（约 10~30 秒）
3. 在右侧问答框中用中文提问，查看带引用的回答

---

## 项目文档

详细文档见 [docs/](docs/) 目录：

| 文档 | 描述 |
|------|------|
| [01-product-plan.md](docs/01-product-plan.md) | 产品方案与功能规划 |
| [02-technical-design.md](docs/02-technical-design.md) | 技术架构与实现方案 |
| [03-api-design.md](docs/03-api-design.md) | API 接口设计 |
| [04-project-structure.md](docs/04-project-structure.md) | 前后端目录结构 |
| [05-dev-tasks.md](docs/05-dev-tasks.md) | 开发任务拆解（10个任务） |

---

## 开发进度

- [x] 项目文档与方案设计
- [x] Task 01：项目初始化
- [x] Task 02：后端基础框架（`/api/health` 验证通过）
- [x] Task 03：PDF 上传解析（multer + pdf-parse）
- [x] Task 04：AI 摘要生成（DeepSeek API，结构化 JSON 输出）
- [x] Task 05：AI 论文问答（关键词检索 + 原文引用）
- [x] Task 06-08：前端完整界面（上传 / 摘要 / 问答）
- [x] Task 09：错误处理与构建验证
