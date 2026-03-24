# services

这一层专门放后端的可替换业务服务。

当前已抽出的服务：
- `story-generator.ts`：统一故事生成入口
- `openai-story-generator.ts`：未来接入真实模型调用的独立实现

目标：
- 路由层不直接耦合模型调用细节
- 后续可以平滑切换 fallback / OpenAI / 其他模型
