import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { createOrdersApi, type OrderTracking } from '@/lib/ordersApi';

/**
 * 13. Order Tracking screen — wired to GET /api/v1/orders/:orderId/tracking.
 */
export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const resolvedOrderId = typeof orderId === 'string' ? orderId : '';
  const router = useRouter();
  const { apiClient, isAuthenticated } = useAuth();
  const ordersApi = useMemo(() => createOrdersApi(apiClient), [apiClient]);

  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadTracking = useCallback(async () => {
    if (!isAuthenticated || !resolvedOrderId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await ordersApi.getOrderTracking(resolvedOrderId, controller.signal);
      setTracking(res);
    } catch (err) {
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setTracking(null);
      setError(err instanceof Error ? err.message : 'Unable to load tracking status.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, ordersApi, resolvedOrderId]);

  useEffect(() => {
    void loadTracking();
    return () => abortRef.current?.abort();
  }, [loadTracking]);

  if (!isAuthenticated) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Sign in to track your order"
          description="Live order status and delivery OTP are private to your account."
          actionLabel="Login or Register"
          onAction={() => router.push('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  if (!resolvedOrderId) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Missing order reference"
          description="Select an order from your order history to view live tracking."
          actionLabel="View Orders"
          onAction={() => router.replace('/(tabs)/orders')}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      {loading ? (
        <LoadingState message="Loading live order status..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadTracking()} />
      ) : !tracking ? (
        <EmptyState
          title="Order not found"
          description="We could not find tracking details for this order."
          actionLabel="Back to Orders"
          onAction={() => router.replace('/(tabs)/orders')}
        />
      ) : (
        <>
          <View style={styles.panel}>
            <Text style={typography.caption}>Order #{tracking.orderNumber}</Text>
            <Text style={typography.title}>{tracking.statusLabel}</Text>
            <Text style={typography.body}>{tracking.outletName}</Text>
            <Text style={typography.caption}>
              Estimated delivery: ~{tracking.estimatedDeliveryMinutes} mins
            </Text>
          </View>

          {tracking.deliveryOtp ? (
            <View style={styles.otpPanel}>
              <Text style={typography.caption}>Share this OTP only with your delivery partner</Text>
              <Text style={styles.otpValue}>{tracking.deliveryOtp}</Text>
            </View>
          ) : null}

          {tracking.cancellation ? (
            <View style={styles.cancelPanel} accessibilityRole="alert">
              <Text style={styles.cancelTitle}>Order Cancelled</Text>
              <Text style={typography.body}>
                {tracking.cancellation.note ?? tracking.cancellation.reasonCode.replace(/_/g, ' ')}
              </Text>
            </View>
          ) : null}

          <View style={styles.panel}>
            <Text style={typography.heading}>Progress</Text>
            {tracking.steps.map((step) => (
              <View key={step.status} style={styles.stepRow}>
                <Text
                  style={[
                    typography.label,
                    step.state === 'completed' && styles.stepDone,
                    step.state === 'current' && styles.stepCurrent,
                  ]}
                >
                  {step.state === 'completed' ? '✓ ' : step.state === 'current' ? '● ' : '○ '}
                  {step.label}
                </Text>
                <Text style={typography.caption}>{step.state}</Text>
              </View>
            ))}
          </View>

          <AppButton label="Refresh status" variant="outline" onPress={() => void loadTracking()} />
          <AppButton
            label="Need help?"
            variant="secondary"
            onPress={() => router.push('/support')}
          />
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  otpPanel: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  otpValue: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 6,
    color: colors.successInk,
  },
  cancelPanel: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cancelTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stepDone: {
    color: colors.successInk,
  },
  stepCurrent: {
    color: colors.primary,
    fontWeight: '700',
  },
});
