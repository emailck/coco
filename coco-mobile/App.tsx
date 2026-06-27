import { createAudioPlayer, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { StatusBar } from 'expo-status-bar';
import { cacheDirectory, EncodingType, writeAsStringAsync } from 'expo-file-system/legacy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthForm, Banner, ConnectionCard, HeroCard, RecordingPanel } from './src/components/mobile-ui';
import { CaptureScreen, DetailScreen, LibraryScreen, SettingsScreen } from './src/components/workspace-screens';
import { useAuthSession } from './src/hooks/useAuthSession';
import { useContexts } from './src/hooks/useContexts';
import {
  retryAudioUploadFlow,
  startRecorderFlow,
  stopAndUploadRecorderFlow,
  uploadAudioPayloadFlow,
} from './src/hooks/useRecorderFlow';
import { DEFAULT_BACKEND_URL } from './src/lib/mobile-config';
import { DEFAULT_STORY_STYLE_PREFERENCE, loadStoryStylePreference, saveStoryStylePreference } from './src/lib/mobile-preferences';
import { getStoryStyleOption, getStoryStylePromptValue } from './src/lib/story-style';
import { styles } from './src/styles/mobileStyles';
import type {
  AudioIntent,
  BannerState,
  ComposerMode,
  GeneratedItem,
  PendingAudioRetry,
  RecordingTarget,
  ReviseResult,
  StoryStylePreference,
  UploadAudioResult,
  WorkspaceScreen,
} from './src/types';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const envBackendUrl = useMemo(() => (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_COCO_BACKEND_URL ? process.env.EXPO_PUBLIC_COCO_BACKEND_URL : DEFAULT_BACKEND_URL), []);

  const [workspaceScreen, setWorkspaceScreen] = useState<WorkspaceScreen>('capture');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<ComposerMode>('continue');
  const [childName, setChildName] = useState('可可');
  const [newIdea, setNewIdea] = useState('');
  const [continueText, setContinueText] = useState('');
  const [adjustText, setAdjustText] = useState('');
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [pendingThought, setPendingThought] = useState<{ text: string; startedAt: number } | null>(null);
  const [pendingVoice, setPendingVoice] = useState<{ uri: string; startedAt: number; intent: AudioIntent } | null>(null);
  const [isAdjustingText, setIsAdjustingText] = useState(false);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget | null>(null);
  const [pendingAudioRetry, setPendingAudioRetry] = useState<PendingAudioRetry | null>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [ttsStatusByGeneratedId, setTtsStatusByGeneratedId] = useState<Record<string, 'idle' | 'loading' | 'ready' | 'error'>>({});
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);
  const [storyStylePreference, setStoryStylePreference] = useState<StoryStylePreference>(DEFAULT_STORY_STYLE_PREFERENCE);
  const audioPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const ttsAudioUriByGeneratedId = useRef<Record<string, string>>({});
  const pendingAutoplayGeneratedIdRef = useRef<string | null>(null);
  const previousAuthUserIdRef = useRef<string | null>(null);
  const selectedStoryStyle = useMemo(() => getStoryStyleOption(storyStylePreference), [storyStylePreference]);

  const handleSessionReset = useCallback(() => {
    setPendingAudioRetry(null);
    setRecordingTarget(null);
    setWorkspaceScreen('capture');
    setIsDrawerOpen(false);
    setComposerMode('continue');
    setContinueText('');
    setAdjustText('');
    setNewIdea('');
    pendingAutoplayGeneratedIdRef.current = null;
    setPendingThought(null);
    setPendingVoice(null);
  }, []);

  const auth = useAuthSession({
    envBackendUrl,
    setBanner,
    onSessionReset: handleSessionReset,
  });

  const {
    authMode,
    setAuthMode,
    backendUrl,
    backendUrlDraft,
    setBackendUrlDraft,
    inviteCodeInput,
    setInviteCodeInput,
    registerAccountInput,
    setRegisterAccountInput,
    registerPasswordInput,
    setRegisterPasswordInput,
    loginAccountInput,
    setLoginAccountInput,
    loginPasswordInput,
    setLoginPasswordInput,
    authToken,
    refreshToken,
    authUser,
    isAuthenticating,
    isApplyingBackendUrl,
    hasLoadedBackendUrl,
    hasLoadedAuthSession,
    isRestoringSession,
    authorizedJson,
    handleRegister,
    handleLogin,
    handleLogout,
    updateDisplayName,
    applyBackendUrl,
  } = auth;

  const contextsState = useContexts({
    backendUrl,
    authToken,
    hasLoadedBackendUrl,
    hasLoadedAuthSession,
    authorizedJson,
    setBanner,
    workspaceScreen,
    setWorkspaceScreen,
  });

  const {
    contexts,
    selectedContextId,
    detail,
    isLoadingContexts,
    loadContexts,
    loadContextDetail,
    refreshAfterMutation,
    clearCurrentContext,
    resetContextsState,
  } = contextsState;

  useEffect(() => {
    if (!authToken) {
      resetContextsState();
    }
  }, [authToken, resetContextsState]);

  useEffect(() => {
    const previousAuthUserId = previousAuthUserIdRef.current;
    const nextAuthUserId = authUser?.id ?? null;
    previousAuthUserIdRef.current = nextAuthUserId;

    if (nextAuthUserId && previousAuthUserId !== nextAuthUserId) {
      setWorkspaceScreen('capture');
      setPendingAudioRetry(null);
    }
  }, [authUser?.id]);

  useEffect(() => {
    setDisplayNameDraft(authUser?.displayName || '');
  }, [authUser?.displayName]);

  useEffect(() => {
    async function restoreStoryStylePreference() {
      try {
        const next = await loadStoryStylePreference();
        setStoryStylePreference(next);
      } catch {
        setStoryStylePreference(DEFAULT_STORY_STYLE_PREFERENCE);
      }
    }

    void restoreStoryStylePreference();
  }, []);

  const latestGenerated = detail?.generatedItems?.[detail.generatedItems.length - 1] ?? null;
  const selectedSummary = selectedContextId ? contexts.find((item) => item.id === selectedContextId) ?? null : null;


  function getGeneratedSpeechText(item: GeneratedItem) {
    const questions = (item.parentQuestionsJson || []).slice(0, 2).map((question, index) => `问题${index + 1}：${question}`);
    return [item.title ? `标题：${item.title}` : null, item.microStory || item.sparkSummary, ...questions]
      .filter(Boolean)
      .join('。');
  }

  async function playAudioUri(uri: string) {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    });
    const player = audioPlayerRef.current ?? createAudioPlayer(null, { keepAudioSessionActive: true });
    audioPlayerRef.current = player;
    player.replace({ uri });
    player.play();
  }

  async function playPendingVoice(uri: string) {
    try {
      await playAudioUri(uri);
    } catch (error) {
      setBanner({ tone: 'warning', message: `语音播放失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    }
  }

  async function speakGeneratedItem(item: GeneratedItem, autoplay = false) {
    if (ttsStatusByGeneratedId[item.id] === 'loading') return;

    const cachedUri = ttsAudioUriByGeneratedId.current[item.id];
    if (cachedUri) {
      await playAudioUri(cachedUri);
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'ready' }));
      return;
    }

    setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'loading' }));
    try {
      const text = getGeneratedSpeechText(item);
      const tts = await authorizedJson<{
        ok: boolean;
        ttsStatus: 'success' | 'unavailable';
        audioBase64: string | null;
        format: string;
        voice: string;
        error?: string;
      }>('/media/tts', {
        method: 'POST',
        body: JSON.stringify({ generatedId: item.id, text }),
      });

      if (!tts.audioBase64 || tts.ttsStatus !== 'success') {
        throw new Error(tts.error || 'tts_unavailable');
      }

      const extension = tts.format || 'wav';
      const uri = `${cacheDirectory || ''}coco-tts-${item.id}.${extension}`;
      await writeAsStringAsync(uri, tts.audioBase64, { encoding: EncodingType.Base64 });
      ttsAudioUriByGeneratedId.current[item.id] = uri;
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'ready' }));
      await playAudioUri(uri);
    } catch (error) {
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'error' }));
      const message = `语音输出暂不可用：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({ tone: autoplay ? 'info' : 'warning', message });
    }
  }


  useEffect(() => {
    if (!latestGenerated?.id) return;
    if (pendingAutoplayGeneratedIdRef.current !== latestGenerated.id) return;
    pendingAutoplayGeneratedIdRef.current = null;
    void speakGeneratedItem(latestGenerated, true);
  }, [latestGenerated]);

  async function handleCreateText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再开始新的创作。' });
    const text = newIdea.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先输入一句话，或直接点击中间按钮录音。' });
    const style = getStoryStylePromptValue(storyStylePreference);
    setIsSubmittingText(true);
    setPendingThought({ text, startedAt: Date.now() });
    setNewIdea('');
    try {
      if (selectedContextId) {
        const appended = await authorizedJson<{ generatedId: string | null; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
          `/contexts/${encodeURIComponent(selectedContextId)}/messages`,
          { method: 'POST', body: JSON.stringify({ role: 'child', type: 'text', text, style }) },
        );
        setPendingAudioRetry(null);
        pendingAutoplayGeneratedIdRef.current = appended.commandApplied ? null : appended.generatedId;
        await refreshAfterMutation(
          selectedContextId,
          appended.commandApplied ? appended.commandMessage || '当前对话设置已经更新。' : `已继续输出，当前故事提供方：${appended.storyProvider || 'unknown'}`,
          appended.commandApplied ? 'info' : 'success',
        );
        return;
      }

      const created = await authorizedJson<{ contextId: string; generatedId: string | null; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        '/contexts',
        { method: 'POST', body: JSON.stringify({ childId: childName.trim() || '可可', text, style }) },
      );
      setPendingAudioRetry(null);
      pendingAutoplayGeneratedIdRef.current = created.commandApplied ? null : created.generatedId;
      await refreshAfterMutation(
        created.contextId,
        created.commandApplied ? created.commandMessage || '这条创作线的生成设置已经更新。' : `已输出新的结果，当前故事提供方：${created.storyProvider || 'unknown'}`,
        created.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      setNewIdea(text);
      setBanner({ tone: 'error', message: `发送失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setPendingThought(null);
      setIsSubmittingText(false);
    }
  }
  async function handleContinueText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再继续当前创作线。' });
    if (!selectedContextId) return void setBanner({ tone: 'warning', message: '先从创作线列表里选中一条，再继续。' });
    const text = continueText.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先写下新的补充，再继续这一条。' });
    const style = getStoryStylePromptValue(storyStylePreference);
    setIsSubmittingText(true);
    try {
      const appended = await authorizedJson<{ generatedId: string | null; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        `/contexts/${encodeURIComponent(selectedContextId)}/messages`,
        { method: 'POST', body: JSON.stringify({ role: 'child', type: 'text', text, style }) },
      );
      setContinueText('');
      setPendingAudioRetry(null);
      pendingAutoplayGeneratedIdRef.current = appended.commandApplied ? null : appended.generatedId;
      await refreshAfterMutation(
        selectedContextId,
        appended.commandApplied ? appended.commandMessage || '当前创作线设置已经更新。' : `这条创作线已经继续生长，当前故事提供方：${appended.storyProvider || 'unknown'}`,
        appended.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      setBanner({ tone: 'error', message: `文字续写失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setIsSubmittingText(false);
    }
  }

  async function handleAdjustText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再调整当前结果。' });
    if (!selectedContextId) return void setBanner({ tone: 'warning', message: '先选中一条创作线，再调整这版结果。' });
    const instruction = adjustText.trim();
    if (!instruction) return void setBanner({ tone: 'warning', message: '先说清楚这版结果想怎么改。' });
    const style = getStoryStylePromptValue(storyStylePreference);
    setIsAdjustingText(true);
    try {
      const revised = await authorizedJson<ReviseResult>(
        `/contexts/${encodeURIComponent(selectedContextId)}/revise`,
        { method: 'POST', body: JSON.stringify({ instruction, style }) },
      );
      setAdjustText('');
      pendingAutoplayGeneratedIdRef.current = revised.revisionApplied ? revised.generatedId : null;
      await refreshAfterMutation(
        selectedContextId,
        revised.revisionApplied ? `已经按要求重写这一版，当前故事提供方：${revised.storyProvider || 'unknown'}` : '结果调整请求已提交。',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      const message =
        error instanceof Error && error.message === 'no_generated_item_to_adjust'
          ? '这条创作线还没有可调整的结果，先继续生成一版故事。'
          : `文字调整失败：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsAdjustingText(false);
    }
  }

  async function handleSaveDisplayName() {
    if (!authUser) return;
    setIsSavingDisplayName(true);
    try {
      const nextUser = await updateDisplayName(displayNameDraft);
      setDisplayNameDraft(nextUser.displayName);
      setBanner({ tone: 'success', message: `昵称已更新为 ${nextUser.displayName}。` });
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'display_name_required'
          ? '昵称不能为空。'
          : error instanceof Error && error.message === 'display_name_invalid'
            ? '昵称长度需在 1 到 40 个字符之间。'
            : `保存昵称失败：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsSavingDisplayName(false);
    }
  }

  async function handleChangeStoryStylePreference(nextPreference: StoryStylePreference) {
    setStoryStylePreference(nextPreference);
    try {
      await saveStoryStylePreference(nextPreference);
      const nextStyle = getStoryStyleOption(nextPreference);
      setBanner({
        tone: 'success',
        message: nextStyle.promptStyle ? `故事风格已切换为「${nextStyle.label}」。` : '故事风格已恢复为默认自动判断。',
      });
    } catch (error) {
      setBanner({ tone: 'error', message: `保存故事风格失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    }
  }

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

  async function uploadAudioPayload(payload: PendingAudioRetry) {
    await uploadAudioPayloadFlow({
      hasAuth: Boolean(authToken),
      payload,
      authorizedUpload: (nextPayload) =>
        authorizedJson<UploadAudioResult>('/media/upload-audio', {
          method: 'POST',
          body: JSON.stringify({ ...nextPayload, role: 'child' }),
        }),
      onGenerated: (generatedId) => {
        pendingAutoplayGeneratedIdRef.current = generatedId;
      },
      onUploaded: () => {
        setPendingVoice(null);
        setPendingThought(null);
      },
      refreshAfterMutation,
      setPendingAudioRetry,
      setBanner,
    });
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

  function createTarget(): RecordingTarget {
    return {
      childId: childName.trim() || '可可',
      intent: 'continue',
      title: '新的语音创作',
      bannerMessage: '正在录音。停止后会直接创建一条新的语音创作线。',
      storyStyle: getStoryStylePromptValue(storyStylePreference),
    };
  }

  function continueTarget() {
    return detail
      ? {
          contextId: detail.session.id,
          childId: detail.session.childId,
          intent: 'continue' as AudioIntent,
          title: '继续当前创作线',
          bannerMessage: '正在为当前创作线录音。停止后会直接续写这一条。',
          storyStyle: getStoryStylePromptValue(storyStylePreference),
        }
      : null;
  }

  function adjustTarget() {
    return detail
      ? {
          contextId: detail.session.id,
          childId: detail.session.childId,
          intent: 'adjust' as AudioIntent,
          title: '调整当前结果',
          bannerMessage: '正在录音。停止后会把这段语音当作“怎么改这版结果”的要求。',
          storyStyle: getStoryStylePromptValue(storyStylePreference),
        }
      : null;
  }

  const currentContinueTarget = continueTarget();
  const currentAdjustTarget = adjustTarget();


  function renderAppHeader() {
    if (!authUser || workspaceScreen === 'settings') return null;

    return (
      <View style={styles.appHeaderFixed}>
        <Pressable style={styles.headerIconButton} onPress={() => { setBanner(null); setIsDrawerOpen(true); }}>
          <View style={styles.menuIconThin}>
            <View style={styles.menuIconThinLine} />
            <View style={styles.menuIconThinLine} />
            <View style={styles.menuIconThinLine} />
          </View>
        </Pressable>
        <Pressable style={styles.headerTitleButton} onPress={() => setWorkspaceScreen('capture')}>
          <Text style={styles.headerTitle}>coco</Text>
        </Pressable>
        <View style={styles.headerActions}>
          <Pressable style={styles.headerIconButton} onPress={() => setWorkspaceScreen('detail')}>
            <Text style={styles.headerIconText}>↗</Text>
          </Pressable>
          <Pressable style={styles.headerIconButton} onPress={() => setWorkspaceScreen('settings')}>
            <Text style={styles.headerIconText}>⋯</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  function renderCaptureScreen() {
    return (
      <CaptureScreen
        childName={childName}
        onChangeChildName={setChildName}
        newIdea={newIdea}
        onChangeNewIdea={setNewIdea}
        isSubmittingText={isSubmittingText}
        isRecording={recorderState.isRecording}
        isUploadingAudio={isUploadingAudio}
        recordingDurationMillis={recorderState.durationMillis}
        detail={detail}
        latestGenerated={latestGenerated}
        pendingThought={pendingThought}
        pendingVoice={pendingVoice}
        ttsStatusByGeneratedId={ttsStatusByGeneratedId}
        onReplayTts={(item) => void speakGeneratedItem(item)}
        onReplayPendingVoice={(uri) => void playPendingVoice(uri)}
        onNewConversation={() => {
          setBanner(null);
          clearCurrentContext();
          setNewIdea('');
          setPendingThought(null);
          setPendingVoice(null);
          pendingAutoplayGeneratedIdRef.current = null;
          setWorkspaceScreen('capture');
        }}
        selectedSummary={selectedSummary}
        onCreateText={() => void handleCreateText()}
        onGoDetail={() => setWorkspaceScreen('detail')}
        canContinueRecording={Boolean(currentContinueTarget)}
        onStartCreateRecording={() => void startRecording(createTarget())}
        onStartContinueRecording={() => currentContinueTarget ? void startRecording(currentContinueTarget) : undefined}
        onStopRecording={() => void stopAndUploadRecording()}
        onCancelRecording={() => void cancelRecording()}
      />
    );
  }

  function renderDrawer() {
    if (!authUser || !isDrawerOpen) return null;

    return (
      <View style={styles.drawerOverlay}>
        <View style={styles.drawerPanel}>
          <Text style={styles.drawerBrand}>coco</Text>
          <Pressable style={styles.drawerAction} onPress={() => { setBanner(null); setWorkspaceScreen('capture'); clearCurrentContext(); setNewIdea(''); setIsDrawerOpen(false); }}>
            <Text style={styles.drawerActionIcon}>✎</Text><Text style={styles.drawerActionText}>发起新对话</Text>
          </Pressable>
          <Pressable style={styles.drawerAction} onPress={() => { setBanner(null); setWorkspaceScreen('library'); setIsDrawerOpen(false); }}>
            <Text style={styles.drawerActionIcon}>⌕</Text><Text style={styles.drawerActionText}>搜索对话内容</Text>
          </Pressable>
          <Pressable style={styles.drawerAction} onPress={() => { setBanner(null); setWorkspaceScreen('library'); setIsDrawerOpen(false); }}>
            <Text style={styles.drawerActionIcon}>⌘</Text><Text style={styles.drawerActionText}>内容库</Text>
          </Pressable>
          <Text style={styles.drawerSectionTitle}>笔记本</Text>
          <Pressable style={styles.drawerAction} onPress={() => { setBanner(null); setWorkspaceScreen('capture'); clearCurrentContext(); setNewIdea(''); setIsDrawerOpen(false); }}>
            <Text style={styles.drawerActionIcon}>＋</Text><Text style={styles.drawerActionText}>新建笔记本</Text>
          </Pressable>
          <Text style={styles.drawerSectionTitle}>最近</Text>
          {contexts.slice(0, 3).map((item, index) => (
            <Pressable
              key={item.id}
              style={[styles.drawerRecentItem, index === 0 ? styles.drawerRecentItemActive : null]}
              onPress={() => void loadContextDetail(item.id).then((loaded) => { setBanner(null); if (loaded) setWorkspaceScreen('capture'); setIsDrawerOpen(false); })}
            >
              <Text style={styles.drawerRecentText} numberOfLines={1}>{item.title || '未命名创作'}</Text>
            </Pressable>
          ))}
          <View style={styles.drawerFooter}>
            <View style={styles.drawerAvatar}><Text style={styles.drawerAvatarText}>{(authUser.displayName || 'c').slice(0, 1).toLowerCase()}</Text></View>
            <Text style={styles.drawerUserName} numberOfLines={1}>{authUser.displayName}</Text>
            <Pressable style={styles.drawerGear} onPress={() => { setBanner(null); setWorkspaceScreen('settings'); setIsDrawerOpen(false); }}><Text style={styles.drawerGearText}>⚙</Text></Pressable>
          </View>
        </View>
        <Pressable style={styles.drawerScrim} onPress={() => { setBanner(null); setIsDrawerOpen(false); }} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
        {renderAppHeader()}
        {authUser && workspaceScreen === 'capture' ? (
          <View style={styles.captureScreenShell}>
            {banner && !isDrawerOpen ? <Banner banner={banner} /> : null}
            {renderCaptureScreen()}
          </View>
        ) : (
        <ScrollView key={workspaceScreen} contentContainerStyle={[styles.scrollContent, authUser && workspaceScreen !== 'settings' ? styles.scrollContentWithFixedHeader : null, !isRestoringSession && !authUser ? styles.scrollContentAuth : null]}>
          {isRestoringSession ? (
            <>
              <Banner banner={banner} />
              <View style={styles.cardDark}>
                <Text style={styles.cardTitleLight}>正在恢复设备上的登录状态</Text>
                <Text style={styles.helperTextLight}>会先读取保存过的 backend 地址、access token 和 refresh token，再决定进入哪个工作区。</Text>
              </View>
            </>
          ) : authUser ? (
            <>
              {banner && workspaceScreen !== 'capture' && !isDrawerOpen ? <Banner banner={banner} /> : null}
              {workspaceScreen !== 'capture' ? (
                <RecordingPanel
                  isRecording={recorderState.isRecording}
                  durationMillis={recorderState.durationMillis}
                  isUploadingAudio={isUploadingAudio}
                  pendingAudioRetry={pendingAudioRetry}
                  recordingTarget={recordingTarget}
                  onPrimaryPress={() => (recorderState.isRecording ? void stopAndUploadRecording() : void handleRetryAudioUpload())}
                />
              ) : null}
              {workspaceScreen === 'capture' ? renderCaptureScreen() : null}
              {workspaceScreen === 'library' ? (
                <LibraryScreen
                  contexts={contexts}
                  selectedContextId={selectedContextId}
                  isLoadingContexts={isLoadingContexts}
                  onRefresh={() => void loadContexts()}
                  onSelectContext={(contextId) => void loadContextDetail(contextId).then((loaded) => loaded && setWorkspaceScreen('detail'))}
                  onGoCapture={() => setWorkspaceScreen('capture')}
                />
              ) : null}
              {workspaceScreen === 'detail' ? (
                <DetailScreen
                  detail={detail}
                  latestGenerated={latestGenerated}
                  composerMode={composerMode}
                  onChangeComposerMode={setComposerMode}
                  continueText={continueText}
                  onChangeContinueText={setContinueText}
                  adjustText={adjustText}
                  onChangeAdjustText={setAdjustText}
                  isSubmittingText={isSubmittingText}
                  isAdjustingText={isAdjustingText}
                  canContinueRecording={Boolean(currentContinueTarget)}
                  canAdjustRecording={Boolean(currentAdjustTarget)}
                  onContinueText={() => void handleContinueText()}
                  onAdjustText={() => void handleAdjustText()}
                  onStartContinueRecording={() => currentContinueTarget ? void startRecording(currentContinueTarget) : undefined}
                  onStartAdjustRecording={() => currentAdjustTarget ? void startRecording(currentAdjustTarget) : undefined}
                  onGoLibrary={() => setWorkspaceScreen('library')}
                />
              ) : null}
              {workspaceScreen === 'settings' ? (
                <SettingsScreen
                  authUser={authUser}
                  displayNameDraft={displayNameDraft}
                  onChangeDisplayNameDraft={setDisplayNameDraft}
                  isSavingDisplayName={isSavingDisplayName}
                  onSaveDisplayName={() => void handleSaveDisplayName()}
                  storyStylePreference={storyStylePreference}
                  selectedStoryStyleLabel={selectedStoryStyle.label}
                  onChangeStoryStylePreference={(value) => void handleChangeStoryStylePreference(value)}
                  backendUrlDraft={backendUrlDraft}
                  onChangeBackendUrlDraft={setBackendUrlDraft}
                  backendUrl={backendUrl}
                  isApplyingBackendUrl={isApplyingBackendUrl}
                  onApplyBackendUrl={() => void applyBackendUrl()}
                  onLogout={() => void handleLogout()}
                  onBack={() => setWorkspaceScreen('capture')}
                />
              ) : null}
            </>
          ) : (
            <>
              <HeroCard authUser={authUser} authMode={authMode} contextsLength={contexts.length} hasDetail={Boolean(detail)} />
              <Banner banner={banner} />
              <AuthForm
                authMode={authMode}
                inviteCodeInput={inviteCodeInput}
                onChangeInviteCodeInput={setInviteCodeInput}
                registerAccountInput={registerAccountInput}
                onChangeRegisterAccountInput={setRegisterAccountInput}
                registerPasswordInput={registerPasswordInput}
                onChangeRegisterPasswordInput={setRegisterPasswordInput}
                loginAccountInput={loginAccountInput}
                onChangeLoginAccountInput={setLoginAccountInput}
                loginPasswordInput={loginPasswordInput}
                onChangeLoginPasswordInput={setLoginPasswordInput}
                isAuthenticating={isAuthenticating}
                onRegister={() => void handleRegister()}
                onLogin={() => void handleLogin()}
                onSwitchMode={setAuthMode}
              />
              <ConnectionCard
                backendUrlDraft={backendUrlDraft}
                onChangeBackendUrlDraft={setBackendUrlDraft}
                backendUrl={backendUrl}
                isApplyingBackendUrl={isApplyingBackendUrl}
                onApplyBackendUrl={() => void applyBackendUrl()}
              />
            </>
          )}
        </ScrollView>
        )}
        {renderDrawer()}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
