import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 7. Restaurant Listing screen — location-filtered backend discovery lands in CP-06.07+.
 */
export default function RestaurantsScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Discovery Foundation"
      title="Restaurants Near You"
      description="Only approved, active, open restaurants whose delivery coverage reaches your selected coordinates will be returned by the backend."
      actions={[
        {
          label: 'View sample route (Details)',
          variant: 'outline',
          onPress: () => router.push('/restaurants/sample-outlet'),
        },
        {
          label: 'Change delivery location',
          variant: 'secondary',
          onPress: () => router.push('/location-select'),
        },
      ]}
    />
  );
}
