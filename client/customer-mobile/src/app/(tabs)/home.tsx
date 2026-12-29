import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { useLocationContext } from '@/lib/locationContext';

/**
 * 6. Home screen — location-aware restaurant and dish feed lands in CP-06.06–06.15.
 */
export default function HomeScreen() {
  const router = useRouter();
  const { selectedLocation } = useLocationContext();

  return (
    <PlaceholderScreen
      badge="Home Foundation"
      title={selectedLocation ? selectedLocation.locality : 'Choose a delivery location'}
      description="Only backend-verified restaurants and available dishes serving your selected coordinates will appear here."
      actions={[
        { label: 'Select delivery location', onPress: () => router.push('/location-select') },
        {
          label: 'Browse restaurants',
          variant: 'outline',
          onPress: () => router.push('/restaurants'),
        },
        { label: 'Open cart', variant: 'secondary', onPress: () => router.push('/cart') },
      ]}
    />
  );
}
