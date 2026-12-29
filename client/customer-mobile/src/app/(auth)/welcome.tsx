import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 2. Welcome screen — guest browsing allowed alongside Sign In / Register.
 */
export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Gangasagar Phase 1"
      title="Fresh local meals, delivered with care."
      description="Order from verified kitchens across Krishnanagar, Rudranagar Bazar, and Kalibazar. Cash on Delivery is enabled by default."
      actions={[
        { label: 'Select delivery location', onPress: () => router.push('/location-select') },
        {
          label: 'Login or Register',
          variant: 'outline',
          onPress: () => router.push('/(auth)/login'),
        },
        {
          label: 'Continue as guest',
          variant: 'secondary',
          onPress: () => router.replace('/(tabs)/home'),
        },
      ]}
    />
  );
}
