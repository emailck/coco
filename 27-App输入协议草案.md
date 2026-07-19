# coco｜App 输入协议草案

## 目标

为未来移动端 App 定义统一的输入协议，让文字和语音都能稳定进入后端。

## 1. 文字输入协议

### 创建新上下文
#### POST /contexts
```json
{
  "childId": "child-coco",
  "text": "我不想死亡，我想变成机器人去别的星球。"
}
```

### 向已有上下文追加文字
#### POST /contexts/:id/messages
```json
{
  "role": "child",
  "type": "text",
  "text": "它不是坏的，它在守着一个门。"
}
```

### 斜杠指令
仍然走文字输入通道，只是 `text` 以 `/` 开头：

```json
{
  "role": "child",
  "type": "text",
  "text": "/style 温柔奇幻"
}
```

## 2. 语音输入协议

### 上传音频
#### POST /media/upload-audio
```json
{
  "filename": "idea-audio.m4a",
  "contentBase64": "...",
  "childId": "child-coco",
  "contextId": "optional-context-id",
  "role": "child",
  "intent": "continue"
}
```

### 调整当前结果
当 App 想表达“改一改这次结果”，继续复用同一接口，只是改成：

```json
{
  "filename": "idea-audio.m4a",
  "contentBase64": "...",
  "childId": "child-coco",
  "contextId": "required-context-id",
  "role": "child",
  "intent": "adjust"
}
```

#### 返回核心字段
```json
{
  "contextId": "ctx_xxx",
  "messageId": "msg_xxx",
  "transcript": "The play ground hides a dragon under the ground.",
  "transcriptionStatus": "success",
  "transcriptionProvider": "openai",
  "transcriptionMode": "openai-first",
  "generatedId": "gen_xxx",
  "storyStatus": "generated",
  "storyProvider": "fallback"
}
```

## 3. 当前约定

- App 进入内容主链前，先完成邀请码登录
- 登录成功后，网页 App 使用 cookie，移动端使用 bearer token
- 所有内容接口都建立在当前登录用户之上
- 如果文字以 `/` 开头，后端会将其当成配置指令，而不是普通灵感输入
- 如果没有 `contextId`，后端自动创建一个新的创作上下文
- 如果有 `contextId`，语音会被挂到现有上下文下
- 如果 `intent=adjust`，语音 transcript 会被当成“怎么改刚才那版结果”
- 语音 message 会记录 `mediaUrl`
- transcript 如果转写成功，会写回 message 并可继续生成 story
- App 页面只展示后端返回的状态字段，不在前端自行推断

## 4. App 当前接入顺序

### 第一刀
- [x] 首页语音创建
- [x] 结果页语音续写
- [x] 展示本次转写状态 / 生成状态

### 第二刀
- [x] 浏览器录音交互接入
- [x] 上传中的显式反馈
- [x] 状态文案细化
- 与移动端真实协议对齐

## 5. 当前一句话

> 当前网页 App 已经可以稳定发文字、上传语音、直接录音，并把后端返回的转写 / 生成状态展示出来；网页壳层这一轮已经基本收口，下一步是对接真实移动端客户端。
