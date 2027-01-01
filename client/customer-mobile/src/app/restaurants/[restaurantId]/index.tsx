import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { VelocityTiltCard } from '@/components/VelocityTiltCard';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import {
  createDiscoveryApi,
  type OutletDetail,
  type RestaurantCoverageResponse,
} from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';
import { createSupportApi, type OutletReviewsSummary } from '@/lib/supportApi';

const COVERAGE_REASON_COPY: Record<RestaurantCoverageResponse['reason'], string> = {
  SERVICEABLE: 'Delivers to your selected location.',
  CUSTOMER_OUT_OF_AREA: 'Sorry! Bhojora is not delivering to this location yet.',
  OUTLET_NOT_ACTIVE: 'This restaurant is currently unavailable or not accepting orders.',
  OUTLET_CLOSED: 'This restaurant is currently closed for orders.',
  OUTLET_OUTSIDE_ACTIVE_REGION: 'This restaurant is outside Bhojora Phase 1 delivery regions.',
  OUTSIDE_DELIVERY_RADIUS:
    'This restaurant cannot deliver to your selected address (outside radius).',
};

/**
 * 9. Location-Aware Restaurant Details screen (CP-06.08).
 * Never trusts legacy Kolkata zoneId or OutletDetailDto.serviceable; uses Gangasagar
 * GET /api/v1/restaurants/:restaurantId/availability exclusively for coverage checks.
 */
export default function RestaurantDetailsScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const outletId = typeof restaurantId === 'string' ? restaurantId : '';
  const router = useRouter();
  const { apiClient, user } = useAuth();
  const { selectedLocation } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const discoveryApi = useMemo(() => createDiscoveryApi(apiClient), [apiClient]);
  const supportApi = useMemo(() => createSupportApi(apiClient), [apiClient]);

  const [outlet, setOutlet] = useState<OutletDetail | null>(null);
  const [coverage, setCoverage] = useState<RestaurantCoverageResponse | null>(null);
  const [reviewsSummary, setReviewsSummary] = useState<OutletReviewsSummary | null>(null);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadDetail = useCallback(async () => {
    if (!outletId) {
      setError('Missing restaurant identifier.');
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setLoading(true);
    setError(null);
    setCoverage(null);
    setReviewsSummary(null);
    setReviewsError(null);

    try {
      const detailPromise = discoveryApi.getOutletDetail(outletId, controller.signal);
      const coveragePromise = selectedLocation
        ? discoveryApi.getRestaurantAvailability(
            outletId,
            selectedLocation.lat,
            selectedLocation.lng,
            controller.signal,
          )
        : Promise.resolve(null);
      const reviewsPromise = supportApi
        .getOutletReviews(outletId, 20, controller.signal)
        .then((res) => ({ ok: true as const, summary: res.summary }))
        .catch((err) => ({
          ok: false as const,
          message: err instanceof Error ? err.message : 'Unable to load customer reviews.',
        }));

      const [detailRes, coverageRes, reviewsRes] = await Promise.all([
        detailPromise,
        coveragePromise,
        reviewsPromise,
      ]);
      if (seq !== seqRef.current) return;

      setOutlet(detailRes.outlet);
      setCoverage(coverageRes);
      if (reviewsRes.ok) {
        setReviewsSummary(reviewsRes.summary);
      } else {
        setReviewsError(reviewsRes.message);
      }
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setOutlet(null);
      setError(err instanceof Error ? err.message : 'Unable to load restaurant details.');
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [discoveryApi, outletId, selectedLocation, supportApi]);

  useEffect(() => {
    void loadDetail();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadDetail]);

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading restaurant details..." />
      </ScreenContainer>
    );
  }

  if (error || !outlet) {
    return (
      <ScreenContainer>
        <ErrorBanner message={error ?? 'Restaurant not found.'} onRetry={() => void loadDetail()} />
        <AppButton
          label="Back to Restaurants"
          variant="secondary"
          onPress={() => router.replace('/restaurants')}
          style={styles.backBtn}
        />
      </ScreenContainer>
    );
  }

  const canOpenMenu = Boolean(selectedLocation && coverage?.serviceable);
  const coverageBannerText = !selectedLocation
    ? 'Select a delivery location to verify whether this restaurant delivers to you.'
    : coverage
      ? coverage.reason === 'CUSTOMER_OUT_OF_AREA'
        ? copy.outOfServiceMessage
        : COVERAGE_REASON_COPY[coverage.reason]
      : 'Checking delivery coverage…';

  return (
    <ScreenContainer scrollable>
      <VelocityTiltCard style={styles.headerPanel}>
        <Text style={typography.title}>{outlet.outletName}</Text>
        <Text style={typography.body}>
          {outlet.cuisines.length > 0 ? outlet.cuisines.join(' · ') : 'Local kitchen'}
        </Text>
        <Text style={typography.caption}>
          {outlet.streetAddress}, {outlet.landmark}, {outlet.locality}, {outlet.city}{' '}
          {outlet.postalCode}
        </Text>
        <View style={styles.metaRow}>
          <Text style={typography.label}>Prep ~{outlet.prepTimeMinutes} min</Text>
          <Text style={typography.caption}>•</Text>
          <Text style={typography.label}>
            Radius {(outlet.deliveryRadiusMeters / 1000).toFixed(1)} km
          </Text>
          {coverage?.distanceKm !== null && coverage?.distanceKm !== undefined ? (
            <>
              <Text style={typography.caption}>•</Text>
              <Text style={typography.label}>{coverage.distanceKm.toFixed(1)} km away</Text>
            </>
          ) : null}
        </View>
      </VelocityTiltCard>

      <View
        style={[
          styles.coverageBox,
          !selectedLocation
            ? styles.coverageNeutral
            : coverage?.serviceable
              ? styles.coverageOk
              : styles.coverageBlocked,
        ]}
        accessibilityRole="alert"
      >
        <Text
          style={[
            typography.label,
            !selectedLocation
              ? styles.coverageNeutralText
              : coverage?.serviceable
                ? styles.coverageOkText
                : styles.coverageBlockedText,
          ]}
        >
          {coverageBannerText}
        </Text>
        {selectedLocation ? (
          <Text style={typography.caption}>Selected: {selectedLocation.address}</Text>
        ) : null}
      </View>

      {canOpenMenu ? (
        <AppButton
          label="Open Menu"
          onPress={() => router.push(`/restaurants/${encodeURIComponent(outlet.outletId)}/menu`)}
        />
      ) : (
        <AppButton
          label={selectedLocation ? copy.selectAnotherLocation : 'Select Delivery Location'}
          variant="outline"
          onPress={() => router.push('/location-select')}
        />
      )}

      <View style={styles.panel}>
        <Text style={typography.heading}>Operating Hours</Text>
        {outlet.operatingSlots.length === 0 ? (
          <EmptyState
            title="Hours not listed"
            description="Check delivery availability after selecting your location."
          />
        ) : (
          outlet.operatingSlots.map((slot) => (
            <View key={slot.dayOfWeek} style={styles.slotRow}>
              <Text style={typography.label}>{slot.dayOfWeek}</Text>
              <Text style={typography.body}>
                {slot.isClosed ? 'Closed' : `${slot.openTime} – ${slot.closeTime}`}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.panel}>
        <Text style={typography.heading}>Food Business Registration</Text>
        <Text style={typography.body}>FSSAI License: {outlet.fssaiLicenseNumber}</Text>
        <Text style={typography.caption}>
          Status: {outlet.fssaiVerificationStatus} · Valid through {outlet.fssaiExpiresOn}
        </Text>
      </View>

      <View style={styles.panel}>
        <Text style={typography.heading}>Customer Reviews</Text>
        {reviewsError ? (
          <Text style={typography.caption}>{reviewsError}</Text>
        ) : !reviewsSummary || reviewsSummary.totalReviews === 0 ? (
          <Text style={typography.caption}>
            No verified customer reviews yet. Rate this restaurant from a delivered order.
          </Text>
        ) : (
          <>
            <View style={styles.reviewSummaryRow}>
              <View style={styles.ratingBadge}>
                <Text style={styles.ratingBadgeText}>
                  ★ {reviewsSummary.overallAverageRating.toFixed(1)}
                </Text>
              </View>
              <View style={styles.reviewSummaryMeta}>
                <Text style={typography.label}>
                  {reviewsSummary.totalReviews} verified review
                  {reviewsSummary.totalReviews === 1 ? '' : 's'}
                </Text>
                <Text style={typography.caption}>
                  Food {reviewsSummary.averageFoodRating.toFixed(1)} · Restaurant{' '}
                  {reviewsSummary.averageRestaurantRating.toFixed(1)}
                  {reviewsSummary.averageDeliveryRating !== null
                    ? ` · Delivery ${reviewsSummary.averageDeliveryRating.toFixed(1)}`
                    : ''}
                </Text>
              </View>
            </View>

            <View style={styles.distBlock}>
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = reviewsSummary.ratingDistribution[star] ?? 0;
                const pct =
                  reviewsSummary.totalReviews > 0
                    ? Math.round((count / reviewsSummary.totalReviews) * 100)
                    : 0;
                return (
                  <View key={star} style={styles.distRow}>
                    <Text style={styles.distLabel}>{star}★</Text>
                    <View style={styles.distTrack}>
                      <View style={[styles.distFill, { width: `${pct}%` }]} />
                    </View>
                    <Text style={styles.distCount}>{count}</Text>
                  </View>
                );
              })}
            </View>

            {reviewsSummary.reviews.map((review) => (
              <View key={review.reviewId} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={typography.label}>{review.customerDisplayName}</Text>
                  <Text style={styles.reviewScore}>★ {review.overallRating.toFixed(1)}</Text>
                </View>
                <Text style={typography.body}>{review.comment}</Text>
                <Text style={typography.caption}>
                  {new Date(review.createdAt).toLocaleDateString()}
                </Text>
                {review.restaurantResponse ? (
                  <View style={styles.responseBox}>
                    <Text style={typography.caption}>Restaurant reply</Text>
                    <Text style={typography.body}>{review.restaurantResponse.responseText}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    marginTop: spacing.md,
  },
  headerPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  coverageBox: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: 2,
  },
  coverageOk: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  coverageOkText: {
    color: colors.successInk,
  },
  coverageBlocked: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
  },
  coverageBlockedText: {
    color: colors.danger,
  },
  coverageNeutral: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.border,
  },
  coverageNeutralText: {
    color: colors.ink800,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  reviewSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  ratingBadge: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  ratingBadgeText: {
    ...typography.heading,
    color: colors.ink950,
  },
  reviewSummaryMeta: {
    flex: 1,
    gap: 2,
  },
  distBlock: {
    gap: 4,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  distLabel: {
    ...typography.caption,
    width: 24,
    color: colors.ink800,
  },
  distTrack: {
    flex: 1,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  distFill: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  distCount: {
    ...typography.caption,
    width: 24,
    textAlign: 'right',
    color: colors.ink600,
  },
  reviewCard: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 4,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewScore: {
    ...typography.label,
    color: colors.primary,
  },
  responseBox: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.input,
    backgroundColor: colors.surfaceAlt,
    borderLeftWidth: 2,
    borderLeftColor: colors.primary,
    gap: 2,
  },
});
