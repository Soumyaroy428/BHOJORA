import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 11. Cart screen — single-restaurant & location-revalidated cart foundation.
 */
export default function CartScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Cart Foundation"
      title="Your Cart"
      description="Cart contents will be revalidated against your selected delivery coordinates, item availability, and backend prices before checkout."
      actions={[
        { label: 'Proceed to Checkout', onPress: () => router.push('/checkout') },
        {
          label: 'Change location',
          variant: 'secondary',
          onPress: () => router.push('/location-select'),
        },
      ]}
    />
  );
}
