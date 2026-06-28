'use client';

import { useEffect, useRef, useState } from 'react';

type AudioCaptureInputProps = {
  name: string;
  required?: boolean;
};

type RecorderState = 'idle' | 'requesting' | 'recording' | 'processing' | 'ready' | 'error';

function formatDuration(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function pickMimeType() {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return '';
  }

  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  for (const mimeType of candidates) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return '';
}

function extensionForMimeType(mimeType: string) {
  if (mimeType.includes('mp4')) {
    return 'm4a';
  }

  return 'webm';
}

export function AudioCaptureInput({ name, required = false }: AudioCaptureInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const intervalRef = useRef<number | null>(null);
  const [recorderState, setRecorderState] = useState<RecorderState>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const canRecord =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia;

  function stopTimer() {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  function stopTracks() {
    const stream = streamRef.current;
    if (!stream) {
      return;
    }

    for (const track of stream.getTracks()) {
      track.stop();
    }

    streamRef.current = null;
  }

  function assignFile(file: File) {
    const input = fileInputRef.current;
    if (!input) {
      return;
    }

    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    input.files = dataTransfer.files;
    setSelectedFileName(file.name);
  }

  async function startRecording() {
    if (!canRecord) {
      setRecorderState('error');
      setErrorMessage('当前浏览器暂不支持直接录音，请改用文件上传。');
      return;
    }

    try {
      setErrorMessage('');
      setRecorderState('requesting');
      setElapsedMs(0);
      chunksRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      });

      recorder.addEventListener('stop', () => {
        stopTimer();

        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || 'audio/webm',
        });
        chunksRef.current = [];
        stopTracks();

        if (audioBlob.size === 0) {
          setRecorderState('error');
          setErrorMessage('这次录音没有生成有效音频，请再试一次。');
          return;
        }

        const file = new File(
          [audioBlob],
          `coco-recording-${Date.now()}.${extensionForMimeType(audioBlob.type || mimeType)}`,
          { type: audioBlob.type || mimeType || 'audio/webm' },
        );

        assignFile(file);
        setRecorderState('ready');
      });

      recorder.start();
      setRecorderState('recording');
      const startedAt = Date.now();
      intervalRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - startedAt);
      }, 250);
    } catch (error) {
      stopTimer();
      stopTracks();
      setRecorderState('error');
      setErrorMessage(error instanceof Error ? error.message : '录音权限申请失败，请改用文件上传。');
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') {
      return;
    }

    setRecorderState('processing');
    recorder.stop();
    mediaRecorderRef.current = null;
  }

  function clearAudio() {
    stopTimer();
    stopTracks();
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setElapsedMs(0);
    setErrorMessage('');
    setSelectedFileName('');
    setRecorderState('idle');

    const input = fileInputRef.current;
    if (input) {
      input.value = '';
    }
  }

  useEffect(() => {
    return () => {
      stopTimer();
      stopTracks();
      mediaRecorderRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="rounded-[28px] border border-[#ededed] bg-white p-4 shadow-[0_4px_18px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={recorderState === 'recording' ? stopRecording : startRecording}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              recorderState === 'recording'
                ? 'bg-[#202020] text-white hover:bg-[#111111]'
                : 'bg-[#dff2ff] text-[#111111] hover:bg-[#cfeaff]'
            }`}
          >
            {recorderState === 'recording' ? '停止录音' : '直接录音'}
          </button>

          <button
            type="button"
            onClick={clearAudio}
            className="rounded-full border border-[#ededed] bg-white px-4 py-2 text-sm text-[#555555] transition hover:bg-[#f7f7f7]"
          >
            清空
          </button>

          {recorderState === 'recording' ? (
            <span className="rounded-full bg-[#f7f7f7] px-3 py-1 text-xs font-medium text-[#555555]">
              录音中 {formatDuration(elapsedMs)}
            </span>
          ) : recorderState === 'processing' ? (
            <span className="rounded-full bg-[#f7f7f7] px-3 py-1 text-xs font-medium text-[#555555]">
              正在整理这段语音...
            </span>
          ) : selectedFileName ? (
            <span className="rounded-full bg-[#eff9ff] px-3 py-1 text-xs font-medium text-[#555555]">
              已准备 {selectedFileName}
            </span>
          ) : (
            <span className="rounded-full bg-[#f1f1f1] px-3 py-1 text-xs font-medium text-[#666666]">
              还没有录到语音
            </span>
          )}
        </div>

        <p className="mt-3 text-sm leading-6 text-[#666666]">
          优先支持直接录音；如果当前浏览器不支持，下面也可以直接选音频文件上传。
        </p>

        {errorMessage ? (
          <div className="mt-3 rounded-[24px] border border-[#f4d7d7] bg-white px-4 py-3 text-sm text-[#9f3434]">
            {errorMessage}
          </div>
        ) : null}
      </div>

      <input
        ref={fileInputRef}
        name={name}
        type="file"
        required={required}
        accept="audio/*"
        capture="user"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) {
            setSelectedFileName(file.name);
            setErrorMessage('');
            setRecorderState('ready');
            return;
          }

          if (recorderState !== 'recording' && recorderState !== 'processing') {
            setSelectedFileName('');
            setRecorderState('idle');
          }
        }}
        className="w-full rounded-full border border-dashed border-[#ededed] bg-white px-4 py-4 text-sm text-[#666666] shadow-[0_4px_18px_rgba(0,0,0,0.03)] file:mr-4 file:rounded-full file:border-0 file:bg-[#dff2ff] file:px-3 file:py-2 file:text-sm file:text-[#111111]"
      />

      {!canRecord ? (
        <div className="rounded-[24px] border border-[#ededed] bg-white px-4 py-3 text-sm text-[#666666]">
          当前浏览器没有可用的录音能力，继续使用文件上传即可。
        </div>
      ) : null}
    </div>
  );
}
