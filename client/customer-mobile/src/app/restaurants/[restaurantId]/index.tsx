import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 9. Restaurant Details screen.
 */
export default function RestaurantDetailsScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Restaurant Foundation"
      title={`Restaurant Details`}
      description={`Route param restaurantId: ${restaurantId ?? 'none'}. Availability, FSSAI registration info, delivery charge, and ETA will load from backend APIs.`}
      actions={[
        {
          label: 'Open Menu',
          onPress: () => router.push(`/restaurants/${restaurantId ?? 'sample-outlet'}/menu`),
        },
      ]}
    />
  );
}
