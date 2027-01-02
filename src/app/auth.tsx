import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../lib/api';
import { apiErrorStatus } from '../lib/errors';
import { languageTag, parseAccountLanguage } from '../lib/languages';
import { AuthContext, useAuth, type AuthUser } from './useAuth';

const SESSION_CACHE_KEY = 'pmk_cached_user';
const AUTH_SYNC_CHANNEL = 'pmk_auth_sync';
const AUTH_SYNC_STORAGE_KEY = 'pmk_auth_sync_signal';

function normalizeUserLanguage<T extends { preferred_language?: string | null }>(user: T) {
  const code = parseAccountLanguage(user?.preferred_language);
  return code && code !== user.preferred_language ? { ...user, preferred_language: code } : user;
}

// Helper to decode JWT payload safely
const decodeToken = (token: string): AuthUser | null => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload: AuthUser = JSON.parse(jsonPayload);
    return normalizeUserLanguage(payload);
  } catch (e) {
    console.error('Failed to decode token', e);
    return null;
  }
};

const loadCachedUser = (): AuthUser | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.exp === 'number' && parsed.exp * 1000 > Date.now()) {
      return normalizeUserLanguage(parsed);
    }
    sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
  return null;
};

const saveCachedUser = (payload: AuthUser | null) => {
  try {
    if (payload) {
      sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(payload));
    } else {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

const broadcastAuthSignal = (type: 'login' | 'logout') => {
  const message = { type, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      ch.postMessage(message);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  try {
    localStorage.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(message));
  } catch {
    // Ignore storage errors
  }
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(() => loadCachedUser());
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const { i18n } = useTranslation();
  const i18nRef = useRef(i18n);
  useEffect(() => {
    i18nRef.current = i18n;
  }, [i18n]);

  const applyPreferredLanguage = useCallback((preferredLanguage?: string | null) => {
    const code = parseAccountLanguage(preferredLanguage);
    if (!code) return;
    const target = languageTag(code);
    if (i18nRef.current.language !== target) {
      void i18nRef.current.changeLanguage(target);
    }
  }, []);

  const applyTokenPayload = useCallback(
    (token: string) => {
      const payload = decodeToken(token);
      if (payload && typeof payload.exp === 'number' && payload.exp * 1000 > Date.now()) {
        setUser(payload);
        saveCachedUser(payload);
        setAuthError(false);
        applyPreferredLanguage(payload.preferred_language);
        return payload;
      }
      setUser(null);
      saveCachedUser(null);
      return null;
    },
    [applyPreferredLanguage]
  );

  const fetchAuth = useCallback(
    () =>
      api
        .get('/user/me')
        .then((res) => {
          if (res.data?.token) {
            applyTokenPayload(res.data.token);
          }
        })
        .catch((e: unknown) => {
          const status = apiErrorStatus(e);
          if (status === 401 || status === 403) {
            setUser(null);
            saveCachedUser(null);
          } else {
            // Transient 5xx (e.g. 502 Bad Gateway) or network error:
            // Keep cached user if available, and flag authError so protected/staff routes don't redirect away.
            const cached = loadCachedUser();
            if (cached) {
              setUser(cached);
              saveCachedUser(cached);
              applyPreferredLanguage(cached.preferred_language);
            } else {
              setAuthError(true);
            }
          }
        })
        .finally(() => {
          // Clean up legacy localStorage token if present
          localStorage.removeItem('token');
          setLoading(false);
        }),
    [applyTokenPayload, applyPreferredLanguage]
  );

  const initAuth = useCallback(async () => {
    setLoading(true);
    setAuthError(false);
    await fetchAuth();
  }, [fetchAuth]);

  useEffect(() => {
    // Initial state is already loading=true / authError=false, so skip initAuth's resets.
    void fetchAuth();
  }, [fetchAuth]);

  const login = useCallback(
    (token: string) => {
      // Decode token for client-side state without persisting raw token in localStorage
      const payload = applyTokenPayload(token);
      if (payload) {
        broadcastAuthSignal('login');
      }
    },
    [applyTokenPayload]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      console.error('Failed to logout cleanly on server', e);
    } finally {
      localStorage.removeItem('token');
      saveCachedUser(null);
      setAuthError(false);
      setUser(null);
      broadcastAuthSignal('logout');
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/user/me');
      if (res.data?.token) {
        return applyTokenPayload(res.data.token);
      }
    } catch (e) {
      const status = apiErrorStatus(e);
      if (status === 401 || status === 403) {
        setUser(null);
        saveCachedUser(null);
      } else {
        console.error('Failed to refresh user', e);
      }
    }
    return null;
  }, [applyTokenPayload]);

  useEffect(() => {
    const handleSyncType = (type?: string) => {
      if (type === 'login') {
        void refreshUser();
      } else if (type === 'logout') {
        saveCachedUser(null);
        setAuthError(false);
        setUser(null);
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        channel.onmessage = (ev) => handleSyncType(ev.data?.type);
      }
    } catch {
      channel = null;
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== AUTH_SYNC_STORAGE_KEY || !ev.newValue) return;
      try {
        const parsed = JSON.parse(ev.newValue);
        handleSyncType(parsed?.type);
      } catch {
        // Ignore malformed payloads
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, [refreshUser]);

  const contextValue = useMemo(
    () => ({ user, login, logout, loading, authError, refreshUser, retryAuth: initAuth }),
    [user, login, logout, loading, authError, refreshUser, initAuth]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

const AuthConnectionError = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="page sect">
      <div className="blank">
        <p className="h2">{t('sharedUi.unreachable')}</p>
        <p className="small">{t('sharedUi.gateway_error')}</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: '1rem' }}>
          <button type="button" className="button button-primary" onClick={onRetry}>
            {t('sharedUi.retry')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { user, authError, retryAuth } = useAuth();
  const location = useLocation();
  if (!user && authError) {
    return <AuthConnectionError onRetry={retryAuth} />;
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  return children;
};

export const StaffRoute = ({ children }: { children: ReactNode }) => {
  const { user, authError, retryAuth } = useAuth();
  if (!user && authError) {
    return <AuthConnectionError onRetry={retryAuth} />;
  }
  if (!user || (user.role !== 'admin' && user.role !== 'moderator' && user.role !== 'reviewer')) {
    return <Navigate to="/" />;
  }
  return children;
};
