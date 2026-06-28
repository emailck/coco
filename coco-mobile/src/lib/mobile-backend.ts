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

export async function backendNdjson(
  baseUrl: string,
  pathname: string,
  init: RequestInit,
  authToken: string | null,
  onEvent: (event: unknown) => void,
) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);

  if (typeof XMLHttpRequest !== 'undefined') {
    await backendNdjsonXhr(`${normalizeBackendUrl(baseUrl)}${pathname}`, init, headers, onEvent);
    return;
  }

  const response = await fetch(`${normalizeBackendUrl(baseUrl)}${pathname}`, { ...init, headers });
  if (!response.ok) {
    const raw = await response.text();
    throw new Error(raw || `request_failed_${response.status}`);
  }
  const body = response.body as unknown as { getReader?: () => ReadableStreamDefaultReader<Uint8Array> } | null;
  if (!body?.getReader) {
    const raw = await response.text();
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (trimmed) onEvent(JSON.parse(trimmed) as unknown);
    }
    return;
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      onEvent(JSON.parse(trimmed) as unknown);
    }
  }

  const tail = buffer.trim();
  if (tail) onEvent(JSON.parse(tail) as unknown);
}

function backendNdjsonXhr(
  url: string,
  init: RequestInit,
  headers: Headers,
  onEvent: (event: unknown) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let processedLength = 0;
    let buffer = '';

    function parseAvailableText() {
      const chunk = xhr.responseText.slice(processedLength);
      processedLength = xhr.responseText.length;
      if (!chunk) return;

      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) onEvent(JSON.parse(trimmed) as unknown);
      }
    }

    xhr.open(init.method || 'GET', url, true);
    headers.forEach((value, key) => xhr.setRequestHeader(key, value));
    xhr.onprogress = parseAvailableText;
    xhr.onreadystatechange = () => {
      if (xhr.readyState === 3) {
        parseAvailableText();
      }
    };
    xhr.onload = () => {
      try {
        parseAvailableText();
        const tail = buffer.trim();
        buffer = '';
        if (tail) onEvent(JSON.parse(tail) as unknown);

        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(xhr.responseText || `request_failed_${xhr.status}`));
          return;
        }
        resolve();
      } catch (error) {
        reject(error);
      }
    };
    xhr.onerror = () => reject(new Error('network_error'));
    xhr.ontimeout = () => reject(new Error('request_timeout'));
    xhr.send(init.body as XMLHttpRequestBodyInit | null | undefined);
  });
}
