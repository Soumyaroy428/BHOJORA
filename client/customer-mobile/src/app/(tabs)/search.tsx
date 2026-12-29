import React from 'react';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 8. Food Search screen — location-aware dish and restaurant search.
 */
export default function SearchScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="Search Foundation"
      title="Search Dishes & Kitchens"
      description="Connects to backend search filtered by your active Gangasagar location, dietary preference, cuisine, and price."
      actions={[
        {
          label: 'Browse restaurants',
          variant: 'outline',
          onPress: () => router.push('/restaurants'),
        },
      ]}
    />
  );
}
