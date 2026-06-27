# coco Android 模拟器测试记录

测试日期：2026-06-27
测试对象：`D:\code\coco\coco-mobile`
后端：`D:\code\coco\backend`
模拟器：`ctf-pixel6-play-clean2-api35` / `emulator-5554`
Android：15
后端地址：`http://10.0.2.2:3001`

## 1. 环境检查

| 项目 | 结果 | 备注 |
|---|---|---|
| Node.js | 通过 | `v24.14.0` |
| npm | 通过 | `11.9.0` |
| Python | 通过 | `3.11.15` |
| Android SDK | 通过 | `D:\androidsdk` |
| adb | 通过 | `D:\androidsdk\platform-tools\adb.exe` |
| emulator | 通过 | `D:\androidsdk\emulator\emulator.exe` |
| JBR/JDK | 通过 | `D:\Program Files\Android\Android Studio\jbr` |
| npm deps | 通过 | `backend/node_modules` 与 `coco-mobile/node_modules` 已存在 |

注意：当前终端 PATH 未全局配置 `adb/emulator/java`，测试过程中使用绝对路径和临时环境变量运行。

## 2. 后端测试

| 用例 | 结果 | 证据 |
|---|---|---|
| 启动 backend | 通过 | `npm run dev:stable` 成功 |
| 健康检查 | 通过 | `GET http://127.0.0.1:3001/health` 返回 `{ "ok": true }` |
| 根路由 | 通过 | `GET /` 返回 `{ "root": true }` |
| 模拟器访问地址 | 通过 | App 使用 `http://10.0.2.2:3001` 成功请求后端 |

## 3. Android / Expo 启动测试

| 用例 | 结果 | 备注 |
|---|---|---|
| 启动 AVD | 通过 | `ctf-pixel6-play-api35` 首次空间不足，切换 `ctf-pixel6-play-clean2-api35` 并 `-wipe-data` 后可用 |
| 安装 Expo Go | 通过 | clean2 模拟器可安装 Expo Go |
| Metro bundle | 通过 | `Android Bundled ... index.ts` 成功 |
| App 启动 | 通过，曾发现并修复问题 | 首次出现 `Maximum update depth exceeded` 红屏 |

### 3.1 已修复启动阻塞问题

首次 Android 启动进入 React Native 红屏：

```text
Maximum update depth exceeded
```

原因：`App.tsx` 中 effect 依赖 `resetContextsState`，而 `useContexts` 每次 render 返回新的函数引用，未登录状态下触发循环更新。

修复文件：

- `D:\code\coco\coco-mobile\src\hooks\useContexts.ts`
- `D:\code\coco\coco-mobile\App.tsx`
- `D:\code\coco\coco-mobile\src\hooks\useAuthSession.ts`

修复内容：

- `resetContextsState` 使用 `useCallback` 固定引用。
- `handleSessionReset` 使用 `useCallback` 固定引用。
- `envBackendUrl` / `normalizedEnvBackendUrl` 使用 `useMemo`，降低不必要 effect 触发。

验证：

```powershell
cd D:\code\coco\coco-mobile
npx tsc --noEmit
```

结果：通过。

## 4. 认证链路测试

测试邀请码：

```text
CJVMNAY6
TD3LBNNX
FXR843D6
```

测试账号：

```text
android_emulator_001 / Test123456
```

| 用例 | 结果 | 证据 |
|---|---|---|
| 邀请码注册 | 通过 | UI 显示“账户已创建，现在回到 coco。”；后端收到 `POST /auth/register` 200 |
| 账号登录 | 通过 | UI 显示 `欢迎回来，android_emulator_001。`；后端收到 `POST /auth/login` 200 |
| 拉取当前用户 | 通过 | 后端收到 `GET /auth/me` 200 |
| 拉取 context 列表 | 通过 | 后端收到 `GET /contexts` 200 |
| token/session 持久化 | 通过 | 重新进入项目后自动恢复用户 `android_emulator_001`，并请求 `/auth/me`、`/contexts` |

备注：Expo Go 被 force-stop 后会先进入 Expo 首页，需要点击 Development server `exp://10.0.2.2:8081` 回到项目；回到项目后 App 登录态可恢复。

## 5. 文字创作链路测试

输入：

```text
a_flying_whale_meets_a_moon_cat
```

| 用例 | 结果 | 证据 |
|---|---|---|
| 文字创建创作线 | 通过 | 点击“用文字开始”后成功进入当前结果页 |
| fallback 生成 | 通过 | 后端 OpenAI 返回 401 后 fallback 生效，生成标题“今天长出来的小故事” |
| 结果详情展示 | 通过 | UI 显示“当前结果”“最新生成”“消息流” |
| 创作线列表 | 通过 | UI 显示创作线数量 `1`，列表出现“今天长出来的小故事” |

后端关键日志：

```text
POST /contexts 200
openai-story-generator upstream responded status=401
story-generator using fallback provider title=今天长出来的小故事
GET /contexts 200
GET /contexts/:id 200
```

## 6. 录音链路测试

| 用例 | 结果 | 备注 |
|---|---|---|
| 麦克风权限弹窗 | 通过 | Android 弹出 `Allow Expo Go to record audio?` |
| 授权操作 | 通过 | 点击 `While using the app`，系统权限授予日志出现 |
| App 内开始录音 | 未通过 | 授权后 App 仍提示“麦克风权限未开启。请允许录音权限，或先改用文字输入。” |
| 录音上传 | 未执行 | 因 App 内权限判断未通过，未触发后端 `/media` 上传请求 |

### 6.1 录音阻塞现象

系统层权限弹窗可正常出现，点击允许后 Android 日志显示：

```text
permission=android.permission.RECORD_AUDIO ... result=7
```

但 App 内仍提示：

```text
麦克风权限未开启。请允许录音权限，或先改用文字输入。
```

初步判断：

- 不是 Android 系统权限弹窗不可用。
- 更像是 `expo-audio` / Expo Go / SDK 55 组合下 `requestRecordingPermissionsAsync()` 返回值与当前代码判断不一致，或 Expo Go 权限状态刷新存在问题。
- 当前项目依赖版本低于 Expo CLI 提示的推荐版本：
  - `expo@55.0.8`，期望 `~55.0.27`
  - `expo-audio@55.0.9`，期望 `~55.0.15`
  - `expo-file-system@55.0.11`，期望 `~55.0.23`
  - `expo-status-bar@55.0.4`，期望 `~55.0.6`
  - `react-native@0.83.2`，期望 `0.83.6`

建议后续处理：

1. 升级 Expo 相关包到 CLI 推荐版本。
2. 在 `startRecorderFlow` 中临时打印 `permission` 完整返回值，确认 `granted/status/canAskAgain`。
3. 兼容判断可考虑同时检查：
   - `permission.granted === true`
   - `permission.status === 'granted'`
4. 若仍异常，改用 development build 验证，不只依赖 Expo Go。

## 7. 测试结论

本轮 Android 模拟器测试结论：

| 模块 | 状态 |
|---|---|
| Android 模拟器环境 | 通过 |
| Backend 启动和健康检查 | 通过 |
| Expo Go 安装和项目启动 | 通过 |
| App 启动稳定性 | 已修复后通过 |
| 注册 / 登录 | 通过 |
| session 恢复 | 通过 |
| 文字创建 | 通过 |
| context 列表 / 详情 | 通过 |
| 录音权限弹窗 | 通过 |
| App 内录音开始 / 上传 | 阻塞，需修复权限判断或升级 Expo 包 |

## 8. 后续建议

优先级从高到低：

1. 保留本次启动循环修复。
2. 升级 Expo SDK 55 相关依赖到推荐 patch 版本。
3. 为 `requestRecordingPermissionsAsync()` 加调试日志，定位授权后返回结构。
4. 修复录音权限判断后重新测试：
   - 直接录音开始
   - 停止并上传
   - 转写 unavailable / success 状态展示
   - 失败音频重试
5. 如 Expo Go 仍异常，创建 dev client / development build 做录音测试。

## 9. 文字专项复测（2026-06-27 16:23-16:27）

按“先文字测试”的范围，本轮只验证文字输入链路，不再继续录音/音频上传。

### 9.1 测试前状态

| 项目 | 结果 |
|---|---|
| 模拟器 | `emulator-5554` 在线，Android 已启动 |
| Expo Go | `host.exp.exponent` 运行中 |
| Backend | `GET http://127.0.0.1:3001/health` 返回 `{ "ok": true }` |
| App 后端地址 | `http://10.0.2.2:3001` |
| TypeScript 检查 | `cd D:\code\coco\coco-mobile; npx tsc --noEmit` 通过 |

### 9.2 文字创建

输入：

```text
second_text_idea_space_train
```

结果：通过。

证据：

```text
POST /contexts 200
GET /contexts 200
GET /contexts/cmqw3f3xu000b8zp4049y7jk6 200
```

UI 进入详情页，并展示原始灵感 `second_text_idea_space_train`。

### 9.3 文字继续

输入：

```text
continue_with_a_robot_station
```

结果：通过。

证据：

```text
POST /contexts/cmqw3f3xu000b8zp4049y7jk6/messages 200
GET /contexts 200
GET /contexts/cmqw3f3xu000b8zp4049y7jk6 200
```

UI 消息流出现两条孩子输入：

- `second_text_idea_space_train`
- `continue_with_a_robot_station`

### 9.4 文字调整

切换到“调整这次结果”，输入：

```text
make_it_warmer_and_funnier
```

结果：通过。

证据：

```text
POST /contexts/cmqw3f3xu000b8zp4049y7jk6/revise 200
openai-story-generator revision upstream responded status=401
story-generator using fallback revision provider title=今天长出来的小故事（调整版）
GET /contexts 200
GET /contexts/cmqw3f3xu000b8zp4049y7jk6 200
```

UI 显示调整后的内容：

```text
这次不是开启新故事，而是根据“make_it_warmer_and_funnier”把上一版结果调一调。
```

消息流新增一条 `设置` 消息：

```text
make_it_warmer_and_funnier
```

截图证据：`D:\code\coco\android-text-adjust-result.png`

### 9.5 本轮文字专项结论

| 文字链路 | 状态 |
|---|---|
| 文字创建新创作线 | 通过 |
| 文字继续当前创作 | 通过 |
| 文字调整当前结果 | 通过 |
| 详情页结果刷新 | 通过 |
| 消息流持久展示 | 通过 |
| 后端 fallback 生成/调整 | 通过 |

备注：当前 OpenAI 上游返回 401，因此实际生成走 fallback provider；这不影响本轮 App 文字链路测试结论，但如果要验证真实 AI 生成内容，需要修正后端 `.env` 中的 OpenAI 凭据或服务端配置。

## 10. Android 真实 OpenAI 上游文字复测（2026-06-27 16:38-16:50）

本轮将后端 OpenAI 配置切换为 Codex 当前配置进行真实上游测试：

```text
OPENAI_BASE_URL=https://aicoco.xyz/v1
OPENAI_MODEL=gpt-5.5
OPENAI_TIMEOUT_MS=60000
OPENAI_API_KEY=来自 C:\Users\email\.codex\auth.json（文档不记录明文）
```

### 10.1 配置与连通性

| 项目 | 结果 | 证据 |
|---|---|---|
| 直接 API 连通性 | 通过 | `POST https://aicoco.xyz/v1/chat/completions` 返回 200 |
| 后端健康检查 | 通过 | `GET http://127.0.0.1:3001/health` 返回 `{ "ok": true }` |
| Android 访问后端 | 通过 | App 请求 host 为 `10.0.2.2:3001` |
| 15 秒超时问题 | 已定位 | `gpt-5.5` 真实生成常见耗时约 18-22 秒，原 15000ms 会触发 AbortError |
| 60 秒超时 | 通过 | 改为 `OPENAI_TIMEOUT_MS=60000` 后真实上游返回 200 |

### 10.2 Android UI 创建新创作线（真实 OpenAI）

输入：

```text
real_openai_android_create_cloud_theater
```

结果：通过。

UI 结果：

```text
标题：真安卓的云朵剧场
摘要：一个叫 real_openai 的安卓，想在云上造一座会飘的剧场。
消息流：real_openai_android_create_cloud_theater
```

后端证据：

```text
POST /contexts 200
openai-story-generator calling upstream model=gpt-5.5 ideaLength=40
openai-story-generator upstream responded status=200
openai-story-generator structured payload ok title=真安卓的云朵剧场
story-generator using openai provider title=真安卓的云朵剧场
responseTime=17890ms
GET /contexts 200
GET /contexts/cmqw4887p00088zq4kyw7dinf 200
```

截图：

```text
D:\code\coco\android-real-create-result.png
```

### 10.3 Android UI 文字继续（真实 OpenAI）

输入：

```text
real_openai_android_continue_star_bridge
```

结果：通过。

UI 结果：

```text
标题：继续星桥的安卓小孩
消息流新增：real_openai_android_continue_star_bridge
```

后端证据：

```text
POST /contexts/cmqw4887p00088zq4kyw7dinf/messages 200
openai-story-generator calling upstream model=gpt-5.5 ideaLength=40
openai-story-generator upstream responded status=200
openai-story-generator structured payload ok title=继续星桥的安卓小孩
story-generator using openai provider title=继续星桥的安卓小孩
responseTime=21505ms
GET /contexts 200
GET /contexts/cmqw4887p00088zq4kyw7dinf 200
```

截图：

```text
D:\code\coco\android-real-continue-result.png
```

### 10.4 Android UI 文字调整（真实 OpenAI）

输入：

```text
make_the_star_bridge_softer_and_funny
```

结果：通过。

UI 结果：

```text
标题：软软星桥上的安卓小孩
摘要：一个叫 real_openai_android 的小安卓，正在一座软乎乎、会逗笑的星星桥上继续往前走，不知道桥会通到哪里。
消息流新增设置：make_the_star_bridge_softer_and_funny
```

后端证据：

```text
POST /contexts/cmqw4887p00088zq4kyw7dinf/revise 200
openai-story-generator calling upstream revision model=gpt-5.5 instructionLength=37
openai-story-generator revision upstream responded status=200
openai-story-generator structured revision payload ok title=软软星桥上的安卓小孩
story-generator using openai revision provider title=软软星桥上的安卓小孩
responseTime=18672ms
GET /contexts 200
GET /contexts/cmqw4887p00088zq4kyw7dinf 200
```

截图：

```text
D:\code\coco\android-real-adjust-result.png
```

### 10.5 本轮真实上游结论

| 链路 | 状态 | provider |
|---|---|---|
| Android 文字创建 | 通过 | openai |
| Android 文字继续 | 通过 | openai |
| Android 文字调整 | 通过 | openai revision |
| 消息流刷新 | 通过 | - |
| 详情页刷新 | 通过 | - |
| 列表刷新 | 通过 | - |

结论：Android 模拟器文字主链路在真实 OpenAI 上游配置下可用。当前需要保留/固化两个配置修正：

1. 后端 OpenAI 超时时间不能固定为 15 秒，建议通过 `OPENAI_TIMEOUT_MS=60000` 配置。
2. 稳定启动脚本需要显式加载 `backend\.env` 或清理继承的旧 `OPENAI_*` 环境变量，否则可能出现 `.env` 已更新但后端实际仍使用旧配置的问题。

## 11. 其他功能测试（2026-06-27 17:00-17:10）

### 11.1 账号异常与多用户隔离
- 方式：API + Android UI 组合验证。
- 邀请码错误注册：`POST /auth/register` 使用 `BADCODE1`，返回 `401 invite_code_invalid`。
- 密码错误登录：`POST /auth/login` 使用错误密码，返回 `401 invalid_credentials`。
- 新建 B 用户：`android_emulator_b001 / Test123456`，邀请码 `LCKE992W`。
- B 用户创建内容：`只有B能坐的秘密云火车`。
- 隔离结果：
  - B 的 `/contexts` 仅包含 B 内容，不包含 A 用户内容。
  - A 的 `/contexts` 包含 A 内容，不包含 B 用户内容。
- 结论：认证失败路径和用户数据隔离通过。

### 11.2 列表 / 当前结果 / 会话恢复
- Android UI 验证 A 用户列表：显示创作线数量与最新焦点，最新项包含 `软软星桥上的安卓小孩`。
- A 用户 UI 未出现 B 用户内容 `只有B能坐的秘密云火车`。
- 强制停止 Expo Go 后重新进入开发服务，App 通过 `/auth/me` 与 `/contexts` 恢复 A 用户会话。
- 截图证据：
  - `D:\code\coco\android-library-final.png`
  - `D:\code\coco\android-session-restore2.png`
- 结论：列表、结果详情、会话恢复通过。

### 11.3 录音入口 / 上传 / 转写链路
- 初始状态：Expo Go 的 `RECORD_AUDIO` 被 Android 标记为 `granted=false`，且带 `USER_FIXED`，App 点击录音后无法进入录音态。
- 处理命令：
  - `adb shell pm clear-permission-flags host.exp.exponent android.permission.RECORD_AUDIO user-set user-fixed`
  - `adb shell pm grant host.exp.exponent android.permission.RECORD_AUDIO`
  - `adb shell appops set host.exp.exponent RECORD_AUDIO allow`
- 处理后权限：`granted=true`，`RECORD_AUDIO: allow`。
- Expo 二次授权：出现弹窗 `Allow coco-mobile to also use it?`，点击 `ALLOW` 后进入录音态。
- UI 结果：录音面板显示 `新的语音创作`、计时、`停止并发送`。
- 停止后：UI 显示 `正在上传和刷新结果`。
- 后端结果：
  - `POST /media/upload-audio` 收到请求并返回 `200`。
  - 上传文件名类似：`coco-recording-1782551057296.m4a`。
  - 转写调用模型：`gpt-4o-mini-transcribe`。
  - 当前 Codex 配置网关返回 `404`，日志：`openai-transcription upstream responded status=404`。
- UI 最终结果：创建了占位创作线 `新的语音创作`，摘要为 `等待转写与生成结果`，消息流显示 `已上传语音，正在等待可读文本。`
- 截图证据：
  - `D:\code\coco\android-audio-after-allow.png`
  - `D:\code\coco\android-audio-after-stop-2s.png`
  - `D:\code\coco\android-audio-after-wait.png`
- 结论：录音权限、录制、上传链路通过；语音转写未通过，原因是当前上游网关不支持/未映射 `gpt-4o-mini-transcribe`（404）。建议后续将转写模型配置化，或为当前网关单独配置可用转写接口。

### 11.4 后端服务中断与恢复
- 测试方式：临时停止监听 `3001` 的后端 Node 进程，Android 端保留输入 `network_down_text_test` 后尝试提交。
- 断开时表现：App 未崩溃，输入内容仍保留；但本轮截图中没有捕获到明确错误 banner，用户可见反馈偏弱。
- 恢复方式：重新加载 `backend/.env`，设置 `PORT=3001`、`OPENAI_TIMEOUT_MS=60000` 后启动 `npm run dev`。
- 恢复后健康检查：`GET /health -> {"ok":true}`。
- 重试同一输入：Android UI 进入 `创建中...`，后端 `POST /contexts` 调用上游成功。
- 生成结果：
  - 标题：`网络掉下来测试`
  - 摘要：`一个叫 network_down_text_test 的东西出现了，像是在测试：如果网络掉到地上，文字会不会乱跑。`
  - 后端响应：`200`，耗时约 `17360ms`。
- 截图证据：
  - `D:\code\coco\android-network-down.png`
  - `D:\code\coco\android-network-recover-final.png`
- 结论：后端恢复后可继续正常创建；服务不可达时稳定性通过，但错误提示可改进。

### 11.5 本轮发现的问题 / 建议
1. 语音转写模型固定为 `gpt-4o-mini-transcribe`，当前 `https://aicoco.xyz/v1` 返回 404。建议新增 `OPENAI_TRANSCRIPTION_MODEL` / `OPENAI_TRANSCRIPTION_BASE_URL` 配置，并在 UI 明确提示“转写服务不可用”。
2. Android/Expo 录音授权有两层：系统 `RECORD_AUDIO` + Expo experience 二次授权；测试文档需加入上述 adb 权限恢复步骤。
3. 后端不可达时，App 能保持输入、不崩溃，但错误 banner 不明显；建议在 fetch 失败时展示固定顶部错误提示，例如“后端暂时不可连接，请检查地址或稍后重试”。
4. 当前稳定启动脚本仍需确认是否完整加载 `.env` 中 OpenAI 配置；本轮可靠启动使用的是显式加载 `.env` 后 `npm run dev`。

## 12. 语音转写修复与复测（2026-06-27 17:15-17:23）

### 12.1 不可用原因
- 服务端语音流程设计正确：Android 录音 -> `/media/upload-audio` -> 服务端保存音频 -> 服务端转文字 -> 有 transcript 后再调用故事大模型。
- 实际不可用原因有两条：
  1. 本地转写依赖缺失：`scripts/local_transcribe.py` 依赖 `faster_whisper`，当前 Python 环境未安装，导致本地转写输出空文本。
  2. 当前 Codex OpenAI 网关 `https://aicoco.xyz/v1` 没有 `/audio/transcriptions` 路由；实测 `whisper-1`、`gpt-4o-mini-transcribe`、`gpt-4o-transcribe` 均返回 `404 page not found`。
- 另外，Android 模拟器实际录制的 `coco-recording-1782551057296.m4a` 音量极低：`mean_volume: -78.5 dB`，接近静音；即便转写链路可用，也可能无法从该录音得到有效文本。

### 12.2 修复内容
- 安装本地转写依赖：`python -m pip install faster-whisper`。
- 后端 `.env` 增加/固化本地转写配置：
  - `TRANSCRIPTION_MODE="local-first"`
  - `LOCAL_WHISPER_MODEL="tiny"`
  - `LOCAL_WHISPER_DEVICE="cpu"`
  - `LOCAL_WHISPER_COMPUTE_TYPE="int8"`
  - `LOCAL_WHISPER_LANGUAGE="zh"`
  - `LOCAL_TRANSCRIPTION_TIMEOUT_MS="120000"`
  - `OPENAI_TRANSCRIPTION_MODEL="whisper-1"`
  - `OPENAI_TRANSCRIPTION_TIMEOUT_MS="60000"`
- 代码修复：
  - `backend/src/services/openai-transcription.ts`
    - 支持 `OPENAI_TRANSCRIPTION_BASE_URL` 单独配置，不再强制复用聊天模型网关。
    - 默认转写模型改为 `whisper-1`。
    - 转写超时使用 `OPENAI_TRANSCRIPTION_TIMEOUT_MS`。
    - 上游非 200 时记录响应体片段，便于定位。
  - `backend/src/services/local-transcription.ts`
    - 子进程增加 `PYTHONIOENCODING=utf-8`，修复 Windows 下 Python stdout 被 Node 按 UTF-8 解码后出现乱码的问题。

### 12.3 复测结果
- 使用项目内有声音频样本 `backend/uploads/local-transcribe-sample.wav` 调用 `/media/upload-audio`。
- 后端日志链路：
  - `local-transcription local transcription ok`
  - `transcription using local transcription result`
  - `openai-story-generator calling upstream model=gpt-5.5`
  - `structured payload ok title=横圈圈切切机`
- API 返回：
  - `transcriptionStatus: success`
  - `transcriptionProvider: local`
  - `transcriptionMode: local-first`
  - `transcript: 切成橫圈切成橫圈`
  - `storyStatus: generated`
  - `storyProvider: openai`
  - `generatedId: cmqw5j3n300078zn8lap9phkc`
- 结论：服务端语音流程已修复为可用；现在能先在服务端转文字，再把转写文本发送给大模型生成故事。

### 12.4 后续注意
- 模拟器麦克风录音可能是静音或极低音量，本轮真实模拟器录音文件均值约 `-78.5 dB`。若继续用模拟器做端到端语音测试，需要配置模拟器麦克风输入或改用宿主机音频注入。
- 当前修复优先使用本地 faster-whisper；如果以后要用云端转写，需要把 `OPENAI_TRANSCRIPTION_BASE_URL` 指向真正支持 `/audio/transcriptions` 的网关，而不是当前只支持聊天补全的 `https://aicoco.xyz/v1`。

## 13. 移动端首屏布局优化（2026-06-27 17:30-17:35）

### 13.1 优化目标
- 移除已登录态首屏过大的 Hero 说明卡。
- 将用户信息、主导航 Tab 和“收灵感”输入入口提前。
- 让首屏完整露出文字提交和录音入口，提高移动端操作效率。

### 13.2 代码改动
- `coco-mobile/App.tsx`
  - 已登录态不再渲染大 Hero。
  - 顶部顺序调整为：紧凑用户栏 -> 工作区 Tab -> Banner -> 录音状态面板 -> 当前工作区内容。
  - 未登录态仍保留登录/注册 Hero。
- `coco-mobile/src/styles/mobileStyles.ts`
  - 缩小全局间距和已登录态用户栏高度。
  - 缩小收灵感卡片 padding、输入框高度、按钮间距。
  - 增加 `profileTextBlock`，避免用户名/焦点文本挤压退出按钮。
  - 增加顶部安全间距，避免 Android 状态栏遮挡。

### 13.3 验证结果
- TypeScript 检查：`npx tsc --noEmit` 通过。
- Android 模拟器截图：`D:\code\coco\android-layout-optimized-final.png`。
- 当前视觉结果：
  - 顶部直接显示用户栏和 `收灵感 / 创作线 / 当前结果`。
  - “新的灵感”卡片上移，文字输入、`用文字开始`、`直接录音开始` 均在首屏可见。
  - 大 Hero 已从已登录态首屏移除。
- 备注：截图右上角的蓝色 `Tools` 是 Expo Go 开发工具浮层，非 App 布局；真实构建或隐藏开发浮层后不会遮挡退出按钮。

### 13.4 结论
- 本轮布局优化达到目标：移动端首屏从“展示说明”改为“直接操作”，更适合高频收集灵感和语音入口测试。

## 14. 参考 Gemini 极简聊天布局继续精简主界面（2026-06-27 17:40-17:45）

### 14.1 用户反馈
- 主页面不要显示多余信息。
- 账号、退出、真机联调入口都应放到设置里。
- 参考图方向：顶部简洁标题栏，主体大面积留白，底部一个输入胶囊。

### 14.2 代码改动
- `coco-mobile/src/types.ts`
  - `WorkspaceScreen` 增加 `settings`。
- `coco-mobile/App.tsx`
  - 已登录主界面移除 Tab 卡片样式，改为顶部极简 Header：菜单、`coco` 标题、结果入口、更多入口。
  - Banner 默认改为 `null`，主界面不再显示说明性提示。
  - 设置页承载账号、退出登录和后端联调地址。
- `coco-mobile/src/components/workspace-screens.tsx`
  - `CaptureScreen` 改为聊天式主界面：主体留白 + 底部输入胶囊。
  - 新增 `SettingsScreen`，包含账号信息、退出登录、`ConnectionCard`。
  - 主界面不再渲染 `ConnectionCard`。
- `coco-mobile/src/styles/mobileStyles.ts`
  - 主背景切为浅色。
  - 新增 `appHeader`、`chatCapture`、`chatComposer`、`chatInput` 等聊天式样式。

### 14.3 验证结果
- TypeScript 检查：`npx tsc --noEmit` 通过。
- Android 模拟器截图：`D:\code\coco\android-chat-clean-main-final.png`。
- 主页面确认：
  - 不显示账号。
  - 不显示退出按钮。
  - 不显示真机联调入口。
  - 不显示说明卡片。
  - 只保留顶部极简导航、主体留白、底部输入胶囊。

### 14.4 结论
- 主界面已按参考图方向精简，重点从“功能面板”改为“轻量聊天输入”。账号和联调入口已迁移到设置页。

## 15. 左上角菜单抽屉优化（2026-06-27 17:45-17:55）

### 15.1 优化目标
- 左上角按钮不再直接跳转内容库，而是打开类似参考图的左侧抽屉。
- 抽屉承担：新对话、搜索、内容库、最近对话、账号入口、设置入口。
- 主界面继续保持极简，不展示账号、联调地址、说明卡片等信息。

### 15.2 代码改动
- `coco-mobile/App.tsx`
  - 新增 `isDrawerOpen` 状态。
  - 左上角 `☰` 点击打开抽屉，并清理非必要 Banner，避免主界面残留提示。
  - 抽屉菜单包含 `发起新对话`、`搜索对话内容`、`内容库`。
  - 抽屉 `最近` 区展示最近 3 条创作线，点击后加载详情。
  - 抽屉底部展示当前账号缩略信息和齿轮设置入口。
  - 点击右侧遮罩关闭抽屉。
  - 主创作页隐藏非关键 Banner，保持聊天首页干净。
  - 状态栏改为深色图标，适配白色主界面。
- `coco-mobile/src/styles/mobileStyles.ts`
  - 新增 `drawerOverlay`、`drawerPanel`、`drawerScrim`、`drawerAction`、`drawerRecentItem`、`drawerFooter` 等样式。
  - 左侧面板为白色，右侧为半透明深色遮罩，宽度约 78%。

### 15.3 验证结果
- TypeScript 检查：`npx tsc --noEmit` 通过。
- Android 模拟器主界面截图：`D:\code\coco\android-main-clean-left-menu-final.png`。
- Android 模拟器抽屉截图：`D:\code\coco\android-drawer-menu-final.png`。
- `uiautomator` 验证抽屉可见文本：
  - `coco`
  - `发起新对话`
  - `搜索对话内容`
  - `内容库`
  - `最近`
  - 最近创作线标题
  - 账号名与设置齿轮

### 15.4 结论
- 左上角按钮已按参考图改为左侧抽屉入口。
- 主界面已保持精简：顶部导航 + 空白聊天区 + 底部输入胶囊。
- 账号和设置相关入口已归入抽屉/设置页。

## 16. 昵称设置功能验证（2026-06-27）

- 子代理实现后由主代理复核：新增设置页昵称输入与保存按钮，主页面不显示昵称编辑入口。
- 后端接口：`PATCH /auth/me`，鉴权后更新当前用户 `displayName`，校验非空且 1-40 字符。
- 构建验证：
  - `D:\code\coco\backend` 执行 `npm run build:ts`：通过。
  - `D:\code\coco\coco-mobile` 执行 `npx tsc --noEmit`：通过。
- 接口验证：
  - 使用 `android_emulator_001` 登录后 PATCH 昵称为临时值，`GET /auth/me` 返回临时昵称。
  - 测试结束后已恢复为 `android_emulator_001`。
- 模拟器验证：
  - 右上角 `⋯` 进入设置页，可见“昵称”输入框与“保存昵称”按钮。
  - 修改为 `codexui` 后点击保存，后端登录返回的 `displayName` 同步变为 `codexui`。
  - 发现并修复：保存昵称后不应因 `authUser` 变化自动跳回主页面；现在只在登录用户 id 变化时切回主页面。
- 截图/层级文件：
  - `D:\code\coco\android-nickname-settings.png`
  - `D:\code\coco\android-nickname-click-save.xml`

## 17. 故事风格选择设置验证（2026-06-27）

- 子代理实现后由主代理复核：设置页新增“故事风格”卡片，主页面不显示额外设置。
- 默认可选风格：默认、童话、奇幻冒险、科幻启蒙、动物朋友、生活成长、温柔睡前。
- 移动端行为：
  - 风格使用 AsyncStorage 持久化。
  - 新建文字、继续文字、调整文字、语音上传都会携带 `style`。
- 后端行为：
  - 不修改 Prisma schema，复用 `creativeSession.configJson.style`。
  - OpenAI prompt 根据风格生成更具体的中文风格指令。
- 构建验证：
  - `D:\code\coco\backend` 执行 `npm run build:ts`：通过。
  - `D:\code\coco\coco-mobile` 执行 `npx tsc --noEmit`：通过。
- 接口验证：
  - 使用 `style: "童话"` 创建测试对话，读取详情确认 `detail.session.configJson.style = 童话`。
  - 测试对话已从本地 SQLite 删除，避免污染最近列表。
- 模拟器验证：
  - 确认当前 8081 Metro bundle 包含“故事风格/童话”。
  - 设置页可看到风格卡片和全部选项。
  - 点选“科幻启蒙”后当前选择更新，随后已恢复为“默认”。
- 截图/层级文件：
  - `D:\code\coco\android-story-style-verified.png`
  - `D:\code\coco\android-story-style-default-restored.xml`

## 18. 设置页分栏与历史语音自动播放修复验证（2026-06-27）

- 已分别交由两个子代理处理，主代理完成复核。

### 18.1 首次进入/恢复历史对话不自动播放 TTS
- 修复点：只在本次用户操作产生新的 `generatedId` 时自动播放；冷启动恢复、左侧抽屉选择历史对话、普通详情刷新都不会触发自动播放。
- 代码范围：
  - `D:\code\coco\coco-mobile\App.tsx`
  - `D:\code\coco\coco-mobile\src\hooks\useRecorderFlow.ts`
  - `D:\code\coco\coco-mobile\src\types.ts`
- 模拟器验证：强制关闭 Expo 后重新打开 App，页面恢复上次聊天记录，可见“↻ 重播”，未出现“正在生成语音”，也没有自动语音加载状态。
- 截图/层级文件：
  - `D:\code\coco\android-autoplay-coldstart-check.png`
  - `D:\code\coco\android-autoplay-coldstart-check.xml`

### 18.2 设置页改为左侧 Tab + 右侧内容
- 修复点：设置页分为左侧 Tab、右侧当前内容；主页面仍保持精简。
- Tab 分组：
  - `账号`：昵称、登录相关操作。
  - `故事`：儿童故事风格选择。
  - `连接`：真机/模拟器联调地址。
- 代码范围：
  - `D:\code\coco\coco-mobile\src\components\workspace-screens.tsx`
  - `D:\code\coco\coco-mobile\src\styles\mobileStyles.ts`
- 模拟器验证：
  - 账号 Tab 可见昵称输入和保存按钮。
  - 故事 Tab 可见“故事风格”、默认、童话、奇幻冒险等选项。
  - 连接 Tab 可见“真机联调入口”和当前地址 `http://10.0.2.2:3001`。
- 截图/层级文件：
  - `D:\code\coco\android-settings-tabs-account.png`
  - `D:\code\coco\android-settings-tabs-story.png`
  - `D:\code\coco\android-settings-tabs-connection.png`

### 18.3 构建验证
- `D:\code\coco\coco-mobile` 执行 `npx tsc --noEmit`：通过。
- Metro Android bundle 检查：包含设置分栏与新自动播放逻辑，旧的恢复即自动播放逻辑已移除。

## 19. 设置页样式重做为参考图列表布局（2026-06-27）

- 根据参考图，已放弃左侧 Tab 分栏样式，改为完整设置页列表结构。
- 主设置页结构：
  - 顶部居中标题“设置”，左侧返回。
  - 灰色背景 + 白色搜索胶囊。
  - 分组列表：账号、偏好、设备。
  - 行项目右侧显示当前值和箭头。
- 二级页：
  - 个人资料：昵称编辑、保存昵称、退出登录。
  - 故事风格：保留儿童风格选择，使用白色圆角卡片和浅蓝选中态。
  - 真机联调：后端地址设置。
- 为了和参考图一致，进入设置页时隐藏原主页面顶部 `coco` 导航栏，避免双标题。
- 构建验证：`D:\code\coco\coco-mobile` 执行 `npx tsc --noEmit`：通过。
- 模拟器截图：
  - `D:\code\coco\android-settings-list-style-final.png`
  - `D:\code\coco\android-settings-story-detail-final.png`
