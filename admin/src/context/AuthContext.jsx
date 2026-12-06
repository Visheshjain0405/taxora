import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';
import { setUnauthorizedHandler } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const restoreSession = useCallback(async () => {
    setLoading(true);
    try {
      const [meResult, setupResult] = await Promise.allSettled([
        authService.getMe(),
        authService.getSetupStatus(),
      ]);

      if (meResult.status === 'fulfilled' && meResult.value?.user) {
        setUser(meResult.value.user);
      } else {
        setUser(null);
      }

      if (setupResult.status === 'fulfilled') {
        setSetupRequired(Boolean(setupResult.value?.setupRequired));
      } else {
        setSetupRequired(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(async ({ email, password }) => {
    const res = await authService.login({ email, password });
    setUser(res.user);
    setSetupRequired(false);
    return res.user;
  }, []);

  const clientLogin = useCallback(async ({ email, password }) => {
    const res = await authService.clientLogin({ email, password });
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const completeSetup = useCallback(async ({ name, email, password }) => {
    const res = await authService.setupAdmin({ name, email, password });
    setSetupRequired(false);
    return res;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      loading,
      setupRequired,
      login,
      clientLogin,
      logout,
      completeSetup,
      restoreSession,
    }),
    [user, loading, setupRequired, login, clientLogin, logout, completeSetup, restoreSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
