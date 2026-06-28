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
- 上传有大小限制：`MAX_IMAGE_UPLOAD_BYTES`、`MAX_AUDIO_UPLOAD_BYTES`；响应不再返回服务器本地 `savedPath`。
- 生产环境默认不允许客户端传入自定义 AI 上游地址，避免 SSRF/内网探测；确需开放时设置 `ALLOW_CUSTOM_AI_UPSTREAMS=true`，且仅接受 HTTPS 非本地地址。

部署前检查：

```bash
npm run build:ts
npm test
```

并确认 `.env`、SQLite 数据库、`uploads/`、日志、密钥文件没有进入 Git 或静态目录。

## 环境变量

可参考：

```text
backend/.env.example
```

关键字段：
- `ADMIN_API_KEY`
- `HOST`
- `PORT`
- `TRANSCRIPTION_MODE`
- `LOCAL_WHISPER_*`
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
openai-story-generator upstream responded status=200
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
- `{"event":"done","data":{"generatedId":"...","storyProvider":"openai|anthropic"}}`

大模型被要求按完整句子输出 `sentence`，移动端收到一句显示一句，并把这一句送去 `/media/tts` 排队播放。
语音继续创作会先返回 `transcript` 事件，再继续返回同样的 `story`/`done` 事件；语音调整仍走非流式重写链路。
如果上游流式失败，后端会回退到非流式生成并把完整结果拆句推给客户端。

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

### 语音识别质量

本地转写默认使用 faster-whisper。真机语音识别准确度主要受两处影响：

- 移动端录音质量：`RecordingPresets.HIGH_QUALITY` 会在 Android 上录制 m4a/aac；不要退回 `LOW_QUALITY`，后者在 Android 上是 3gp/amr_nb，文件很小但识别明显更差。
- 本地 Whisper 模型：`.env` 中 `LOCAL_WHISPER_MODEL="small"` 是当前本地默认。`tiny/base` 更快但中文短句准确度不足；`small` 较慢但更适合真机测试。
- 常驻 worker：后端启动后会预热 `scripts/local_transcribe_worker.py`，只加载一次 faster-whisper 模型；后续语音复用同一进程，避免每次重新加载模型。需要临时禁用时设置 `LOCAL_TRANSCRIPTION_WORKER="false"`，会回退到单次 Python 脚本。
- 中文输出：`.env` 中保留 `LOCAL_WHISPER_LANGUAGE="zh"` 和 `LOCAL_WHISPER_INITIAL_PROMPT`，要求普通话、简体中文转写，避免识别结果和故事内容变成繁体。
- 解码参数：保留 `LOCAL_WHISPER_BEAM_SIZE="5"`、`LOCAL_WHISPER_BEST_OF="5"` 和服务里的 VAD/低温配置，优先保证准确度。

Azure Speech 可作为语音转写上游备选。安装 Python SDK 后，在 `.env` 中配置：

```env
TRANSCRIPTION_MODE="azure-first"
AZURE_SPEECH_KEY="这里填你的 Key 1"
AZURE_SPEECH_REGION="westus2"
AZURE_SPEECH_ENDPOINT="https://westus2.api.cognitive.microsoft.com/"
AZURE_SPEECH_LANGUAGE="zh-CN"
AZURE_SPEECH_PROFANITY="raw"
AZURE_SPEECH_INITIAL_SILENCE_TIMEOUT_MS="10000"
AZURE_SPEECH_END_SILENCE_TIMEOUT_MS="1500"
AZURE_SPEECH_SEGMENTATION_SILENCE_TIMEOUT_MS="1000"
AZURE_SPEECH_FILE_TIMEOUT_SECONDS="120"
AZURE_SPEECH_PHRASES="coco,小宇宙,创作线"
AZURE_TRANSCRIPTION_TIMEOUT_MS="150000"
```

安装依赖：

```bash
pip install azure-cognitiveservices-speech
```

`TRANSCRIPTION_MODE` 支持：
- `local-first`：先本地 faster-whisper，再 Azure Speech，再 OpenAI transcription。
- `azure-first`：先 Azure Speech，再本地 faster-whisper，再 OpenAI transcription。
- `openai-first`：先 OpenAI transcription，再 Azure Speech，再本地 faster-whisper。

Azure 脚本路径默认是 `scripts/azure_transcribe.py`，可用 `AZURE_TRANSCRIBE_SCRIPT` 覆盖；Python 命令默认复用 `LOCAL_WHISPER_PYTHON`，也可用 `AZURE_SPEECH_PYTHON` 单独指定。

手机端上传的 m4a/aac 在送入 Azure Speech SDK 前会先经 `ffmpeg` 转成 16kHz mono `pcm_s16le` wav，避免 Azure 对 m4a 文件头报 `SPXERR_INVALID_HEADER`。默认开启；如需调试原始文件，可设置 `AZURE_SPEECH_TRANSCODE_AUDIO="false"`。本机需要能在 `PATH` 中找到 `ffmpeg`，或显式设置 `FFMPEG_BIN`。

Azure 参数选择：上传音频文件使用连续识别而不是 `recognize_once()`，避免 15 秒单句上限；默认 `zh-CN`、`OutputFormat.Detailed`、敏感词原文、10 秒起始静音、1.5 秒结尾静音、1 秒分段静音。`AZURE_SPEECH_PHRASES` 可放产品词、孩子常用角色名或专有名词，用逗号分隔。

远端 OpenAI transcription 当前网关 `/audio/transcriptions` 返回 404，因此本地 faster-whisper 或 Azure Speech 是当前可靠路径。
