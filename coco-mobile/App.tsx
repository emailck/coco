import { RecordingPresets, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { AuthForm, Banner, ConnectionCard, HeroCard, RecordingPanel, WorkspaceTabs } from './src/components/mobile-ui';
import { CaptureScreen, DetailScreen, LibraryScreen } from './src/components/workspace-screens';
import { useAuthSession } from './src/hooks/useAuthSession';
import { useContexts } from './src/hooks/useContexts';
import {
  retryAudioUploadFlow,
  startRecorderFlow,
  stopAndUploadRecorderFlow,
  uploadAudioPayloadFlow,
} from './src/hooks/useRecorderFlow';
import { DEFAULT_BACKEND_URL } from './src/lib/mobile-config';
import { styles } from './src/styles/mobileStyles';
import type {
  AudioIntent,
  BannerState,
  ComposerMode,
  PendingAudioRetry,
  RecordingTarget,
  ReviseResult,
  UploadAudioResult,
  WorkspaceScreen,
} from './src/types';

export default function App() {
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const envBackendUrl = typeof process !== 'undefined' && process.env.EXPO_PUBLIC_COCO_BACKEND_URL ? process.env.EXPO_PUBLIC_COCO_BACKEND_URL : DEFAULT_BACKEND_URL;

  const [workspaceScreen, setWorkspaceScreen] = useState<WorkspaceScreen>('capture');
  const [composerMode, setComposerMode] = useState<ComposerMode>('continue');
  const [childName, setChildName] = useState('可可');
  const [newIdea, setNewIdea] = useState('');
  const [continueText, setContinueText] = useState('');
  const [adjustText, setAdjustText] = useState('');
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [isAdjustingText, setIsAdjustingText] = useState(false);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget | null>(null);
  const [pendingAudioRetry, setPendingAudioRetry] = useState<PendingAudioRetry | null>(null);
  const [banner, setBanner] = useState<BannerState>({ tone: 'info', message: '移动端已切换到更适合手机的工作流：收灵感、选创作线、处理当前结果。' });

  const auth = useAuthSession({
    envBackendUrl,
    setBanner,
    onSessionReset: () => {
      setPendingAudioRetry(null);
      setRecordingTarget(null);
      setWorkspaceScreen('capture');
      setComposerMode('continue');
      setContinueText('');
      setAdjustText('');
      setNewIdea('');
    },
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
    resetContextsState,
  } = contextsState;

  useEffect(() => {
    if (!authToken) {
      resetContextsState();
    }
  }, [authToken, resetContextsState]);

  useEffect(() => {
    if (authUser) {
      setWorkspaceScreen('capture');
      setPendingAudioRetry(null);
    }
  }, [authUser]);

  const latestGenerated = detail?.generatedItems?.[0] ?? null;
  const selectedSummary = selectedContextId ? contexts.find((item) => item.id === selectedContextId) ?? null : null;

  async function handleCreateText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再开始新的创作。' });
    const text = newIdea.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先写下一句刚刚冒出来的灵感。' });
    setIsSubmittingText(true);
    try {
      const created = await authorizedJson<{ contextId: string; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        '/contexts',
        { method: 'POST', body: JSON.stringify({ childId: childName.trim() || '可可', text }) },
      );
      setNewIdea('');
      setPendingAudioRetry(null);
      await refreshAfterMutation(
        created.contextId,
        created.commandApplied ? created.commandMessage || '这条创作线的生成设置已经更新。' : `新的创作线已经长出来，当前故事提供方：${created.storyProvider || 'unknown'}`,
        created.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      setBanner({ tone: 'error', message: `创建文字创作失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setIsSubmittingText(false);
    }
  }

  async function handleContinueText() {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再继续当前创作线。' });
    if (!selectedContextId) return void setBanner({ tone: 'warning', message: '先从创作线列表里选中一条，再继续。' });
    const text = continueText.trim();
    if (!text) return void setBanner({ tone: 'warning', message: '先写下新的补充，再继续这一条。' });
    setIsSubmittingText(true);
    try {
      const appended = await authorizedJson<{ storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        `/contexts/${encodeURIComponent(selectedContextId)}/messages`,
        { method: 'POST', body: JSON.stringify({ role: 'child', type: 'text', text }) },
      );
      setContinueText('');
      setPendingAudioRetry(null);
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
    setIsAdjustingText(true);
    try {
      const revised = await authorizedJson<ReviseResult>(
        `/contexts/${encodeURIComponent(selectedContextId)}/revise`,
        { method: 'POST', body: JSON.stringify({ instruction }) },
      );
      setAdjustText('');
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
      setIsUploadingAudio,
      setRecordingTarget,
      setBanner,
    });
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
        }
      : null;
  }

  const currentContinueTarget = continueTarget();
  const currentAdjustTarget = adjustTarget();

  return (
    <SafeAreaView style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
      <StatusBar style={!isRestoringSession && !authUser ? 'dark' : 'light'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
        <ScrollView contentContainerStyle={[styles.scrollContent, !isRestoringSession && !authUser ? styles.scrollContentAuth : null]}>
          <HeroCard authUser={authUser} authMode={authMode} contextsLength={contexts.length} hasDetail={Boolean(detail)} />
          <Banner banner={banner} />
          <RecordingPanel
            isRecording={recorderState.isRecording}
            durationMillis={recorderState.durationMillis}
            isUploadingAudio={isUploadingAudio}
            pendingAudioRetry={pendingAudioRetry}
            recordingTarget={recordingTarget}
            onPrimaryPress={() => (recorderState.isRecording ? void stopAndUploadRecording() : void handleRetryAudioUpload())}
          />
          {isRestoringSession ? (
            <View style={styles.cardDark}>
              <Text style={styles.cardTitleLight}>正在恢复设备上的登录状态</Text>
              <Text style={styles.helperTextLight}>会先读取保存过的 backend 地址、access token 和 refresh token，再决定进入哪个工作区。</Text>
            </View>
          ) : authUser ? (
            <>
              <View style={styles.profileStrip}>
                <View>
                  <Text style={styles.profileName}>{authUser.displayName}</Text>
                  <Text style={styles.profileMeta}>
                    {selectedSummary
                      ? `当前焦点：${selectedSummary.title || '未命名创作'}`
                      : authUser.account
                        ? `账号：${authUser.account}`
                        : '当前还没有选中的创作线'}
                  </Text>
                </View>
                <Pressable style={styles.chipButton} onPress={() => void handleLogout()}><Text style={styles.chipButtonText}>退出</Text></Pressable>
              </View>
              <WorkspaceTabs workspaceScreen={workspaceScreen} onChange={setWorkspaceScreen} />
              {workspaceScreen === 'capture' ? (
                <CaptureScreen
                  childName={childName}
                  onChangeChildName={setChildName}
                  newIdea={newIdea}
                  onChangeNewIdea={setNewIdea}
                  isSubmittingText={isSubmittingText}
                  selectedSummary={selectedSummary}
                  onCreateText={() => void handleCreateText()}
                  onGoDetail={() => setWorkspaceScreen('detail')}
                  canContinueRecording={Boolean(currentContinueTarget)}
                  onStartCreateRecording={() => void startRecording(createTarget())}
                  onStartContinueRecording={() => currentContinueTarget ? void startRecording(currentContinueTarget) : undefined}
                  backendUrlDraft={backendUrlDraft}
                  onChangeBackendUrlDraft={setBackendUrlDraft}
                  backendUrl={backendUrl}
                  isApplyingBackendUrl={isApplyingBackendUrl}
                  onApplyBackendUrl={() => void applyBackendUrl()}
                />
              ) : null}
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
            </>
          ) : (
            <>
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
