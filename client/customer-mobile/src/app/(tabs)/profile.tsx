import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { useAuth } from '@/lib/authContext';

/**
 * 15. Customer Profile screen.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const { isAuthenticated, user, signOut } = useAuth();

  return (
    <PlaceholderScreen
      badge="Profile Foundation"
      title={isAuthenticated && user ? user.name : 'Guest Customer'}
      description="Manages account details, saved Gangasagar addresses, language preference (en-IN / bn-IN), and secure logout."
      actions={[
        ...(isAuthenticated
          ? [{ label: 'Sign out', variant: 'outline' as const, onPress: () => void signOut() }]
          : [{ label: 'Login or Register', onPress: () => router.push('/(auth)/login') }]),
        {
          label: 'Help & Support',
          variant: 'secondary',
          onPress: () => router.push('/support'),
        },
      ]}
    />
  );
}
