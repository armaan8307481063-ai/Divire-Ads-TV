/**
 * Safe JSON-first API client utility.
 * Prevents "Unexpected token '<', '<!doctype '... is not valid JSON" crashes
 * when a static host (e.g. Firebase Hosting SPA rewrite) returns HTML instead of JSON.
 */

export const CLOUD_SESSION_TOKEN = 'cloud-session-verified';

const rawApiBase =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '';

export const API_BASE_URL = rawApiBase.trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export interface ApiJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  isHtml: boolean;
  endpointUnavailable: boolean;
}

function looksLikeHtml(text: string, contentType: string): boolean {
  if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
    return true;
  }
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    trimmed.startsWith('<')
  );
}

export async function apiFetchJson<T = Record<string, unknown>>(
  path: string,
  init?: RequestInit
): Promise<ApiJsonResult<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.headers || {}),
      },
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();
    const htmlDetected = looksLikeHtml(rawText, contentType);

    if (htmlDetected) {
      return {
        ok: false,
        status: res.status,
        data: null,
        isHtml: true,
        endpointUnavailable: true,
        error:
          res.status === 404
            ? 'Authentication API endpoint (/api) is not available on this host.'
            : 'The server returned an HTML page instead of JSON. Check that the backend API is running and hosting rewrites do not redirect /api/* to index.html.',
      };
    }

    if (!rawText.trim()) {
      return {
        ok: res.ok,
        status: res.status,
        data: null,
        isHtml: false,
        endpointUnavailable: res.status === 404 || res.status === 405,
        error: res.ok ? null : `Server returned an empty response (HTTP ${res.status}).`,
      };
    }

    let parsed: T | null = null;
    try {
      parsed = JSON.parse(rawText) as T;
    } catch {
      return {
        ok: false,
        status: res.status,
        data: null,
        isHtml: false,
        endpointUnavailable: res.status === 404 || res.status === 502 || res.status === 503,
        error: `Unexpected non-JSON response from server (HTTP ${res.status}).`,
      };
    }

    const parsedRecord = parsed as Record<string, unknown> | null;
    const serverError =
      parsedRecord && typeof parsedRecord.error === 'string'
        ? parsedRecord.error
        : parsedRecord && typeof parsedRecord.message === 'string' && !res.ok
          ? parsedRecord.message
          : null;

    if (!res.ok || (parsedRecord && parsedRecord.success === false)) {
      return {
        ok: false,
        status: res.status,
        data: parsed,
        isHtml: false,
        endpointUnavailable: res.status === 404 || res.status === 405,
        error: serverError || `Request failed with status ${res.status}.`,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed,
      isHtml: false,
      endpointUnavailable: false,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      isHtml: false,
      endpointUnavailable: true,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach the server. Please check your network connection.',
    };
  }
}
