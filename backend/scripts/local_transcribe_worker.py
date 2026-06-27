import json
import os
import sys
import traceback
from pathlib import Path

try:
    from faster_whisper import WhisperModel
except Exception:
    WhisperModel = None


def build_model():
    if WhisperModel is None:
        raise RuntimeError("faster_whisper is not available")

    model_name = os.getenv("LOCAL_WHISPER_MODEL", "small")
    device = os.getenv("LOCAL_WHISPER_DEVICE", "cpu")
    compute_type = os.getenv("LOCAL_WHISPER_COMPUTE_TYPE", "int8")
    return WhisperModel(model_name, device=device, compute_type=compute_type)


def transcribe(model, audio_path_raw):
    audio_path = Path(audio_path_raw)
    if not audio_path.exists():
        return ""

    language = os.getenv("LOCAL_WHISPER_LANGUAGE", "zh").strip()
    initial_prompt = os.getenv(
        "LOCAL_WHISPER_INITIAL_PROMPT",
        "以下是普通话儿童或家长说话内容，请用简体中文转写，保留口语，不要翻译成繁体中文。",
    ).strip()
    beam_size = int(os.getenv("LOCAL_WHISPER_BEAM_SIZE", "5"))
    best_of = int(os.getenv("LOCAL_WHISPER_BEST_OF", "5"))

    transcribe_kwargs = {
        "beam_size": beam_size,
        "best_of": best_of,
        "temperature": 0,
        "condition_on_previous_text": False,
        "vad_filter": True,
        "vad_parameters": {
            "min_silence_duration_ms": 350,
        },
    }
    if language:
        transcribe_kwargs["language"] = language
    if initial_prompt:
        transcribe_kwargs["initial_prompt"] = initial_prompt

    segments, _info = model.transcribe(str(audio_path), **transcribe_kwargs)
    return "".join(segment.text for segment in segments).strip()


def write_response(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main():
    try:
        model = build_model()
        write_response({"type": "ready"})
    except Exception as error:
        write_response({"type": "fatal", "error": str(error)})
        return

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue

        try:
            request = json.loads(line)
            request_id = request.get("id")
            audio_path = request.get("path")
            if not request_id or not audio_path:
                write_response({"type": "result", "id": request_id, "ok": False, "text": "", "error": "invalid_request"})
                continue

            text = transcribe(model, audio_path)
            write_response({"type": "result", "id": request_id, "ok": bool(text), "text": text})
        except Exception as error:
            write_response({
                "type": "result",
                "id": request.get("id") if isinstance(request, dict) else None,
                "ok": False,
                "text": "",
                "error": str(error),
            })
            print(traceback.format_exc(), file=sys.stderr, flush=True)


if __name__ == "__main__":
    main()
