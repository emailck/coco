# coco backend

当前 backend 已经承担：
- invite-code auth
- contexts / messages 主链
- story generation
- universe 沉淀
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
- `OPENAI_*`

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

远端 OpenAI transcription 当前网关 `/audio/transcriptions` 返回 404，因此本地 faster-whisper 是当前可靠路径。
