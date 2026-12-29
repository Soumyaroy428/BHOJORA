import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 4. OTP Verification screen — integrates with CP-05 /auth/otp/verify.
 */
export default function OtpVerifyScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="CP-06 Foundation"
      title="OTP Verification"
      description="Verifies 6-digit SMS or email OTP via /api/v1/auth/otp/verify and stores Bearer tokens securely using expo-secure-store."
      actions={[
        {
          label: 'Continue to Location Selection',
          onPress: () => router.replace('/location-select'),
        },
      ]}
    />
  );
}
