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
    initial_prompt = os.getenv(
        'LOCAL_WHISPER_INITIAL_PROMPT',
        '以下是普通话儿童或家长说话内容，请用简体中文转写，保留口语，不要翻译成繁体中文。'
    ).strip()
    beam_size = int(os.getenv('LOCAL_WHISPER_BEAM_SIZE', '5'))
    best_of = int(os.getenv('LOCAL_WHISPER_BEST_OF', '5'))

    transcribe_kwargs = {
        'beam_size': beam_size,
        'best_of': best_of,
        'temperature': 0,
        'condition_on_previous_text': False,
        'vad_filter': True,
        'vad_parameters': {
            'min_silence_duration_ms': 350,
        },
    }
    if language:
        transcribe_kwargs['language'] = language
    if initial_prompt:
        transcribe_kwargs['initial_prompt'] = initial_prompt

    segments, _info = model.transcribe(str(audio_path), **transcribe_kwargs)
    text = ''.join(segment.text for segment in segments).strip()
    print(text, end='')

if __name__ == '__main__':
    main()
