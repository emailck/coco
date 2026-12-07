# coco｜后端 API 文档（第一版）

## 基本说明

当前后端是独立服务，面向移动端 App 提供 API。

当前第一版重点围绕：
- 创作上下文
- 原始素材消息
- 生成结果
- 宇宙资产沉淀

## 1. 健康检查

### GET /health

#### 作用
检查服务是否存活。

#### 返回示例
```json
{
  "ok": true
}
```

---

## 1.5 标准登录

### POST /auth/register

#### 作用
用邀请码完成首登注册，并建立账号密码。

#### 请求体
```json
{
  "inviteCode": "ABCD2345",
  "displayName": "可可妈妈",
  "account": "keke-mama",
  "password": "password123"
}
```

#### 当前行为
- 邀请码必须有效且尚未绑定用户
- `account` 在系统内唯一
- 注册成功后立即签发 `accessToken + refreshToken`

#### 返回示例
```json
{
  "accessToken": "access_xxx",
  "refreshToken": "refresh_xxx",
  "accessTokenExpiresAt": "2026-03-25T00:00:00.000Z",
  "refreshTokenExpiresAt": "2026-04-23T00:00:00.000Z",
  "inviteCode": "ABCD2345",
  "user": {
    "id": "user_xxx",
    "displayName": "可可妈妈",
    "account": "keke-mama"
  }
}
```

### POST /auth/login

#### 作用
使用账号密码登录。

#### 请求体
```json
{
  "account": "keke-mama",
  "password": "password123"
}
```

#### 返回示例
```json
{
  "accessToken": "access_xxx",
  "refreshToken": "refresh_xxx",
  "accessTokenExpiresAt": "2026-03-25T00:00:00.000Z",
  "refreshTokenExpiresAt": "2026-04-23T00:00:00.000Z",
  "user": {
    "id": "user_xxx",
    "displayName": "可可妈妈",
    "account": "keke-mama"
  }
}
```

### POST /auth/refresh

#### 作用
使用 refresh token 刷新登录态，并轮换 token 对。

#### 请求体
```json
{
  "refreshToken": "refresh_xxx"
}
```

#### 返回示例
```json
{
  "accessToken": "access_new_xxx",
  "refreshToken": "refresh_new_xxx",
  "accessTokenExpiresAt": "2026-03-25T12:00:00.000Z",
  "refreshTokenExpiresAt": "2026-04-23T12:00:00.000Z",
  "user": {
    "id": "user_xxx",
    "displayName": "可可妈妈",
    "account": "keke-mama"
  }
}
```

### GET /auth/me

#### 作用
读取当前 access token 对应的用户信息。

#### 请求头
```text
Authorization: Bearer <accessToken>
```

### POST /auth/logout

#### 作用
吊销当前 session。支持用 access token 或 refresh token 定位当前会话。

#### 请求头（可选）
```text
Authorization: Bearer <accessToken>
```

#### 请求体（可选）
```json
{
  "refreshToken": "refresh_xxx"
}
```

### POST /auth/invite-login

#### 当前状态
已废弃，当前返回：

```json
{
  "error": "invite_login_deprecated"
}
```

---

## 1.6 邀请码后台生成

### POST /admin/invite-codes

#### 作用
由后台生成一批新的邀请码。

#### 请求头
```text
x-admin-key: <ADMIN_API_KEY>
```

#### 请求体
```json
{
  "count": 3,
  "note": "beta"
}
```

#### 返回示例
```json
{
  "inviteCodes": [
    {
      "id": "invite_xxx",
      "code": "ABCD2345",
      "note": "beta",
      "createdAt": "2026-03-24T00:00:00.000Z"
    }
  ]
}
```

### GET /admin/invite-codes

#### 作用
读取当前邀请码列表和绑定状态。

#### 请求头
```text
x-admin-key: <ADMIN_API_KEY>
```

---

## 2. 上下文列表

### GET /contexts

#### 作用
获取所有创作上下文列表。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 返回示例
```json
{
  "contexts": [
    {
      "id": "ctx_xxx",
      "childId": "child-coco",
      "title": "在太阳熄灭之前出发",
      "summary": "...",
      "status": "active",
      "updatedAt": "2026-03-23T10:00:00.000Z"
    }
  ]
}
```

---

## 3. 创建创作上下文

### POST /contexts

#### 作用
创建一个新的创作上下文，并写入第一条文字消息，同时生成第一版结果。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 请求体
```json
{
  "childId": "child-coco",
  "text": "我不想死亡，我想变成机器人去别的星球。"
}
```

#### 返回示例
```json
{
  "contextId": "ctx_xxx",
  "title": "在太阳熄灭之前出发",
  "generatedId": "gen_xxx",
  "storyProvider": "openai"
}
```

#### 当前行为
- 自动创建 creative_session
- 自动创建第一条 message
- 自动生成 generated_item
- 返回本次生成最终使用的 provider（`openai` 或 `fallback`）
- 如果 `text` 以 `/` 开头，则创建一条只更新配置的创作线，不立即生成 story

---

## 4. 获取上下文详情

### GET /contexts/:id

#### 作用
获取某个创作上下文的完整详情。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 返回示例
```json
{
  "session": {
    "id": "ctx_xxx",
    "childId": "child-coco",
    "title": "在太阳熄灭之前出发",
    "summary": "...",
    "status": "active",
    "createdAt": "2026-03-23T10:00:00.000Z",
    "updatedAt": "2026-03-23T10:05:00.000Z"
  },
  "messages": [
    {
      "id": "msg_xxx",
      "role": "child",
      "type": "text",
      "rawText": "...",
      "transcript": "..."
    }
  ],
  "generatedItems": [
    {
      "id": "gen_xxx",
      "title": "...",
      "sparkSummary": "...",
      "seedCardJson": {},
      "microStory": "...",
      "parentQuestionsJson": [],
      "universeHintsJson": {}
    }
  ]
}
```

---

## 5. 向上下文追加消息

### POST /contexts/:id/messages

#### 作用
向某个已有上下文继续追加一条消息，并为这条消息生成新的故事结果。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 请求体
```json
{
  "role": "child",
  "type": "text",
  "text": "它不是坏的，它在守着一个门。"
}
```

#### 返回示例
```json
{
  "messageId": "msg_xxx",
  "generatedId": "gen_xxx",
  "title": "操场下面的呼吸声",
  "storyProvider": "fallback"
}
```

#### 当前行为
- 新建一条 message
- 生成时带入同一 context 近期历史消息和已生成故事结果，用于支持接着前文续写
- 新建一条 generated_item
- 更新 context 的标题与摘要
- 返回本次生成最终使用的 provider（`openai` 或 `fallback`）
- 如果 `text` 以 `/` 开头，则按斜杠指令更新当前创作线配置

---

## 6. 加入宇宙

### POST /contexts/:id/add-to-universe

#### 作用
把当前上下文中最新生成结果沉淀为一个宇宙资产。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 请求体
无

#### 返回示例
```json
{
  "assetId": "asset_xxx",
  "title": "操场下面的呼吸声",
  "type": "creature"
}
```

#### 当前行为
- 读取该 context 最新 generated_item
- 根据 universeHints 推断资产类型
- 写入 universe_assets

---

## 7. 获取某个孩子的宇宙资产

### GET /universe/:childId

#### 作用
获取某个孩子当前宇宙中的资产列表。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 返回示例
```json
{
  "assets": [
    {
      "id": "asset_xxx",
      "childId": "child-coco",
      "contextId": "ctx_xxx",
      "type": "story",
      "title": "在太阳熄灭之前出发",
      "summary": "...",
      "metadataJson": {
        "tags": ["太阳", "机器人", "其他星球"],
        "sourceGeneratedItemId": "gen_xxx"
      }
    }
  ]
}
```

---

## 8. 上传语音素材

### POST /media/upload-audio

#### 作用
上传一段语音素材，自动进入 context / message 主链；如果拿到 transcript，则继续自动生成 story。

#### 请求头
```text
Authorization: Bearer <token>
```

#### 请求体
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

#### 返回示例
```json
{
  "ok": true,
  "filename": "idea-audio.m4a",
  "savedPath": "D:/code/coco/backend/uploads/idea-audio.m4a",
  "contextId": "ctx_xxx",
  "messageId": "msg_xxx",
  "transcript": "我觉得操场下面住着一只龙。",
  "transcriptionStatus": "success",
  "transcriptionProvider": "openai",
  "transcriptionMode": "openai-first",
  "generatedId": "gen_xxx",
  "storyStatus": "generated",
  "storyProvider": "fallback"
}
```

#### 当前行为
- 如果传入 `contextId` 且 `intent` 为 `continue`，转写后的内容会带入同一 context 近期历史消息和已生成故事结果，再继续生成。
- 如果 `intent` 为 `adjust`，仍按“调整当前结果”处理。

#### 状态字段说明
- `transcriptionStatus`
  - `success`
  - `unavailable`
- `transcriptionProvider`
  - `azure`
  - `openai`
  - `null`
- `transcriptionMode`
  - `azure-first`
  - `openai-first`
- `storyStatus`
  - `generated`
  - `skipped`
- `storyProvider`
  - `openai`
  - `fallback`
  - `null`

#### 当前行为
- 保存音频文件到本地
- 若缺少 `contextId`，自动创建新的 context
- 创建一条 `type=audio` 的 message
- 先按当前转写策略拿 transcript
- 远程转写 API 超时或全部不可用时返回 `unavailable`
- transcript 存在时自动继续 story 生成
- 返回转写与生成状态，便于 App 与测试判断链路卡点
- 如果当前 context 已有故事配置，则语音生成也会读取这份配置
- 如果 `intent=adjust`，则 transcript 会被当成“调整当前结果”的要求，而不是新的灵感输入

---

## 9. 斜杠指令

### 当前支持

```text
/style 温柔奇幻
/length short
/prompt 多一些留白和夜色感
/show
/help
```

### 当前约定
- 斜杠指令仍然通过文字输入接口提交
- 指令会写入一条 `system` message
- 指令不会直接生成故事，而是更新当前创作线配置
- 后续普通文字和语音输入都会读取这份配置

---

## 10. 账号故事风格默认值

### `GET /settings/story-preference`

需要登录。读取当前账号保存的故事默认风格。

#### 返回结构
```json
{
  "storyPreference": {
    "style": "科普",
    "length": "short",
    "systemPrompt": "多一点科学解释"
  }
}
```

### `PUT /settings/story-preference`

需要登录。保存当前账号的新建故事默认风格。

#### 请求结构
```json
{
  "storyPreference": {
    "style": "科普",
    "length": "short",
    "systemPrompt": "多一点科学解释"
  }
}
```

#### 当前行为
- `style` 为空时表示使用默认风格；非空时会作为新建创作线的默认故事风格。
- `length` 仅接受 `short`、`medium`、`long`。
- `systemPrompt` 是可选补充偏好，用于新建创作线。
- 新建创作线会读取账号默认值；创建请求显式传入 `style` 时，以请求传入值优先。
- 已有创作线继续使用自己的 `configJson`，不被账号默认值反向覆盖。
- 当前创作线内仍可用 `/style`、`/length`、`/prompt` 临时调整。
- 续写 / 改写 / 语音接口（`/contexts/:id/messages[/stream]`、`/contexts/:id/revise`、`/media/upload-audio[/stream]`）的请求字段 `style` 为三态：
  - 缺省该字段：沿用创作线已保存的风格（包括 `/style` 指令设置的）
  - `null` 或空字符串：恢复"自动"风格（移动端选择"默认"时发送 `null`）
  - 非空字符串：设为该风格，并立即保存到创作线

---

## 11. 家长端洞察

### `GET /parent/insights`

需要登录。汇总当前账号下最近创作线、孩子原话/转写、生成作品、家长追问建议和宇宙资产，返回家长端“了解孩子”页面所需数据。默认只返回统计、记录和最近一次已保存的 AI 分析，不主动重新调用 AI。

#### 查询参数
- `analyze=1` 或 `ai=1`：点击“AI 分析”时使用，调用 OpenAI/Anthropic 生成新的 `analysis` 并保存为一条 `ParentInsightReport`。
- 不传参数：不重新调用 AI；若已有保存结果，返回最近一次 `analysis`，否则返回 `null`。

#### 返回结构
```json
{
  "child": { "name": "可可", "childCount": 1 },
  "stats": {
    "sessionCount": 12,
    "messageCount": 38,
    "childMessageCount": 18,
    "creationCount": 14,
    "questionCount": 5,
    "activeDays": 6,
    "assetCount": 9,
    "childCount": 1,
    "topInterests": ["龙", "机器人", "星球"]
  },
  "analysis": {
    "provider": "openai",
    "createdAt": "2026-06-28T04:30:00.000Z",
    "insight": {
      "interests": ["龙", "机器人"],
      "strengths": ["愿意持续表达想象"],
      "questions": ["为什么星球会发光？"],
      "attentionSignals": [],
      "concernLevel": "none",
      "conversationStarters": ["你最想继续发明哪一部分？"],
      "summary": "分段展示给家长的总览。"
    }
  },
  "recentSessions": [],
  "recentMessages": [],
  "recentCreations": []
}
```

#### 当前行为
- 默认不主动生成分析；只有传 `analyze=1` / `ai=1` 时，才优先使用账号 AI 上游设置或后端默认 OpenAI/Anthropic 配置生成并保存新分析。
- 上游不可用时回退到本地启发式分析，`analysis.provider = "heuristic"`，同样会保存。
- 家长端定位是"理解孩子"的窗口，不是心理分析或监控工具：怪物、害怕、打斗、死亡/消失、孤单等儿童创作常见内容**不**作为任何信号。
- `concernLevel` 只有 `none` / `attention` 两档：仅当孩子原话出现自伤、自杀、不想活等高危表达时为 `attention`，此时 `attentionSignals` 给出简要说明；否则 `attentionSignals` 为空数组。
- 本地关键词命中自伤表达时强制 `attention`，模型输出不能将其降级；客户端仅在 `attention` 时展示"需要重点关注"区块。
- 已移除 `possibleConcerns` 字段；旧报告中的 `watch` 等级读取时按 `none` 处理。
- 目前按账号聚合；多孩子模型上线前，用最近创作线数量最多的 `childId` 作为主显示孩子名，同时返回 `childCount`。

---


## 12. 点心喜欢列表

### `POST /generated-items/:id/like`

需要登录。切换当前账号对某条 AI 生成故事段落的“点心/喜欢”状态。

#### 请求结构
```json
{
  "liked": true
}
```

#### 返回结构
```json
{
  "generatedItemId": "gen_xxx",
  "liked": true
}
```

#### 当前行为
- 只能点心当前账号自己创作线下的 `generated_item`。
- `liked` 为 `true` 或省略时加入点心列表；`liked: false` 时移除。
- 重复点心同一条生成内容不会创建重复记录。

### `GET /likes`

需要登录。读取当前账号的点心列表，按点心时间倒序返回。

#### 返回结构
```json
{
  "likes": [
    {
      "id": "like_xxx",
      "generatedItemId": "gen_xxx",
      "contextId": "ctx_xxx",
      "title": "月亮口袋里的小鲸鱼",
      "summary": "...",
      "microStory": "...",
      "parentQuestions": [],
      "createdAt": "2026-06-28T00:00:00.000Z",
      "likedAt": "2026-06-28T00:10:00.000Z",
      "contextTitle": "月亮口袋里的小鲸鱼",
      "childId": "可可"
    }
  ]
}
```

#### 当前行为
- 点心是账号级状态，不是设备本地状态。
- 移动端聊天卡片下方显示“♡ 点心 / ♥ 已点心”，侧边栏“我的点心”读取这个列表。

---

## 当前接口层状态总结

### 已完成
- auth invite login
- auth me
- auth logout
- admin invite codes
- health
- contexts 列表
- contexts 创建
- contexts 详情
- contexts 追加消息
- add to universe
- universe 列表
- upload audio
- story preference settings
- parent insights
- generated item likes / likes list

### 下一步可扩展
- 语音转写接口
- universe 按 type 分类
- child 实体与管理接口
- 更细的用户 / 家庭 / 多孩子模型
