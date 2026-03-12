# API 接口设计文档

## AI 论文阅读助手 — RESTful API

---

## 接口总览

| 方法 | 路径 | 功能 | 说明 |
|------|------|------|------|
| POST | `/api/papers/upload` | 上传并解析 PDF | 返回 paperId 和基本信息 |
| POST | `/api/papers/:id/summary` | 生成结构化摘要 | AI 分析论文内容 |
| POST | `/api/papers/:id/chat` | 论文问答 | 基于论文内容问答 |
| GET | `/api/papers/:id` | 获取论文信息 | 查询已解析的论文状态 |
| DELETE | `/api/papers/:id` | 删除论文 | 清除内存中的论文数据 |
| GET | `/api/health` | 健康检查 | 服务存活检测 |

---

## 通用规范

### 请求头
```
Content-Type: application/json        // 普通请求
Content-Type: multipart/form-data     // 文件上传
```

### 统一响应格式
```json
// 成功
{
  "success": true,
  "data": { ... }
}

// 失败
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "错误描述"
  }
}
```

### 错误码表

| 错误码 | 含义 |
|--------|------|
| `FILE_TOO_LARGE` | 文件超过 20MB |
| `INVALID_FILE_TYPE` | 非 PDF 文件 |
| `PARSE_FAILED` | PDF 解析失败 |
| `PAPER_NOT_FOUND` | 论文ID不存在 |
| `AI_ERROR` | AI 接口调用失败 |
| `EMPTY_PDF` | PDF 无法提取文本（可能是扫描版） |

---

## 接口详细说明

---

### 1. 上传并解析 PDF

**POST** `/api/papers/upload`

**描述：** 接收用户上传的 PDF 文件，提取文本内容，存入内存，返回论文ID。

**请求（multipart/form-data）：**
```
file: [PDF 文件]
```

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "paperId": "a1b2c3d4-e5f6-...",
    "fileName": "attention-is-all-you-need.pdf",
    "pageCount": 15,
    "charCount": 48320,
    "extractedAt": "2026-03-12T10:30:00.000Z"
  }
}
```

**失败响应示例：**
```json
{
  "success": false,
  "error": {
    "code": "FILE_TOO_LARGE",
    "message": "文件大小超过限制（最大 20MB）"
  }
}
```

---

### 2. 生成结构化摘要

**POST** `/api/papers/:id/summary`

**描述：** 调用 OpenAI API，对论文内容进行分析，生成结构化摘要。首次调用会生成并缓存，重复调用直接返回缓存结果。

**请求体：** 无（paperId 在路径中）

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "paperId": "a1b2c3d4-e5f6-...",
    "cached": false,
    "summary": {
      "title": "Attention Is All You Need",
      "briefSummary": "本文提出了 Transformer 架构，完全基于注意力机制，摒弃了循环和卷积操作。在机器翻译任务上取得了最优性能，并且训练效率显著提升。",
      "researchQuestion": "能否用纯注意力机制替代 RNN/CNN 进行序列建模？",
      "methodology": "提出多头自注意力（Multi-Head Self-Attention）机制和编解码器（Encoder-Decoder）架构，引入位置编码代替序列位置信息。",
      "keyResults": "在 WMT 2014 英德翻译任务上达到 28.4 BLEU，比当时最优模型提升 2 个点。训练时间从数天缩短至数小时。",
      "innovations": "1. 首次提出完全基于注意力机制的序列转换模型 2. 多头注意力允许模型关注不同子空间信息 3. 可完全并行化训练",
      "keywords": ["Transformer", "Self-Attention", "NLP", "机器翻译", "编解码器"]
    }
  }
}
```

**失败响应（404）：**
```json
{
  "success": false,
  "error": {
    "code": "PAPER_NOT_FOUND",
    "message": "找不到指定论文，请重新上传"
  }
}
```

---

### 3. 论文问答

**POST** `/api/papers/:id/chat`

**描述：** 基于论文内容回答用户问题，并在回答中附带引用片段。

**请求体：**
```json
{
  "question": "论文中提出的多头注意力机制是怎么工作的？",
  "history": [
    {
      "role": "user",
      "content": "这篇论文主要贡献是什么？"
    },
    {
      "role": "assistant",
      "content": "主要贡献是提出了 Transformer 架构..."
    }
  ]
}
```

**字段说明：**
- `question`：必填，用户当前提问
- `history`：可选，历史对话记录（传入最近 4~6 轮即可，避免 token 过多）

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "answer": "多头注意力机制（Multi-Head Attention）将查询、键、值分别投影到 h 个不同的子空间中，在每个子空间中分别计算注意力，最后将所有头的输出拼接并再次投影。这样模型可以同时关注来自不同位置的不同表示子空间的信息。",
    "citations": [
      {
        "chunkIndex": 4,
        "text": "Multi-head attention allows the model to jointly attend to information from different representation subspaces at different positions...",
        "pageHint": "约第 4 页"
      }
    ]
  }
}
```

**字段说明：**
- `answer`：AI 生成的中文回答
- `citations`：引用的原文片段列表
  - `chunkIndex`：段落编号（第几个 chunk）
  - `text`：引用的原文片段（英文原文）
  - `pageHint`：大致页面位置提示

---

### 4. 获取论文信息

**GET** `/api/papers/:id`

**描述：** 查询论文的解析状态和基本信息，用于页面刷新后恢复状态。

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "paperId": "a1b2c3d4-e5f6-...",
    "fileName": "attention-is-all-you-need.pdf",
    "pageCount": 15,
    "charCount": 48320,
    "hasSummary": true,
    "createdAt": "2026-03-12T10:30:00.000Z"
  }
}
```

---

### 5. 删除论文

**DELETE** `/api/papers/:id`

**描述：** 从内存中删除论文数据，允许用户重新上传新论文。

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "message": "论文数据已清除"
  }
}
```

---

### 6. 健康检查

**GET** `/api/health`

**成功响应（200）：**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "timestamp": "2026-03-12T10:30:00.000Z"
  }
}
```

---

## 前端请求示例（Axios）

```typescript
// 上传 PDF
const formData = new FormData()
formData.append('file', file)
const { data } = await axios.post('/api/papers/upload', formData)
const paperId = data.data.paperId

// 生成摘要
const { data: summaryData } = await axios.post(`/api/papers/${paperId}/summary`)

// 问答
const { data: chatData } = await axios.post(`/api/papers/${paperId}/chat`, {
  question: '这篇论文的核心创新是什么？',
  history: []
})
```
