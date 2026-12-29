import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { useAuth } from '@/lib/authContext';

/**
 * 12. Checkout screen — requires authentication & Cash on Delivery (COD) primary.
 */
export default function CheckoutScreen() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  return (
    <PlaceholderScreen
      badge="COD Checkout"
      title="Checkout"
      description={
        isAuthenticated
          ? 'Authenticated session detected. Cash on Delivery order placement and backend serviceability re-check will connect here.'
          : 'Sign in required before placing an order. Guest browsing remains available on Home, Search, and Menus.'
      }
      actions={
        isAuthenticated
          ? [
              {
                label: 'Preview Order Tracking route',
                variant: 'outline',
                onPress: () => router.push('/orders/sample-order'),
              },
            ]
          : [{ label: 'Login or Register', onPress: () => router.push('/(auth)/login') }]
      }
    />
  );
}
