import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { RestaurantCard } from '@/components/RestaurantCard';
import {
  RestaurantListSkeleton,
  StaggerFadeIn,
  useDelayedLoading,
} from '@/components/SkeletonHandoff';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { createDiscoveryApi, type ServiceableRestaurant } from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

const PAGE_SIZE = 15;

/**
 * 7. Location-Aware Restaurant Listing (CP-06.07).
 * Shows ONLY restaurants the backend confirms can deliver to selectedLocation.lat/lng.
 */
export default function RestaurantsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ cuisine?: string }>();
  const initialCuisine = typeof params.cuisine === 'string' ? params.cuisine.trim() : '';
  const { apiClient, user } = useAuth();
  const { selectedLocation, locationKey, locationVersion } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const discoveryApi = useMemo(() => createDiscoveryApi(apiClient), [apiClient]);

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [cuisineInput, setCuisineInput] = useState(initialCuisine);
  const [appliedCuisine, setAppliedCuisine] = useState(initialCuisine);

  useEffect(() => {
    setCuisineInput(initialCuisine);
    setAppliedCuisine(initialCuisine);
  }, [initialCuisine]);

  const [restaurants, setRestaurants] = useState<ServiceableRestaurant[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [unserviceableMessage, setUnserviceableMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const showSkeleton = useDelayedLoading(loading);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const fetchRestaurants = useCallback(
    async (offset: number, append: boolean) => {
      if (!selectedLocation) {
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++seqRef.current;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setRestaurants([]);
        setTotalCount(0);
      }
      setError(null);
      setUnserviceableMessage(null);

      try {
        const res = await discoveryApi.listAvailableRestaurants(
          {
            lat: selectedLocation.lat,
            lng: selectedLocation.lng,
            q: appliedQuery || undefined,
            cuisine: appliedCuisine || undefined,
            limit: PAGE_SIZE,
            offset,
          },
          controller.signal,
        );
        if (seq !== seqRef.current) return;

        if (!res.serviceability.serviceable) {
          setRestaurants([]);
          setTotalCount(0);
          setUnserviceableMessage(copy.outOfServiceMessage);
          return;
        }

        setRestaurants((prev) => (append ? [...prev, ...res.restaurants] : res.restaurants));
        setTotalCount(res.totalCount);
      } catch (err) {
        if (seq !== seqRef.current) return;
        if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
        setError(err instanceof Error ? err.message : 'Unable to load restaurants.');
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [
      appliedCuisine,
      appliedQuery,
      copy.outOfServiceMessage,
      discoveryApi,
      locationKey,
      locationVersion,
      selectedLocation,
    ],
  );

  useEffect(() => {
    void fetchRestaurants(0, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchRestaurants]);

  if (!selectedLocation) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Choose a delivery location"
          description="Select your Gangasagar area first so Bhojora only shows restaurants that deliver to your exact address."
          actionLabel="Select Delivery Location"
          onAction={() => router.push('/location-select')}
        />
      </ScreenContainer>
    );
  }

  const handleApplyFilters = () => {
    setAppliedQuery(searchInput.trim());
    setAppliedCuisine(cuisineInput.trim());
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setCuisineInput('');
    setAppliedQuery('');
    setAppliedCuisine('');
  };

  const hasFilters = Boolean(appliedQuery || appliedCuisine);
  const canLoadMore = restaurants.length < totalCount;

  return (
    <ScreenContainer scrollable>
      <View style={styles.locationBar}>
        <View style={styles.locationCopy}>
          <Text style={typography.caption}>Delivering to</Text>
          <Text style={typography.label} numberOfLines={1}>
            {selectedLocation.address}
          </Text>
          {selectedLocation.regionDisplayName ? (
            <Text style={typography.caption}>{selectedLocation.regionDisplayName}</Text>
          ) : null}
        </View>
        <AppButton
          label="Change"
          variant="outline"
          onPress={() => router.push('/location-select')}
        />
      </View>

      <View style={styles.filterPanel}>
        <AppTextInput
          label="Search restaurants"
          placeholder="Name or cuisine"
          value={searchInput}
          onChangeText={setSearchInput}
          returnKeyType="search"
          onSubmitEditing={handleApplyFilters}
        />
        <AppTextInput
          label="Cuisine filter"
          placeholder="e.g. Bengali, Biryani, Pure Veg"
          value={cuisineInput}
          onChangeText={setCuisineInput}
          returnKeyType="search"
          onSubmitEditing={handleApplyFilters}
        />
        <View style={styles.filterActions}>
          <AppButton label="Apply filters" onPress={handleApplyFilters} style={styles.flexBtn} />
          {hasFilters ? (
            <AppButton label="Clear" variant="secondary" onPress={handleClearFilters} />
          ) : null}
        </View>
      </View>

      {loading ? (
        showSkeleton ? (
          <RestaurantListSkeleton count={4} />
        ) : null
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void fetchRestaurants(0, false)} />
      ) : unserviceableMessage ? (
        <EmptyState
          title={copy.outOfServiceTitle}
          description={unserviceableMessage}
          actionLabel={copy.selectAnotherLocation}
          onAction={() => router.push('/location-select')}
        />
      ) : restaurants.length === 0 ? (
        <EmptyState
          title="No serviceable restaurants"
          description={
            hasFilters
              ? 'No restaurants serving this location match your current filters.'
              : copy.noServiceableRestaurants
          }
          actionLabel={hasFilters ? 'Clear filters' : copy.selectAnotherLocation}
          onAction={hasFilters ? handleClearFilters : () => router.push('/location-select')}
        />
      ) : (
        <View style={styles.list}>
          <Text style={typography.caption}>
            {totalCount} restaurant{totalCount === 1 ? '' : 's'} delivering to your location
          </Text>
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
          {canLoadMore ? (
            <AppButton
              label="Load more restaurants"
              variant="outline"
              loading={loadingMore}
              onPress={() => void fetchRestaurants(restaurants.length, true)}
            />
          ) : null}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  locationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.md,
  },
  locationCopy: {
    flex: 1,
    gap: 2,
  },
  filterPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  filterActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flexBtn: {
    flex: 1,
  },
  list: {
    gap: spacing.md,
  },
});
