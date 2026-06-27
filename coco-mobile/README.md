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
- 上传失败后的直接重试


## Android 真机安装包

如果需要“安装后不依赖 Metro、能正常打开使用”的包，不要安装普通 debug/dev APK。使用：

```powershell
npm run android:build-installable
npm run android:install-installable
```

详细坑点和排障记录见 `ANDROID_BUILD_NOTES.md`。

## 当前说明

- 当前默认使用更轻量的录音预设，优先保证上传稳定
- 进入内容主链前，先完成邀请码登录
- 真机联调时，录音权限必须在系统层允许
- 若上传失败，可在客户端直接重试最近一次失败的语音
