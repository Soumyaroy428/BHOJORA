/**
 * Customer authentication session foundation (CP-06.01–06.02).
 * Reuses existing CP-05 backend auth endpoints (/auth/refresh, /auth/logout, /users/me).
 * Guest browsing is allowed until checkout or other protected customer operations.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BhojoraApiClient } from '@/lib/apiClient';
import {
  clearStoredTokens,
  getStoredAccessToken,
  getStoredRefreshToken,
  saveStoredTokens,
} from '@/lib/tokenStorage';
import type { AuthTokens, CustomerUserSummary, PendingOtpChallenge } from '@/types/api';

interface AuthContextValue {
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  user: CustomerUserSummary | null;
  apiClient: BhojoraApiClient;
  pendingOtpChallenge: PendingOtpChallenge | null;
  setPendingOtpChallenge: (challenge: PendingOtpChallenge | null) => void;
  applySession: (tokens: AuthTokens, user: CustomerUserSummary) => Promise<void>;
  setUserProfile: (nextUser: CustomerUserSummary) => void;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [user, setUser] = useState<CustomerUserSummary | null>(null);
  // Ephemeral in-memory only — never persisted to disk.
  const [pendingOtpChallenge, setPendingOtpChallengeState] = useState<PendingOtpChallenge | null>(
    null,
  );

  const apiClient = useMemo(
    () =>
      new BhojoraApiClient({
        getAccessToken: getStoredAccessToken,
        refreshAccessToken: async () => {
          const refreshToken = await getStoredRefreshToken();
          if (!refreshToken) {
            return null;
          }
          try {
            const client = new BhojoraApiClient();
            const res = await client.request<{ tokens: AuthTokens; user?: CustomerUserSummary }>(
              '/auth/refresh',
              { method: 'POST', body: { refreshToken }, skipAuth: true },
            );
            await saveStoredTokens(res.tokens);
            if (res.user) {
              setUser(res.user);
            }
            return res.tokens.accessToken;
          } catch {
            await clearStoredTokens();
            setUser(null);
            return null;
          }
        },
      }),
    [],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getStoredAccessToken();
        if (!token) {
          return;
        }
        const profile = await apiClient.request<CustomerUserSummary>('/users/me');
        if (active) {
          setUser(profile);
        }
      } catch {
        await clearStoredTokens();
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [apiClient]);

  const setPendingOtpChallenge = useCallback((challenge: PendingOtpChallenge | null) => {
    setPendingOtpChallengeState(challenge);
  }, []);

  const applySession = useCallback(async (tokens: AuthTokens, nextUser: CustomerUserSummary) => {
    await saveStoredTokens(tokens);
    setPendingOtpChallengeState(null);
    setUser(nextUser);
  }, []);

  const setUserProfile = useCallback((nextUser: CustomerUserSummary) => {
    setUser(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiClient.request('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local encrypted session even if offline during logout.
    } finally {
      await clearStoredTokens();
      setPendingOtpChallengeState(null);
      setUser(null);
    }
  }, [apiClient]);

  const signOutAll = useCallback(async () => {
    try {
      await apiClient.request('/auth/logout-all', { method: 'POST' });
    } catch {
      // Clear local encrypted session even if offline during logout-all.
    } finally {
      await clearStoredTokens();
      setPendingOtpChallengeState(null);
      setUser(null);
    }
  }, [apiClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isBootstrapping,
      isAuthenticated: user !== null,
      user,
      apiClient,
      pendingOtpChallenge,
      setPendingOtpChallenge,
      applySession,
      setUserProfile,
      signOut,
      signOutAll,
    }),
    [
      apiClient,
      applySession,
      isBootstrapping,
      pendingOtpChallenge,
      setPendingOtpChallenge,
      setUserProfile,
      signOut,
      signOutAll,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
