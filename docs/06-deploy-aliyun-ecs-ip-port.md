# PDF_Ai 部署到阿里云 ECS（Ubuntu / 仅 IP 访问 / 不影响现有 Nginx 80 站点）

适用场景：

- 服务器是 Ubuntu
- 已安装 Nginx，且 80 端口已有其他项目在跑
- 没有域名，只希望通过 IP 访问
- 目标：新增一个独立端口（示例 `8088`）对外提供 PDF_Ai；后端仅在本机监听（示例 `3000`）

## 1. 部署架构

- 前端：Vite 构建产物 `dist/` 作为静态站点由 Nginx 提供
- 后端：Node.js（TypeScript 编译后 `dist/server.js`），用 PM2 常驻
- Nginx：
  - 监听 `8088`
  - `/api/` 反向代理到后端 `http://127.0.0.1:3000`
  - 其余路径走前端 SPA（`try_files ... /index.html`）

为什么要用 `8088`：没有域名时，`http://IP` 默认就是 `IP:80`。你的 80 已经给别的项目使用了。新项目若也想不带端口访问，只能抢占/改动 80 的默认站点，会影响现有项目。

## 2. 端口与安全组

- 对外开放：`8088/tcp`（HTTP）
- 仅本机：`3000`（后端端口，不需要对公网开放）

阿里云 ECS 安全组：新增入方向规则 `8088/tcp`。

如果服务器启用了 UFW：

```bash
sudo ufw allow 8088/tcp
sudo ufw status
```

## 3. 服务器依赖安装

说明：你已安装 Nginx，本节不再包含 Nginx 的安装步骤；仅补充 Node.js 与 PM2。

建议 Node.js 20.x。

```bash
sudo apt update
sudo apt install -y git

# Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# PM2
sudo npm i -g pm2

node -v
npm -v
pm2 -v
```

## 4. 拉代码到服务器

示例放在 `/srv/PDF_Ai`（路径可自定）。

```bash
sudo mkdir -p /srv
sudo chown -R $USER:$USER /srv

cd /srv
git clone <你的仓库地址> PDF_Ai
```

如果你是从本机上传代码，也可以用 scp/rsync，但确保服务器上最终目录结构包含 `backend/` 与 `frontend/`。

## 5. 后端配置与启动（PM2）

### 5.1 准备后端环境变量

后端会读取环境变量：

- 必需：`OPENAI_API_KEY`
- 可选：`OPENAI_BASE_URL`（默认 https://api.deepseek.com）
- 可选：`OPENAI_MODEL`（默认 deepseek-chat）
- 可选：`PORT`（默认 3000）
- 可选：`MAX_FILE_SIZE_MB`（默认 20）

建议在后端目录放一个 `.env` 文件（不要提交到 git）：

```bash
cd /srv/PDF_Ai/backend
cat > .env <<'EOF'
OPENAI_API_KEY=你的KEY
# OPENAI_BASE_URL=https://api.deepseek.com
# OPENAI_MODEL=deepseek-chat
PORT=3000
MAX_FILE_SIZE_MB=20
EOF
```

### 5.2 构建并启动后端

```bash
cd /srv/PDF_Ai/backend
npm ci
npm run build

# 关键：用 --cwd 固定工作目录，否则 data/papers 可能写到错误位置
pm2 start npm --name pdf-ai-backend --cwd /srv/PDF_Ai/backend -- run start
pm2 save
pm2 startup
```

验证后端（在服务器上执行）：

```bash
curl http://127.0.0.1:3000/api/health
```

期望返回包含 `status: ok` 的 JSON。

## 6. 前端构建与发布

```bash
cd /srv/PDF_Ai/frontend
npm ci
npm run build
```

把构建产物发布到 Nginx 静态目录：

```bash
sudo mkdir -p /var/www/pdf-ai-frontend
sudo rsync -av --delete /srv/PDF_Ai/frontend/dist/ /var/www/pdf-ai-frontend/
```

说明：项目前端 API base 已写成 `/api`，因此只要 Nginx 把 `/api/` 反代到后端即可，不需要改前端代码。

## 7. 新增 Nginx 配置（独立端口 8088）

目标：新增一个新的 `server`，只监听 8088，不去动你现有 80 端口配置。

### 7.1 写配置文件（sites-available）

你已确认配置文件放在 `sites-available`，按下面步骤新增即可（不会影响现有 80 端口站点）。

```bash
sudo tee /etc/nginx/sites-available/pdf-ai-8088 >/dev/null <<'EOF'
server {
    listen 8088;
    server_name _;

    # 上传 PDF：后端默认 MAX_FILE_SIZE_MB=20；这里略放大一点，避免 413
    client_max_body_size 25m;

    root /var/www/pdf-ai-frontend;
    index index.html;

    # API 反代到后端
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 你的后端有 SSE 流式接口（/api/papers/:id/chat）
        # 不关缓冲会导致前端看不到逐字输出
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

如果你的 `/etc/nginx/nginx.conf` 没有 include `sites-enabled/*`（极少数自定义安装会这样），需要把 include 加回去；正常 Ubuntu 的 Nginx 默认已包含，无需额外处理。

### 7.2 检查并重载

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 8. 访问与验收

在你自己的电脑浏览器访问：

- 前端：`http://<服务器公网IP>:8088`
- 健康检查：`http://<服务器公网IP>:8088/api/health`

上传 PDF、摘要、聊天（流式输出）都应正常。

## 9. 常见问题排查

### 9.1 502 Bad Gateway

- 后端没起来或端口不对：

```bash
pm2 status
pm2 logs pdf-ai-backend --lines 200
ss -lntp | grep 3000
```

- Nginx 反代端口写错：检查 `proxy_pass http://127.0.0.1:3000;`

### 9.2 上传报 413 Request Entity Too Large

- Nginx 的 `client_max_body_size` 太小：调大并 reload
- 后端限制：环境变量 `MAX_FILE_SIZE_MB` 默认 20

### 9.3 聊天不流式、要等很久一次性返回

- 必须确保 Nginx 的 `/api/` location 里有：
  - `proxy_buffering off;`
  - `gzip off;`
- 后端已设置 `X-Accel-Buffering: no`，但 Nginx 侧仍建议关缓冲

### 9.4 历史数据没持久化或写到奇怪目录

后端把历史 JSON 写到“进程工作目录”的 `data/papers`。一定要用 PM2 的 `--cwd /srv/PDF_Ai/backend` 启动。

## 10. 更新发布（代码有变更时）

```bash
cd /srv/PDF_Ai
git pull

# 后端
cd /srv/PDF_Ai/backend
npm ci
npm run build
pm2 restart pdf-ai-backend

# 前端
cd /srv/PDF_Ai/frontend
npm ci
npm run build
sudo rsync -av --delete /srv/PDF_Ai/frontend/dist/ /var/www/pdf-ai-frontend/

# Nginx（一般前端更新不需要 reload，但改了配置才需要）
sudo nginx -t
sudo systemctl reload nginx
```
