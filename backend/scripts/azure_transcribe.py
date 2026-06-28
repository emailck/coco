import os
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')

try:
    import azure.cognitiveservices.speech as speechsdk
except Exception as error:
    speechsdk = None
    import_error = error
else:
    import_error = None


def env_int(name, default):
    raw = os.getenv(name, '').strip()
    if not raw:
        return default
    try:
        value = int(raw)
        return value if value > 0 else default
    except ValueError:
        return default


def set_profanity_option(speech_config):
    raw = os.getenv('AZURE_SPEECH_PROFANITY', 'raw').strip().lower()
    option_map = {
        'raw': speechsdk.ProfanityOption.Raw,
        'masked': speechsdk.ProfanityOption.Masked,
        'removed': speechsdk.ProfanityOption.Removed,
    }
    speech_config.set_profanity(option_map.get(raw, speechsdk.ProfanityOption.Raw))


def add_phrase_hints(recognizer):
    phrases = [
        phrase.strip()
        for phrase in os.getenv('AZURE_SPEECH_PHRASES', '').split(',')
        if phrase.strip()
    ]
    if not phrases:
        return

    phrase_list = speechsdk.PhraseListGrammar.from_recognizer(recognizer)
    for phrase in phrases:
        phrase_list.addPhrase(phrase)


def build_speech_config(speech_key, speech_region, language):
    speech_endpoint = os.getenv('AZURE_SPEECH_ENDPOINT', '').strip()
    if speech_endpoint:
        speech_config = speechsdk.SpeechConfig(subscription=speech_key, endpoint=speech_endpoint)
    else:
        speech_config = speechsdk.SpeechConfig(subscription=speech_key, region=speech_region)
    speech_config.speech_recognition_language = language
    speech_config.output_format = speechsdk.OutputFormat.Detailed
    set_profanity_option(speech_config)

    speech_config.set_property(
        speechsdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,
        str(env_int('AZURE_SPEECH_INITIAL_SILENCE_TIMEOUT_MS', 10000)),
    )
    speech_config.set_property(
        speechsdk.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs,
        str(env_int('AZURE_SPEECH_END_SILENCE_TIMEOUT_MS', 1500)),
    )
    speech_config.set_property(
        speechsdk.PropertyId.Speech_SegmentationSilenceTimeoutMs,
        str(env_int('AZURE_SPEECH_SEGMENTATION_SILENCE_TIMEOUT_MS', 1000)),
    )

    return speech_config


def should_transcode_audio():
    raw = os.getenv('AZURE_SPEECH_TRANSCODE_AUDIO', 'true').strip().lower()
    return raw not in {'0', 'false', 'no', 'off'}


def transcode_to_azure_wav(audio_path):
    if not should_transcode_audio():
        return audio_path, None

    ffmpeg = os.getenv('FFMPEG_BIN') or shutil.which('ffmpeg')
    if not ffmpeg:
        print('azure speech transcode skipped: ffmpeg not found', file=sys.stderr)
        return audio_path, None

    temp_dir = tempfile.TemporaryDirectory(prefix='coco-azure-audio-')
    wav_path = Path(temp_dir.name) / 'input-16k-mono.wav'
    command = [
        ffmpeg,
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        str(audio_path),
        '-ac',
        '1',
        '-ar',
        '16000',
        '-c:a',
        'pcm_s16le',
        str(wav_path),
    ]

    try:
        result = subprocess.run(command, check=False, capture_output=True, text=True)
    except Exception as error:
        temp_dir.cleanup()
        print(f'azure speech transcode failed: {error}', file=sys.stderr)
        return audio_path, None

    if result.returncode != 0 or not wav_path.exists():
        stderr = (result.stderr or '').strip()
        temp_dir.cleanup()
        print(f'azure speech transcode failed: {stderr or "ffmpeg_failed"}', file=sys.stderr)
        return audio_path, None

    return wav_path, temp_dir


def recognize_file(audio_path, speech_key, speech_region, language):
    speech_config = build_speech_config(speech_key, speech_region, language)
    audio_config = speechsdk.audio.AudioConfig(filename=str(audio_path))
    recognizer = speechsdk.SpeechRecognizer(
        speech_config=speech_config,
        audio_config=audio_config,
    )
    add_phrase_hints(recognizer)

    done = threading.Event()
    parts = []
    errors = []

    def recognized(evt):
        result = evt.result
        if result.reason == speechsdk.ResultReason.RecognizedSpeech and result.text:
            parts.append(result.text.strip())

    def canceled(evt):
        details = evt.result.cancellation_details
        reason = str(details.reason)
        if not reason.endswith('EndOfStream'):
            errors.append(f'azure speech canceled: {details.reason} {details.error_details}')
        done.set()

    def stopped(_evt):
        done.set()

    recognizer.recognized.connect(recognized)
    recognizer.canceled.connect(canceled)
    recognizer.session_stopped.connect(stopped)

    recognizer.start_continuous_recognition()
    timeout_seconds = env_int('AZURE_SPEECH_FILE_TIMEOUT_SECONDS', 120)
    finished = done.wait(timeout_seconds)
    recognizer.stop_continuous_recognition()

    if not finished:
        print(f'azure speech timed out after {timeout_seconds}s', file=sys.stderr)
    for error in errors:
        print(error, file=sys.stderr)

    return ''.join(parts).strip()


def main():
    if len(sys.argv) < 2:
        print('', end='')
        return

    audio_path = Path(sys.argv[1])
    if not audio_path.exists():
        print('', end='')
        return

    speech_key = os.getenv('AZURE_SPEECH_KEY') or os.getenv('AZURE_SPEECH_SUBSCRIPTION_KEY')
    speech_region = os.getenv('AZURE_SPEECH_REGION')
    language = os.getenv('AZURE_SPEECH_LANGUAGE', 'zh-CN')

    if not speech_key or not speech_region:
        print('', end='')
        return

    if speechsdk is None:
        print(f'azure speech sdk import failed: {import_error}', file=sys.stderr)
        print('', end='')
        return

    try:
        azure_audio_path, temp_dir = transcode_to_azure_wav(audio_path)
        try:
            print(recognize_file(azure_audio_path, speech_key, speech_region, language), end='')
        finally:
            if temp_dir:
                temp_dir.cleanup()
    except Exception as error:
        print(f'azure speech exception: {error}', file=sys.stderr)
        print('', end='')


if __name__ == '__main__':
    main()
