import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppDrawer, AppHeader } from './src/components/app-shell';
import { AuthForm, Banner, ConnectionCard, HeroCard, RecordingPanel } from './src/components/mobile-ui';
import { CaptureScreen, DetailScreen, LibraryScreen, LikesScreen, ParentInsightScreen, SettingsScreen } from './src/components/workspace-screens';
import { useAccountSettings } from './src/hooks/useAccountSettings';
import { useAuthSession } from './src/hooks/useAuthSession';
import { useContexts } from './src/hooks/useContexts';
import { useLikedItems } from './src/hooks/useLikedItems';
import { useParentInsights } from './src/hooks/useParentInsights';
import { useStoryCreation } from './src/hooks/useStoryCreation';
import { useStoryPlayback } from './src/hooks/useStoryPlayback';
import { DEFAULT_BACKEND_URL } from './src/lib/mobile-config';
import { styles } from './src/styles/mobileStyles';
import type { BannerState, ComposerMode, WorkspaceScreen } from './src/types';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

/**
 * 根组件只做装配：业务状态分散在各 hook，这里负责页面切换、抽屉与横幅，
 * 以及把 hook 的状态/动作接到各页面组件上。
 */
function AppContent() {
  const envBackendUrl = useMemo(() => (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_COCO_BACKEND_URL ? process.env.EXPO_PUBLIC_COCO_BACKEND_URL : DEFAULT_BACKEND_URL), []);

  const [workspaceScreen, setWorkspaceScreen] = useState<WorkspaceScreen>('capture');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<ComposerMode>('continue');
  const [banner, setBanner] = useState<BannerState>(null);
  const previousAuthUserIdRef = useRef<string | null>(null);

  // 会话重置需要清空各业务 hook 的状态，而这些 hook 又依赖 useAuthSession 提供的 authorizedJson。
  // 用延迟绑定的 ref 转发解开这个循环：先给 useAuthSession 一个稳定的转发函数，
  // 等所有 hook 创建完成后再在下方绑定真正的重置逻辑。
  const sessionResetRef = useRef<() => void>(() => undefined);
  const handleSessionReset = useCallback(() => sessionResetRef.current(), []);

  const auth = useAuthSession({ envBackendUrl, setBanner, onSessionReset: handleSessionReset });
  const { backendUrl, authToken, authUser, isRestoringSession, authorizedJson } = auth;

  const contextsState = useContexts({
    backendUrl,
    authToken,
    hasLoadedBackendUrl: auth.hasLoadedBackendUrl,
    hasLoadedAuthSession: auth.hasLoadedAuthSession,
    authorizedJson,
    setBanner,
    workspaceScreen,
    setWorkspaceScreen,
  });
  const { contexts, selectedContextId, detail, loadContextDetail, clearCurrentContext, resetContextsState } = contextsState;
  const latestGenerated = detail?.generatedItems?.[detail.generatedItems.length - 1] ?? null;
  const selectedSummary = selectedContextId ? contexts.find((item) => item.id === selectedContextId) ?? null : null;

  const settings = useAccountSettings({
    authToken,
    authUser,
    authorizedJson,
    updateDisplayName: auth.updateDisplayName,
    setBanner,
  });

  const playback = useStoryPlayback({ authorizedJson, setBanner, latestGenerated });
  const likes = useLikedItems({ authToken, authorizedJson, setBanner, workspaceScreen, selectedContextId, loadContextDetail });
  const insights = useParentInsights({ authToken, authorizedJson, setBanner, workspaceScreen });

  const creation = useStoryCreation({
    authToken,
    backendUrl,
    authorizedJson,
    setBanner,
    selectedContextId,
    detail,
    refreshAfterMutation: contextsState.refreshAfterMutation,
    clearCurrentContext,
    storyStylePreference: settings.storyStylePreference,
    playback,
    invalidateParentInsights: insights.invalidateParentInsights,
  });
  const { recorderState, continueRecordingTarget, adjustRecordingTarget } = creation;

  sessionResetRef.current = () => {
    setWorkspaceScreen('capture');
    setIsDrawerOpen(false);
    setComposerMode('continue');
    creation.resetCreationState();
    insights.invalidateParentInsights();
    likes.resetLikedItems();
  };

  useEffect(() => {
    if (!authToken) {
      resetContextsState();
    }
  }, [authToken, resetContextsState]);

  // 切换到另一个账号时回到聊天页，并丢弃上一位用户的待处理内容
  useEffect(() => {
    const previousAuthUserId = previousAuthUserIdRef.current;
    const nextAuthUserId = authUser?.id ?? null;
    previousAuthUserIdRef.current = nextAuthUserId;

    if (nextAuthUserId && previousAuthUserId !== nextAuthUserId) {
      setWorkspaceScreen('capture');
      creation.discardPendingMedia();
      insights.invalidateParentInsights();
      likes.resetLikedItems();
    }
  }, [authUser?.id]);

  const openContextDetail = (contextId: string) =>
    void loadContextDetail(contextId).then((loaded) => loaded && setWorkspaceScreen('detail'));

  // ───────────── 抽屉动作：统一清横幅并关闭抽屉 ─────────────

  function closeDrawer() {
    setBanner(null);
    setIsDrawerOpen(false);
  }

  function handleDrawerNewConversation() {
    setBanner(null);
    setWorkspaceScreen('capture');
    clearCurrentContext();
    creation.setNewIdea('');
    setIsDrawerOpen(false);
  }

  function handleDrawerNavigate(screen: 'library' | 'likes' | 'parent' | 'settings') {
    closeDrawer();
    setWorkspaceScreen(screen);
    if (screen === 'likes') void likes.loadLikedItems();
    if (screen === 'parent') void insights.loadParentInsights();
  }

  function handleDrawerSelectRecent(contextId: string) {
    void loadContextDetail(contextId).then((loaded) => {
      setBanner(null);
      if (loaded) setWorkspaceScreen('capture');
      setIsDrawerOpen(false);
    });
  }

  function renderCaptureScreen() {
    return (
      <CaptureScreen
        childName={creation.childName}
        onChangeChildName={creation.setChildName}
        newIdea={creation.newIdea}
        onChangeNewIdea={creation.setNewIdea}
        isSubmittingText={creation.isSubmittingText}
        isRecording={recorderState.isRecording}
        isUploadingAudio={creation.isUploadingAudio}
        recordingDurationMillis={recorderState.durationMillis}
        detail={detail}
        latestGenerated={latestGenerated}
        streamingGenerated={creation.streamingGenerated}
        pendingThought={creation.pendingThought}
        pendingVoice={creation.pendingVoice}
        selectedPhoto={creation.selectedPhoto}
        isUploadingPhoto={creation.isUploadingPhoto}
        ttsStatusByGeneratedId={playback.ttsStatusByGeneratedId}
        onReplayTts={(item) => void playback.speakGeneratedItem(item)}
        onStopTts={playback.stopPlayback}
        onToggleGeneratedLike={(item) => void likes.handleToggleGeneratedLike(item)}
        onReplayPendingVoice={(uri) => void playback.playPendingVoice(uri)}
        onPickPhoto={() => void creation.handlePickPhoto()}
        onRemovePhoto={() => creation.setSelectedPhoto(null)}
        onNewConversation={() => {
          creation.startNewConversation();
          setWorkspaceScreen('capture');
        }}
        selectedSummary={selectedSummary}
        onCreateText={() => void creation.handleCreateText()}
        onGoDetail={() => setWorkspaceScreen('detail')}
        canContinueRecording={Boolean(continueRecordingTarget)}
        onStartCreateRecording={() => void creation.startRecording(creation.createRecordingTarget)}
        onStartContinueRecording={() => continueRecordingTarget ? void creation.startRecording(continueRecordingTarget) : undefined}
        onStopRecording={() => void creation.stopAndUploadRecording()}
        onCancelRecording={() => void creation.cancelRecording()}
      />
    );
  }

  const isAuthScreen = !isRestoringSession && !authUser;

  return (
    <SafeAreaView style={[styles.safeArea, isAuthScreen ? styles.safeAreaAuth : null]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.safeArea, isAuthScreen ? styles.safeAreaAuth : null]}>
        {authUser && workspaceScreen !== 'settings' ? (
          <AppHeader
            onOpenDrawer={() => {
              setBanner(null);
              setIsDrawerOpen(true);
            }}
            onNavigate={setWorkspaceScreen}
          />
        ) : null}
        {authUser && workspaceScreen === 'capture' ? (
          <View style={styles.captureScreenShell}>
            {banner && !isDrawerOpen ? <Banner banner={banner} /> : null}
            {renderCaptureScreen()}
          </View>
        ) : (
        <ScrollView key={workspaceScreen} contentContainerStyle={[styles.scrollContent, authUser && workspaceScreen !== 'settings' ? styles.scrollContentWithFixedHeader : null, isAuthScreen ? styles.scrollContentAuth : null]}>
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
                  isUploadingAudio={creation.isUploadingAudio}
                  pendingAudioRetry={creation.pendingAudioRetry}
                  recordingTarget={creation.recordingTarget}
                  onPrimaryPress={() => (recorderState.isRecording ? void creation.stopAndUploadRecording() : void creation.handleRetryAudioUpload())}
                />
              ) : null}
              {workspaceScreen === 'capture' ? renderCaptureScreen() : null}
              {workspaceScreen === 'library' ? (
                <LibraryScreen
                  contexts={contexts}
                  selectedContextId={selectedContextId}
                  isLoadingContexts={contextsState.isLoadingContexts}
                  onRefresh={() => void contextsState.loadContexts()}
                  onSelectContext={openContextDetail}
                  onGoCapture={() => setWorkspaceScreen('capture')}
                />
              ) : null}
              {workspaceScreen === 'likes' ? (
                <LikesScreen
                  likes={likes.likedItems}
                  isLoadingLikes={likes.isLoadingLikes}
                  onRefresh={() => void likes.loadLikedItems(true)}
                  onSelectContext={openContextDetail}
                  onGoCapture={() => setWorkspaceScreen('capture')}
                />
              ) : null}
              {workspaceScreen === 'parent' ? (
                <ParentInsightScreen
                  data={insights.parentInsightData}
                  isLoading={insights.isLoadingParentInsights}
                  onRefresh={() => void insights.loadParentInsights(true)}
                  onSelectContext={openContextDetail}
                  onGoCapture={() => setWorkspaceScreen('capture')}
                />
              ) : null}
              {workspaceScreen === 'detail' ? (
                <DetailScreen
                  detail={detail}
                  latestGenerated={latestGenerated}
                  composerMode={composerMode}
                  onChangeComposerMode={setComposerMode}
                  continueText={creation.continueText}
                  onChangeContinueText={creation.setContinueText}
                  adjustText={creation.adjustText}
                  onChangeAdjustText={creation.setAdjustText}
                  isSubmittingText={creation.isSubmittingText}
                  isAdjustingText={creation.isAdjustingText}
                  canContinueRecording={Boolean(continueRecordingTarget)}
                  canAdjustRecording={Boolean(adjustRecordingTarget)}
                  onContinueText={() => void creation.handleContinueText()}
                  onAdjustText={() => void creation.handleAdjustText()}
                  onStartContinueRecording={() => continueRecordingTarget ? void creation.startRecording(continueRecordingTarget) : undefined}
                  onStartAdjustRecording={() => adjustRecordingTarget ? void creation.startRecording(adjustRecordingTarget) : undefined}
                  onGoLibrary={() => setWorkspaceScreen('library')}
                />
              ) : null}
              {workspaceScreen === 'settings' ? (
                <SettingsScreen
                  authUser={authUser}
                  displayNameDraft={settings.displayNameDraft}
                  onChangeDisplayNameDraft={settings.setDisplayNameDraft}
                  isSavingDisplayName={settings.isSavingDisplayName}
                  onSaveDisplayName={() => void settings.handleSaveDisplayName()}
                  storyStylePreference={settings.storyStylePreference}
                  selectedStoryStyleLabel={settings.selectedStoryStyle.label}
                  onChangeStoryStylePreference={(value) => void settings.handleChangeStoryStylePreference(value)}
                  aiUpstreamPreference={settings.aiUpstreamPreference}
                  onSaveAiUpstreamPreference={(value) => void settings.handleSaveAiUpstreamPreference(value)}
                  backendUrlDraft={auth.backendUrlDraft}
                  onChangeBackendUrlDraft={auth.setBackendUrlDraft}
                  backendUrl={backendUrl}
                  isApplyingBackendUrl={auth.isApplyingBackendUrl}
                  onApplyBackendUrl={() => void auth.applyBackendUrl()}
                  onLogout={() => void auth.handleLogout()}
                  onBack={() => setWorkspaceScreen('capture')}
                />
              ) : null}
            </>
          ) : (
            <>
              <HeroCard authUser={authUser} authMode={auth.authMode} contextsLength={contexts.length} hasDetail={Boolean(detail)} />
              <Banner banner={banner} />
              <AuthForm
                authMode={auth.authMode}
                inviteCodeInput={auth.inviteCodeInput}
                onChangeInviteCodeInput={auth.setInviteCodeInput}
                registerAccountInput={auth.registerAccountInput}
                onChangeRegisterAccountInput={auth.setRegisterAccountInput}
                registerPasswordInput={auth.registerPasswordInput}
                onChangeRegisterPasswordInput={auth.setRegisterPasswordInput}
                loginAccountInput={auth.loginAccountInput}
                onChangeLoginAccountInput={auth.setLoginAccountInput}
                loginPasswordInput={auth.loginPasswordInput}
                onChangeLoginPasswordInput={auth.setLoginPasswordInput}
                isAuthenticating={auth.isAuthenticating}
                onRegister={() => void auth.handleRegister()}
                onLogin={() => void auth.handleLogin()}
                onSwitchMode={auth.setAuthMode}
              />
              <ConnectionCard
                backendUrlDraft={auth.backendUrlDraft}
                onChangeBackendUrlDraft={auth.setBackendUrlDraft}
                backendUrl={backendUrl}
                isApplyingBackendUrl={auth.isApplyingBackendUrl}
                onApplyBackendUrl={() => void auth.applyBackendUrl()}
              />
            </>
          )}
        </ScrollView>
        )}
        {authUser && isDrawerOpen ? (
          <AppDrawer
            authUser={authUser}
            recentContexts={contexts.slice(0, 3)}
            onNewConversation={handleDrawerNewConversation}
            onNavigate={handleDrawerNavigate}
            onSelectRecent={handleDrawerSelectRecent}
            onClose={closeDrawer}
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
