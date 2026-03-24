import sys
import os
from pathlib import Path

try:
    from faster_whisper import WhisperModel
except Exception:
    WhisperModel = None


def main():
    if len(sys.argv) < 2:
        print('', end='')
        return

    audio_path = Path(sys.argv[1])
    if not audio_path.exists():
        print('', end='')
        return

    if WhisperModel is None:
        print('', end='')
        return

    model_name = os.getenv('LOCAL_WHISPER_MODEL', 'small')
    device = os.getenv('LOCAL_WHISPER_DEVICE', 'cpu')
    compute_type = os.getenv('LOCAL_WHISPER_COMPUTE_TYPE', 'int8')
    language = os.getenv('LOCAL_WHISPER_LANGUAGE', 'zh').strip()

    model = WhisperModel(model_name, device=device, compute_type=compute_type)
    transcribe_kwargs = {}
    if language:
        transcribe_kwargs['language'] = language

    segments, _info = model.transcribe(str(audio_path), **transcribe_kwargs)
    text = ''.join(segment.text for segment in segments).strip()
    print(text, end='')

if __name__ == '__main__':
    main()
