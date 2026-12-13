function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

const rawApiBase = String(import.meta.env.VITE_API_BASE || '').trim();
const rawWsUrl = String(import.meta.env.VITE_WS_URL || '').trim();

export const API_BASE = rawApiBase ? stripTrailingSlash(rawApiBase) : '';

let inMemoryBearerToken = '';

export function setApiAuthToken(token: string): void {
  inMemoryBearerToken = token || '';
}

export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (!API_BASE) return cleanPath;
  return `${API_BASE}${cleanPath}`;
}

export function getWsUrl(): string {
  if (rawWsUrl) {
    const clean = stripTrailingSlash(rawWsUrl);
    if (clean.endsWith('/ws')) return clean;
    return `${clean}/ws`;
  }
  if (API_BASE) {
    try {
      const parsed = new URL(API_BASE);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}/ws`;
    } catch {
      // Fallback if API_BASE wasn't a full URL
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function getApiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...extra,
  };
  if (inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }
  return headers;
}
