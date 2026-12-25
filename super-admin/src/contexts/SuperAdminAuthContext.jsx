import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setUnauthorizedHandler } from '../services/apiClient';
import { superAdminAuthService } from '../services/superAdminAuthService';

const SuperAdminAuthContext = createContext(null);

export function SuperAdminAuthProvider({ children }) {
  const [superAdmin, setSuperAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async () => {
    try {
      const res = await superAdminAuthService.getMe();
      setSuperAdmin(res?.superAdmin || null);
      return res?.superAdmin || null;
    } catch {
      setSuperAdmin(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSuperAdmin(null);
    });
    verifySession();
    return () => setUnauthorizedHandler(null);
  }, [verifySession]);

  const login = useCallback(async ({ email, password }) => {
    const res = await superAdminAuthService.login({ email, password });
    setSuperAdmin(res?.superAdmin || null);
    return res?.superAdmin || null;
  }, []);

  const logout = useCallback(async () => {
    try {
      await superAdminAuthService.logout();
    } finally {
      setSuperAdmin(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      superAdmin,
      loading,
      isAuthenticated: Boolean(superAdmin),
      login,
      logout,
      verifySession,
    }),
    [superAdmin, loading, login, logout, verifySession]
  );

  return (
    <SuperAdminAuthContext.Provider value={value}>
      {children}
    </SuperAdminAuthContext.Provider>
  );
}

export function useSuperAdminAuth() {
  const ctx = useContext(SuperAdminAuthContext);
  if (!ctx) {
    throw new Error('useSuperAdminAuth must be used within SuperAdminAuthProvider.');
  }
  return ctx;
}
