# coco-app

`coco-app` 是 coco 项目的网页客户端，基于 Next.js App Router，作为独立 backend 的轻量 Web 壳层。

当前已接入的主流程：

- 邀请码注册准入
- 账号密码登录
- access / refresh cookie 会话
- 首页创建创作线
- 结果页查看创作线详情
- 文字续写
- 语音上传 / 浏览器录音
- “调整这次结果”入口
- 加入宇宙
- 简单后台页

## 技术栈

- Next.js 16
- React 19
- Tailwind CSS 4
- TypeScript

## 本地开发

先确保独立 backend 已启动，再进入本目录运行：

```bash
npm install
npm run dev
```

默认访问：

- App: `http://localhost:3000`
- Backend: `http://127.0.0.1:3001`

## 常用脚本

```bash
npm run dev
npm run lint
npm run build
npm run start
npm run smoke:auth
```

其中：

- `npm run smoke:auth` 会走一遍“注册 -> 登录 -> 首页 -> refresh”主链

## 环境变量

常用环境变量：

- `COCO_BACKEND_URL`：独立 backend 地址，默认 `http://127.0.0.1:3001`
- `COCO_AUTH_COOKIE_SECURE`：是否强制使用 `secure` cookie，可选 `true` / `false`
- `COCO_APP_URL`：给 `smoke:auth` 脚本使用的 app 地址
- `ADMIN_API_KEY`：给 `smoke:auth` 脚本创建邀请码使用

可在 `.env.local` 中配置，例如：

```env
COCO_BACKEND_URL=http://127.0.0.1:3001
COCO_AUTH_COOKIE_SECURE=false
```

## 目录说明

- `src/app/`：页面与 route handlers
- `src/components/`：表单、录音、结果调整等组件
- `src/lib/backend.ts`：统一的 backend 调用层
- `src/lib/auth-session.ts`：cookie 会话工具
- `src/proxy.ts`：登录态拦截与自动 refresh 跳转
- `scripts/auth_flow_smoke.mjs`：认证主链 smoke 脚本

## 当前状态

当前 Web 主链已经切到独立 backend；早期本地 SQLite / 本地生成原型代码已移除。

真实结果页入口为：

- `/result/[id]`

`/result` 只保留为跳转入口，不再承载静态 demo 页面。
