import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 14. Order History screen.
 */
export default function OrdersScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Orders Foundation"
      title="Your Orders"
      description="Past and active Gangasagar food orders from /api/v1/orders will appear here once signed in."
      actions={[
        {
          label: 'Preview Order Tracking route',
          variant: 'outline',
          onPress: () => router.push('/orders/sample-order'),
        },
      ]}
    />
  );
}
