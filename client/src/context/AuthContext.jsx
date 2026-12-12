/**
 * @file Authentication React context: restores JWT sessions, handles 401 logout, and auto-retries on 5xx outages.
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../api/client';
import { getTokenStorageKey } from '../utils/format';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const storageKey = getTokenStorageKey();
  const [token, setToken] = useState(() => localStorage.getItem(storageKey));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(storageKey)));
  const [serverError, setServerError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  const retrySession = useCallback(() => {
    setRetryTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    if (!token) {
      setUser(null);
      setServerError('');
      setLoading(false);
      return;
    }

    setLoading((prev) => prev || !user);
    apiRequest('/auth/me')
      .then((data) => {
        if (active) {
          setUser(data.user);
          setServerError('');
        }
      })
      .catch((err) => {
        if (!active) return;
        // Clear token only on explicit 401; preserve session and retry if server/network is temporarily down
        if (err && err.status === 401) {
          localStorage.removeItem(storageKey);
          setToken(null);
          setUser(null);
          setServerError('');
        } else {
          setServerError(
            (err && err.message) || 'Backend server is currently unavailable.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, storageKey, retryTick]);

  // Auto-retry session restore every 5s while backend is unreachable
  useEffect(() => {
    if (!serverError || !token || user) return undefined;
    const timer = setInterval(() => {
      setRetryTick((n) => n + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [serverError, token, user]);

  const loginSuccess = useCallback((nextToken, nextUser) => {
    localStorage.setItem(storageKey, nextToken);
    setServerError('');
    setToken(nextToken);
    setUser(nextUser);
  }, [storageKey]);

  const logout = useCallback(() => {
    localStorage.removeItem(storageKey);
    setServerError('');
    setToken(null);
    setUser(null);
  }, [storageKey]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('miniwa:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('miniwa:unauthorized', handleUnauthorized);
  }, [logout]);

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        serverError,
        retrySession,
        loginSuccess,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** Hook to access auth state (`user`, `token`, `loading`, `serverError`) and session actions. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
