import { StatusBar } from 'expo-status-bar';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:3001';
const BACKEND_URL_STORAGE_KEY = 'coco.mobile.backendUrl';
const AUTH_TOKEN_STORAGE_KEY = 'coco.mobile.authToken';

type ContextSummary = {
  id: string;
  childId: string;
  title: string | null;
  summary: string | null;
  status: string;
  updatedAt: string;
};

type ContextMessage = {
  id: string;
  role: string;
  type: string;
  rawText: string | null;
  transcript: string | null;
  mediaUrl: string | null;
  createdAt: string;
};

type GeneratedItem = {
  id: string;
  title: string | null;
  sparkSummary: string | null;
  microStory: string | null;
  parentQuestionsJson: string[] | null;
  universeHintsJson: {
    likelyAssetType?: string;
    possibleTags?: string[];
  } | null;
};

type ContextDetail = {
  session: {
    id: string;
    childId: string;
    title: string | null;
    summary: string | null;
    configJson?: {
      systemPrompt?: string;
      style?: string;
      length?: 'short' | 'medium' | 'long';
    } | null;
    status: string;
  };
  messages: ContextMessage[];
  generatedItems: GeneratedItem[];
};

type UploadAudioResult = {
  contextId: string;
  transcript: string | null;
  transcriptionStatus: 'success' | 'unavailable';
  transcriptionProvider: 'local' | 'openai' | null;
  storyStatus: 'generated' | 'skipped';
  storyProvider: 'openai' | 'fallback' | null;
};

type AuthUser = {
  id: string;
  displayName: string;
};

type InviteLoginResult = {
  token: string;
  isNewUser: boolean;
  inviteCode: string;
  user: AuthUser;
};

type BannerTone = 'info' | 'success' | 'warning' | 'error';

type BannerState = {
  tone: BannerTone;
  message: string;
} | null;

type PendingAudioRetry = {
  filename: string;
  contentBase64: string;
  childId: string;
  contextId?: string;
};

function normalizeBackendUrl(raw: string) {
  return (raw.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
}

function formatTime(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

async function backendJson<T>(baseUrl: string, pathname: string, init?: RequestInit, authToken?: string) {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(`${normalizeBackendUrl(baseUrl)}${pathname}`, {
    ...init,
    headers,
  });

  const raw = await response.text();
  const data = raw ? (JSON.parse(raw) as T | { error?: string }) : null;

  if (!response.ok) {
    throw new Error(typeof data === 'object' && data && 'error' in data ? String(data.error) : `request_failed_${response.status}`);
  }

  return data as T;
}

export default function App() {
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const envBackendUrl =
    typeof process !== 'undefined' && process.env.EXPO_PUBLIC_COCO_BACKEND_URL
      ? process.env.EXPO_PUBLIC_COCO_BACKEND_URL
      : DEFAULT_BACKEND_URL;
  const [backendUrl, setBackendUrl] = useState(normalizeBackendUrl(envBackendUrl));
  const [backendUrlDraft, setBackendUrlDraft] = useState(normalizeBackendUrl(envBackendUrl));
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [childName, setChildName] = useState('可可');
  const [newIdea, setNewIdea] = useState('');
  const [continueText, setContinueText] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [contexts, setContexts] = useState<ContextSummary[]>([]);
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ContextDetail | null>(null);
  const [isLoadingContexts, setIsLoadingContexts] = useState(false);
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [recordingTargetContextId, setRecordingTargetContextId] = useState<string | null>(null);
  const [pendingAudioRetry, setPendingAudioRetry] = useState<PendingAudioRetry | null>(null);
  const [isApplyingBackendUrl, setIsApplyingBackendUrl] = useState(false);
  const [hasLoadedBackendUrl, setHasLoadedBackendUrl] = useState(false);
  const [hasLoadedAuthSession, setHasLoadedAuthSession] = useState(false);
  const [banner, setBanner] = useState<BannerState>({
    tone: 'info',
    message: '当前先用一个最小移动端客户端验证真实设备录音、上传和上下文结果。',
  });

  const latestGenerated = detail?.generatedItems?.[0] ?? null;

  async function loadContexts() {
    if (!authToken) {
      setContexts([]);
      return;
    }

    setIsLoadingContexts(true);

    try {
      const data = await backendJson<{ contexts: ContextSummary[] }>(backendUrl, '/contexts', undefined, authToken);
      setContexts(data.contexts ?? []);
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        await resetAuthSession('登录态已失效，请重新输入邀请码登录。');
        return;
      }

      setBanner({
        tone: 'error',
        message: `读取创作线失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    } finally {
      setIsLoadingContexts(false);
    }
  }

  async function loadContextDetail(contextId: string) {
    if (!authToken) {
      return;
    }

    try {
      const data = await backendJson<ContextDetail>(backendUrl, `/contexts/${encodeURIComponent(contextId)}`, undefined, authToken);
      setDetail(data);
      setSelectedContextId(contextId);
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        await resetAuthSession('登录态已失效，请重新输入邀请码登录。');
        return;
      }

      setBanner({
        tone: 'error',
        message: `读取创作详情失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    }
  }

  useEffect(() => {
    async function loadSavedBackendUrl() {
      try {
        const saved = await AsyncStorage.getItem(BACKEND_URL_STORAGE_KEY);
        const nextUrl = normalizeBackendUrl(saved || envBackendUrl);
        setBackendUrl(nextUrl);
        setBackendUrlDraft(nextUrl);
      } catch {
        const fallback = normalizeBackendUrl(envBackendUrl);
        setBackendUrl(fallback);
        setBackendUrlDraft(fallback);
      } finally {
        setHasLoadedBackendUrl(true);
      }
    }

    void loadSavedBackendUrl();
  }, [envBackendUrl]);

  useEffect(() => {
    if (!hasLoadedBackendUrl) {
      return;
    }

    async function loadStoredAuthToken() {
      try {
        const savedToken = await AsyncStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
        if (!savedToken) {
          setHasLoadedAuthSession(true);
          return;
        }

        const data = await backendJson<{ user: AuthUser }>(backendUrl, '/auth/me', undefined, savedToken);
        setAuthToken(savedToken);
        setAuthUser(data.user);
      } catch {
        await AsyncStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        setAuthToken(null);
        setAuthUser(null);
      } finally {
        setHasLoadedAuthSession(true);
      }
    }

    void loadStoredAuthToken();
  }, [backendUrl, hasLoadedBackendUrl]);

  useEffect(() => {
    if (!hasLoadedBackendUrl || !hasLoadedAuthSession || !authToken) {
      return;
    }

    void loadContexts();
  }, [backendUrl, hasLoadedBackendUrl, hasLoadedAuthSession, authToken]);

  async function resetAuthSession(message: string) {
    await AsyncStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setAuthToken(null);
    setAuthUser(null);
    setContexts([]);
    setDetail(null);
    setSelectedContextId(null);
    setPendingAudioRetry(null);
    setBanner({
      tone: 'warning',
      message,
    });
  }

  async function refreshAfterMutation(targetContextId: string, successMessage: string, tone: BannerTone = 'success') {
    await loadContexts();
    await loadContextDetail(targetContextId);
    setBanner({ tone, message: successMessage });
  }

  async function handleCreateText() {
    if (!authToken) {
      setBanner({ tone: 'warning', message: '先输入邀请码登录，再开始创建创作线。' });
      return;
    }

    const text = newIdea.trim();
    if (!text) {
      setBanner({ tone: 'warning', message: '先输入一句孩子刚刚说的话。' });
      return;
    }

    setIsSubmittingText(true);
    try {
      const created = await backendJson<{ contextId: string; title: string | null; storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        backendUrl,
        '/contexts',
        {
          method: 'POST',
          body: JSON.stringify({
            childId: childName.trim() || '可可',
            text,
          }),
        },
        authToken,
      );

      setNewIdea('');
      setPendingAudioRetry(null);
      await refreshAfterMutation(
        created.contextId,
        created.commandApplied
          ? created.commandMessage || '当前创作线设置已更新。'
          : `文字创作已创建，当前故事提供方：${created.storyProvider || 'unknown'}`,
        created.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        await resetAuthSession('登录态已失效，请重新输入邀请码登录。');
        return;
      }

      setBanner({
        tone: 'error',
        message: `创建文字创作失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    } finally {
      setIsSubmittingText(false);
    }
  }

  async function handleContinueText() {
    if (!authToken) {
      setBanner({ tone: 'warning', message: '先登录，再继续这条创作线。' });
      return;
    }

    if (!selectedContextId) {
      setBanner({ tone: 'warning', message: '先选中一条创作线，再继续文字续写。' });
      return;
    }

    const text = continueText.trim();
    if (!text) {
      setBanner({ tone: 'warning', message: '先输入一句新的补充，再继续当前创作线。' });
      return;
    }

    setIsSubmittingText(true);
    try {
      const appended = await backendJson<{ storyProvider?: string | null; commandApplied?: boolean; commandMessage?: string | null }>(
        backendUrl,
        `/contexts/${encodeURIComponent(selectedContextId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            role: 'child',
            type: 'text',
            text,
          }),
        },
        authToken,
      );

      setContinueText('');
      setPendingAudioRetry(null);
      await refreshAfterMutation(
        selectedContextId,
        appended.commandApplied
          ? appended.commandMessage || '当前创作线设置已更新。'
          : `这条创作线已经继续长了一步，当前故事提供方：${appended.storyProvider || 'unknown'}`,
        appended.commandApplied ? 'info' : 'success',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        await resetAuthSession('登录态已失效，请重新输入邀请码登录。');
        return;
      }

      setBanner({
        tone: 'error',
        message: `文字续写失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    } finally {
      setIsSubmittingText(false);
    }
  }

  async function startRecording(targetContextId: string | null) {
    if (!authToken) {
      setBanner({
        tone: 'warning',
        message: '先输入邀请码登录，再开始录音。',
      });
      return;
    }

    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setBanner({
          tone: 'warning',
          message: '麦克风权限未开启。请允许录音权限，或先改用文字输入。',
        });
        return;
      }

      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingTargetContextId(targetContextId);
      setBanner({
        tone: 'info',
        message: targetContextId
          ? '正在为当前创作线录音。停止后会直接上传到已有 context。'
          : '正在录音。停止后会创建一条新的语音创作线。',
      });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: `开始录音失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    }
  }

  async function stopAndUploadRecording() {
    setIsUploadingAudio(true);

    try {
      await recorder.stop();
      const uri = recorder.uri;

      if (!uri) {
        throw new Error('missing_recording_uri');
      }

      const contentBase64 = await readAsStringAsync(uri, {
        encoding: EncodingType.Base64,
      });
      await uploadAudioPayload({
        filename: `coco-recording-${Date.now()}.m4a`,
        contentBase64,
        childId: childName.trim() || '可可',
        contextId: recordingTargetContextId || undefined,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        return;
      }

      setBanner({
        tone: 'error',
        message: `语音上传失败：${error instanceof Error ? error.message : 'unknown_error'}。可以直接重新录一段再试。`,
      });
    } finally {
      setRecordingTargetContextId(null);
      setIsUploadingAudio(false);
    }
  }

  async function uploadAudioPayload(payload: PendingAudioRetry) {
    if (!authToken) {
      throw new Error('unauthorized');
    }

    try {
      const uploaded = await backendJson<UploadAudioResult>(
        backendUrl,
        '/media/upload-audio',
        {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            role: 'child',
          }),
        },
        authToken,
      );

      setPendingAudioRetry(null);
      await refreshAfterMutation(
        uploaded.contextId,
        `语音已上传。转写=${uploaded.transcriptionStatus}${uploaded.transcriptionProvider ? `(${uploaded.transcriptionProvider})` : ''}，生成=${uploaded.storyStatus}${uploaded.storyProvider ? `(${uploaded.storyProvider})` : ''}。`,
        uploaded.storyStatus === 'generated' ? 'success' : 'warning',
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') {
        await resetAuthSession('登录态已失效，请重新输入邀请码登录。');
        throw error;
      }

      setPendingAudioRetry(payload);
      setBanner({
        tone: 'error',
        message: `语音上传失败：${error instanceof Error ? error.message : 'unknown_error'}。当前录音已保留，可以直接重试上传。`,
      });
      throw error;
    }
  }

  async function handleRetryAudioUpload() {
    if (!pendingAudioRetry) {
      return;
    }

    setIsUploadingAudio(true);
    try {
      await uploadAudioPayload(pendingAudioRetry);
    } catch {
      // The banner is already updated in uploadAudioPayload.
    } finally {
      setIsUploadingAudio(false);
    }
  }

  async function applyBackendUrl() {
    const normalized = normalizeBackendUrl(backendUrlDraft);
    setIsApplyingBackendUrl(true);

    try {
      await AsyncStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
      setBackendUrl(normalized);
      setBanner({
        tone: 'info',
        message: `已切换 backend 地址到 ${normalized}。如果是真机，请确认手机和后端在同一局域网。`,
      });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: `保存 backend 地址失败：${error instanceof Error ? error.message : 'unknown_error'}`,
      });
    } finally {
      setIsApplyingBackendUrl(false);
    }
  }

  async function handleInviteLogin() {
    const inviteCode = inviteCodeInput.trim().toUpperCase();
    const displayName = displayNameInput.trim();

    if (!inviteCode) {
      setBanner({ tone: 'warning', message: '先输入邀请码，再尝试登录。' });
      return;
    }

    setIsAuthenticating(true);
    try {
      const result = await backendJson<InviteLoginResult>(backendUrl, '/auth/invite-login', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode,
          displayName: displayName || undefined,
        }),
      });

      await AsyncStorage.setItem(AUTH_TOKEN_STORAGE_KEY, result.token);
      setAuthToken(result.token);
      setAuthUser(result.user);
      setInviteCodeInput('');
      setDisplayNameInput('');
      setPendingAudioRetry(null);
      setBanner({
        tone: 'success',
        message: result.isNewUser
          ? `欢迎进入 coco，${result.user.displayName}。当前邀请码已完成注册并登录。`
          : `欢迎回来，${result.user.displayName}。`,
      });
      await loadContexts();
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'invite_code_invalid'
          ? '邀请码无效或已停用。'
          : error instanceof Error && error.message === 'display_name_required'
            ? '这是第一次使用该邀请码，请先补一个昵称。'
            : `邀请码登录失败：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({
        tone: 'error',
        message,
      });
    } finally {
      setIsAuthenticating(false);
    }
  }

  async function handleLogout() {
    try {
      if (authToken) {
        await backendJson<{ ok: boolean }>(backendUrl, '/auth/logout', { method: 'POST' }, authToken);
      }
    } catch {
      // Ignore backend logout failures; local session still clears.
    } finally {
      await resetAuthSession('你已经退出登录。再次输入邀请码即可重新进入。');
    }
  }

  function renderBanner() {
    if (!banner) {
      return null;
    }

    return (
      <View
        style={[
          styles.banner,
          banner.tone === 'success'
            ? styles.bannerSuccess
            : banner.tone === 'warning'
              ? styles.bannerWarning
              : banner.tone === 'error'
                ? styles.bannerError
                : styles.bannerInfo,
        ]}
      >
        <Text
          style={[
            styles.bannerText,
            banner.tone === 'success'
              ? styles.bannerTextSuccess
              : banner.tone === 'warning'
                ? styles.bannerTextWarning
                : banner.tone === 'error'
                  ? styles.bannerTextError
                  : styles.bannerTextInfo,
          ]}
        >
          {banner.message}
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.heroCard}>
            <Text style={styles.eyebrow}>coco mobile baseline</Text>
            <Text style={styles.heroTitle}>把真实设备上的输入，接到已经打通的独立 backend</Text>
            <Text style={styles.heroBody}>
              当前阶段先用一个最小客户端验证：录音权限、语音上传、文字续写、上下文详情和今日作品查看。
            </Text>
          </View>

          {renderBanner()}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>连接设置</Text>
            <Text style={styles.helperText}>真机联调时，这里需要填可从手机访问到的后端地址，而不是 `127.0.0.1`。通常应改成电脑的局域网 IP，例如 `http://192.168.x.x:3001`。</Text>
            <TextInput
              value={backendUrlDraft}
              onChangeText={setBackendUrlDraft}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              placeholder={DEFAULT_BACKEND_URL}
            />
            <View style={styles.row}>
              <Pressable style={[styles.secondaryButton, isApplyingBackendUrl && styles.buttonDisabled]} onPress={() => void applyBackendUrl()}>
                <Text style={styles.secondaryButtonText}>{isApplyingBackendUrl ? '保存中...' : '保存并使用这个地址'}</Text>
              </Pressable>
              <Pressable style={[styles.secondaryButton, isLoadingContexts && styles.buttonDisabled]} onPress={() => void loadContexts()}>
                <Text style={styles.secondaryButtonText}>{isLoadingContexts ? '刷新中...' : '刷新创作线列表'}</Text>
              </Pressable>
            </View>
            <Text style={styles.helperText}>当前生效地址：{backendUrl}</Text>
          </View>

          {!authUser ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>邀请码登录</Text>
              <Text style={styles.helperText}>第一次使用时填邀请码和昵称；之后同一邀请码可以继续登录回到原来的数据。</Text>
              <TextInput
                value={inviteCodeInput}
                onChangeText={setInviteCodeInput}
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.input}
                placeholder="邀请码"
              />
              <TextInput
                value={displayNameInput}
                onChangeText={setDisplayNameInput}
                style={styles.input}
                placeholder="昵称（首次使用时填写）"
              />
              <Pressable style={[styles.primaryButton, isAuthenticating && styles.buttonDisabled]} onPress={() => void handleInviteLogin()}>
                <Text style={styles.primaryButtonText}>{isAuthenticating ? '登录中...' : '输入邀请码进入'}</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>当前登录</Text>
                <Text style={styles.helperText}>当前用户：{authUser.displayName}</Text>
                <Pressable style={styles.secondaryButton} onPress={() => void handleLogout()}>
                  <Text style={styles.secondaryButtonText}>退出当前登录</Text>
                </Pressable>
              </View>

              {pendingAudioRetry ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>待重试的语音上传</Text>
                  <Text style={styles.helperText}>
                    上一次语音上传失败了，但录音内容还保留在内存里。修正 backend 地址或网络后，可以直接重试，不需要重新录一遍。
                  </Text>
                  <Pressable
                    style={[styles.voiceButton, isUploadingAudio && styles.buttonDisabled]}
                    onPress={() => void handleRetryAudioUpload()}
                  >
                    <Text style={styles.voiceButtonText}>{isUploadingAudio ? '重试上传中...' : '重试这段语音上传'}</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.card}>
                <Text style={styles.cardTitle}>开始一个新创作</Text>
                <Text style={styles.helperText}>移动端当前默认使用更轻量的录音预设，先优先保证真机上传和转写链路稳定。</Text>
                <TextInput
                  value={childName}
                  onChangeText={setChildName}
                  style={styles.input}
                  placeholder="孩子名字"
                />
                <TextInput
                  value={newIdea}
                  onChangeText={setNewIdea}
                  style={[styles.input, styles.textArea]}
                  multiline
                  placeholder="例如：我觉得操场下面住着一只龙。"
                />
                <View style={styles.row}>
                  <Pressable style={[styles.primaryButton, isSubmittingText && styles.buttonDisabled]} onPress={() => void handleCreateText()}>
                    <Text style={styles.primaryButtonText}>{isSubmittingText ? '创建中...' : '用文字开始'}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.voiceButton, (recorderState.isRecording || isUploadingAudio) && styles.buttonDisabled]}
                    onPress={() =>
                      recorderState.isRecording ? void stopAndUploadRecording() : void startRecording(null)
                    }
                  >
                    <Text style={styles.voiceButtonText}>
                      {recorderState.isRecording
                        ? isUploadingAudio
                          ? '正在整理...'
                          : `停止并上传 ${formatTime(recorderState.durationMillis)}`
                        : '直接录音开始'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>当前创作线</Text>
                {contexts.length === 0 ? (
                  <Text style={styles.helperText}>还没有从后端读到创作线。先创建一条，或检查 backend 地址。</Text>
                ) : (
                  contexts.map((item) => (
                    <Pressable
                      key={item.id}
                      style={[
                        styles.contextItem,
                        selectedContextId === item.id ? styles.contextItemActive : null,
                      ]}
                      onPress={() => void loadContextDetail(item.id)}
                    >
                      <Text style={styles.contextTitle}>{item.title || '未命名创作'}</Text>
                      <Text style={styles.contextMeta}>{item.childId}</Text>
                    </Pressable>
                  ))
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>当前结果页</Text>
                {!detail ? (
                  <Text style={styles.helperText}>先从上面的列表里选中一条创作线。</Text>
                ) : (
                  <>
                <Text style={styles.detailTitle}>{detail.session.title || '未命名创作'}</Text>
                <Text style={styles.helperText}>{detail.session.summary || '这条创作线已经建立，还在等待更多内容长出来。'}</Text>
                <Text style={styles.helperText}>
                  当前设置：风格={detail.session.configJson?.style || 'default'}，长度={detail.session.configJson?.length || 'medium'}，提示词={detail.session.configJson?.systemPrompt ? 'custom' : 'default'}
                </Text>

                    <Text style={styles.sectionLabel}>最新消息流</Text>
                    {detail.messages.slice(0, 4).map((message) => (
                      <View key={message.id} style={styles.messageBubble}>
                        <Text style={styles.messageRole}>{message.role}</Text>
                        <Text style={styles.messageText}>
                          {message.transcript || message.rawText || (message.type === 'audio' ? '已上传语音，暂未转出文字。' : '暂无内容')}
                        </Text>
                      </View>
                    ))}

                    <Text style={styles.sectionLabel}>继续这条创作线</Text>
                    <TextInput
                      value={continueText}
                      onChangeText={setContinueText}
                      style={[styles.input, styles.textArea]}
                      multiline
                      placeholder="补一句孩子刚刚又说的话..."
                    />

                    <View style={styles.row}>
                      <Pressable style={[styles.primaryButton, isSubmittingText && styles.buttonDisabled]} onPress={() => void handleContinueText()}>
                        <Text style={styles.primaryButtonText}>{isSubmittingText ? '续写中...' : '继续文字续写'}</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.voiceButton, (recorderState.isRecording || isUploadingAudio) && styles.buttonDisabled]}
                        onPress={() =>
                          recorderState.isRecording ? void stopAndUploadRecording() : void startRecording(detail.session.id)
                        }
                      >
                        <Text style={styles.voiceButtonText}>
                          {recorderState.isRecording
                            ? isUploadingAudio
                              ? '正在整理...'
                              : `停止并续写 ${formatTime(recorderState.durationMillis)}`
                            : '录音继续这条线'}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={styles.sectionLabel}>最新生成结果</Text>
                    {latestGenerated ? (
                      <View style={styles.generatedCard}>
                        <Text style={styles.generatedTitle}>{latestGenerated.title || '今天长出来的小作品'}</Text>
                        <Text style={styles.generatedBody}>{latestGenerated.sparkSummary || latestGenerated.microStory || '已生成一版结果。'}</Text>
                        {(latestGenerated.parentQuestionsJson || []).map((question) => (
                          <Text key={question} style={styles.questionText}>• {question}</Text>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.helperText}>这条创作线还没有拿到可展示的生成结果。</Text>
                    )}
                  </>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6f1e8',
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  heroCard: {
    borderRadius: 28,
    backgroundColor: '#fff9ef',
    padding: 24,
    borderWidth: 1,
    borderColor: '#f1e6d5',
  },
  eyebrow: {
    color: '#9a7b4f',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  heroTitle: {
    color: '#18181b',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  heroBody: {
    marginTop: 12,
    color: '#57534e',
    fontSize: 15,
    lineHeight: 24,
  },
  banner: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  bannerInfo: {
    backgroundColor: '#eef6ff',
    borderColor: '#bfdbfe',
  },
  bannerSuccess: {
    backgroundColor: '#ecfdf3',
    borderColor: '#a7f3d0',
  },
  bannerWarning: {
    backgroundColor: '#fff7ed',
    borderColor: '#fdba74',
  },
  bannerError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5',
  },
  bannerText: {
    fontSize: 14,
    lineHeight: 22,
  },
  bannerTextInfo: {
    color: '#1d4ed8',
  },
  bannerTextSuccess: {
    color: '#047857',
  },
  bannerTextWarning: {
    color: '#c2410c',
  },
  bannerTextError: {
    color: '#b91c1c',
  },
  card: {
    borderRadius: 28,
    backgroundColor: '#ffffff',
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: '#ede9fe',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#18181b',
  },
  helperText: {
    color: '#71717a',
    fontSize: 14,
    lineHeight: 22,
  },
  input: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ddd6fe',
    backgroundColor: '#fafafa',
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: '#18181b',
  },
  textArea: {
    minHeight: 108,
    textAlignVertical: 'top',
  },
  row: {
    gap: 10,
  },
  primaryButton: {
    borderRadius: 999,
    backgroundColor: '#18181b',
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 15,
  },
  secondaryButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#d4d4d8',
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  secondaryButtonText: {
    color: '#3f3f46',
    fontWeight: '600',
    fontSize: 15,
  },
  voiceButton: {
    borderRadius: 999,
    backgroundColor: '#ede9fe',
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  voiceButtonText: {
    color: '#6d28d9',
    fontWeight: '600',
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  contextItem: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    backgroundColor: '#fafafa',
    padding: 16,
  },
  contextItemActive: {
    borderColor: '#c4b5fd',
    backgroundColor: '#f5f3ff',
  },
  contextTitle: {
    color: '#18181b',
    fontSize: 16,
    fontWeight: '600',
  },
  contextMeta: {
    marginTop: 6,
    color: '#71717a',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  detailTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#18181b',
  },
  sectionLabel: {
    marginTop: 8,
    color: '#6b7280',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  messageBubble: {
    borderRadius: 20,
    backgroundColor: '#f5f3ff',
    padding: 14,
    gap: 6,
  },
  messageRole: {
    color: '#a1a1aa',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  messageText: {
    color: '#27272a',
    fontSize: 14,
    lineHeight: 22,
  },
  generatedCard: {
    borderRadius: 22,
    backgroundColor: '#fff9ef',
    padding: 16,
    gap: 10,
  },
  generatedTitle: {
    color: '#18181b',
    fontSize: 18,
    fontWeight: '700',
  },
  generatedBody: {
    color: '#44403c',
    fontSize: 14,
    lineHeight: 22,
  },
  questionText: {
    color: '#57534e',
    fontSize: 14,
    lineHeight: 22,
  },
});
