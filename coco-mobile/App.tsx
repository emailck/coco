import AsyncStorage from '@react-native-async-storage/async-storage';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:3001';
const BACKEND_URL_STORAGE_KEY = 'coco.mobile.backendUrl';
const AUTH_ACCESS_TOKEN_STORAGE_KEY = 'coco.mobile.accessToken';
const AUTH_REFRESH_TOKEN_STORAGE_KEY = 'coco.mobile.refreshToken';
const SESSION_EXPIRED_MESSAGE = '登录态已失效，请重新登录。';

type ContextSummary = { id: string; childId: string; title: string | null; summary: string | null; status: string; updatedAt: string };
type ContextMessage = { id: string; role: string; type: string; rawText: string | null; transcript: string | null; mediaUrl: string | null; createdAt: string };
type GeneratedItem = {
  id: string;
  title: string | null;
  sparkSummary: string | null;
  microStory: string | null;
  parentQuestionsJson: string[] | null;
  universeHintsJson: { likelyAssetType?: string; possibleTags?: string[] } | null;
};
type ContextDetail = {
  session: {
    id: string;
    childId: string;
    title: string | null;
    summary: string | null;
    configJson?: { systemPrompt?: string; style?: string; length?: 'short' | 'medium' | 'long' } | null;
    status: string;
    createdAt: string;
    updatedAt: string;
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
  intent: 'continue' | 'adjust';
};
type ReviseResult = { generatedId: string; storyProvider: 'openai' | 'fallback' | null; revisionApplied: boolean };
type AuthUser = { id: string; displayName: string; account: string | null };
type AuthResult = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
  inviteCode?: string;
};
type BannerTone = 'info' | 'success' | 'warning' | 'error';
type BannerState = { tone: BannerTone; message: string } | null;
type WorkspaceScreen = 'capture' | 'library' | 'detail';
type ComposerMode = 'continue' | 'adjust';
type AuthMode = 'register' | 'login';
type AudioIntent = 'continue' | 'adjust';
type PendingAudioRetry = { filename: string; contentBase64: string; childId: string; contextId?: string; intent: AudioIntent };
type RecordingTarget = { contextId?: string; childId: string; intent: AudioIntent; title: string; bannerMessage: string };

function normalizeBackendUrl(raw: string) {
  return (raw.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
}

function formatTime(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

function formatDateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function getPreviewText(message: ContextMessage) {
  return message.transcript || message.rawText || (message.type === 'audio' ? '已上传语音，正在等待可读文本。' : '暂时没有内容。');
}

function getRoleLabel(role: string) {
  if (role === 'system') return '设置';
  if (role === 'parent') return '家长';
  return '孩子';
}

async function backendJson<T>(baseUrl: string, pathname: string, init?: RequestInit, authToken?: string) {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);
  const response = await fetch(`${normalizeBackendUrl(baseUrl)}${pathname}`, { ...init, headers });
  const raw = await response.text();
  const data = raw ? (JSON.parse(raw) as T | { error?: string }) : null;
  if (!response.ok) throw new Error(typeof data === 'object' && data && 'error' in data ? String(data.error) : `request_failed_${response.status}`);
  return data as T;
}

export default function App() {
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const envBackendUrl = typeof process !== 'undefined' && process.env.EXPO_PUBLIC_COCO_BACKEND_URL ? process.env.EXPO_PUBLIC_COCO_BACKEND_URL : DEFAULT_BACKEND_URL;

  const [workspaceScreen, setWorkspaceScreen] = useState<WorkspaceScreen>('capture');
  const [composerMode, setComposerMode] = useState<ComposerMode>('continue');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [backendUrl, setBackendUrl] = useState(normalizeBackendUrl(envBackendUrl));
  const [backendUrlDraft, setBackendUrlDraft] = useState(normalizeBackendUrl(envBackendUrl));
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [registerAccountInput, setRegisterAccountInput] = useState('');
  const [registerPasswordInput, setRegisterPasswordInput] = useState('');
  const [loginAccountInput, setLoginAccountInput] = useState('');
  const [loginPasswordInput, setLoginPasswordInput] = useState('');
  const [childName, setChildName] = useState('可可');
  const [newIdea, setNewIdea] = useState('');
  const [continueText, setContinueText] = useState('');
  const [adjustText, setAdjustText] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [contexts, setContexts] = useState<ContextSummary[]>([]);
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ContextDetail | null>(null);
  const [isLoadingContexts, setIsLoadingContexts] = useState(false);
  const [isSubmittingText, setIsSubmittingText] = useState(false);
  const [isAdjustingText, setIsAdjustingText] = useState(false);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isApplyingBackendUrl, setIsApplyingBackendUrl] = useState(false);
  const [hasLoadedBackendUrl, setHasLoadedBackendUrl] = useState(false);
  const [hasLoadedAuthSession, setHasLoadedAuthSession] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget | null>(null);
  const [pendingAudioRetry, setPendingAudioRetry] = useState<PendingAudioRetry | null>(null);
  const [banner, setBanner] = useState<BannerState>({ tone: 'info', message: '移动端已切换到更适合手机的工作流：收灵感、选创作线、处理当前结果。' });

  const latestGenerated = detail?.generatedItems?.[0] ?? null;
  const selectedSummary = selectedContextId ? contexts.find((item) => item.id === selectedContextId) ?? null : null;
  const isRestoringSession = !hasLoadedBackendUrl || !hasLoadedAuthSession;

  async function clearStoredAuthSession() {
    await AsyncStorage.multiRemove([AUTH_ACCESS_TOKEN_STORAGE_KEY, AUTH_REFRESH_TOKEN_STORAGE_KEY]);
  }

  async function persistAuthSession(result: AuthResult) {
    await AsyncStorage.multiSet([
      [AUTH_ACCESS_TOKEN_STORAGE_KEY, result.accessToken],
      [AUTH_REFRESH_TOKEN_STORAGE_KEY, result.refreshToken],
    ]);
    setAuthToken(result.accessToken);
    setRefreshToken(result.refreshToken);
    setAuthUser(result.user);
  }

  async function resetAuthSession(message: string) {
    await clearStoredAuthSession();
    setAuthToken(null);
    setRefreshToken(null);
    setAuthUser(null);
    setContexts([]);
    setDetail(null);
    setSelectedContextId(null);
    setPendingAudioRetry(null);
    setRecordingTarget(null);
    setWorkspaceScreen('capture');
    setComposerMode('continue');
    setAuthMode('login');
    setBanner({ tone: 'warning', message });
  }

  async function refreshAccessSession(currentRefreshToken = refreshToken) {
    if (!currentRefreshToken) {
      await resetAuthSession(SESSION_EXPIRED_MESSAGE);
      return null;
    }

    try {
      const result = await backendJson<AuthResult>(backendUrl, '/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: currentRefreshToken }),
      });
      await persistAuthSession(result);
      return result.accessToken;
    } catch {
      await resetAuthSession(SESSION_EXPIRED_MESSAGE);
      return null;
    }
  }

  async function authorizedJson<T>(pathname: string, init?: RequestInit) {
    if (!authToken) {
      throw new Error('unauthorized');
    }

    try {
      return await backendJson<T>(backendUrl, pathname, init, authToken);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'unauthorized') {
        throw error;
      }

      const nextAccessToken = await refreshAccessSession();
      if (!nextAccessToken) {
        throw error;
      }

      return backendJson<T>(backendUrl, pathname, init, nextAccessToken);
    }
  }

  async function loadContexts() {
    if (!authToken) {
      setContexts([]);
      return;
    }
    setIsLoadingContexts(true);
    try {
      const data = await authorizedJson<{ contexts: ContextSummary[] }>('/contexts');
      const nextContexts = data.contexts ?? [];
      setContexts(nextContexts);
      if (selectedContextId && !nextContexts.some((item) => item.id === selectedContextId)) {
        setSelectedContextId(null);
        setDetail(null);
        if (workspaceScreen === 'detail') setWorkspaceScreen('library');
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      setBanner({ tone: 'error', message: `读取创作线失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setIsLoadingContexts(false);
    }
  }

  async function loadContextDetail(contextId: string) {
    if (!authToken) return false;
    try {
      const data = await authorizedJson<ContextDetail>(`/contexts/${encodeURIComponent(contextId)}`);
      setDetail(data);
      setSelectedContextId(contextId);
      return true;
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return false;
      setBanner({ tone: 'error', message: `读取创作详情失败：${error instanceof Error ? error.message : 'unknown_error'}` });
      return false;
    }
  }

  async function refreshAfterMutation(targetContextId: string, successMessage: string, tone: BannerTone = 'success') {
    await loadContexts();
    const loaded = await loadContextDetail(targetContextId);
    if (loaded) setWorkspaceScreen('detail');
    setBanner({ tone, message: successMessage });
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
    if (!hasLoadedBackendUrl) return;
    async function loadStoredAuthSession() {
      try {
        const [[, savedAccessToken], [, savedRefreshToken]] = await AsyncStorage.multiGet([
          AUTH_ACCESS_TOKEN_STORAGE_KEY,
          AUTH_REFRESH_TOKEN_STORAGE_KEY,
        ]);

        if (!savedAccessToken || !savedRefreshToken) {
          await clearStoredAuthSession();
          setHasLoadedAuthSession(true);
          return;
        }

        try {
          const data = await backendJson<{ user: AuthUser }>(backendUrl, '/auth/me', undefined, savedAccessToken);
          setAuthToken(savedAccessToken);
          setRefreshToken(savedRefreshToken);
          setAuthUser(data.user);
        } catch (error) {
          if (!(error instanceof Error) || error.message !== 'unauthorized') {
            throw error;
          }

          const refreshed = await backendJson<AuthResult>(backendUrl, '/auth/refresh', {
            method: 'POST',
            body: JSON.stringify({ refreshToken: savedRefreshToken }),
          });
          await persistAuthSession(refreshed);
        }
      } catch {
        await clearStoredAuthSession();
        setAuthToken(null);
        setRefreshToken(null);
        setAuthUser(null);
      } finally {
        setHasLoadedAuthSession(true);
      }
    }
    void loadStoredAuthSession();
  }, [backendUrl, hasLoadedBackendUrl]);

  useEffect(() => {
    if (!hasLoadedBackendUrl || !hasLoadedAuthSession || !authToken) return;
    void loadContexts();
  }, [backendUrl, hasLoadedBackendUrl, hasLoadedAuthSession, authToken]);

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
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再开始录音。' });
    if (recorderState.isRecording || isUploadingAudio) return;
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

  async function uploadAudioPayload(payload: PendingAudioRetry) {
    if (!authToken) throw new Error('unauthorized');
    try {
      const uploaded = await authorizedJson<UploadAudioResult>(
        '/media/upload-audio',
        { method: 'POST', body: JSON.stringify({ ...payload, role: 'child' }) },
      );
      setPendingAudioRetry(null);
      const modeLabel = payload.intent === 'adjust' ? '重写这一版结果' : payload.contextId ? '接到当前创作线' : '开出新的创作线';
      await refreshAfterMutation(
        uploaded.contextId,
        `${modeLabel}已完成。转写=${uploaded.transcriptionStatus}${uploaded.transcriptionProvider ? `(${uploaded.transcriptionProvider})` : ''}，生成=${uploaded.storyStatus}${uploaded.storyProvider ? `(${uploaded.storyProvider})` : ''}。`,
        uploaded.storyStatus === 'generated' ? 'success' : 'warning',
      );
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

  async function stopAndUploadRecording() {
    const currentTarget = recordingTarget ?? { childId: childName.trim() || '可可', intent: 'continue' as AudioIntent, title: '新的语音创作', bannerMessage: '正在处理录音内容。' };
    setIsUploadingAudio(true);
    let handedToUpload = false;
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error('missing_recording_uri');
      const contentBase64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
      handedToUpload = true;
      await uploadAudioPayload({
        filename: `coco-recording-${Date.now()}.m4a`,
        contentBase64,
        childId: currentTarget.childId,
        contextId: currentTarget.contextId,
        intent: currentTarget.intent,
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

  async function handleRetryAudioUpload() {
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

  async function applyBackendUrl() {
    const normalized = normalizeBackendUrl(backendUrlDraft);
    setIsApplyingBackendUrl(true);
    try {
      await AsyncStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
      setBackendUrl(normalized);
      setBanner({ tone: 'info', message: `已切换 backend 地址到 ${normalized}。真机联调时，请确认手机和后端在同一局域网。` });
    } catch (error) {
      setBanner({ tone: 'error', message: `保存 backend 地址失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setIsApplyingBackendUrl(false);
    }
  }

  async function handleRegister() {
    const inviteCode = inviteCodeInput.trim().toUpperCase();
    const account = registerAccountInput.trim().toLowerCase();
    const password = registerPasswordInput;
    if (!inviteCode) return void setBanner({ tone: 'warning', message: '先输入邀请码，再尝试注册。' });
    const displayName = account || `coco-${inviteCode || 'user'}`;
    setIsAuthenticating(true);
    try {
      await backendJson<AuthResult>(backendUrl, '/auth/register', {
        method: 'POST',
        body: JSON.stringify({ inviteCode, displayName, account, password }),
      });
      setInviteCodeInput('');
      setRegisterAccountInput('');
      setRegisterPasswordInput('');
      setLoginAccountInput(account);
      setLoginPasswordInput('');
      setAuthMode('login');
      setBanner({ tone: 'success', message: '账户已创建，现在回到 coco。' });
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'invite_code_invalid'
          ? '邀请码无效或已停用。'
          : error instanceof Error && error.message === 'invite_code_already_used'
            ? '这个邀请码已经绑定过账号，不能重复注册。'
            : error instanceof Error && error.message === 'account_required'
                ? '请先填写账号。'
                : error instanceof Error && error.message === 'account_invalid'
                  ? '账号只能用小写字母、数字、点、下划线或中划线，长度 4 到 32 位。'
                  : error instanceof Error && error.message === 'account_taken'
                    ? '这个账号已经被占用。'
                    : error instanceof Error && error.message === 'password_required'
                      ? '请先填写密码。'
                      : error instanceof Error && error.message === 'password_too_short'
                        ? '密码至少需要 8 位。'
                        : `注册失败：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsAuthenticating(false);
    }
  }

  async function handleLogin() {
    const account = loginAccountInput.trim().toLowerCase();
    const password = loginPasswordInput;
    if (!account) return void setBanner({ tone: 'warning', message: '先输入账号，再尝试登录。' });
    setIsAuthenticating(true);
    try {
      const result = await backendJson<AuthResult>(backendUrl, '/auth/login', {
        method: 'POST',
        body: JSON.stringify({ account, password }),
      });
      await persistAuthSession(result);
      setLoginAccountInput('');
      setLoginPasswordInput('');
      setPendingAudioRetry(null);
      setWorkspaceScreen('capture');
      setBanner({ tone: 'success', message: `欢迎回来，${result.user.displayName}。` });
      await loadContexts();
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'invalid_credentials'
          ? '账号或密码不正确。'
          : error instanceof Error && error.message === 'password_required'
            ? '请先输入密码。'
            : `登录失败：${error instanceof Error ? error.message : 'unknown_error'}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsAuthenticating(false);
    }
  }

  async function handleLogout() {
    try {
      if (authToken || refreshToken) {
        await backendJson<{ ok: boolean }>(
          backendUrl,
          '/auth/logout',
          { method: 'POST', body: JSON.stringify({ refreshToken }) },
          authToken || undefined,
        );
      }
    } catch {
      // Ignore backend logout failure.
    } finally {
      await resetAuthSession('你已经退出登录。下次直接用账号密码回来即可。');
    }
  }

  function createTarget(): RecordingTarget {
    return { childId: childName.trim() || '可可', intent: 'continue', title: '新的语音创作', bannerMessage: '正在录音。停止后会直接创建一条新的语音创作线。' };
  }

  function continueTarget() {
    return detail ? { contextId: detail.session.id, childId: detail.session.childId, intent: 'continue' as AudioIntent, title: '继续当前创作线', bannerMessage: '正在为当前创作线录音。停止后会直接续写这一条。' } : null;
  }

  function adjustTarget() {
    return detail ? { contextId: detail.session.id, childId: detail.session.childId, intent: 'adjust' as AudioIntent, title: '调整当前结果', bannerMessage: '正在录音。停止后会把这段语音当作“怎么改这版结果”的要求。' } : null;
  }

  function renderBanner() {
    if (!banner) return null;
    const toneStyle = banner.tone === 'success' ? styles.bannerSuccess : banner.tone === 'warning' ? styles.bannerWarning : banner.tone === 'error' ? styles.bannerError : styles.bannerInfo;
    return (
      <View style={[styles.banner, toneStyle]}>
        <Text style={styles.bannerText}>{banner.message}</Text>
      </View>
    );
  }

  function renderRecordingPanel() {
    if (!recorderState.isRecording && !isUploadingAudio && !pendingAudioRetry) return null;
    return (
      <View style={styles.recordingPanel}>
        <Text style={styles.eyebrow}>{recorderState.isRecording ? '录音中' : isUploadingAudio ? '处理中' : '待重试'}</Text>
        <Text style={styles.panelTitle}>
          {recorderState.isRecording ? recordingTarget?.title || '正在处理语音输入' : isUploadingAudio ? '正在上传和刷新结果' : '上一次语音还保留着'}
        </Text>
        {recorderState.isRecording ? <Text style={styles.timer}>{formatTime(recorderState.durationMillis)}</Text> : null}
        <Text style={styles.helperText}>
          {recorderState.isRecording
            ? '停下后会立即进入上传和生成链路，不需要再切页面。'
            : isUploadingAudio
              ? '完成后会自动回到对应的结果页。'
              : '修正网络或 backend 地址后，可以直接补发，不需要重新录一遍。'}
        </Text>
        {!isUploadingAudio ? (
          <Pressable style={styles.darkButton} onPress={() => (recorderState.isRecording ? void stopAndUploadRecording() : void handleRetryAudioUpload())}>
            <Text style={styles.darkButtonText}>{recorderState.isRecording ? '停止并发送' : '重试这段语音'}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  function renderHero() {
    if (!authUser) {
      const isRegister = authMode === 'register';
      return (
        <View style={styles.authHeroCard}>
          <View style={[styles.authHeroBadge, isRegister ? styles.authHeroBadgeRegister : styles.authHeroBadgeLogin]}>
            <Text style={[styles.authHeroBadgeText, isRegister ? styles.authHeroBadgeTextRegister : styles.authHeroBadgeTextLogin]}>
              {isRegister ? '邀请码注册' : '继续创作'}
            </Text>
          </View>
          <Text style={styles.authHeroTitle}>{isRegister ? '开始你的 coco' : '回到 coco'}</Text>
          <Text style={styles.authHeroBody}>
            {isRegister ? '用邀请码创建账户，保存孩子的灵感宇宙。' : '继续记录孩子的灵感与作品。'}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>coco mobile</Text>
        <Text style={styles.heroTitle}>把移动端操作收束成三个任务：收灵感、选创作线、处理当前结果。</Text>
        <Text style={styles.heroBody}>不再把联调信息、列表和详情堆成一条长页，优先保证单手操作和语音入口的直觉性。</Text>
        {authUser ? (
          <View style={styles.heroStats}>
            <View style={styles.heroStat}><Text style={styles.heroStatLabel}>用户</Text><Text style={styles.heroStatValue}>{authUser.displayName}</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatLabel}>创作线</Text><Text style={styles.heroStatValue}>{contexts.length}</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatLabel}>当前焦点</Text><Text style={styles.heroStatValue}>{detail ? '结果页' : '收灵感'}</Text></View>
          </View>
        ) : null}
      </View>
    );
  }

  function renderConnectionCard() {
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View><Text style={styles.eyebrowDark}>设备连接</Text><Text style={styles.cardTitle}>真机联调入口</Text></View>
          <Pressable style={styles.chipButton} onPress={() => void applyBackendUrl()}><Text style={styles.chipButtonText}>{isApplyingBackendUrl ? '保存中...' : '保存地址'}</Text></Pressable>
        </View>
        <Text style={styles.helperText}>真机访问时不要用 `127.0.0.1`。这里应填写手机也能访问到的局域网地址。</Text>
        <TextInput value={backendUrlDraft} onChangeText={setBackendUrlDraft} autoCapitalize="none" autoCorrect={false} style={styles.input} placeholder={DEFAULT_BACKEND_URL} />
        <Text style={styles.metaText}>当前生效地址：{backendUrl}</Text>
      </View>
    );
  }

  function renderAuthScreen() {
    if (authMode === 'register') {
      return (
        <View style={styles.authFormCard}>
          <Text style={styles.authFieldLabel}>邀请码</Text>
          <TextInput
            value={inviteCodeInput}
            onChangeText={setInviteCodeInput}
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.input}
            placeholder="请输入邀请码"
            placeholderTextColor="#9A9A9A"
          />
          <Text style={styles.authFieldLabel}>账号</Text>
          <TextInput
            value={registerAccountInput}
            onChangeText={setRegisterAccountInput}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            placeholder="请输入账号"
            placeholderTextColor="#9A9A9A"
          />
          <Text style={styles.authFieldLabel}>密码</Text>
          <TextInput
            value={registerPasswordInput}
            onChangeText={setRegisterPasswordInput}
            secureTextEntry
            style={styles.input}
            placeholder="请输入密码"
            placeholderTextColor="#9A9A9A"
          />
          <Pressable style={[styles.authPrimaryButton, styles.authPrimaryButtonRegister]} onPress={() => void handleRegister()}>
            <Text style={styles.primaryButtonText}>{isAuthenticating ? '创建中...' : '创建账户'}</Text>
          </Pressable>
          <Pressable style={[styles.authSecondaryButton, styles.authSecondaryButtonRegister]} onPress={() => setAuthMode('login')}>
            <Text style={styles.secondaryButtonText}>回到登录</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.authFormCard}>
        <Text style={styles.authFieldLabel}>账号</Text>
        <TextInput
          value={loginAccountInput}
          onChangeText={setLoginAccountInput}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          placeholder="请输入账号"
          placeholderTextColor="#9A9A9A"
        />
        <Text style={styles.authFieldLabel}>密码</Text>
        <TextInput
          value={loginPasswordInput}
          onChangeText={setLoginPasswordInput}
          secureTextEntry
          style={styles.input}
          placeholder="请输入密码"
          placeholderTextColor="#9A9A9A"
        />
        <Pressable style={[styles.authPrimaryButton, styles.authPrimaryButtonLogin]} onPress={() => void handleLogin()}>
          <Text style={styles.primaryButtonText}>{isAuthenticating ? '进入中...' : '进入 coco'}</Text>
        </Pressable>
        <Pressable style={[styles.authSecondaryButton, styles.authSecondaryButtonLogin]} onPress={() => setAuthMode('register')}>
          <Text style={styles.secondaryButtonText}>创建账户</Text>
        </Pressable>
      </View>
    );
  }

  function renderTabs() {
    const tabs: Array<{ key: WorkspaceScreen; label: string }> = [{ key: 'capture', label: '收灵感' }, { key: 'library', label: '创作线' }, { key: 'detail', label: '当前结果' }];
    return (
      <View style={styles.tabs}>
        {tabs.map((tab) => (
          <Pressable key={tab.key} style={[styles.tab, workspaceScreen === tab.key ? styles.tabActive : null]} onPress={() => setWorkspaceScreen(tab.key)}>
            <Text style={[styles.tabText, workspaceScreen === tab.key ? styles.tabTextActive : null]}>{tab.label}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  function renderCaptureScreen() {
    const currentContinueTarget = continueTarget();
    return (
      <>
        <View style={styles.cardAccent}>
          <Text style={styles.eyebrow}>新的灵感</Text>
          <Text style={styles.cardTitleLight}>先记录这一刻，不要先想结构</Text>
          <Text style={styles.helperTextLight}>这里保留最短路径：写一句，或者直接说一句。生成之后自动进入结果页。</Text>
          <TextInput value={childName} onChangeText={setChildName} style={styles.inputLight} placeholder="孩子名字" placeholderTextColor="#ccd7d2" />
          <TextInput value={newIdea} onChangeText={setNewIdea} style={[styles.inputLight, styles.textArea]} multiline placeholder="例如：我觉得云后面有一座只在下雨天出现的剧院。" placeholderTextColor="#ccd7d2" />
          <Pressable style={styles.primaryButtonLight} onPress={() => void handleCreateText()}><Text style={styles.primaryButtonLightText}>{isSubmittingText ? '创建中...' : '用文字开始'}</Text></Pressable>
          <Pressable style={styles.secondaryButtonLight} onPress={() => void startRecording(createTarget())}><Text style={styles.secondaryButtonLightText}>直接录音开始</Text></Pressable>
        </View>
        {selectedSummary ? (
          <View style={styles.card}>
            <Text style={styles.eyebrowDark}>继续上次</Text>
            <Text style={styles.cardTitle}>{selectedSummary.title || '未命名创作'}</Text>
            <Text style={styles.helperText}>{selectedSummary.summary || '这条创作线已经建立，还在等待下一条输入。'}</Text>
            <View style={styles.rowWrap}>
              <Text style={styles.tag}>{selectedSummary.childId}</Text>
              <Text style={styles.tag}>{formatDateLabel(selectedSummary.updatedAt)}</Text>
            </View>
            <Pressable style={styles.primaryButton} onPress={() => setWorkspaceScreen('detail')}><Text style={styles.primaryButtonText}>回到当前结果页</Text></Pressable>
            <Pressable style={[styles.secondaryButton, !currentContinueTarget ? styles.buttonDisabled : null]} onPress={() => currentContinueTarget ? void startRecording(currentContinueTarget) : undefined}>
              <Text style={styles.secondaryButtonText}>继续这一条录音</Text>
            </Pressable>
          </View>
        ) : null}
        {renderConnectionCard()}
      </>
    );
  }

  function renderLibraryScreen() {
    return (
      <>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View><Text style={styles.eyebrowDark}>创作线列表</Text><Text style={styles.cardTitle}>先选中，再进入结果页</Text></View>
            <Pressable style={styles.chipButton} onPress={() => void loadContexts()}><Text style={styles.chipButtonText}>{isLoadingContexts ? '刷新中...' : '刷新'}</Text></Pressable>
          </View>
          <Text style={styles.helperText}>移动端不再把列表和详情混在一个长页面里。先挑当前任务，再继续或改写。</Text>
        </View>
        {contexts.length === 0 ? (
          <View style={styles.cardDark}>
            <Text style={styles.cardTitleLight}>还没有读到创作线</Text>
            <Text style={styles.helperTextLight}>先去“收灵感”里创建一条，或者检查 backend 地址和登录状态。</Text>
            <Pressable style={styles.primaryButton} onPress={() => setWorkspaceScreen('capture')}><Text style={styles.primaryButtonText}>去创建第一条</Text></Pressable>
          </View>
        ) : (
          contexts.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.contextCard, selectedContextId === item.id ? styles.contextCardActive : null]}
              onPress={async () => { if (await loadContextDetail(item.id)) setWorkspaceScreen('detail'); }}
            >
              <Text style={styles.contextTitle}>{item.title || '未命名创作'}</Text>
              <Text style={styles.contextTime}>{formatDateLabel(item.updatedAt)}</Text>
              <Text style={styles.helperText}>{item.summary || '这条创作线正在等待下一句灵感。'}</Text>
              <View style={styles.rowWrap}>
                <Text style={styles.tag}>{item.childId}</Text>
                <Text style={styles.tag}>{selectedContextId === item.id ? '当前焦点' : '点按进入'}</Text>
              </View>
            </Pressable>
          ))
        )}
      </>
    );
  }

  function renderDetailScreen() {
    const currentContinueTarget = continueTarget();
    const currentAdjustTarget = adjustTarget();
    if (!detail) {
      return (
        <View style={styles.cardDark}>
          <Text style={styles.cardTitleLight}>还没有选中创作线</Text>
          <Text style={styles.helperTextLight}>先去创作线列表里选一条，再回来处理当前结果。</Text>
          <Pressable style={styles.primaryButton} onPress={() => setWorkspaceScreen('library')}><Text style={styles.primaryButtonText}>去选创作线</Text></Pressable>
        </View>
      );
    }

    return (
      <>
        <View style={styles.card}>
          <Text style={styles.eyebrowDark}>当前结果</Text>
          <Text style={styles.cardTitle}>{detail.session.title || '未命名创作'}</Text>
          <Text style={styles.helperText}>{detail.session.summary || '这条创作线已经建立，等待更多内容长出来。'}</Text>
          <View style={styles.rowWrap}>
            <Text style={styles.tag}>{detail.session.childId}</Text>
            <Text style={styles.tag}>{detail.session.status}</Text>
            <Text style={styles.tag}>{formatDateLabel(detail.session.updatedAt)}</Text>
          </View>
          <Text style={styles.metaText}>风格 {detail.session.configJson?.style || 'default'} · 长度 {detail.session.configJson?.length || 'medium'} · 提示词 {detail.session.configJson?.systemPrompt ? 'custom' : 'default'}</Text>
        </View>
        <View style={styles.cardWarm}>
          <Text style={styles.eyebrowDark}>最新生成</Text>
          <Text style={styles.cardTitle}>{latestGenerated?.title || '这条创作线还没有最新作品'}</Text>
          <Text style={styles.helperText}>{latestGenerated?.sparkSummary || latestGenerated?.microStory || '先继续输入一条文字或语音，生成结果就会出现在这里。'}</Text>
          {(latestGenerated?.parentQuestionsJson || []).map((question) => <Text key={question} style={styles.questionText}>{question}</Text>)}
        </View>
        <View style={styles.card}>
          <Text style={styles.eyebrowDark}>消息流</Text>
          <Text style={styles.cardTitle}>最近这一条是怎么长出来的</Text>
          {detail.messages.slice(-6).map((message) => (
            <View key={message.id} style={styles.messageBubble}>
              <View style={styles.messageHeader}>
                <Text style={styles.messageRole}>{getRoleLabel(message.role)}</Text>
                <Text style={styles.messageTime}>{formatDateLabel(message.createdAt)}</Text>
              </View>
              <Text style={styles.messageText}>{getPreviewText(message)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.card}>
          <Text style={styles.eyebrowDark}>下一步</Text>
          <Text style={styles.cardTitle}>继续，或者改这版</Text>
          <View style={styles.tabs}>
            <Pressable style={[styles.tab, composerMode === 'continue' ? styles.tabActive : null]} onPress={() => setComposerMode('continue')}><Text style={[styles.tabText, composerMode === 'continue' ? styles.tabTextActive : null]}>继续这个创作</Text></Pressable>
            <Pressable style={[styles.tab, composerMode === 'adjust' ? styles.tabActive : null]} onPress={() => setComposerMode('adjust')}><Text style={[styles.tabText, composerMode === 'adjust' ? styles.tabTextActive : null]}>调整这次结果</Text></Pressable>
          </View>
          {composerMode === 'continue' ? (
            <>
              <Text style={styles.helperText}>把新的灵感接进当前这条创作线，故事会继续往前长。</Text>
              <TextInput value={continueText} onChangeText={setContinueText} style={[styles.input, styles.textArea]} multiline placeholder="补一句孩子刚刚又想到的话..." />
              <Pressable style={styles.primaryButton} onPress={() => void handleContinueText()}><Text style={styles.primaryButtonText}>{isSubmittingText ? '续写中...' : '发送文字继续'}</Text></Pressable>
              <Pressable style={[styles.secondaryButton, !currentContinueTarget ? styles.buttonDisabled : null]} onPress={() => currentContinueTarget ? void startRecording(currentContinueTarget) : undefined}>
                <Text style={styles.secondaryButtonText}>录音继续这一条</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.helperText}>保留当前核心设定，只针对这一版结果提出修改要求，不把它当成新的灵感输入。</Text>
              <TextInput value={adjustText} onChangeText={setAdjustText} style={[styles.input, styles.textArea]} multiline placeholder="例如：不要那么吓人，改得更温柔一点。" />
              <Pressable style={styles.primaryButton} onPress={() => void handleAdjustText()}><Text style={styles.primaryButtonText}>{isAdjustingText ? '改写中...' : '发送文字调整'}</Text></Pressable>
              <Pressable style={[styles.secondaryButton, !currentAdjustTarget ? styles.buttonDisabled : null]} onPress={() => currentAdjustTarget ? void startRecording(currentAdjustTarget) : undefined}>
                <Text style={styles.secondaryButtonText}>录音调整这版结果</Text>
              </Pressable>
            </>
          )}
        </View>
      </>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
      <StatusBar style={!isRestoringSession && !authUser ? 'dark' : 'light'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.safeArea, !isRestoringSession && !authUser ? styles.safeAreaAuth : null]}>
        <ScrollView contentContainerStyle={[styles.scrollContent, !isRestoringSession && !authUser ? styles.scrollContentAuth : null]}>
          {renderHero()}
          {renderBanner()}
          {renderRecordingPanel()}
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
              {renderTabs()}
              {workspaceScreen === 'capture' ? renderCaptureScreen() : null}
              {workspaceScreen === 'library' ? renderLibraryScreen() : null}
              {workspaceScreen === 'detail' ? renderDetailScreen() : null}
            </>
          ) : (
            <>
              {renderAuthScreen()}
              {renderConnectionCard()}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121815' },
  scrollContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40, gap: 16, backgroundColor: '#121815' },
  safeAreaAuth: { backgroundColor: '#fff9f1' },
  scrollContentAuth: { backgroundColor: '#fff9f1' },
  heroCard: { borderRadius: 30, padding: 24, backgroundColor: '#27443a', borderWidth: 1, borderColor: '#47675a', gap: 10 },
  heroTitle: { color: '#f7f2ea', fontSize: 29, lineHeight: 36, fontWeight: '700' },
  heroBody: { color: '#d4dfd9', fontSize: 15, lineHeight: 24 },
  authHeroCard: { borderRadius: 30, padding: 24, backgroundColor: '#fffdf9', borderWidth: 1, borderColor: '#f3ebe2', gap: 12 },
  authHeroBadge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  authHeroBadgeLogin: { backgroundColor: '#fde7d7' },
  authHeroBadgeRegister: { backgroundColor: '#e8f2ff' },
  authHeroBadgeText: { fontSize: 12, fontWeight: '600' },
  authHeroBadgeTextLogin: { color: '#b8693d' },
  authHeroBadgeTextRegister: { color: '#4f78b9' },
  authHeroTitle: { color: '#2c2c2c', fontSize: 34, lineHeight: 40, fontWeight: '700' },
  authHeroBody: { color: '#6b6b6b', fontSize: 14, lineHeight: 22 },
  heroStats: { flexDirection: 'row', gap: 10, marginTop: 8 },
  heroStat: { flex: 1, borderRadius: 18, padding: 14, backgroundColor: 'rgba(247, 242, 234, 0.12)', gap: 6 },
  heroStatLabel: { color: '#bad0c4', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  heroStatValue: { color: '#f7f2ea', fontSize: 15, fontWeight: '700' },
  eyebrow: { color: '#c5d6cf', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1.4 },
  eyebrowDark: { color: '#88745d', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1.2 },
  banner: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 14 },
  bannerInfo: { backgroundColor: '#ddeae4', borderColor: '#89a895' },
  bannerSuccess: { backgroundColor: '#e6f3e8', borderColor: '#8bb896' },
  bannerWarning: { backgroundColor: '#fff0df', borderColor: '#e3ad69' },
  bannerError: { backgroundColor: '#f9e2de', borderColor: '#d48a82' },
  bannerText: { color: '#29473d', fontSize: 14, lineHeight: 22 },
  recordingPanel: { borderRadius: 28, backgroundColor: '#f0cea9', borderWidth: 1, borderColor: '#d39a60', padding: 20, gap: 10 },
  panelTitle: { color: '#3d2413', fontSize: 24, lineHeight: 30, fontWeight: '700' },
  timer: { color: '#7b4319', fontSize: 32, fontWeight: '700' },
  helperText: { color: '#63584b', fontSize: 14, lineHeight: 22 },
  helperTextLight: { color: '#d7e2dd', fontSize: 14, lineHeight: 22 },
  darkButton: { borderRadius: 999, backgroundColor: '#3d2413', paddingVertical: 14, alignItems: 'center' },
  darkButtonText: { color: '#fff5ea', fontSize: 15, fontWeight: '700' },
  card: { borderRadius: 28, backgroundColor: '#f4eee5', padding: 20, gap: 12, borderWidth: 1, borderColor: '#e1d4c0' },
  cardAccent: { borderRadius: 30, backgroundColor: '#38584c', padding: 22, gap: 12, borderWidth: 1, borderColor: '#547367' },
  cardWarm: { borderRadius: 28, backgroundColor: '#e9d7bb', padding: 20, gap: 12, borderWidth: 1, borderColor: '#d5b689' },
  cardDark: { borderRadius: 28, backgroundColor: '#1c2421', padding: 22, gap: 12, borderWidth: 1, borderColor: '#303a36' },
  authFormCard: { borderRadius: 28, backgroundColor: '#ffffff', padding: 20, gap: 10, borderWidth: 1, borderColor: '#e5e2dc' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  cardTitle: { color: '#1f2724', fontSize: 25, lineHeight: 31, fontWeight: '700' },
  cardTitleLight: { color: '#f7f2ea', fontSize: 25, lineHeight: 31, fontWeight: '700' },
  input: { borderRadius: 20, borderWidth: 1, borderColor: '#d5c6af', backgroundColor: '#fff9f1', paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#1f2724' },
  authFieldLabel: { marginTop: 2, color: '#2c2c2c', fontSize: 13, fontWeight: '600' },
  inputLight: { borderRadius: 20, borderWidth: 1, borderColor: '#668378', backgroundColor: '#2f493f', paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#f7f2ea' },
  textArea: { minHeight: 108, textAlignVertical: 'top' },
  metaText: { color: '#786855', fontSize: 13, lineHeight: 20 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderRadius: 999, backgroundColor: '#e6dbc9', color: '#5c5042', paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, overflow: 'hidden' },
  primaryButton: { borderRadius: 999, backgroundColor: '#243b32', paddingVertical: 15, alignItems: 'center' },
  primaryButtonText: { color: '#f7f2ea', fontSize: 15, fontWeight: '700' },
  authPrimaryButton: { borderRadius: 18, paddingVertical: 16, alignItems: 'center', marginTop: 10 },
  authPrimaryButtonLogin: { backgroundColor: '#e08457' },
  authPrimaryButtonRegister: { backgroundColor: '#6e8fd6' },
  primaryButtonLight: { borderRadius: 999, backgroundColor: '#f0cea9', paddingVertical: 15, alignItems: 'center' },
  primaryButtonLightText: { color: '#452714', fontSize: 15, fontWeight: '700' },
  secondaryButton: { borderRadius: 999, borderWidth: 1, borderColor: '#b8a68d', paddingVertical: 15, alignItems: 'center', backgroundColor: '#fff8ef' },
  secondaryButtonText: { color: '#54473a', fontSize: 15, fontWeight: '700' },
  authSecondaryButton: { borderRadius: 18, borderWidth: 1, paddingVertical: 16, alignItems: 'center', backgroundColor: '#ffffff' },
  authSecondaryButtonLogin: { borderColor: '#efd6c4', backgroundColor: '#fff4ec' },
  authSecondaryButtonRegister: { borderColor: '#d5e1f7', backgroundColor: '#f4f7ff' },
  secondaryButtonLight: { borderRadius: 999, borderWidth: 1, borderColor: '#86a598', paddingVertical: 15, alignItems: 'center', backgroundColor: '#47685b' },
  secondaryButtonLightText: { color: '#f4eee5', fontSize: 15, fontWeight: '700' },
  chipButton: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#e5dbc9' },
  chipButtonText: { color: '#574b3f', fontSize: 13, fontWeight: '700' },
  buttonDisabled: { opacity: 0.6 },
  profileStrip: { borderRadius: 24, backgroundColor: '#1c2421', borderWidth: 1, borderColor: '#313c37', paddingHorizontal: 18, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  profileName: { color: '#f4eee5', fontSize: 18, fontWeight: '700' },
  profileMeta: { marginTop: 6, color: '#a1b3aa', fontSize: 13, lineHeight: 20 },
  tabs: { flexDirection: 'row', gap: 10 },
  tab: { flex: 1, borderRadius: 18, backgroundColor: '#1c2421', borderWidth: 1, borderColor: '#313c37', paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  tabActive: { backgroundColor: '#efe4d1', borderColor: '#efe4d1' },
  tabText: { color: '#9bb0a5', fontSize: 14, fontWeight: '700' },
  tabTextActive: { color: '#2f3a35' },
  contextCard: { borderRadius: 24, backgroundColor: '#f4eee5', borderWidth: 1, borderColor: '#e1d4c0', padding: 18, gap: 10 },
  contextCardActive: { backgroundColor: '#ead8bb', borderColor: '#d2af78' },
  contextTitle: { color: '#1f2724', fontSize: 19, lineHeight: 25, fontWeight: '700' },
  contextTime: { color: '#8a7660', fontSize: 12 },
  questionText: { color: '#4d4338', fontSize: 14, lineHeight: 22 },
  messageBubble: { borderRadius: 22, backgroundColor: '#ece7de', padding: 14, gap: 8 },
  messageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  messageRole: { color: '#54665c', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  messageTime: { color: '#837363', fontSize: 11 },
  messageText: { color: '#2c2d2b', fontSize: 14, lineHeight: 22 },
});
