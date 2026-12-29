import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

/**
 * 13. Order Tracking screen.
 */
export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();

  return (
    <PlaceholderScreen
      badge="Tracking Foundation"
      title="Order Tracking"
      description={`Route param orderId: ${orderId ?? 'none'}. Live status timeline, rider details, COD amount due, and delivery OTP will connect to /api/v1/orders/:orderId/tracking.`}
    />
  );
}
