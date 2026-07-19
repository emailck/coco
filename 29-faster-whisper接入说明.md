# coco｜faster-whisper 接入说明

> 已停用：云部署版本已删除 faster-whisper 与本地转写脚本。本文仅保留为历史记录，现行转写链路见 `backend/README.md`。

## 当前状态

本地转写脚本 `scripts/local_transcribe.py` 已经改成：
- 优先尝试导入 `faster_whisper`
- 若环境未安装，则安全返回空字符串
- 若已安装，则使用 CPU + int8 + small 模型进行转写

截至 2026-03-23 当前机器已完成：
- Python 可用
- `faster-whisper` 已安装成功
- `from faster_whisper import WhisperModel` 可正常 import
- `WhisperModel('tiny', device='cpu', compute_type='float32')` 可正常初始化
- 真实样例音频可返回 transcript
- 真实样例音频可通过后端 `/media/upload-audio` 自动进入 story 生成链

当前机器注意事项：
- 首次模型下载仍可能较慢
- 未配置 `HF_TOKEN` 时会出现 HuggingFace 限速提示
- Windows 未开启 symlink 支持时会出现缓存退化 warning，但不影响使用

## 当前策略

### 开发默认
- device='cpu'
- compute_type='int8'
- model='small'

### 当前可配置环境变量
- `LOCAL_WHISPER_PYTHON`
- `LOCAL_TRANSCRIBE_SCRIPT`
- `LOCAL_TRANSCRIPTION_TIMEOUT_MS`
- `LOCAL_WHISPER_MODEL`
- `LOCAL_WHISPER_DEVICE`
- `LOCAL_WHISPER_COMPUTE_TYPE`
- `LOCAL_WHISPER_LANGUAGE`

这样优先保证：
- 普通开发机也能跑
- 不依赖 GPU
- 可以尽快把真实本地转写主链打通

## 注意

如果本地还未安装 `faster-whisper`，当前脚本会返回空字符串，不会把后端打挂。

当前已验证：
- 模型首次下载后可正常初始化
- 真实音频可稳定返回 transcript
- 真实 transcript 可进入后端自动生成 story

当前代码已经增加本地转写超时保护：
- 默认 60000ms
- 可用 `LOCAL_TRANSCRIPTION_TIMEOUT_MS` 调整
- 超时后 Node 层会返回空结果并继续 fallback 判定，不会无限挂住请求

## 当前一句话

> 本地转写脚本已经进入真正可用的 faster-whisper 形态，当前机器已完成模型初始化、真实音频转写和后端闭环验证。
