# coco｜Provider 配置文档

## 当前 provider 结构

当前故事生成链分为三层：

### 1. openai-story-generator.ts
职责：
- 直接调用 OpenAI 兼容 HTTP API
- 负责请求上游模型
- 负责结构化 JSON 解析
- 出错时返回 `null`

### 2. story-provider.ts
职责：
- 负责选择 provider
- 当前先支持：
  - `openai`
  - `fallback`

### 3. story-generator.ts
职责：
- 对业务层暴露统一入口 `generateStoryFromIdea()`
- 对业务层隐藏 provider 细节

## 当前环境变量

在 `backend/.env` 中：

```env
DATABASE_URL="file:D:/code/coco/backend/prisma/dev.db"
OPENAI_BASE_URL="https://aicoco.xyz/v1"
OPENAI_API_KEY="***"
OPENAI_MODEL="gpt-5.4"
```

## 当前策略

### 优先顺序
1. 先尝试 `openai`
2. 失败则回退到本地 `fallback`

## 后续可扩展

### 可增加 provider
- anthropic
- local model
- backup openai-compatible provider

### 可增加策略
- provider 优先级配置
- provider 熔断
- provider 健康检查
- 按任务类型切换模型

## 当前一句话

> provider 层已经抽出来，后续真实模型接入和 fallback 策略都从这里扩展。
