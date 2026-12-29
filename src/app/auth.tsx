import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { apiRequest, ApiError } from '../shared/api/client';
import { authApi, type AuthUser, type SessionData } from '../features/admin/admin-api';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  csrfToken: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [csrfToken, setCsrfToken] = useState('');

  useEffect(() => {
    let active = true;
    authApi
      .session()
      .then((session) => {
        if (!active) return;
        setUser(session.user);
        setCsrfToken(session.csrfToken);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setCsrfToken('');
        setStatus('anonymous');
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session: SessionData = await authApi.login(email, password);
    setUser(session.user);
    setCsrfToken(session.csrfToken);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      if (csrfToken) await authApi.logout(csrfToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        // Even if revocation fails, local auth state must not keep trusting a
        // session the browser can no longer safely use.
      }
    } finally {
      setUser(null);
      setCsrfToken('');
      setStatus('anonymous');
      queryClient.clear();
    }
  }, [csrfToken, queryClient]);

  const value = useMemo(
    () => ({ status, user, csrfToken, login, logout }),
    [csrfToken, login, logout, status, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <main className="centered-page" role="status">
        <div className="fp-spinner" aria-hidden="true" />
        <p>Checking your session…</p>
      </main>
    );
  }
  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

export async function optionalSession(): Promise<SessionData | null> {
  try {
    return await apiRequest<SessionData>('/auth/session');
  } catch {
    return null;
  }
}

