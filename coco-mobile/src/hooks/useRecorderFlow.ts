import { requestRecordingPermissionsAsync } from 'expo-audio';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import type { AudioRecorder } from 'expo-audio';
import type { BannerTone, PendingAudioRetry, RecordingTarget, UploadAudioResult, AudioIntent } from '../types';

type SetBanner = (value: { tone: BannerTone; message: string }) => void;

export async function startRecorderFlow({
  hasAuth,
  isRecording,
  isUploadingAudio,
  recorder,
  target,
  setRecordingTarget,
  setBanner,
}: {
  hasAuth: boolean;
  isRecording: boolean;
  isUploadingAudio: boolean;
  recorder: AudioRecorder;
  target: RecordingTarget;
  setRecordingTarget: (target: RecordingTarget | null) => void;
  setBanner: SetBanner;
}) {
  if (!hasAuth) {
    setBanner({ tone: 'warning', message: '先登录，再开始录音。' });
    return;
  }
  if (isRecording || isUploadingAudio) return;

  try {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setBanner({ tone: 'warning', message: '麦克风权限未开启。请允许录音权限，或先改用文字输入。' });
      return;
    }
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecordingTarget(target);
    setBanner({ tone: 'info', message: target.bannerMessage });
  } catch (error) {
    setBanner({ tone: 'error', message: `开始录音失败：${error instanceof Error ? error.message : 'unknown_error'}` });
  }
}

export async function uploadAudioPayloadFlow({
  hasAuth,
  payload,
  authorizedUpload,
  onGenerated,
  onUploaded,
  refreshAfterMutation,
  setPendingAudioRetry,
  setBanner,
}: {
  hasAuth: boolean;
  payload: PendingAudioRetry;
  authorizedUpload: (payload: PendingAudioRetry) => Promise<UploadAudioResult>;
  onGenerated?: (generatedId: string) => void;
  onUploaded?: () => void;
  refreshAfterMutation: (targetContextId: string, successMessage: string, tone?: BannerTone) => Promise<void>;
  setPendingAudioRetry: (payload: PendingAudioRetry | null) => void;
  setBanner: SetBanner;
}) {
  if (!hasAuth) throw new Error('unauthorized');

  try {
    const uploaded = await authorizedUpload(payload);
    setPendingAudioRetry(null);
    if (uploaded.storyStatus === 'generated' && uploaded.generatedId) {
      onGenerated?.(uploaded.generatedId);
    }
    const modeLabel = payload.intent === 'adjust' ? '重写这一版结果' : payload.contextId ? '接到当前创作线' : '开出新的创作线';
    await refreshAfterMutation(
      uploaded.contextId,
      `${modeLabel}已完成。转写=${uploaded.transcriptionStatus}${uploaded.transcriptionProvider ? `(${uploaded.transcriptionProvider})` : ''}，生成=${uploaded.storyStatus}${uploaded.storyProvider ? `(${uploaded.storyProvider})` : ''}。`,
      uploaded.storyStatus === 'generated' ? 'success' : 'warning',
    );
    onUploaded?.();
  } catch (error) {
    if (error instanceof Error && error.message === 'unauthorized') throw error;
    const message =
      error instanceof Error && error.message === 'no_generated_item_to_adjust'
        ? '当前结果还不存在，暂时不能做语音调整。先继续生成一版，再回来改。'
        : `语音上传失败：${error instanceof Error ? error.message : 'unknown_error'}。当前录音已保留，可以直接重试上传。`;
    setPendingAudioRetry(payload);
    setBanner({ tone: 'error', message });
    throw error;
  }
}

export async function stopAndUploadRecorderFlow({
  recorder,
  recordingTarget,
  defaultChildName,
  uploadAudioPayload,
  onRecordingReady,
  setIsUploadingAudio,
  setRecordingTarget,
  setBanner,
}: {
  recorder: AudioRecorder;
  recordingTarget: RecordingTarget | null;
  defaultChildName: string;
  uploadAudioPayload: (payload: PendingAudioRetry) => Promise<void>;
  onRecordingReady?: (recording: { uri: string; startedAt: number; intent: AudioIntent }) => void;
  setIsUploadingAudio: (value: boolean) => void;
  setRecordingTarget: (target: RecordingTarget | null) => void;
  setBanner: SetBanner;
}) {
  const currentTarget =
    recordingTarget ?? {
      childId: defaultChildName.trim() || '可可',
      intent: 'continue' as AudioIntent,
      title: '新的语音创作',
      bannerMessage: '正在处理录音内容。',
    };

  setIsUploadingAudio(true);
  let handedToUpload = false;

  try {
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri) throw new Error('missing_recording_uri');
    onRecordingReady?.({ uri, startedAt: Date.now(), intent: currentTarget.intent });
    const contentBase64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
    handedToUpload = true;
    await uploadAudioPayload({
      filename: `coco-recording-${Date.now()}.m4a`,
      contentBase64,
      childId: currentTarget.childId,
      contextId: currentTarget.contextId,
      intent: currentTarget.intent,
      style: currentTarget.storyStyle,
      photoMessageIds: currentTarget.photoMessageIds,
    });
  } catch (error) {
    if (!(error instanceof Error && error.message === 'unauthorized') && !handedToUpload) {
      setBanner({ tone: 'error', message: `语音上传失败：${error instanceof Error ? error.message : 'unknown_error'}。可以直接重试上传。` });
    }
  } finally {
    setRecordingTarget(null);
    setIsUploadingAudio(false);
  }
}

export async function retryAudioUploadFlow({
  pendingAudioRetry,
  uploadAudioPayload,
  setIsUploadingAudio,
}: {
  pendingAudioRetry: PendingAudioRetry | null;
  uploadAudioPayload: (payload: PendingAudioRetry) => Promise<void>;
  onRecordingReady?: (recording: { uri: string; startedAt: number; intent: AudioIntent }) => void;
  setIsUploadingAudio: (value: boolean) => void;
}) {
  if (!pendingAudioRetry) return;
  setIsUploadingAudio(true);
  try {
    await uploadAudioPayload(pendingAudioRetry);
  } catch {
    // uploadAudioPayload already updates banner.
  } finally {
    setIsUploadingAudio(false);
  }
}
