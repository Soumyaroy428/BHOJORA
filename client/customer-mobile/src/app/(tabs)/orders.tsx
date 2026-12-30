import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { createOrdersApi, type OrderSummary } from '@/lib/ordersApi';

/**
 * 14. Customer Order History screen — wired to GET /api/v1/orders.
 */
export default function OrdersScreen() {
  const router = useRouter();
  const { apiClient, isAuthenticated } = useAuth();
  const ordersApi = useMemo(() => createOrdersApi(apiClient), [apiClient]);

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadOrders = useCallback(async () => {
    if (!isAuthenticated) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await ordersApi.listOrders(controller.signal);
      setOrders(res.orders);
    } catch (err) {
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, ordersApi]);

  useEffect(() => {
    void loadOrders();
    return () => abortRef.current?.abort();
  }, [loadOrders]);

  if (!isAuthenticated) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Sign in to view orders"
          description="Your active and past Gangasagar food orders will appear here after signing in."
          actionLabel="Login or Register"
          onAction={() => router.push('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      <Text style={typography.title}>Your Orders</Text>

      {loading ? (
        <LoadingState message="Loading your orders..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadOrders()} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Browse restaurants delivering to your Gangasagar area to place your first Cash on Delivery order."
          actionLabel="Browse restaurants"
          onAction={() => router.push('/restaurants')}
        />
      ) : (
        <View style={styles.list}>
          {orders.map((order) => (
            <Pressable
              key={order.orderId}
              accessibilityRole="button"
              onPress={() => router.push(`/orders/${encodeURIComponent(order.orderId)}`)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.row}>
                <Text style={[typography.heading, styles.flex]} numberOfLines={1}>
                  {order.outletName}
                </Text>
                <Text style={styles.price}>{order.formattedTotalPayableInr}</Text>
              </View>
              <Text style={typography.caption}>
                Order #{order.orderNumber} · {order.status.replace(/_/g, ' ')}
              </Text>
              <Text style={typography.body} numberOfLines={2}>
                {order.items.map((item) => `${item.quantity} × ${item.title}`).join(', ')}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  price: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
});
