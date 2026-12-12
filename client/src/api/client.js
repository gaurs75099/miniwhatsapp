/**
 * @file HTTP API fetch wrapper with 15s timeout, offline checks, proxy 502/503 mapping, and 401 dispatch.
 */
import { getTokenStorageKey } from '../utils/format';

/** Structured API error carrying HTTP status, machine-readable code, and response payload. */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN_ERROR', data = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/**
 * Performs an authenticated JSON API call against `/api/*`.
 * Dispatches `miniwa:unauthorized` on 401 so AuthContext logs out cleanly.
 */
export async function apiRequest(path, options = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('You appear to be offline. Check your internet connection.', {
      status: 0,
      code: 'OFFLINE',
    });
  }

  const token = localStorage.getItem(getTokenStorageKey());
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 15000);

  try {
    const res = await fetch(`/api${path}`, { ...options, headers, signal: controller.signal });
    const rawText = await res.text();
    let data = {};
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      if (res.status === 401 && token && path !== '/auth/me') {
        window.dispatchEvent(new CustomEvent('miniwa:unauthorized'));
      }
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        throw new ApiError(
          'Backend server is currently unavailable. Please wait a moment and try again.',
          { status: res.status, code: 'SERVER_UNAVAILABLE', data }
        );
      }
      if (res.status === 429) {
        throw new ApiError('Too many requests. Please slow down and try again.', {
          status: 429,
          code: 'RATE_LIMITED',
          data,
        });
      }
      throw new ApiError(data.error || `Request failed (${res.status})`, {
        status: res.status,
        code: data.code || `HTTP_${res.status}`,
        data,
      });
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Server is taking too long to respond.', {
        status: 0,
        code: 'TIMEOUT',
      });
    }
    throw new ApiError(
      'Cannot connect to server. Please check that the server is running and use https:// URL.',
      { status: 0, code: 'SERVER_UNREACHABLE' }
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Lightweight ping to verify backend + MongoDB availability. */
export function checkServerHealth() {
  return apiRequest('/health', { timeoutMs: 4000 });
}

/**
 * Uploads multipart `FormData` (e.g., CV/Resume PDF/DOCX/TXT) to `/api/*` with Bearer auth.
 * Intentionally omits `Content-Type` so the browser sets the multipart boundary automatically.
 */
export async function apiUpload(path, formData, options = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('You appear to be offline. Check your internet connection.', {
      status: 0,
      code: 'OFFLINE',
    });
  }

  const token = localStorage.getItem(getTokenStorageKey());
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 20000);

  try {
    const res = await fetch(`/api${path}`, {
      method: 'POST',
      headers,
      body: formData,
      signal: controller.signal,
    });
    const rawText = await res.text();
    let data = {};
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      if (res.status === 401 && token) {
        window.dispatchEvent(new CustomEvent('miniwa:unauthorized'));
      }
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        throw new ApiError(
          'Backend server is currently unavailable. Please wait a moment and try again.',
          { status: res.status, code: 'SERVER_UNAVAILABLE', data }
        );
      }
      if (res.status === 429) {
        throw new ApiError('Too many requests. Please slow down and try again.', {
          status: 429,
          code: 'RATE_LIMITED',
          data,
        });
      }
      throw new ApiError(data.error || `Upload failed (${res.status})`, {
        status: res.status,
        code: data.code || `HTTP_${res.status}`,
        data,
      });
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err && err.name === 'AbortError') {
      throw new ApiError('Upload timed out. Please try a smaller CV file.', {
        status: 0,
        code: 'TIMEOUT',
      });
    }
    throw new ApiError(
      'Cannot connect to server. Please check that the server is running.',
      { status: 0, code: 'SERVER_UNREACHABLE' }
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends an authenticated POST request and consumes a Server-Sent Events (`text/event-stream`)
 * response chunk-by-chunk, invoking `onEvent(eventName, data)` as frames arrive.
 */
export async function apiStream(path, { body, signal, onEvent } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('You appear to be offline. Check your internet connection.', {
      status: 0,
      code: 'OFFLINE',
    });
  }

  const token = localStorage.getItem(getTokenStorageKey());
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body || {}),
      signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
    throw new ApiError(
      'Cannot connect to server. Please check that the server is running.',
      { status: 0, code: 'SERVER_UNREACHABLE' }
    );
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }
    if (res.status === 401 && token) window.dispatchEvent(new CustomEvent('miniwa:unauthorized'));
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new ApiError('Backend server is currently unavailable.', {
        status: res.status,
        code: 'SERVER_UNAVAILABLE',
      });
    }
    throw new ApiError(data.error || `Stream failed (${res.status})`, {
      status: res.status,
      code: data.code || `HTTP_${res.status}`,
      data,
    });
  }

  if (!res.body) throw new ApiError('Streaming is not supported by this browser.', { status: 0 });

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatchFrame = (rawFrame) => {
    const lines = rawFrame.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];
    for (const line of lines) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) return;
    try {
      const payload = JSON.parse(dataLines.join('\n'));
      if (typeof onEvent === 'function') onEvent(eventName, payload);
    } catch {
      // Ignore malformed frame
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() || '';
    for (const frame of frames) {
      if (frame.trim()) dispatchFrame(frame);
    }
  }
  if (buffer.trim()) dispatchFrame(buffer);
}
