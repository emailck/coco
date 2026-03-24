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

### 生成邀请码

#### 方式 1：CLI

```bash
npm run create:invite-codes -- 3 beta
```

示例输出：

```text
ABCD2345    beta
EFGH6789    beta
```

#### 方式 2：受保护的 admin API

先在 `.env` 中配置：

```env
ADMIN_API_KEY="replace-me"
```

然后调用：

```text
POST /admin/invite-codes
```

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

## 当前说明

当前 backend 已经适合：
- 网页 App 联调
- 本机转写联调
- 真机局域网联调
