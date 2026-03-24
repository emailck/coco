# coco｜SQLite 开发期决策

## 当前决策

后端技术栈保持不变：
- Fastify
- TypeScript
- Prisma

但开发期数据库从 PostgreSQL 临时切换为 SQLite。

## 原因

当前 Windows 本地环境下，Prisma 自带本地 Postgres 运行不稳定，继续卡在数据库环境问题上性价比太低。

为了保证后端开发可以继续推进，先做以下调整：
- 开发期用 SQLite
- 后续再切回 PostgreSQL

## 影响

### 不变的
- 数据模型设计
- Prisma 作为 ORM
- 后端接口设计
- 上下文 / 消息 / 生成结果 / 宇宙资产四大核心实体

### 暂时变化的
- datasource 从 PostgreSQL 改为 SQLite
- 本地数据库文件使用 `dev.db`

## 当前一句话

> 开发期先用 SQLite 跑通后端 API，等接口和业务稳定后，再平滑切回 PostgreSQL。
