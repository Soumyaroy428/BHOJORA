import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { MenuItemRow } from '@/components/MenuItemRow';
import { RestaurantCard } from '@/components/RestaurantCard';
import {
  RestaurantListSkeleton,
  StaggerFadeIn,
  useDelayedLoading,
} from '@/components/SkeletonHandoff';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import {
  createDiscoveryApi,
  formatRupeesFromPaise,
  type AvailableMenuItem,
  type ServiceableRestaurant,
} from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

/**
 * 6. Dynamic Customer Homepage (CP-06.11).
 * Every restaurant, category, and dish section is driven strictly by backend serviceability
 * for selectedLocation.lat/lng — zero static arrays or cross-region fallback records.
 */
export default function HomeScreen() {
  const router = useRouter();
  const { apiClient, user } = useAuth();
  const { selectedLocation, locationKey, locationVersion } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const discoveryApi = useMemo(() => createDiscoveryApi(apiClient), [apiClient]);

  const [restaurants, setRestaurants] = useState<ServiceableRestaurant[]>([]);
  const [totalRestaurants, setTotalRestaurants] = useState(0);
  const [dishes, setDishes] = useState<AvailableMenuItem[]>([]);
  const [unserviceableMessage, setUnserviceableMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const showSkeleton = useDelayedLoading(loading);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadFeed = useCallback(async () => {
    if (!selectedLocation) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setLoading(true);
    setError(null);
    setRestaurants([]);
    setTotalRestaurants(0);
    setDishes([]);
    setUnserviceableMessage(null);

    try {
      const [restRes, foodRes] = await Promise.all([
        discoveryApi.listAvailableRestaurants(
          { lat: selectedLocation.lat, lng: selectedLocation.lng, limit: 6 },
          controller.signal,
        ),
        discoveryApi.searchFood(
          { lat: selectedLocation.lat, lng: selectedLocation.lng, limit: 6 },
          controller.signal,
        ),
      ]);
      if (seq !== seqRef.current) return;

      if (!restRes.serviceability.serviceable) {
        setUnserviceableMessage(copy.outOfServiceMessage);
        return;
      }

      setRestaurants(restRes.restaurants);
      setTotalRestaurants(restRes.totalCount);
      setDishes(foodRes.serviceability.serviceable ? foodRes.items : []);
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setError(err instanceof Error ? err.message : 'Unable to load your Gangasagar feed.');
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [copy.outOfServiceMessage, discoveryApi, locationKey, locationVersion, selectedLocation]);

  useEffect(() => {
    void loadFeed();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadFeed]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of restaurants) {
      for (const cuisine of r.cuisines) {
        const trimmed = cuisine.trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
          seen.add(trimmed.toLowerCase());
          list.push(trimmed);
        }
      }
    }
    return list;
  }, [restaurants]);

  return (
    <ScreenContainer scrollable>
      <View style={styles.locationHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select delivery location"
          onPress={() => router.push('/location-select')}
          style={({ pressed }) => [styles.locationTap, pressed && styles.pressed]}
        >
          <Text style={typography.caption}>
            {selectedLocation ? 'Delivering to' : 'Delivery location'}
          </Text>
          <Text style={typography.heading} numberOfLines={1}>
            {selectedLocation ? selectedLocation.locality : 'Choose a Gangasagar area'}
          </Text>
          {selectedLocation ? (
            <Text style={typography.caption} numberOfLines={1}>
              {selectedLocation.regionDisplayName ?? selectedLocation.address}
            </Text>
          ) : null}
        </Pressable>
        <AppButton
          label={selectedLocation ? 'Change' : 'Select'}
          variant="outline"
          onPress={() => router.push('/location-select')}
        />
      </View>

      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Search dishes and restaurants"
        onPress={() => router.push('/(tabs)/search')}
        style={({ pressed }) => [styles.searchBar, pressed && styles.pressed]}
      >
        <Text style={styles.searchPlaceholder}>Search dishes or restaurants near you…</Text>
      </Pressable>

      <View style={styles.codStrip}>
        <Text style={styles.codText}>{copy.codPrimaryBadge}</Text>
      </View>

      {!selectedLocation ? (
        <EmptyState
          title="Fresh Gangasagar food, delivered"
          description="Set your delivery area so Bhojora displays only restaurants and dishes that can actually deliver to your address."
          actionLabel="Select Delivery Location"
          onAction={() => router.push('/location-select')}
        />
      ) : loading ? (
        showSkeleton ? (
          <RestaurantListSkeleton count={3} />
        ) : null
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadFeed()} />
      ) : unserviceableMessage ? (
        <EmptyState
          title={copy.outOfServiceTitle}
          description={unserviceableMessage}
          actionLabel={copy.selectAnotherLocation}
          onAction={() => router.push('/location-select')}
        />
      ) : restaurants.length === 0 ? (
        <EmptyState
          title="No kitchens open here yet"
          description={copy.noServiceableRestaurants}
          actionLabel={copy.selectAnotherLocation}
          onAction={() => router.push('/location-select')}
        />
      ) : (
        <>
          {categories.length > 0 ? (
            <View style={styles.section}>
              <Text style={typography.heading}>Cuisines near you</Text>
              <View style={styles.chipWrap}>
                {categories.map((cuisine) => (
                  <Pressable
                    key={cuisine}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push(`/restaurants?cuisine=${encodeURIComponent(cuisine)}`)
                    }
                    style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
                  >
                    <Text style={styles.chipText}>{cuisine}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={typography.heading}>Restaurants near you ({totalRestaurants})</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/restaurants')}
                style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
              >
                <Text style={styles.linkText}>See all</Text>
              </Pressable>
            </View>
            {restaurants.map((restaurant, idx) => (
              <StaggerFadeIn key={restaurant.outletId} index={idx}>
                <RestaurantCard
                  restaurant={restaurant}
                  onPress={() =>
                    router.push(`/restaurants/${encodeURIComponent(restaurant.outletId)}`)
                  }
                />
              </StaggerFadeIn>
            ))}
          </View>

          {dishes.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={typography.heading}>Available dishes</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/(tabs)/search')}
                  style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.linkText}>Search all</Text>
                </Pressable>
              </View>
              <View style={styles.dishPanel}>
                {dishes.map((item) => (
                  <Pressable
                    key={item.itemId}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push(`/restaurants/${encodeURIComponent(item.outletId)}/menu`)
                    }
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <MenuItemRow
                      title={item.title}
                      description={item.description}
                      pricePaise={item.pricePaise}
                      dietaryType={item.dietaryType}
                      subtitle={item.restaurantName}
                      metaLine={`${item.estimatedMinutes} min · ${formatRupeesFromPaise(item.deliveryFeePaise)} delivery`}
                    />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  locationTap: {
    flex: 1,
    gap: 2,
    minHeight: touchTarget.min,
    justifyContent: 'center',
  },
  searchBar: {
    minHeight: touchTarget.primaryButton,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.input,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  searchPlaceholder: {
    ...typography.body,
    color: colors.ink400,
  },
  codStrip: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  codText: {
    ...typography.label,
    color: colors.successInk,
  },
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  linkBtn: {
    minHeight: touchTarget.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  linkText: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '600',
  },
  dishPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  pressed: {
    opacity: 0.78,
  },
});
