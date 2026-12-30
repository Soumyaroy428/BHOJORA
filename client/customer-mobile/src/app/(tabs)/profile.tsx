import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { createAuthApi } from '@/lib/authApi';
import { useAuth } from '@/lib/authContext';
import type { AuthSessionSummary } from '@/types/api';

/**
 * 15. Customer Profile screen — wired to CP-05 /users/me, /auth/sessions, /auth/logout(-all).
 */
export default function ProfileScreen() {
  const router = useRouter();
  const { isAuthenticated, user, apiClient, setUserProfile, signOut, signOutAll } = useAuth();
  const authApi = useMemo(() => createAuthApi(apiClient), [apiClient]);

  const [name, setName] = useState(user?.name ?? '');
  const [language, setLanguage] = useState<'en-IN' | 'bn-IN'>(user?.languagePreference ?? 'en-IN');
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setLanguage(user?.languagePreference ?? 'en-IN');
  }, [user?.languagePreference, user?.name]);

  const loadSessions = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    setLoadingSessions(true);
    try {
      const res = await authApi.listSessions();
      setSessions(res.sessions);
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to load active sessions.',
      );
    } finally {
      setLoadingSessions(false);
    }
  }, [authApi, isAuthenticated]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (!isAuthenticated || !user) {
    return (
      <ScreenContainer scrollable>
        <EmptyState
          title="Guest Customer"
          description="Sign in to manage your Gangasagar delivery addresses, language preference, active sessions, and COD orders."
          actionLabel="Login or Register"
          onAction={() => router.push('/(auth)/login')}
        />
        <AppButton
          label="Select delivery location"
          variant="outline"
          onPress={() => router.push('/location-select')}
        />
        <AppButton
          label="Help & Support"
          variant="secondary"
          onPress={() => router.push('/support')}
        />
      </ScreenContainer>
    );
  }

  const handleSaveProfile = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage('Name cannot be empty.');
      return;
    }
    setErrorMessage(null);
    setFeedback(null);
    setSavingProfile(true);
    try {
      const updated = await authApi.updateProfile({
        name: trimmed,
        languagePreference: language,
      });
      setUserProfile(updated);
      setFeedback('Profile updated.');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to update profile right now.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRevokeSession = async (session: AuthSessionSummary) => {
    setErrorMessage(null);
    setBusySessionId(session.sessionId);
    try {
      if (session.current) {
        await signOut();
        router.replace('/(auth)/welcome');
        return;
      }
      await authApi.revokeSession(session.sessionId);
      setSessions((prev) => prev.filter((item) => item.sessionId !== session.sessionId));
    } catch (err) {
      setErrorMessage(err instanceof MobileApiError ? err.message : 'Unable to revoke session.');
    } finally {
      setBusySessionId(null);
    }
  };

  return (
    <ScreenContainer scrollable>
      <View style={styles.card}>
        <Text style={typography.heading}>Account Details</Text>
        <Text style={typography.caption}>
          {user.phoneMasked ?? user.emailMasked ?? 'Verified customer'} · Role: {user.activeRole}
        </Text>

        {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
        {feedback ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{feedback}</Text>
          </View>
        ) : null}

        <AppTextInput label="Full name" value={name} onChangeText={setName} />

        <View style={styles.langRow}>
          <Text style={typography.label}>Language</Text>
          <View style={styles.langPills}>
            {(
              [
                { code: 'en-IN', label: 'English' },
                { code: 'bn-IN', label: 'বাংলা' },
              ] as const
            ).map((opt) => {
              const active = language === opt.code;
              return (
                <Pressable
                  key={opt.code}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setLanguage(opt.code)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AppButton
          label="Save profile"
          loading={savingProfile}
          onPress={() => void handleSaveProfile()}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={typography.heading}>Active Sessions</Text>
          <AppButton label="Refresh" variant="secondary" onPress={() => void loadSessions()} />
        </View>
        {loadingSessions ? (
          <LoadingState message="Loading sessions…" />
        ) : sessions.length === 0 ? (
          <Text style={[typography.caption, styles.muted]}>
            No active session metadata returned.
          </Text>
        ) : (
          sessions.map((session) => (
            <View key={session.sessionId} style={styles.sessionRow}>
              <View style={styles.sessionMeta}>
                <Text style={typography.label}>
                  {session.deviceName}
                  {session.current ? ' (This device)' : ''}
                </Text>
                <Text style={typography.caption}>
                  Last active: {new Date(session.lastRotatedAt).toLocaleString()}
                </Text>
              </View>
              <AppButton
                label={session.current ? 'Sign out' : 'Revoke'}
                variant="outline"
                loading={busySessionId === session.sessionId}
                onPress={() => void handleRevokeSession(session)}
              />
            </View>
          ))
        )}
      </View>

      <View style={styles.actions}>
        <AppButton
          label="Saved Addresses"
          variant="secondary"
          onPress={() => router.push('/addresses')}
        />
        <AppButton
          label="Help & Support"
          variant="secondary"
          onPress={() => router.push('/support')}
        />
        <AppButton
          label="Sign out"
          variant="outline"
          onPress={() => {
            void signOut().then(() => router.replace('/(auth)/welcome'));
          }}
        />
        <AppButton
          label="Sign out from all devices"
          variant="secondary"
          onPress={() => {
            void signOutAll().then(() => router.replace('/(auth)/welcome'));
          }}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.md,
  },
  successBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  successText: {
    ...typography.label,
    color: colors.successInk,
  },
  langRow: {
    gap: spacing.xs,
  },
  langPills: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pill: {
    flex: 1,
    minHeight: touchTarget.min,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  pillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pillText: {
    ...typography.label,
    color: colors.ink600,
  },
  pillTextActive: {
    color: colors.primary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sessionRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  sessionMeta: {
    gap: spacing.xs,
  },
  muted: {
    color: colors.ink600,
  },
  actions: {
    gap: spacing.sm,
  },
});
