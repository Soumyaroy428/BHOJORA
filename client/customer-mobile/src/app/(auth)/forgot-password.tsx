import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { ErrorBanner } from '@/components/StateViews';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { createAuthApi } from '@/lib/authApi';
import { useAuth } from '@/lib/authContext';

const STRONG_PASSWORD_REGEX = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,128}$/;

/**
 * Password recovery screen wired to CP-05 /auth/forgot-password and /auth/reset-password.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { apiClient } = useAuth();
  const authApi = useMemo(() => createAuthApi(apiClient), [apiClient]);

  const [step, setStep] = useState<'REQUEST' | 'RESET' | 'DONE'>('REQUEST');
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRequestCode = async () => {
    const trimmed = identifier.trim();
    if (trimmed.length < 3) {
      setErrorMessage('Enter your registered email address or 10-digit mobile number.');
      return;
    }
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(trimmed);
      setNotice(res.message);
      setStep('RESET');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to send recovery code right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const trimmedId = identifier.trim();
    const trimmedToken = token.trim();
    if (trimmedToken.length < 6) {
      setErrorMessage('Enter the recovery code sent to your email or mobile.');
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(newPassword)) {
      setErrorMessage(
        'New password needs 8+ characters with uppercase, lowercase, number, and symbol.',
      );
      return;
    }
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await authApi.resetPassword({
        identifier: trimmedId,
        token: trimmedToken,
        newPassword,
      });
      setStep('DONE');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Password reset failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <View style={styles.header}>
        <Text style={typography.title}>Reset Password</Text>
        <Text style={[typography.body, styles.subtitle]}>
          Recover access using your registered email or mobile number.
        </Text>
      </View>

      <View style={styles.card}>
        {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
        {notice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {step === 'REQUEST' ? (
          <>
            <AppTextInput
              label="Email or mobile number"
              placeholder="e.g. you@example.com or 9830012345"
              autoCapitalize="none"
              value={identifier}
              onChangeText={setIdentifier}
            />
            <AppButton
              label="Send recovery code"
              loading={submitting}
              onPress={() => void handleRequestCode()}
            />
          </>
        ) : step === 'RESET' ? (
          <>
            <AppTextInput
              label="Recovery code"
              placeholder="Enter 6-digit code or reset token"
              autoCapitalize="none"
              value={token}
              onChangeText={setToken}
            />
            <AppTextInput
              label="New password"
              placeholder="Create a strong password"
              isPassword
              autoCapitalize="none"
              helperText="8+ chars with uppercase, lowercase, number, and symbol."
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <AppButton
              label="Update password"
              loading={submitting}
              onPress={() => void handleResetPassword()}
            />
          </>
        ) : (
          <>
            <Text style={typography.heading}>Password updated</Text>
            <Text style={[typography.body, styles.subtitle]}>
              Existing sessions have been revoked for security. Sign in with your new password.
            </Text>
            <AppButton label="Return to Login" onPress={() => router.replace('/(auth)/login')} />
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
  },
  subtitle: {
    color: colors.ink600,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.md,
  },
  noticeBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  noticeText: {
    ...typography.caption,
    color: colors.successInk,
  },
});
