import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ClientRole, TeamId } from '../../engine/types.ts';
import { API_BASE, getApiHeaders, getApiUrl, setApiAuthToken } from '../net/apiConfig.ts';

export interface AuthUser {
  username: string;
  displayName: string;
  role: ClientRole;
  teamId: TeamId | null;
}

interface AuthContextValue {
  initialized: boolean;
  authLoading: boolean;
  user: AuthUser | null;
  wsToken: string;
  authError: string | null;
  clearAuthError: () => void;
  setAuthErrorMessage: (msg: string | null) => void;
  refreshSession: () => Promise<void>;
  setupAccounts: (params: {
    adminPassword: string;
    redPassword: string;
    bluePassword: string;
    yellowPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  login: (
    username: string,
    password: string,
    area: 'player' | 'admin'
  ) => Promise<{ ok: boolean; error?: string }>;
  loginProjector: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function parseJsonSafe(res: Response): Promise<{ okJson: boolean; data: any }> {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return { okJson: false, data: null };
  }
  try {
    const data = await res.json();
    return { okJson: true, data };
  } catch {
    return { okJson: false, data: null };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialized, setInitialized] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [wsToken, setWsToken] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/auth/me'), {
        credentials: 'include',
        headers: getApiHeaders(),
        cache: 'no-store',
      });
      const { okJson, data } = await parseJsonSafe(res);
      if (!res.ok || !okJson) {
        setUser(null);
        setWsToken('');
        setApiAuthToken('');
        if (!okJson) {
          setAuthError('Chưa kết nối được máy chủ API (hãy cấu hình VITE_API_BASE tới backend Node.js).');
        }
        return;
      }
      setInitialized(Boolean(data.initialized));
      if (data.authenticated && data.user && data.wsToken) {
        const nextToken = String(data.wsToken);
        setUser(data.user as AuthUser);
        setWsToken(nextToken);
        setApiAuthToken(nextToken);
      } else {
        setUser(null);
        setWsToken('');
        setApiAuthToken('');
      }
    } catch {
      setUser(null);
      setWsToken('');
      setApiAuthToken('');
      const target = API_BASE || (typeof window !== 'undefined' ? window.location.origin : '');
      setAuthError(
        `Không thể kết nối máy chủ API (${target}). Kiểm tra lại Render đã chạy chưa hoặc biến VITE_API_BASE / CORS_ORIGIN.`
      );
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const setupAccounts = useCallback(
    async (params: {
      adminPassword: string;
      redPassword: string;
      bluePassword: string;
      yellowPassword: string;
    }) => {
      setAuthError(null);
      try {
        const res = await fetch(getApiUrl('/api/auth/setup'), {
          method: 'POST',
          credentials: 'include',
          headers: getApiHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(params),
        });
        const { okJson, data } = await parseJsonSafe(res);
        if (!okJson) {
          const msg = 'Chưa cấu hình VITE_API_BASE tới máy chủ Node.js nên không thể thiết lập tài khoản.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        if (!res.ok || !data?.ok) {
          const msg = data?.error || 'Không thể thiết lập tài khoản.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        const nextToken = String(data.wsToken || '');
        setInitialized(true);
        setUser(data.user as AuthUser);
        setWsToken(nextToken);
        setApiAuthToken(nextToken);
        return { ok: true };
      } catch {
        const target = API_BASE || (typeof window !== 'undefined' ? window.location.origin : '');
        const msg = `Lỗi kết nối máy chủ (${target}) khi thiết lập tài khoản.`;
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const login = useCallback(async (username: string, password: string, area: 'player' | 'admin') => {
    setAuthError(null);
    try {
      const res = await fetch(getApiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ username, password, area }),
      });
      const { okJson, data } = await parseJsonSafe(res);
      if (!okJson) {
        const msg =
          'Không tìm thấy máy chủ API xác thực. Nếu đang chạy trên Netlify, hãy cấu hình biến môi trường VITE_API_BASE trỏ về backend Node.js.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      if (!res.ok || !data?.ok) {
        const msg = data?.error || 'Đăng nhập thất bại.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      const nextToken = String(data.wsToken || '');
      setUser(data.user as AuthUser);
      setWsToken(nextToken);
      setApiAuthToken(nextToken);
      return { ok: true };
    } catch {
      const target = API_BASE || (typeof window !== 'undefined' ? window.location.origin : '');
      const msg = `Không thể kết nối máy chủ xác thực (${target}). Hãy kiểm tra Render đang chạy, link VITE_API_BASE đúng và CORS_ORIGIN hợp lệ.`;
      setAuthError(msg);
      return { ok: false, error: msg };
    }
  }, []);

  const loginProjector = useCallback(async (pin: string) => {
    setAuthError(null);
    try {
      const res = await fetch(getApiUrl('/api/auth/projector'), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pin }),
      });
      const { okJson, data } = await parseJsonSafe(res);
      if (!okJson) {
        const msg = 'Không tìm thấy máy chủ API trình chiếu (kiểm tra biến VITE_API_BASE).';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      if (!res.ok || !data?.ok) {
        const msg = data?.error || 'Mã trình chiếu không hợp lệ.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      const nextToken = String(data.wsToken || '');
      setUser(data.user as AuthUser);
      setWsToken(nextToken);
      setApiAuthToken(nextToken);
      return { ok: true };
    } catch {
      const msg = 'Không thể kết nối máy chủ trình chiếu.';
      setAuthError(msg);
      return { ok: false, error: msg };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(getApiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
    } catch {}
    setUser(null);
    setWsToken('');
    setApiAuthToken('');
    setAuthError(null);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const setAuthErrorMessage = useCallback((msg: string | null) => setAuthError(msg), []);

  return (
    <AuthContext.Provider
      value={{
        initialized,
        authLoading,
        user,
        wsToken,
        authError,
        clearAuthError,
        setAuthErrorMessage,
        refreshSession,
        setupAccounts,
        login,
        loginProjector,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
