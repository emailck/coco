import { normalizeBackendUrl } from './mobile-config';

export async function backendJson<T>(baseUrl: string, pathname: string, init?: RequestInit, authToken?: string) {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);
  const response = await fetch(`${normalizeBackendUrl(baseUrl)}${pathname}`, { ...init, headers });
  const raw = await response.text();
  const data = raw ? (JSON.parse(raw) as T | { error?: string }) : null;
  if (!response.ok) throw new Error(typeof data === 'object' && data && 'error' in data ? String(data.error) : `request_failed_${response.status}`);
  return data as T;
}
