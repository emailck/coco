import AsyncStorage from '@react-native-async-storage/async-storage';
import { backendJson } from './mobile-backend';
import { normalizeBackendUrl } from './mobile-config';
import type { AuthResult, AuthUser } from '../types';

export const BACKEND_URL_STORAGE_KEY = 'coco.mobile.backendUrl';
export const AUTH_ACCESS_TOKEN_STORAGE_KEY = 'coco.mobile.accessToken';
export const AUTH_REFRESH_TOKEN_STORAGE_KEY = 'coco.mobile.refreshToken';
export const AUTH_USER_STORAGE_KEY = 'coco.mobile.authUser';

export async function loadSavedBackendUrl(fallbackUrl: string) {
  const saved = await AsyncStorage.getItem(BACKEND_URL_STORAGE_KEY);
  return normalizeBackendUrl(saved || fallbackUrl);
}

export async function saveBackendUrl(url: string) {
  await AsyncStorage.setItem(BACKEND_URL_STORAGE_KEY, normalizeBackendUrl(url));
}

export async function clearStoredAuthSession() {
  await AsyncStorage.multiRemove([AUTH_ACCESS_TOKEN_STORAGE_KEY, AUTH_REFRESH_TOKEN_STORAGE_KEY, AUTH_USER_STORAGE_KEY]);
}

export async function persistStoredAuthSession(result: AuthResult) {
  await AsyncStorage.multiSet([
    [AUTH_ACCESS_TOKEN_STORAGE_KEY, result.accessToken],
    [AUTH_REFRESH_TOKEN_STORAGE_KEY, result.refreshToken],
    [AUTH_USER_STORAGE_KEY, JSON.stringify(result.user)],
  ]);
}

export async function persistStoredAuthUser(user: AuthUser) {
  const { accessToken, refreshToken } = await readStoredAuthTokens();
  if (!accessToken || !refreshToken) {
    return;
  }

  await persistStoredAuthSession({
    accessToken,
    refreshToken,
    accessTokenExpiresAt: '',
    refreshTokenExpiresAt: '',
    user,
  });
}

export async function readStoredAuthTokens() {
  const [[, accessToken], [, refreshToken]] = await AsyncStorage.multiGet([
    AUTH_ACCESS_TOKEN_STORAGE_KEY,
    AUTH_REFRESH_TOKEN_STORAGE_KEY,
  ]);

  return {
    accessToken: accessToken || null,
    refreshToken: refreshToken || null,
  };
}

export async function readStoredAuthUser() {
  const raw = await AsyncStorage.getItem(AUTH_USER_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    await AsyncStorage.removeItem(AUTH_USER_STORAGE_KEY);
    return null;
  }
}

export async function restoreStoredAuthSession(backendUrl: string, savedAccessToken: string, savedRefreshToken: string) {
  try {
    const data = await backendJson<{ user: AuthUser }>(backendUrl, '/auth/me', undefined, savedAccessToken);
    return {
      accessToken: savedAccessToken,
      refreshToken: savedRefreshToken,
      user: data.user,
      refreshedResult: null as AuthResult | null,
    };
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'unauthorized') {
      throw error;
    }

    const refreshed = await backendJson<AuthResult>(backendUrl, '/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: savedRefreshToken }),
    });

    await persistStoredAuthSession(refreshed);
    return {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      user: refreshed.user,
      refreshedResult: refreshed,
    };
  }
}
