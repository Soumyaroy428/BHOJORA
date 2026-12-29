import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 3. Login / Register screen — integrates with CP-05 /auth/login, /auth/register, /auth/otp/send.
 */
export default function LoginScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="CP-06 Foundation"
      title="Login or Register"
      description="Connects to existing Bhojora backend auth APIs (/api/v1/auth/login, /auth/register, /auth/otp/send) with OS-encrypted token storage."
      actions={[
        { label: 'Go to OTP Verification', onPress: () => router.push('/(auth)/otp-verify') },
        {
          label: 'Continue browsing as guest',
          variant: 'secondary',
          onPress: () => router.replace('/(tabs)/home'),
        },
      ]}
    />
  );
}
