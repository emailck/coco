# services

这一层专门放后端的可替换业务服务。路由层只编排流程，不直接拼 HTTP 请求或提示词。

## 故事生成链

```
routes ─→ story-turn ─→ story-generator ─→ story-provider ─┐
              │               （含本地 fallback）           ├─→ story-prompts（提示词）
              └─→ streaming-story-generator ───────────────┘   llm-client（传输层）
```

- `story-turn.ts`：一轮续写/改写的公共流程（风格合并、限量历史、流式兜底、结果落库）
- `session-history.ts`：按 contextId 限量加载生成所需的历史与参考照片
- `story-generator.ts`：对业务暴露的统一入口；上游全部失败时用本地 fallback 故事
- `story-provider.ts`：结构化 JSON 生成/改写，以及 provider 尝试顺序（结构化与流式共用）
- `streaming-story-generator.ts`：流式 NDJSON 逐句生成
- `story-prompts.ts`：全部故事提示词（风格、长度、照片说明、安全要求），所有 provider 共用
- `story-safety.ts`：儿童安全底线指令
- `llm-client.ts`：大模型传输层——上游解析、超时与取消、OpenAI / Anthropic 协议、SSE 解析

## 约定

- 新增模型调用一律经过 `llm-client`，不要在业务代码里直接 `fetch` 模型接口
- 故事相关提示词只在 `story-prompts.ts` 中维护，避免不同 provider 的提示词分叉
- 照片只发给 OpenAI 兼容接口；只有确实附带照片时提示词才包含照片说明
