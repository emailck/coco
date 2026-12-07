import { RecordingPresets, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { errorMessage, isUnauthorized } from '../lib/errors';
import { backendNdjson } from '../lib/mobile-backend';
import { applyStoryStreamEvent, createStreamingPlaceholder } from '../lib/story-stream';
import { getStoryStylePromptValue } from '../lib/story-style';
import type {
  AudioIntent,
  AuthorizedJson,
  BannerTone,
  ContextDetail,
  PendingAudioRetry,
  PendingThought,
  PendingVoice,
  RecordingTarget,
  ReviseResult,
  SelectedPhoto,
  SetBanner,
  StoryStreamData,
  StoryStreamDone,
  StoryStylePreference,
  StreamingGeneratedItem,
  UploadAudioResult,
  UploadImageResult,
} from '../types';
import {
  retryAudioUploadFlow,
  startRecorderFlow,
  stopAndUploadRecorderFlow,
  uploadAudioPayloadFlow,
} from './useRecorderFlow';
import type { useStoryPlayback } from './useStoryPlayback';

const DEFAULT_CHILD_NAME = '可可';

type StoryPlayback = Pick<
  ReturnType<typeof useStoryPlayback>,
  'synthesizeAndPlaySentence' | 'resetStreamingAudio' | 'attachStreamingAudio' | 'setPendingAutoplay' | 'stopPlayback'
>;

type StreamEvent<T> = { event?: string; data?: T; error?: string };

/**
 * 孩子的创作输入：文字新建/续写、结果调整、照片辅助、录音上传，以及流式生成的过程态。
 *
 * 续写（文字与语音）走 NDJSON 流式接口，收到一句就展示并排队 TTS；
 * 新建文字创作与结果调整走普通接口，完成后由 playback 的 pendingAutoplay 自动播报。
 */
export function useStoryCreation({
  authToken,
  backendUrl,
  authorizedJson,
  setBanner,
  selectedContextId,
  detail,
  refreshAfterMutation,
  clearCurrentContext,
  storyStylePreference,
  playback,
  invalidateParentInsights,
}: {
  authToken: string | null;
  backendUrl: string;
  authorizedJson: AuthorizedJson;
  setBanner: SetBanner;
  selectedContextId: string | null;
  detail: ContextDetail | null;
  refreshAfterMutation: (targetContextId: string, successMessage: string, tone?: BannerTone) => Promise<void>;
  clearCurrentContext: () => void;
  storyStylePreference: StoryStylePreference;
  playback: StoryPlayback;
  /** 产生新内容后让家长端洞察缓存失效 */
  invalidateParentInsights: () => void;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [childName, setChildName] = useState(DEFAULT_CHILD_NAME);
  const [newIdea, setNewIdea] = useState('');
  const [continueText, setContinueText] = useState('');
  const [adjustText, setAdjustText] = useState('');
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [isAdjustingText, setIsAdjustingText] = useState(false);
  const [pendingThought, setPendingThought] = useState<PendingThought | null>(null);
  const [pendingVoice, setPendingVoice] = useState<PendingVoice | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedPhoto | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [streamingGenerated, setStreamingGenerated] = useState<StreamingGeneratedItem | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget | null>(null);
  const [pendingAudioRetry, setPendingAudioRetry] = useState<PendingAudioRetry | null>(null);

  const resolvedChildId = () => childName.trim() || DEFAULT_CHILD_NAME;
  const currentStyle = () => getStoryStylePromptValue(storyStylePreference);
  const getSelectedPhotoMessageIds = () => (selectedPhoto?.messageId ? [selectedPhoto.messageId] : []);

  /** 流式故事事件：更新占位卡片，句子同时送去逐句 TTS */
  function handleStoryEvent(storyEvent: StoryStreamData) {
    if (storyEvent.type === 'done') return;
    if (storyEvent.type === 'reset') {
      // 服务端换备用 provider 重新生成：清空卡片与半截朗读，避免新旧内容拼接重复
      playback.stopPlayback();
      playback.resetStreamingAudio();
      setStreamingGenerated(createStreamingPlaceholder('正在生成…'));
      return;
    }
    setStreamingGenerated((current) => applyStoryStreamEvent(current, storyEvent));
    if (storyEvent.type === 'sentence') {
      void playback.synthesizeAndPlaySentence(storyEvent.text);
    }
  }

  /**
   * 流在生成完成（done 事件）之前中断：故事没有落库，占位卡片也会移除，
   * 所以停掉排队中的逐句朗读并丢弃半截音频，避免"卡片没了还在念"。
   * 若 done 已收到、只是后续刷新失败，故事已保存，不应打断朗读。
   */
  function abortIncompleteStream(streamCompleted: boolean) {
    setStreamingGenerated(null);
    if (streamCompleted) return;
    playback.stopPlayback();
    playback.resetStreamingAudio();
  }

  // ───────────── 文字 ─────────────

  async function streamContinueText(targetContextId: string, text: string, style: string | null, photoMessageIds: string[] = []) {
    invalidateParentInsights();
    let doneProvider: StoryStreamDone['storyProvider'] | null = null;
    let doneGeneratedId: string | null = null;
    playback.resetStreamingAudio();
    setStreamingGenerated(createStreamingPlaceholder('正在生成…'));

    try {
      await backendNdjson(
        backendUrl,
        `/contexts/${encodeURIComponent(targetContextId)}/messages/stream`,
        { method: 'POST', body: JSON.stringify({ role: 'child', type: 'text', text, style, photoMessageIds }) },
        authToken,
        (rawEvent) => {
          const event = rawEvent as StreamEvent<StoryStreamData | StoryStreamDone>;
          if (event.event === 'story' && event.data) {
            handleStoryEvent(event.data as StoryStreamData);
          }
          if (event.event === 'done' && event.data) {
            const doneData = event.data as StoryStreamDone;
            doneProvider = doneData.storyProvider;
            doneGeneratedId = doneData.generatedId;
          }
          if (event.event === 'error') {
            throw new Error(event.error || 'stream_failed');
          }
        },
      );

      playback.attachStreamingAudio(doneGeneratedId);
      // 成功时先刷新详情再移除占位卡片，避免正文闪空
      await refreshAfterMutation(targetContextId, `已逐句输出，当前故事提供方：${doneProvider || 'unknown'}`, 'success');
    } catch (error) {
      // 失败时移除占位卡片，否则"正在生成…"会残留到下一次生成；错误交给调用方提示
      abortIncompleteStream(Boolean(doneGeneratedId));
      throw error;
    }
    setStreamingGenerated(null);
    playback.setPendingAutoplay(null);
  }

  async function handleCreateText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再开始新的创作。' });
    const text = newIdea.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先输入一句话，或直接点击中间按钮录音。' });
    const style = currentStyle();
    const photoMessageIds = getSelectedPhotoMessageIds();
    setIsSubmittingText(true);
    setPendingThought({ text, startedAt: Date.now() });
    setNewIdea('');
    try {
      // 已有创作线（或照片已建出创作线）时直接流式续写，否则新建
      const targetContextId = selectedContextId || selectedPhoto?.contextId || null;
      if (targetContextId) {
        setPendingAudioRetry(null);
        await streamContinueText(targetContextId, text, style, photoMessageIds);
        setSelectedPhoto(null);
        return;
      }

      const created = await authorizedJson<{ contextId: string; generatedId: string | null; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        '/contexts',
        { method: 'POST', body: JSON.stringify({ childId: resolvedChildId(), text, style }) },
      );
      setPendingAudioRetry(null);
      setSelectedPhoto(null);
      invalidateParentInsights();
      playback.setPendingAutoplay(created.commandApplied ? null : created.generatedId);
      await refreshAfterMutation(
        created.contextId,
        created.commandApplied ? created.commandMessage || '这条创作线的生成设置已经更新。' : `已输出新的结果，当前故事提供方：${created.storyProvider || 'unknown'}`,
        created.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (isUnauthorized(error)) return;
      setNewIdea(text);
      setBanner({ tone: 'error', message: `发送失败：${errorMessage(error)}` });
    } finally {
      setPendingThought(null);
      setIsSubmittingText(false);
    }
  }

  async function handleContinueText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再继续当前创作线。' });
    const targetContextId = selectedContextId || selectedPhoto?.contextId || null;
    if (!targetContextId) return void setBanner({ tone: 'warning', message: '先从创作线列表里选中一条，再继续。' });
    const text = continueText.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先写下新的补充，再继续这一条。' });
    const style = currentStyle();
    const photoMessageIds = getSelectedPhotoMessageIds();
    setIsSubmittingText(true);
    try {
      setContinueText('');
      setPendingAudioRetry(null);
      await streamContinueText(targetContextId, text, style, photoMessageIds);
      setSelectedPhoto(null);
    } catch (error) {
      if (isUnauthorized(error)) return;
      setBanner({ tone: 'error', message: `文字续写失败：${errorMessage(error)}` });
    } finally {
      setIsSubmittingText(false);
    }
  }

  async function handleAdjustText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再调整当前结果。' });
    if (!selectedContextId) return void setBanner({ tone: 'warning', message: '先选中一条创作线，再调整这版结果。' });
    const instruction = adjustText.trim();
    if (!instruction) return void setBanner({ tone: 'warning', message: '先说清楚这版结果想怎么改。' });
    const style = currentStyle();
    setIsAdjustingText(true);
    try {
      const revised = await authorizedJson<ReviseResult>(
        `/contexts/${encodeURIComponent(selectedContextId)}/revise`,
        { method: 'POST', body: JSON.stringify({ instruction, style }) },
      );
      setAdjustText('');
      playback.setPendingAutoplay(revised.revisionApplied ? revised.generatedId : null);
      await refreshAfterMutation(
        selectedContextId,
        revised.revisionApplied ? `已经按要求重写这一版，当前故事提供方：${revised.storyProvider || 'unknown'}` : '结果调整请求已提交。',
      );
    } catch (error) {
      if (isUnauthorized(error)) return;
      const message =
        error instanceof Error && error.message === 'no_generated_item_to_adjust'
          ? '这条创作线还没有可调整的结果，先继续生成一版故事。'
          : `文字调整失败：${errorMessage(error)}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsAdjustingText(false);
    }
  }

  // ───────────── 照片 ─────────────

  /** 先上传照片拿到 messageId，下一条文字/语音续写时一并带上，由后端视觉模型结合生成 */
  async function handlePickPhoto() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再添加照片。' });

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setBanner({ tone: 'warning', message: '相册权限未开启。请允许访问照片，或先改用文字/语音。' });
        return;
      }

      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.82,
        base64: false,
      });
      if (picked.canceled || !picked.assets[0]?.uri) return;

      const asset = picked.assets[0];
      const uri = asset.uri;
      const filename = asset.fileName || `coco-photo-${Date.now()}.jpg`;
      const mimeType = asset.mimeType || (filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      setSelectedPhoto({ uri, mimeType });
      setIsUploadingPhoto(true);

      const contentBase64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
      const uploaded = await authorizedJson<UploadImageResult>('/media/upload-image', {
        method: 'POST',
        body: JSON.stringify({
          filename,
          contentBase64,
          mimeType,
          childId: resolvedChildId(),
          contextId: selectedContextId || undefined,
          role: 'child',
        }),
      });

      setSelectedPhoto({ uri, messageId: uploaded.messageId, contextId: uploaded.contextId, mimeType: uploaded.mimeType });
      await refreshAfterMutation(uploaded.contextId, '照片已添加。现在输入一句文字或录一段语音，coco 会结合照片生成故事。', 'info');
    } catch (error) {
      if (isUnauthorized(error)) return;
      setSelectedPhoto(null);
      setBanner({ tone: 'error', message: `添加照片失败：${errorMessage(error)}` });
    } finally {
      setIsUploadingPhoto(false);
    }
  }

  // ───────────── 语音 ─────────────

  async function startRecording(target: RecordingTarget) {
    await startRecorderFlow({
      hasAuth: Boolean(authToken),
      isRecording: recorderState.isRecording,
      isUploadingAudio,
      recorder,
      target,
      setRecordingTarget,
      setBanner,
    });
  }

  /** 续写走流式接口；调整走普通上传接口，完成后自动播报 */
  async function uploadAudioPayload(payload: PendingAudioRetry) {
    if (payload.intent === 'continue') {
      await streamUploadAudioPayload(payload);
      return;
    }

    await uploadAudioPayloadFlow({
      hasAuth: Boolean(authToken),
      payload,
      authorizedUpload: (nextPayload) =>
        authorizedJson<UploadAudioResult>('/media/upload-audio', {
          method: 'POST',
          body: JSON.stringify({ ...nextPayload, role: 'child' }),
        }),
      onGenerated: (generatedId) => playback.setPendingAutoplay(generatedId),
      onUploaded: () => {
        invalidateParentInsights();
        setSelectedPhoto(null);
        setPendingVoice(null);
        setPendingThought(null);
      },
      refreshAfterMutation,
      setPendingAudioRetry,
      setBanner,
    });
  }

  async function streamUploadAudioPayload(payload: PendingAudioRetry) {
    if (!authToken) throw new Error('unauthorized');

    const donePayloadRef: { current: UploadAudioResult | null } = { current: null };
    playback.resetStreamingAudio();
    setPendingAudioRetry(null);
    setStreamingGenerated(null);

    try {
      await backendNdjson(
        backendUrl,
        '/media/upload-audio/stream',
        { method: 'POST', body: JSON.stringify({ ...payload, role: 'child' }) },
        authToken,
        (rawEvent) => {
          const event = rawEvent as StreamEvent<(StoryStreamData | StoryStreamDone | UploadAudioResult) & { transcript?: string | null }>;
          // 转写先到：把孩子说的话先显示在聊天区
          if (event.event === 'transcript' && event.data) {
            const transcript = event.data.transcript?.trim();
            if (transcript) {
              setPendingThought({ text: transcript, startedAt: Date.now() });
            }
          }
          if (event.event === 'story' && event.data) {
            handleStoryEvent(event.data as StoryStreamData);
          }
          if (event.event === 'done' && event.data) {
            donePayloadRef.current = event.data as UploadAudioResult;
          }
          if (event.event === 'error') {
            throw new Error(event.error || 'upload_audio_stream_failed');
          }
        },
      );

      const donePayload = donePayloadRef.current;
      if (!donePayload?.contextId) {
        throw new Error('missing_stream_done');
      }

      invalidateParentInsights();
      await refreshAfterMutation(
        donePayload.contextId,
        `语音已逐句输出。转写=${donePayload.transcriptionStatus}${donePayload.transcriptionProvider ? `(${donePayload.transcriptionProvider})` : ''}，生成=${donePayload.storyStatus}${donePayload.storyProvider ? `(${donePayload.storyProvider})` : ''}。`,
        donePayload.storyStatus === 'generated' ? 'success' : 'warning',
      );
      playback.attachStreamingAudio(donePayload.generatedId);
      playback.setPendingAutoplay(null);
      setSelectedPhoto(null);
      setPendingVoice(null);
      setPendingThought(null);
      setStreamingGenerated(null);
    } catch (error) {
      // 保留录音，横幅上的主按钮可直接重试上传
      setPendingAudioRetry(payload);
      abortIncompleteStream(Boolean(donePayloadRef.current?.contextId));
      setBanner({
        tone: 'error',
        message: `语音流式处理失败：${errorMessage(error)}。当前录音已保留，可以直接重试上传。`,
      });
      throw error;
    }
  }

  async function stopAndUploadRecording() {
    await stopAndUploadRecorderFlow({
      recorder,
      recordingTarget,
      defaultChildName: childName,
      uploadAudioPayload,
      onRecordingReady: (recording) => {
        setPendingVoice(recording);
        setPendingThought({
          text: recording.intent === 'adjust' ? '语音调整已发送' : '语音已发送',
          startedAt: recording.startedAt,
        });
      },
      setIsUploadingAudio,
      setRecordingTarget,
      setBanner,
    });
  }

  async function cancelRecording() {
    if (!recorderState.isRecording) return;
    try {
      await recorder.stop();
    } catch {
      // The recorder may already be stopping; either way this action means discard.
    } finally {
      setRecordingTarget(null);
      setIsUploadingAudio(false);
      setBanner(null);
    }
  }

  async function handleRetryAudioUpload() {
    await retryAudioUploadFlow({
      pendingAudioRetry,
      uploadAudioPayload,
      setIsUploadingAudio,
    });
  }

  // ───────────── 录音目标 ─────────────

  const createRecordingTarget: RecordingTarget = {
    childId: resolvedChildId(),
    intent: 'continue',
    title: '新的语音创作',
    bannerMessage: '正在录音。停止后会直接创建一条新的语音创作线。',
    storyStyle: currentStyle(),
    photoMessageIds: getSelectedPhotoMessageIds(),
  };

  const photoContextId = selectedPhoto?.contextId;
  const continueRecordingTarget: RecordingTarget | null =
    detail || photoContextId
      ? {
          contextId: detail?.session.id || photoContextId,
          childId: detail?.session.childId || resolvedChildId(),
          intent: 'continue' as AudioIntent,
          title: '继续当前创作线',
          bannerMessage: '正在为当前创作线录音。停止后会直接续写这一条。',
          storyStyle: currentStyle(),
          photoMessageIds: getSelectedPhotoMessageIds(),
        }
      : null;

  const adjustRecordingTarget: RecordingTarget | null = detail
    ? {
        contextId: detail.session.id,
        childId: detail.session.childId,
        intent: 'adjust' as AudioIntent,
        title: '调整当前结果',
        bannerMessage: '正在录音。停止后会把这段语音当作“怎么改这版结果”的要求。',
        storyStyle: currentStyle(),
        photoMessageIds: getSelectedPhotoMessageIds(),
      }
    : null;

  // ───────────── 重置 ─────────────

  /** 聊天页“新对话”：清掉当前创作线和所有进行中的输入展示 */
  function startNewConversation() {
    setBanner(null);
    clearCurrentContext();
    setNewIdea('');
    setSelectedPhoto(null);
    setPendingThought(null);
    setPendingVoice(null);
    setStreamingGenerated(null);
    playback.setPendingAutoplay(null);
  }

  /** 切换账号时丢弃上一位用户的待重试录音和照片 */
  function discardPendingMedia() {
    setPendingAudioRetry(null);
    setSelectedPhoto(null);
  }

  /** 登录态失效时清空全部创作输入 */
  function resetCreationState() {
    setPendingAudioRetry(null);
    setRecordingTarget(null);
    setContinueText('');
    setAdjustText('');
    setNewIdea('');
    setSelectedPhoto(null);
    playback.setPendingAutoplay(null);
    setPendingThought(null);
    setPendingVoice(null);
    setStreamingGenerated(null);
    playback.resetStreamingAudio();
  }

  return {
    recorderState,
    childName,
    setChildName,
    newIdea,
    setNewIdea,
    continueText,
    setContinueText,
    adjustText,
    setAdjustText,
    isSubmittingText,
    isAdjustingText,
    pendingThought,
    pendingVoice,
    selectedPhoto,
    setSelectedPhoto,
    isUploadingPhoto,
    streamingGenerated,
    isUploadingAudio,
    recordingTarget,
    pendingAudioRetry,
    createRecordingTarget,
    continueRecordingTarget,
    adjustRecordingTarget,
    handleCreateText,
    handleContinueText,
    handleAdjustText,
    handlePickPhoto,
    startRecording,
    stopAndUploadRecording,
    cancelRecording,
    handleRetryAudioUpload,
    startNewConversation,
    discardPendingMedia,
    resetCreationState,
  };
}
