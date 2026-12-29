import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { ErrorBanner } from '@/components/StateViews';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { createAuthApi } from '@/lib/authApi';
import { useAuth } from '@/lib/authContext';

type AuthMode = 'LOGIN_PASSWORD' | 'LOGIN_OTP' | 'REGISTER';

const STRONG_PASSWORD_REGEX = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,128}$/;

function getDeviceLabel(): string {
  return `Bhojora Customer (${Platform.OS})`;
}

/**
 * 3. Login / Register screen — wired to existing CP-05 backend auth endpoints.
 */
export default function LoginScreen() {
  const router = useRouter();
  const { apiClient, applySession, setPendingOtpChallenge } = useAuth();
  const authApi = useMemo(() => createAuthApi(apiClient), [apiClient]);

  const [mode, setMode] = useState<AuthMode>('LOGIN_OTP');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage(null);
  };

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (mode === 'LOGIN_OTP') {
      const trimmedId = identifier.trim();
      if (trimmedId.length < 3) {
        setErrorMessage('Enter a valid 10-digit Indian mobile number or email address.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await authApi.sendOtp({ identifier: trimmedId });
        setPendingOtpChallenge({
          challengeId: res.challengeId,
          identifier: trimmedId,
          channel: res.channel,
          maskedDestination: res.maskedDestination,
          expiresInSeconds: res.expiresInSeconds,
          resendAfterSeconds: res.resendAfterSeconds,
        });
        router.push('/(auth)/otp-verify');
      } catch (err) {
        setErrorMessage(
          err instanceof MobileApiError ? err.message : 'Unable to send OTP. Please try again.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'LOGIN_PASSWORD') {
      const trimmedId = identifier.trim();
      if (trimmedId.length < 3 || password.length === 0) {
        setErrorMessage('Enter your email/mobile number and password.');
        return;
      }
      setSubmitting(true);
      try {
        const session = await authApi.loginWithPassword({
          identifier: trimmedId,
          password,
          deviceName: getDeviceLabel(),
        });
        await applySession(session.tokens, session.user);
        router.replace('/location-select');
      } catch (err) {
        setErrorMessage(
          err instanceof MobileApiError ? err.message : 'Login failed. Check your credentials.',
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // REGISTER
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName) {
      setErrorMessage('Enter your full name.');
      return;
    }
    if (!trimmedEmail && !trimmedPhone) {
      setErrorMessage('Provide at least a mobile number or an email address.');
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(password)) {
      setErrorMessage(
        'Password needs 8+ characters with uppercase, lowercase, number, and symbol.',
      );
      return;
    }
    if (!acceptTerms) {
      setErrorMessage('Please accept the Terms and Privacy Policy to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await authApi.registerAccount({
        name: trimmedName,
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        password,
        languagePreference: 'en-IN',
        acceptTerms: true,
        deviceName: getDeviceLabel(),
      });
      await applySession(session.tokens, session.user);
      router.replace('/location-select');
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Registration failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.wrap}
      >
        <View style={styles.header}>
          <Text style={typography.title}>
            {mode === 'REGISTER' ? 'Create your account' : 'Welcome to Bhojora'}
          </Text>
          <Text style={[typography.body, styles.subtitle]}>
            Sign in for saved Gangasagar addresses, live order tracking, and COD checkout.
          </Text>
        </View>

        <View style={styles.tabs} accessibilityRole="tablist">
          {(
            [
              { key: 'LOGIN_OTP', label: 'OTP' },
              { key: 'LOGIN_PASSWORD', label: 'Password' },
              { key: 'REGISTER', label: 'Register' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => switchMode(tab.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

          {mode === 'REGISTER' ? (
            <>
              <AppTextInput
                label="Full name"
                placeholder="e.g. Ananya Das"
                autoComplete="name"
                value={name}
                onChangeText={setName}
              />
              <AppTextInput
                label="Mobile number (optional if email provided)"
                placeholder="e.g. 9830012345"
                keyboardType="phone-pad"
                autoComplete="tel"
                value={phone}
                onChangeText={setPhone}
              />
              <AppTextInput
                label="Email address (optional if phone provided)"
                placeholder="e.g. ananya@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={setEmail}
              />
              <AppTextInput
                label="Password"
                placeholder="Create a strong password"
                isPassword
                autoCapitalize="none"
                helperText="8+ chars with uppercase, lowercase, number, and symbol."
                value={password}
                onChangeText={setPassword}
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
                  I accept Bhojora Terms of Service and Privacy Policy.
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <AppTextInput
                label="Mobile number or email"
                placeholder="e.g. 9830012345 or you@example.com"
                autoCapitalize="none"
                keyboardType={mode === 'LOGIN_OTP' ? 'default' : 'email-address'}
                value={identifier}
                onChangeText={setIdentifier}
              />
              {mode === 'LOGIN_PASSWORD' ? (
                <>
                  <AppTextInput
                    label="Password"
                    placeholder="Enter your password"
                    isPassword
                    autoCapitalize="none"
                    value={password}
                    onChangeText={setPassword}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/(auth)/forgot-password')}
                    style={styles.forgotLink}
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                </>
              ) : null}
            </>
          )}

          <AppButton
            label={
              mode === 'LOGIN_OTP'
                ? 'Send OTP'
                : mode === 'LOGIN_PASSWORD'
                  ? 'Sign in'
                  : 'Create account'
            }
            onPress={() => void handleSubmit()}
            loading={submitting}
          />
        </View>

        <AppButton
          label="Continue browsing as guest"
          variant="secondary"
          onPress={() => router.replace('/(tabs)/home')}
        />
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  subtitle: {
    color: colors.ink600,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.input,
    padding: spacing.xs,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.tag,
  },
  tabActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabText: {
    ...typography.label,
    color: colors.ink600,
  },
  tabTextActive: {
    color: colors.primary,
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
  forgotLink: {
    alignSelf: 'flex-end',
    minHeight: touchTarget.min,
    justifyContent: 'center',
  },
  forgotText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
});
