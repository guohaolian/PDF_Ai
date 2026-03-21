# PDF_Ai 部署到阿里云 ECS（Ubuntu / 仅 IP 访问 / Nginx 已安装 / 配置放 sites-available / 不使用 git）

这份文档**严格按你当前项目目录结构**编写：仓库根目录包含 `backend/` 与 `frontend/`，前端是 Vite 打包到 `frontend/dist/`，后端是 TypeScript 编译到 `backend/dist/`，后端启动命令是 `node dist/server.js`。

适用场景：

- 服务器是 Ubuntu
- Nginx 已安装，且 80 端口已有其他项目（不改动 80）
- 没有域名，只通过公网 IP 访问
- Nginx 配置文件习惯放在 `/etc/nginx/sites-available/`
- 不使用 git：本地构建 → 上传服务器 → 服务器运行

## 1. 部署架构（本项目的实际情况）

- 前端：Vite 构建产物 `frontend/dist/`，由 Nginx 提供静态访问
- 后端：`backend/dist/server.js`，用 PM2 常驻（默认端口 3000）
- Nginx：新增一个独立端口（示例 8088）
  - `http://<公网IP>:8088` 访问前端
  - `/api/` 反向代理到 `http://127.0.0.1:3000`
  - 其余路径走前端 SPA（`try_files ... /index.html`）

为什么要用 8088：没有域名时，`http://IP` 默认就是 `IP:80`。你的 80 已经给别的项目使用了；新项目如果也想不带端口访问，就要“抢默认站点”，会影响现有项目。

## 2. 端口与安全组

- 对外开放：`8088/tcp`（Nginx 监听端口）
- 仅本机：`3000`（后端端口，不需要对公网开放）

阿里云 ECS 安全组：新增入方向规则 `8088/tcp`。

如果服务器启用了 UFW：

```bash
sudo ufw allow 8088/tcp
sudo ufw status
```

## 3. 服务器需要具备的运行环境（Nginx 已有）

服务器只需要：Node.js（建议 20.x）、npm、PM2。

```bash
node -v
npm -v
pm2 -v
```

如果没装 PM2：

```bash
sudo npm i -g pm2
pm2 -v
```

## 4. 本地构建（在你自己的电脑上）

### 4.1 前端构建（生成 frontend/dist）

在项目根目录下执行：

```bash
cd frontend
npm ci
npm run build
```

构建成功后会生成目录：`frontend/dist/`。

### 4.2 后端构建（生成 backend/dist）

```bash
cd backend
npm ci
npm run build
```

构建成功后会生成目录：`backend/dist/`，其中包含 `dist/server.js`。

## 5. 前端怎么部署

目标：本地构建出 `frontend/dist`，上传到服务器 `/opt/PDFAi/www/frontend`，由 Nginx 直接提供静态访问。

### 5.1 本地构建

```bash
cd frontend
npm ci
npm run build
```

构建成功后会生成：`frontend/dist`。

### 5.2 上传到服务器

在服务器上准备目录（只需执行一次）：

```bash
sudo mkdir -p /opt/PDFAi/www
sudo chown -R $USER:$USER /opt/PDFAi
```

上传方式：WinSCP / FinalShell 拖拽，或 scp（示例）：

```bash
scp -r frontend/dist/* ubuntu@<服务器公网IP>:/opt/PDFAi/www/
```

说明：这里上传的是 `dist` 目录**里面的内容**（含 `index.html`、assets 等），确保服务器上的 `/opt/PDFAi/www/index.html` 存在。

### 5.3 发布到 Nginx 静态目录

如果你已经把前端文件**直接上传覆盖**到 `/opt/PDFAi/www`，这一节可以跳过；关键是保证 `/opt/PDFAi/www/index.html` 存在。

如果你更想把前端先上传到项目目录（例如 `/srv/PDF_Ai/frontend/dist`），再同步到 `/opt/PDFAi/www`，可以用：

```bash
sudo mkdir -p /opt/PDFAi/www
sudo rsync -av --delete /srv/PDF_Ai/frontend/dist/ /opt/PDFAi/www/
```

说明：前端请求基址固定为 `/api`，因此只要 Nginx 配好 `/api/` 反代即可，不需要改前端代码。

## 6. 后端怎么部署

目标：后端只需要在服务器跑起来（不对公网暴露端口），由 Nginx 的 `/api/` 反代转发。

后端默认端口是 `3000`（可用环境变量 `PORT` 修改）。建议：安全组**不要放行 3000**，只放行 Nginx 的 `8088`。

### 6.1 服务器准备目录（只需一次）

```bash
sudo mkdir -p /srv/PDF_Ai/backend
sudo chown -R $USER:$USER /srv/PDF_Ai
```

### 6.2 在服务器写好后端环境变量 .env（只需一次，后续按需改）

后端会读取这些环境变量：

- 必需：`OPENAI_API_KEY`
- 可选：`OPENAI_BASE_URL`（默认 https://api.deepseek.com）
- 可选：`OPENAI_MODEL`（默认 deepseek-chat）
- 可选：`PORT`（默认 3000）
- 可选：`MAX_FILE_SIZE_MB`（默认 20）

```bash
cat > /srv/PDF_Ai/backend/.env <<'EOF'
OPENAI_API_KEY=你的KEY
PORT=3000
MAX_FILE_SIZE_MB=20
EOF
```

### 6.3 本地构建后端（在你自己的电脑上）

在项目根目录执行：

```bash
cd backend
npm ci
npm run build
```

构建成功后会生成：`backend/dist/`（其中 `dist/server.js` 是启动入口）。

### 6.4 上传后端到服务器（你只需要传 3 类东西）

把以下内容上传覆盖到服务器 `/srv/PDF_Ai/backend/`：

1) `backend/dist/`
2) `backend/package.json`
3) `backend/package-lock.json`

（`.env` 已在服务器写好就不用再传；如果你想本地管理 `.env` 也可以传过去覆盖。）

scp 示例：

```bash
scp -r backend/dist ubuntu@<服务器公网IP>:/srv/PDF_Ai/backend/
scp backend/package.json backend/package-lock.json ubuntu@<服务器公网IP>:/srv/PDF_Ai/backend/
```

### 6.5 服务器安装生产依赖（首次部署、或依赖有变化时执行）

在服务器执行：

```bash
cd /srv/PDF_Ai/backend
npm ci --omit=dev
```

### 6.6 用 PM2 启动/重启后端

首次启动：

```bash
pm2 start npm --name pdf-ai-backend --cwd /srv/PDF_Ai/backend -- run start
pm2 save
pm2 startup
```

之后更新代码（`dist/` 有变化）只需要：

```bash
pm2 restart pdf-ai-backend
```

验证后端（在服务器上执行）：

```bash
curl http://127.0.0.1:3000/api/health
```

### 6.7 常用排查命令（出问题直接看这 3 个）

```bash
pm2 status
pm2 logs pdf-ai-backend --lines 200
ss -lntp | grep 3000
```

重要说明：PM2 启动命令里必须带 `--cwd /srv/PDF_Ai/backend`，否则后端的历史数据目录 `data/papers` 可能写到错误位置。

## 7. 新增 Nginx 配置（sites-available，独立端口 8088）

目标：新增一个新的 `server`，只监听 8088，不去动你现有 80 端口配置，也避免和你现有项目的 `/api/` 冲突。

### 7.1 写配置文件

```bash
sudo tee /etc/nginx/sites-available/pdf-ai-8088 >/dev/null <<'EOF'
server {
    listen 8088;
    server_name _;

    # 上传 PDF：后端默认 MAX_FILE_SIZE_MB=20；这里略放大一点，避免 413
    client_max_body_size 25m;

    root /opt/PDFAi/www;
    index index.html;

    # API 反代到后端（本项目后端端口默认 3000）
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 本项目有 SSE 流式接口（/api/papers/:id/chat），必须关缓冲
        proxy_buffering off;
        proxy_cache off;
        gzip off;

        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    # 前端 SPA
    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
```

启用站点（建立到 sites-enabled 的软链接）：

```bash
sudo ln -sf /etc/nginx/sites-available/pdf-ai-8088 /etc/nginx/sites-enabled/pdf-ai-8088
```

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 8. 访问与验收

在你自己的电脑浏览器访问：

- 前端：`http://<服务器公网IP>:8088`
- 健康检查：`http://<服务器公网IP>:8088/api/health`

上传 PDF、摘要、聊天（流式输出）都应正常。

## 9. 文件会存在哪（按本项目代码的实际行为）

- 临时上传 PDF：先写入后端的 `backend/uploads/` 目录
- 解析完成后：会尝试删除临时 PDF（因此通常不会长期占用 uploads）
- 长期保存的数据：解析后的全文/分块/摘要等会持久化到 `backend/data/papers/*.json`
  - 前提：PM2 用 `--cwd /srv/PDF_Ai/backend` 启动，这样 `data/papers` 就在该目录下

## 10. 更新（不用 git 的更新方式）

1) 本地重新构建前端、后端（见第 4 节）
2) 重新上传覆盖服务器 `/srv/PDF_Ai/frontend/dist/` 与 `/srv/PDF_Ai/backend/dist/`
3) 服务器执行：

```bash
# 前端更新：重新上传覆盖 /opt/PDFAi/www（含 index.html、assets 等）
# 如果你使用“先上传到 /srv/PDF_Ai/frontend/dist 再同步”的方式：
sudo rsync -av --delete /srv/PDF_Ai/frontend/dist/ /opt/PDFAi/www/

# 后端更新：dist 变了就重启
cd /srv/PDF_Ai/backend
npm ci --omit=dev
pm2 restart pdf-ai-backend
```

如果你改了 Nginx 配置，再执行：

```bash
sudo nginx -t
sudo systemctl reload nginx
```
