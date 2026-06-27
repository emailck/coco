import { useMemo, useEffect, useState } from 'react';
import { backendJson } from '../lib/mobile-backend';
import { DEFAULT_BACKEND_URL, normalizeBackendUrl } from '../lib/mobile-config';
import {
  clearStoredAuthSession as clearStoredAuthSessionStore,
  loadSavedBackendUrl as loadSavedBackendUrlStore,
  persistStoredAuthSession,
  persistStoredAuthUser,
  readStoredAuthTokens,
  restoreStoredAuthSession,
  saveBackendUrl,
} from '../lib/mobile-session';
import type { AuthMode, AuthResult, AuthUser, BannerTone } from '../types';

const SESSION_EXPIRED_MESSAGE = '登录态已失效，请重新登录。';
const DISPLAY_NAME_MAX_LENGTH = 40;

export function useAuthSession({
  envBackendUrl,
  setBanner,
  onSessionReset,
}: {
  envBackendUrl?: string;
  setBanner: (value: { tone: BannerTone; message: string }) => void;
  onSessionReset: () => void;
}) {
  const normalizedEnvBackendUrl = useMemo(() => normalizeBackendUrl(envBackendUrl || DEFAULT_BACKEND_URL), [envBackendUrl]);

  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [backendUrl, setBackendUrl] = useState(normalizedEnvBackendUrl);
  const [backendUrlDraft, setBackendUrlDraft] = useState(normalizedEnvBackendUrl);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [registerAccountInput, setRegisterAccountInput] = useState('');
  const [registerPasswordInput, setRegisterPasswordInput] = useState('');
  const [loginAccountInput, setLoginAccountInput] = useState('');
  const [loginPasswordInput, setLoginPasswordInput] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isApplyingBackendUrl, setIsApplyingBackendUrl] = useState(false);
  const [hasLoadedBackendUrl, setHasLoadedBackendUrl] = useState(false);
  const [hasLoadedAuthSession, setHasLoadedAuthSession] = useState(false);

  const isRestoringSession = !hasLoadedBackendUrl || !hasLoadedAuthSession;

  async function clearStoredAuthSession() {
    await clearStoredAuthSessionStore();
  }

  async function persistAuthSession(result: AuthResult) {
    await persistStoredAuthSession(result);
    setAuthToken(result.accessToken);
    setRefreshToken(result.refreshToken);
    setAuthUser(result.user);
  }

  async function persistCurrentAuthUser(nextUser: AuthUser) {
    if (!authToken || !refreshToken) {
      throw new Error('unauthorized');
    }

    await persistStoredAuthUser(nextUser);
    setAuthUser(nextUser);
  }

  async function resetAuthSession(message: string) {
    await clearStoredAuthSession();
    setAuthToken(null);
    setRefreshToken(null);
    setAuthUser(null);
    setAuthMode('login');
    onSessionReset();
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

  useEffect(() => {
    async function loadSavedBackendUrl() {
      try {
        const nextUrl = await loadSavedBackendUrlStore(normalizedEnvBackendUrl);
        setBackendUrl(nextUrl);
        setBackendUrlDraft(nextUrl);
      } catch {
        setBackendUrl(normalizedEnvBackendUrl);
        setBackendUrlDraft(normalizedEnvBackendUrl);
      } finally {
        setHasLoadedBackendUrl(true);
      }
    }
    void loadSavedBackendUrl();
  }, [normalizedEnvBackendUrl]);

  useEffect(() => {
    if (!hasLoadedBackendUrl) return;

    async function loadStoredAuthSession() {
      try {
        const { accessToken: savedAccessToken, refreshToken: savedRefreshToken } = await readStoredAuthTokens();

        if (!savedAccessToken || !savedRefreshToken) {
          await clearStoredAuthSession();
          setHasLoadedAuthSession(true);
          return;
        }

        try {
          const restored = await restoreStoredAuthSession(backendUrl, savedAccessToken, savedRefreshToken);
          setAuthToken(restored.accessToken);
          setRefreshToken(restored.refreshToken);
          setAuthUser(restored.user);
        } catch {
          await clearStoredAuthSession();
          setAuthToken(null);
          setRefreshToken(null);
          setAuthUser(null);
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

  async function applyBackendUrl() {
    const normalized = normalizeBackendUrl(backendUrlDraft);
    setIsApplyingBackendUrl(true);
    try {
      await saveBackendUrl(normalized);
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
      setBanner({ tone: 'success', message: `欢迎回来，${result.user.displayName}。` });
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

  async function updateDisplayName(displayNameInput: string) {
    const displayName = displayNameInput.trim();
    if (!displayName) {
      throw new Error('display_name_required');
    }

    if (displayName.length > DISPLAY_NAME_MAX_LENGTH) {
      throw new Error('display_name_invalid');
    }

    const result = await authorizedJson<{ user: AuthUser }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });

    await persistCurrentAuthUser(result.user);
    return result.user;
  }

  return {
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
  };
}
