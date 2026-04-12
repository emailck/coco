export const DEFAULT_BACKEND_URL = 'http://127.0.0.1:3001';

export function normalizeBackendUrl(raw: string) {
  return (raw.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
}
