import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner } from '@/components/StateViews';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { createAuthApi } from '@/lib/authApi';
import { useAuth } from '@/lib/authContext';

/**
 * 4. OTP Verification screen — wired to existing CP-05 /api/v1/auth/otp/verify & /otp/send.
 */
export default function OtpVerifyScreen() {
  const router = useRouter();
  const { apiClient, applySession, pendingOtpChallenge, setPendingOtpChallenge } = useAuth();
  const authApi = useMemo(() => createAuthApi(apiClient), [apiClient]);

  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [cooldown, setCooldown] = useState(pendingOtpChallenge?.resendAfterSeconds ?? 30);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setCooldown(pendingOtpChallenge?.resendAfterSeconds ?? 30);
  }, [pendingOtpChallenge?.challengeId, pendingOtpChallenge?.resendAfterSeconds]);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  if (!pendingOtpChallenge) {
    return (
      <ScreenContainer>
        <EmptyState
          title="No OTP challenge active"
          description="Request a 6-digit verification code from the login screen first."
          actionLabel="Go to Login"
          onAction={() => router.replace('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  const handleVerify = async () => {
    setErrorMessage(null);
    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setErrorMessage('Enter the 6-digit numeric OTP code.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await authApi.verifyOtp({
        challengeId: pendingOtpChallenge.challengeId,
        identifier: pendingOtpChallenge.identifier,
        otp: cleanedOtp,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(acceptTerms ? { acceptTerms: true } : {}),
        languagePreference: 'en-IN',
        deviceName: `Bhojora Customer (${Platform.OS})`,
      });
      await applySession(session.tokens, session.user);
      router.replace('/location-select');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'OTP verification failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) {
      return;
    }
    setErrorMessage(null);
    setResending(true);
    try {
      const next = await authApi.sendOtp({
        identifier: pendingOtpChallenge.identifier,
        channel: pendingOtpChallenge.channel,
      });
      setPendingOtpChallenge({
        challengeId: next.challengeId,
        identifier: pendingOtpChallenge.identifier,
        channel: next.channel,
        maskedDestination: next.maskedDestination,
        expiresInSeconds: next.expiresInSeconds,
        resendAfterSeconds: next.resendAfterSeconds,
      });
      setOtp('');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to resend OTP right now.',
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <View style={styles.header}>
        <Text style={typography.title}>Enter verification code</Text>
        <Text style={[typography.body, styles.subtitle]}>
          We sent a 6-digit code via {pendingOtpChallenge.channel.toUpperCase()} to{' '}
          {pendingOtpChallenge.maskedDestination}.
        </Text>
      </View>

      <View style={styles.card}>
        {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

        <AppTextInput
          label="6-digit OTP"
          placeholder="••••••"
          keyboardType="number-pad"
          maxLength={6}
          autoComplete="one-time-code"
          value={otp}
          onChangeText={(val) => setOtp(val.replaceAll(/\D/g, '').slice(0, 6))}
        />

        <AppTextInput
          label="Full name (new accounts only)"
          placeholder="Required only if signing up for the first time"
          value={name}
          onChangeText={setName}
        />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptTerms }}
          onPress={() => setAcceptTerms((prev) => !prev)}
          style={styles.checkboxRow}
        >
          <View style={[styles.checkbox, acceptTerms && styles.checkboxChecked]}>
            {acceptTerms ? <Text style={styles.checkmark}>✓</Text> : null}
          </View>
          <Text style={[typography.caption, styles.checkboxLabel]}>
            New account? Accept Bhojora Terms and Privacy Policy.
          </Text>
        </Pressable>

        <AppButton
          label="Verify & continue"
          onPress={() => void handleVerify()}
          loading={submitting}
        />

        <AppButton
          label={cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
          variant="outline"
          disabled={cooldown > 0}
          loading={resending}
          onPress={() => void handleResend()}
        />
      </View>

      <AppButton
        label="Use a different mobile or email"
        variant="secondary"
        onPress={() => {
          setPendingOtpChallenge(null);
          router.back();
        }}
      />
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
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.min,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radii.tag,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '700',
  },
  checkboxLabel: {
    flex: 1,
    color: colors.ink800,
  },
});
