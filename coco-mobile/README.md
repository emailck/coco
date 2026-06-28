# coco-mobile

`coco-mobile` 是当前仓库里的 Expo / React Native 第一版移动端客户端骨架。

## 当前已接通能力

- 邀请码登录
- token 持久化
- backend 地址配置
- 文字创建创作线
- 录音创建创作线
- context 列表读取
- context 详情 / 今日作品查看
- 文字续写
- 录音续写
- 照片辅助故事生成
- 失败语音的直接重试

## 本地启动

```bash
npm install
npm start
```

## 真机局域网联调

### 1. 配置 backend 地址

复制 `.env.example` 为 `.env`，将：

```env
EXPO_PUBLIC_COCO_BACKEND_URL=http://192.168.1.100:3001
```

改成当前电脑在局域网里的真实 IP。

如果 backend 已在同仓库中，也可以直接自动生成：

```bash
cd D:/code/coco/backend
npm run sync:mobile-env
```

### 2. 启动独立 backend

在 `D:/code/coco/backend`：

```bash
npm run dev
```

确保手机可以访问该地址，而不是只在本机访问 `127.0.0.1`。

### 3. 启动移动端客户端

在 `D:/code/coco/coco-mobile`：

```bash
npm start
```

然后通过 Expo Go 或模拟器打开。

### 4. 首轮验证建议

按下面顺序验证：
- 邀请码登录
- backend 地址切换
- 文字创建
- 录音创建
- context 列表读取
- 文字续写
- 录音续写
- 添加照片后再输入文字/语音生成故事
- 上传失败后的直接重试


## Android 真机安装包

如果需要“安装后不依赖 Metro、能正常打开使用”的包，不要安装普通 debug/dev APK。使用：

```powershell
npm run android:build-installable
npm run android:install-installable
```

详细坑点和排障记录见 `ANDROID_BUILD_NOTES.md`。

## 流式故事和逐句语音

当前移动端在已有会话里发送文字时，优先调用 backend 的 `/contexts/:id/messages/stream`；发送语音继续创作时，优先调用 `/media/upload-audio/stream`：

- 后端按 `title / summary / sentence / question / done` 的 NDJSON 事件返回。
- 语音流式链路会先返回转写文本，再逐句返回故事内容。
- 每收到一个 `sentence`，聊天区立即追加这一句。
- 每个完整句子会单独请求 `/media/tts`，并按队列逐句播放，避免后一句打断前一句。
- 创建全新文字会话和调整结果仍保留旧的非流式链路。

## 照片辅助故事

主对话输入栏左侧 `＋` 会打开相册选择图片。移动端先调用 `/media/upload-image` 保存照片消息；下一次发送文字或语音时，会把照片消息 id 带给后端，后端用 OpenAI 视觉能力理解照片并结合孩子输入生成故事。

依赖：
- `expo-image-picker`
- iOS / Android 相册权限

当前交互是“先选照片，再说/写一句”；照片不会单独触发生成。

## AI 上游设置

设置页里的“AI 上游”保存到 backend 账号设置，不只存在手机本地。

- 选择“后端默认”：完全使用 backend `.env`。
- 选择“OpenAI”：使用 OpenAI 兼容故事上游；Base URL、API Key、模型留空时继续使用 backend 默认 `OPENAI_*`。
- 选择“Anthropic”：使用 Anthropic Messages API；Base URL、API Key、模型留空时继续使用 backend 默认 `ANTHROPIC_*`。
- 空字段不要当成覆盖值发送；后端会忽略空 URL、Key 和模型。

## 当前说明

- 当前默认使用更轻量的录音预设，优先保证上传稳定
- 进入内容主链前，先完成邀请码登录
- 真机联调时，录音权限必须在系统层允许
- 若上传失败，可在客户端直接重试最近一次失败的语音
