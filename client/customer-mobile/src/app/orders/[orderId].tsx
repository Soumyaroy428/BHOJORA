import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { createOrdersApi, type OrderTracking } from '@/lib/ordersApi';
import { createSupportApi } from '@/lib/supportApi';

const RATINGS = [1, 2, 3, 4, 5] as const;

function RatingSelector({
  label,
  value,
  onChange,
  optional = false,
}: {
  label: string;
  value: number | null;
  onChange: (rating: number | null) => void;
  optional?: boolean;
}) {
  return (
    <View style={styles.ratingField}>
      <Text style={typography.label}>
        {label}
        {optional ? <Text style={typography.caption}> (optional)</Text> : null}
      </Text>
      <View style={styles.ratingRow}>
        {RATINGS.map((star) => {
          const active = value === star;
          return (
            <Pressable
              key={star}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${star} star${star === 1 ? '' : 's'}`}
              accessibilityState={{ selected: active }}
              onPress={() => onChange(optional && active ? null : star)}
              style={[styles.ratingPill, active && styles.ratingPillActive]}
            >
              <Text style={[styles.ratingText, active && styles.ratingTextActive]}>{star}★</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * 13. Order Tracking screen — wired to GET /api/v1/orders/:orderId/tracking.
 */
export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const resolvedOrderId = typeof orderId === 'string' ? orderId : '';
  const router = useRouter();
  const { apiClient, isAuthenticated, user } = useAuth();
  const ordersApi = useMemo(() => createOrdersApi(apiClient), [apiClient]);
  const supportApi = useMemo(() => createSupportApi(apiClient), [apiClient]);

  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [foodRating, setFoodRating] = useState<number>(5);
  const [restaurantRating, setRestaurantRating] = useState<number>(5);
  const [deliveryRating, setDeliveryRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewDone, setReviewDone] = useState(false);

  const handleSubmitReview = async () => {
    if (!tracking) return;
    const trimmed = comment.trim();
    if (!trimmed) {
      setReviewError('Please add a short comment about your order.');
      return;
    }
    setSubmittingReview(true);
    setReviewError(null);
    setReviewMessage(null);
    try {
      const res = await supportApi.submitOrderReview({
        orderId: tracking.orderId,
        foodRating,
        restaurantRating,
        ...(deliveryRating !== null ? { deliveryRating } : {}),
        comment: trimmed,
        ...(user?.name ? { customerDisplayName: user.name } : {}),
      });
      setReviewDone(true);
      setReviewMessage(
        res.review.status === 'FLAGGED'
          ? 'Thank you! Your review has been submitted and is pending moderation.'
          : 'Thank you! Your verified review is now published.',
      );
    } catch (err) {
      if (err instanceof MobileApiError && err.status === 409) {
        setReviewDone(true);
        setReviewMessage('You have already submitted a review for this order.');
      } else {
        setReviewError(err instanceof Error ? err.message : 'Unable to submit review.');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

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

          {tracking.status === 'DELIVERED' ? (
            <View style={styles.panel}>
              <Text style={typography.heading}>Rate this Order</Text>
              {reviewMessage ? (
                <View style={styles.reviewSuccessBox}>
                  <Text style={styles.reviewSuccessText}>{reviewMessage}</Text>
                </View>
              ) : null}
              {!reviewDone ? (
                <>
                  {reviewError ? <ErrorBanner message={reviewError} /> : null}
                  <RatingSelector
                    label="Food"
                    value={foodRating}
                    onChange={(v) => setFoodRating(v ?? 5)}
                  />
                  <RatingSelector
                    label="Restaurant"
                    value={restaurantRating}
                    onChange={(v) => setRestaurantRating(v ?? 5)}
                  />
                  <RatingSelector
                    label="Delivery"
                    value={deliveryRating}
                    onChange={setDeliveryRating}
                    optional
                  />
                  <AppTextInput
                    label="Your review"
                    placeholder="Share how the food and delivery were…"
                    value={comment}
                    onChangeText={setComment}
                    multiline
                    maxLength={1000}
                  />
                  <AppButton
                    label="Submit review"
                    loading={submittingReview}
                    onPress={() => void handleSubmitReview()}
                  />
                </>
              ) : null}
            </View>
          ) : null}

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
  ratingField: {
    gap: spacing.xs,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  ratingPill: {
    flex: 1,
    minHeight: touchTarget.min,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingPillActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  ratingText: {
    ...typography.label,
    color: colors.ink600,
  },
  ratingTextActive: {
    color: colors.ink950,
    fontWeight: '700',
  },
  reviewSuccessBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  reviewSuccessText: {
    ...typography.label,
    color: colors.successInk,
  },
});
