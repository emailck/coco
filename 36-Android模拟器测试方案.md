# coco Android 模拟器测试方案

## 1. 测试目标

本次测试目标是在 Android 模拟器中验证 `coco-mobile` 的主要功能链路是否可用：

1. Android 模拟器可以启动并运行 Expo / React Native 客户端。
2. `coco-mobile` 可以连接本机 `backend`。
3. 邀请码注册、账号登录、token 持久化可用。
4. 文字创建创作线、查看 context 列表和详情可用。
5. 文字续写可用。
6. 录音权限申请、录音上传、语音转写、生成结果链路可用。
7. 上传失败后可以重试。
8. 多用户数据隔离基础链路可用。

## 2. 项目范围

涉及目录：

```text
D:\code\coco\backend       # Fastify + Prisma + SQLite 后端
D:\code\coco\coco-mobile   # Expo / React Native Android 客户端
```

默认服务：

```text
backend: http://127.0.0.1:3001
Android 模拟器访问宿主机 backend: http://10.0.2.2:3001
```

> 注：Android 官方模拟器中，`10.0.2.2` 通常指向宿主机 `127.0.0.1`。如果使用第三方模拟器，可能需要改用宿主机局域网 IP。

## 3. 系统运行环境

### 3.1 已知本机环境

当前已检测到：

```text
Node.js: v24.14.0
npm: 11.9.0
Python: 3.11.15
```

用户确认电脑已有 Android 模拟器运行环境。

### 3.2 推荐环境

```text
OS: Windows 10 / Windows 11
Node.js: 22 LTS 或当前 v24
npm: 10+
Python: 3.10 / 3.11
Android Studio / Android SDK / Android Emulator: 已安装
adb: 可用
Java / JDK: 可用
```

验证命令：

```powershell
node -v
npm -v
python --version
adb version
java -version
```

## 4. 后端运行环境

后端目录：

```powershell
cd D:\code\coco\backend
```

关键环境变量文件：

```text
D:\code\coco\backend\.env
```

关键配置：

```env
DATABASE_URL="file:D:/code/coco/backend/prisma/dev.db"
HOST="0.0.0.0"
PORT="3001"
ADMIN_API_KEY="replace-me"
OPENAI_BASE_URL="https://aicoco.xyz/v1"
OPENAI_API_KEY="replace-me"
OPENAI_MODEL="gpt-5.4"
OPENAI_TRANSCRIPTION_MODEL="gpt-4o-mini-transcribe"
TRANSCRIPTION_MODE="local-first"
LOCAL_WHISPER_PYTHON="python"
LOCAL_WHISPER_MODEL="tiny"
LOCAL_WHISPER_LANGUAGE="zh"
LOCAL_WHISPER_DEVICE="cpu"
LOCAL_WHISPER_COMPUTE_TYPE="float32"
LOCAL_TRANSCRIPTION_TIMEOUT_MS="60000"
```

模拟器测试时，后端建议监听：

```env
HOST="0.0.0.0"
PORT="3001"
```

启动命令：

```powershell
cd D:\code\coco\backend
npm run dev
```

健康检查：

```powershell
curl http://127.0.0.1:3001/health
```

期望返回：

```json
{"ok":true}
```

## 5. Android 模拟器环境

### 5.1 模拟器要求

建议使用：

```text
Android API: 34 / 35 / 36 任一可用版本
设备类型: Pixel 系列模拟器
网络: 默认 NAT 即可
麦克风: 如需录音测试，需要确认模拟器麦克风输入可用
```

### 5.2 backend 地址

在 Android 官方模拟器内访问宿主机服务，优先使用：

```text
http://10.0.2.2:3001
```

移动端 `.env`：

```text
D:\code\coco\coco-mobile\.env
```

内容：

```env
EXPO_PUBLIC_COCO_BACKEND_URL=http://10.0.2.2:3001
```

如使用第三方模拟器并且 `10.0.2.2` 不通，改用电脑局域网 IP，例如：

```env
EXPO_PUBLIC_COCO_BACKEND_URL=http://192.168.x.x:3001
```

## 6. 测试准备

### 6.1 安装依赖

```powershell
cd D:\code\coco\backend
npm install

cd D:\code\coco\coco-mobile
npm install
```

### 6.2 创建邀请码

```powershell
cd D:\code\coco\backend
npm run create:invite-codes -- 3 android-emulator-test
```

记录输出邀请码，用于注册测试账号。

建议测试账号：

```text
账号: android_emulator_001
密码: Test123456
```

### 6.3 启动模拟器

可使用 Android Studio Device Manager 启动，也可通过命令行：

```powershell
emulator -list-avds
emulator -avd <AVD_NAME>
```

确认设备在线：

```powershell
adb devices
```

## 7. 启动移动端

```powershell
cd D:\code\coco\coco-mobile
npm start
```

然后在 Expo CLI 中选择 Android，或直接运行：

```powershell
npm run android
```

如果使用 Expo Go，需要模拟器内已安装 Expo Go；如果 Expo CLI 自动安装失败，优先查看终端错误和 `adb devices` 状态。

## 8. 测试用例

### A. 环境与连通性

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| A1 | 后端健康检查 | 宿主机访问 `http://127.0.0.1:3001/health` | 返回 `{"ok":true}` |
| A2 | 模拟器在线 | 执行 `adb devices` | 至少一个 device 状态为 `device` |
| A3 | App 启动 | `npm run android` 或 Expo 打开 | 无红屏、无崩溃 |
| A4 | backend 地址 | App 使用 `http://10.0.2.2:3001` | 请求可到达后端 |

### B. 注册登录

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| B1 | 邀请码注册 | 输入邀请码、账号、密码 | 注册成功 |
| B2 | 账号登录 | 退出后重新登录 | 登录成功 |
| B3 | token 持久化 | 关闭并重开 App | 会话恢复或可自动继续使用 |
| B4 | 错误邀请码 | 输入无效邀请码 | 显示错误，不崩溃 |
| B5 | 错误密码 | 输入错误密码 | 显示登录失败 |

### C. 文字创作

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| C1 | 创建创作线 | 输入“我想要一只会飞的鲸鱼” | 生成结果成功 |
| C2 | 查看详情 | 打开生成结果 / context | 可看到标题、故事、提示 |
| C3 | 列表刷新 | 返回 context 列表 | 新创作线出现 |
| C4 | 文字续写 | 输入“让它遇到月亮上的猫” | 成功追加新内容 |

### D. 录音创作

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| D1 | 麦克风权限 | 第一次点击录音 | 弹出权限申请 |
| D2 | 允许权限 | 点击允许 | 可以开始录音 |
| D3 | 录音创建 | 录 5-10 秒中文语音并提交 | 上传成功并生成结果 |
| D4 | 录音续写 | 在已有 context 中录音续写 | 成功追加内容 |
| D5 | 权限拒绝 | 拒绝麦克风权限 | 有提示，不崩溃 |
| D6 | 权限恢复 | 系统设置恢复权限 | 回到 App 后可录音 |

### E. 失败与重试

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| E1 | backend 中断 | 提交前停止 backend | 显示失败 |
| E2 | 失败重试 | 重启 backend 后重试 | 最近一次失败音频重新上传成功 |
| E3 | backend 地址错误 | 临时改错地址 | 显示请求失败，不崩溃 |

### F. 多用户隔离

| 编号 | 测试项 | 步骤 | 期望结果 |
|---|---|---|---|
| F1 | 用户 A 创建内容 | A 注册并创建 context | A 可见 |
| F2 | 用户 B 注册登录 | B 使用另一邀请码 | B 看不到 A 内容 |
| F3 | 切回 A | A 重新登录 | A 内容仍可见 |

## 9. 通过标准

本轮 Android 模拟器测试通过标准：

1. backend 健康检查通过。
2. 模拟器在线，App 可启动。
3. 注册 / 登录可用。
4. 文字创建、列表、详情、续写可用。
5. 录音权限流程可达；如模拟器麦克风不可用，需要记录为环境限制。
6. 上传失败有明确提示，不导致 App 崩溃。
7. 后端日志无持续性异常。

## 10. 测试记录模板

| 时间 | 环境 | 用例 | 结果 | 备注 |
|---|---|---|---|---|
|  |  | A1 |  |  |
|  |  | A2 |  |  |
|  |  | B1 |  |  |
|  |  | C1 |  |  |
|  |  | D1 |  |  |

## 11. 常见问题

### 11.1 App 连不上 backend

检查：

```text
1. backend 是否启动
2. 宿主机是否能访问 http://127.0.0.1:3001/health
3. Android 模拟器是否应使用 http://10.0.2.2:3001
4. coco-mobile/.env 是否更新
5. Expo 是否需要重启以读取新的 EXPO_PUBLIC_* 环境变量
```

### 11.2 Expo Android 启动失败

检查：

```text
1. adb devices 是否能看到模拟器
2. 模拟器是否完全启动
3. Expo Go 是否安装成功
4. node_modules 是否安装完整
5. 是否需要清理 Expo 缓存：npx expo start -c
```

### 11.3 录音不可用

检查：

```text
1. 模拟器麦克风配置
2. Android 应用麦克风权限
3. Expo Go 权限
4. 是否需要改用真机验证录音链路
```
