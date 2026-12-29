import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 10. Menu screen.
 */
export default function RestaurantMenuScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Menu Foundation"
      title="Restaurant Menu"
      description={`Route param restaurantId: ${restaurantId ?? 'none'}. Displays only available dishes with backend-verified INR pricing.`}
      actions={[{ label: 'Go to Cart', onPress: () => router.push('/cart') }]}
    />
  );
}
