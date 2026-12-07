# coco backend

当前 backend 已经承担：
- invite-code auth
- contexts / messages 主链
- story generation
- universe 沉淀
- image upload / vision-assisted story generation
- audio upload / transcription / story 闭环

## 常用命令

### 开发启动

```bash
npm run dev
```

默认会监听：

```text
0.0.0.0:3001
```

这样局域网内的真机也能访问，而不只限当前电脑本机。

### 稳定常驻启动

```bash
npm run dev:stable
```

这会自动：
- 清掉占用 3001 的旧进程
- 先编译 TypeScript
- 以后台窗口方式启动 `dist/server.js`
- 做一次健康检查

### 停止稳定常驻后台

```bash
npm run stop:stable
```

### 单独健康检查

```bash
npm run health
```

`GET /health` 是不访问外部依赖的 liveness。容器编排和发布验收应使用 `GET /ready`；它会检查数据库、上传目录可写性和至少一个远程转写 API 配置，失败时只返回 `503 {"ok":false}`。

### 清理孤儿上传

```bash
npm run cleanup:uploads
```

该命令先以覆盖模式加载项目 `.env`，再连接数据库和扫描上传目录，避免旧的进程环境指向错误数据。它只删除 `UPLOADS_DIR` 内未被 `Message.mediaUrl` 引用、且超过 `UPLOAD_ORPHAN_GRACE_MS` 的普通文件。服务运行时也会按 `UPLOAD_CLEANUP_INTERVAL_MS` 自动执行；设为 `0` 可关闭定时清理。被数据库引用的历史媒体不会删除。

新上传先写入 `UPLOADS_DIR/.pending`，消息入库后再原子移动到上传根目录。清理任务会恢复已被数据库引用的 pending 文件；未引用 pending 文件使用独立的 `UPLOAD_PENDING_GRACE_MS`，默认 1 小时且不得低于 5 分钟，避免普通孤儿宽限期设为 `0` 时删除正在处理的请求文件。

### 测试

```bash
npm test
```

### 查看本机可用于真机联调的地址

```bash
npm run show:local-ip
```

输出示例：

```text
WLAN: http://192.168.31.178:3001
```

真机联调时，优先使用物理网卡地址，例如 `WLAN`，不要直接用 `127.0.0.1`。

### 自动写入移动端 `.env`

```bash
npm run sync:mobile-env
```

这会把当前更适合真机联调的局域网地址写入：

```text
coco-mobile/.env
```

当前会优先选择：
- `WLAN`
- `Wi-Fi`
- `Ethernet`

并尽量避开：
- `VMware`
- `WSL`
- `Hyper-V`
- 代理虚拟网卡

### 管理台与邀请码

#### 管理台是什么

Web 管理台是 `coco-app` 的 `/admin` 页面，用来查看和生成邀请码。它调用 backend 的受保护 admin API：

```text
GET  /admin/invite-codes
POST /admin/invite-codes
```

admin API 需要请求头：

```text
x-admin-key: <ADMIN_API_KEY>
```

本地开发的 key 来自 `backend/.env`：

```env
ADMIN_API_KEY="dev-admin-key"
```

#### 方式 1：CLI 生成邀请码（最快）

在 `D:/code/coco/backend` 下执行：

```bash
npm run create:invite-codes -- 3 mobile-test
```

参数说明：
- `3`：生成数量，脚本限制为 1 到 50 个。
- `mobile-test`：备注，会写入 `InviteCode.note`，方便以后识别用途。

示例输出：

```text
LC92EG7E    mobile-test
77A8BGFC    mobile-test
J8ULDGYM    mobile-test
```

输出第一列就是移动端注册要填的邀请码。

#### 方式 2：受保护的 admin API

先确认 `.env` 中配置了：

```env
ADMIN_API_KEY="dev-admin-key"
```

然后调用：

```bash
curl -X POST http://127.0.0.1:3001/admin/invite-codes \
  -H "content-type: application/json" \
  -H "x-admin-key: dev-admin-key" \
  -d '{"count":3,"note":"mobile-test"}'
```

返回里的 `inviteCodes[].code` 就是邀请码。

#### 使用规则

- 每个邀请码只能绑定一个注册用户。
- 已使用的邀请码会写入 `userId` 和 `lastUsedAt`。
- 停用的邀请码 `isDisabled=true` 后不能注册。
- 移动端注册失败 `invite_code_invalid` 表示邀请码不存在或已停用；`invite_code_already_used` 表示已被绑定。


## 公网发布安全默认值

发布到公网时建议把 backend 放在 Caddy/Nginx 等反向代理后，只让反向代理暴露 80/443，backend 自身监听本机：

```env
NODE_ENV="production"
HOST="127.0.0.1"
TRUST_PROXY="true"
ADMIN_API_KEY="至少 32 位的随机强密钥"
ALLOWED_ORIGINS="https://你的域名"
COCO_AUTH_COOKIE_SECURE=true
```

当前 backend 已内置以下保守默认值：

- 生产环境若 `ADMIN_API_KEY` 缺失、仍是示例值或长度不足 32 位，会拒绝启动。
- 所有 API 响应默认 `Cache-Control: no-store`，并带基础安全响应头。
- 非 GET/HEAD/OPTIONS 请求会校验 `Origin`；跨域发布时需要在 `ALLOWED_ORIGINS` 中显式列出前端域名。
- 内置基础 IP+路由限流，可用 `RATE_LIMIT_MAX`、`RATE_LIMIT_WINDOW_MS` 调整。
- 限流只使用 Fastify 的 `request.ip`；只有反向代理确实可信且应用端口不直接暴露公网时才设置 `TRUST_PROXY=true`。
- `MAX_IMAGE_UPLOAD_BYTES`、`MAX_AUDIO_UPLOAD_BYTES` 表示 Base64 解码后的文件大小；`BODY_LIMIT_BYTES` 默认按最大文件的 Base64 长度加 64 KiB JSON 余量计算，显式值过小会拒绝启动。
- 上传先进入 `.pending`，消息入库后原子提交；入库前失败会立即回滚，已引用但未完成移动的文件由清理任务恢复；响应不返回服务器本地 `savedPath`。
- `/health` 用于存活检查，`/ready` 用于数据库、上传存储和转写配置就绪检查；Docker healthcheck 使用 `/ready`。
- 生产环境默认不允许客户端传入自定义 AI 上游地址，避免 SSRF/内网探测；确需开放时设置 `ALLOW_CUSTOM_AI_UPSTREAMS=true`，且仅接受 HTTPS 非本地地址。

部署前检查：

```bash
npm run build:ts
npm test
```

并确认 `.env`、SQLite 数据库、`uploads/`、日志、密钥文件没有进入 Git 或静态目录。

### Docker 部署

仓库提供 `backend/Dockerfile`。镜像启动时会先执行 `prisma migrate deploy`，再启动 Fastify：

```bash
docker build -t coco-backend ./backend
docker run -d --name coco-backend \
  --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  --env-file /opt/coco/backend.env \
  -v coco-data:/data \
  coco-backend
```

容器默认使用：

```env
DATABASE_URL="file:/data/coco.db"
UPLOADS_DIR="/data/uploads"
HOST="0.0.0.0"
PORT="3001"
```

生产环境还必须配置至少一组 OpenAI-compatible 或 Azure 转写凭据，否则 `/ready` 返回 503，容器不会进入 ready 状态。

必须挂载 `/data`，否则 SQLite 数据库、上传音频和照片会随容器删除而丢失。当前 SQLite 方案只适合单实例部署；需要多副本或自动扩缩容时，必须先迁移到 PostgreSQL，并把上传文件迁移到对象存储。

反向代理只暴露 HTTPS 域名，容器端口应像示例一样仅映射到宿主机 `127.0.0.1`。容器平台无法使用宿主机回环映射时，由平台私网暴露 `3001`，不要直接开放公网明文端口。

### 客户端生产地址

- Next.js 服务端设置 `COCO_BACKEND_URL` 为后端内网 URL 或 HTTPS URL。
- Expo/Android 在构建时设置 `EXPO_PUBLIC_COCO_BACKEND_URL=https://api.example.com`；该值会写入客户端包，不能包含密钥。
- 生产移动端必须使用 HTTPS，并设置 `EXPO_PUBLIC_COCO_ALLOW_CLEARTEXT=false`；本地 LAN 调试才设置为 `true`。

## 环境变量

可参考：

```text
backend/.env.example
```

关键字段：
- `ADMIN_API_KEY`
- `HOST`
- `PORT`
- `MAX_IMAGE_UPLOAD_BYTES` / `MAX_AUDIO_UPLOAD_BYTES` / `BODY_LIMIT_BYTES`
- `UPLOADS_DIR` / `UPLOAD_ORPHAN_GRACE_MS` / `UPLOAD_PENDING_GRACE_MS` / `UPLOAD_CLEANUP_INTERVAL_MS`
- `TRUST_PROXY` / `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`
- `TRANSCRIPTION_MODE`
- `OPENAI_TRANSCRIPTION_*`
- `AZURE_SPEECH_*`
- `STORY_AI_PROVIDER`
- `OPENAI_*`
- `ANTHROPIC_*`

### AI 故事上游配置

故事生成支持 OpenAI 兼容接口和 Anthropic Messages API：

```env
STORY_AI_PROVIDER="anthropic"
ANTHROPIC_MODEL="claude-sonnet-4-6"
ANTHROPIC_API_KEY="replace-me"
```

`STORY_AI_PROVIDER` 支持：
- `openai`：优先使用 `OPENAI_*`，失败后尝试 Anthropic。
- `anthropic` / `claude`：优先使用 `ANTHROPIC_*`，失败后尝试 OpenAI。
- `auto`：优先 Anthropic，再 OpenAI。

Anthropic 走 `/v1/messages`，默认 `ANTHROPIC_BASE_URL="https://api.anthropic.com"`，默认版本头 `ANTHROPIC_VERSION="2023-06-01"`。
如果 `ANTHROPIC_BASE_URL` 已经以 `/v1` 结尾，后端会自动请求 `/messages`；否则自动补 `/v1/messages`。

移动端“设置 → AI 上游”会保存账号级配置到 `User.aiUpstreamJson`：

- `provider=default`：完全使用后端 `.env` 默认配置。
- `provider=openai`：优先 OpenAI 兼容接口；`baseUrl` / `apiKey` / `model` 留空时分别回退到后端 `OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL`。
- `provider=anthropic`：优先 Anthropic Messages API；`baseUrl` / `apiKey` / `model` 留空时分别回退到后端 `ANTHROPIC_BASE_URL` / `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL`。

不要把移动端设置里的空字段写成空字符串覆盖 `.env`；保存接口会忽略空 URL、Key 和模型。

### OpenAI / Codex 配置坑

本机 Windows 可能存在全局环境变量 `OPENAI_BASE_URL` / `OPENAI_API_KEY`。`node -r dotenv/config`
默认不会覆盖已经存在的系统环境变量，所以 backend 可能明明 `.env` 写的是 Codex 配置，却运行时仍然使用旧网关或旧
key，表现为故事生成接口返回 `401 INVALID_API_KEY`，然后后端退回固定 fallback，导致每次生成内容都很像。

稳定后台脚本 `scripts/run_backend_with_logs.cmd` 必须保留：

```cmd
set "DOTENV_CONFIG_OVERRIDE=true"
```

这样 `backend/.env` 会覆盖系统环境变量。修改模型配置后，务必执行：

```bash
npm run dev:stable
```

并在日志里确认：

```text
llm-client upstream responded provider=openai status=200
story-generator using openai provider
```

当前本地 Anthropic 故事模型配置使用：

```env
STORY_AI_PROVIDER="anthropic"
ANTHROPIC_MODEL="claude-sonnet-4-6"
```

### 流式故事输出

移动端当前续写优先调用：

```text
POST /contexts/:id/messages/stream
POST /media/upload-audio/stream
```

该接口返回 `application/x-ndjson`，每行一个事件：

- `{"event":"story","data":{"type":"title","text":"..."}}`
- `{"event":"story","data":{"type":"summary","text":"..."}}`
- `{"event":"story","data":{"type":"sentence","text":"..."}}`
- `{"event":"story","data":{"type":"question","text":"..."}}`
- `{"event":"story","data":{"type":"reset"}}`：撤回本次尝试已推送的全部 `story` 内容，客户端应清空流式卡片并停止已排队的逐句朗读
- `{"event":"done","data":{"generatedId":"...","storyProvider":"openai|anthropic"}}`

大模型被要求按完整句子输出 `sentence`，移动端收到一句显示一句，并把这一句送去 `/media/tts` 排队播放。
语音继续创作会先返回 `transcript` 事件，再继续返回同样的 `story`/`done` 事件；语音调整仍走非流式重写链路。
如果上游流式失败，后端会依次尝试备用上游，全部失败再回退到非流式生成并把完整结果拆句推给客户端。某个上游已输出部分内容后才失败时，后端会先推送 `reset` 再切换，保证客户端最终看到的内容与落库结果一致、不重复。`reset` 只由后端发出，模型输出中的同名行会被忽略。
如果客户端在生成过程中断开（如孩子退出 App），后端会立即取消上游流式请求，不再尝试备用上游或非流式回退，也不写入 `GeneratedItem`；孩子本次的文字/语音消息仍会保留，下次续写时作为上下文带入。

续写时只加载最近 10 条消息和最近 10 条生成结果作为上下文（`SESSION_CONTEXT_MAX_TURNS`），依赖 `Message`/`GeneratedItem` 的 `(contextId, createdAt)` 索引；`photoMessageIds` 指定的照片按 id 单独查询，不受这个窗口限制。

### 照片辅助故事生成

移动端可先上传照片，再发送文字或语音，让 OpenAI 视觉能力结合照片生成故事：

```text
POST /media/upload-image
POST /contexts/:id/messages/stream
POST /media/upload-audio/stream
```

`/media/upload-image` 接收 `filename`、`contentBase64`、`mimeType`、可选 `contextId`。如果没有 `contextId`，后端会先创建一条“新的照片创作”会话，只保存图片消息，不立即生成故事。

后续文字/语音请求可传 `photoMessageIds: string[]`。后端会校验图片消息属于当前用户，并把本地图片转成 OpenAI Chat Completions 兼容的 `image_url` data URL，要求模型先理解照片，再结合孩子输入生成故事。

当前限制：
- 图片理解只走 OpenAI 兼容接口；如果当前故事上游偏好是 Anthropic，但请求包含照片，后端会优先尝试 OpenAI。
- 支持 `image/jpeg`、`image/png`、`image/webp`。
- 图片消息的 `rawText` 暂存 MIME type，`mediaUrl` 暂存后端本地文件路径。

## 当前说明

当前 backend 已经适合：
- 网页 App 联调
- 本机转写联调
- 真机局域网联调

### 语音转写 API

语音转写只调用远程 HTTP API，不再加载本地 Whisper 模型，也不依赖 Python、ffmpeg 或常驻 worker。移动端仍应使用 `RecordingPresets.HIGH_QUALITY` 录制 m4a/aac，以保证上游识别质量。

OpenAI 兼容转写配置：

```env
TRANSCRIPTION_MODE="openai-first"
OPENAI_TRANSCRIPTION_BASE_URL="https://api.openai.com/v1"
OPENAI_TRANSCRIPTION_API_KEY="replace-me"
OPENAI_TRANSCRIPTION_MODEL="gpt-4o-mini-transcribe"
OPENAI_TRANSCRIPTION_LANGUAGE="zh"
OPENAI_TRANSCRIPTION_TIMEOUT_MS="60000"
```

`OPENAI_TRANSCRIPTION_API_KEY` 留空时会回退到 `OPENAI_API_KEY`；转写网关与故事网关不同时，必须显式设置 `OPENAI_TRANSCRIPTION_BASE_URL`。

Azure Fast Transcription REST 可作为备选：

```env
TRANSCRIPTION_MODE="azure-first"
AZURE_SPEECH_KEY="这里填你的 Key 1"
AZURE_SPEECH_REGION="westus2"
AZURE_SPEECH_ENDPOINT="https://westus2.api.cognitive.microsoft.com/"
AZURE_SPEECH_API_VERSION="2024-11-15"
AZURE_SPEECH_LANGUAGE="zh-CN"
AZURE_TRANSCRIPTION_TIMEOUT_MS="150000"
```

`TRANSCRIPTION_MODE` 支持：
- `openai-first`：先 OpenAI 兼容转写 API，失败后尝试 Azure。
- `azure-first`：先 Azure Fast Transcription REST，失败后尝试 OpenAI。

任一 API 未配置、超时或返回空文本时会继续尝试下一路；全部失败则返回 `transcriptionStatus=unavailable`。
