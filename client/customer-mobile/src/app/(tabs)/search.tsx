import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { MenuItemRow } from '@/components/MenuItemRow';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import {
  createDiscoveryApi,
  formatRupeesFromPaise,
  type AvailableMenuItem,
  type DietaryType,
  type FoodSortMode,
} from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

const PAGE_SIZE = 20;

const DIETARY_CHIPS: Array<{ label: string; value: DietaryType | undefined }> = [
  { label: 'All', value: undefined },
  { label: 'Pure Veg', value: 'PURE_VEG' },
  { label: 'Non-Veg', value: 'NON_VEG' },
  { label: 'Egg', value: 'EGG' },
];

const SORT_CHIPS: Array<{ label: string; value: FoodSortMode }> = [
  { label: 'Nearest', value: 'DISTANCE_ASC' },
  { label: 'Price: Low–High', value: 'PRICE_ASC' },
  { label: 'Price: High–Low', value: 'PRICE_DESC' },
];

/**
 * 8. Location-Aware Food Search screen (CP-06.10).
 * Returns ONLY available dishes from restaurants that can deliver to selectedLocation.lat/lng.
 */
export default function SearchScreen() {
  const router = useRouter();
  const { apiClient, user } = useAuth();
  const { selectedLocation } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const discoveryApi = useMemo(() => createDiscoveryApi(apiClient), [apiClient]);

  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [dietary, setDietary] = useState<DietaryType | undefined>(undefined);
  const [sort, setSort] = useState<FoodSortMode>('DISTANCE_ASC');

  const [items, setItems] = useState<AvailableMenuItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [unserviceableMessage, setUnserviceableMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const fetchItems = useCallback(
    async (offset: number, append: boolean) => {
      if (!selectedLocation) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++seqRef.current;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setItems([]);
        setTotalCount(0);
      }
      setError(null);
      setUnserviceableMessage(null);

      try {
        const res = await discoveryApi.searchFood(
          {
            lat: selectedLocation.lat,
            lng: selectedLocation.lng,
            q: appliedQuery || undefined,
            dietary,
            sort,
            limit: PAGE_SIZE,
            offset,
          },
          controller.signal,
        );
        if (seq !== seqRef.current) return;

        if (!res.serviceability.serviceable) {
          setItems([]);
          setTotalCount(0);
          setUnserviceableMessage(copy.outOfServiceMessage);
          return;
        }

        setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotalCount(res.totalCount);
      } catch (err) {
        if (seq !== seqRef.current) return;
        if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
        setError(err instanceof Error ? err.message : 'Unable to search dishes.');
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [appliedQuery, copy.outOfServiceMessage, dietary, discoveryApi, selectedLocation, sort],
  );

  useEffect(() => {
    void fetchItems(0, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchItems]);

  if (!selectedLocation) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Choose a delivery location"
          description="Select your Gangasagar location first so search returns only available dishes from restaurants that deliver to you."
          actionLabel="Select Delivery Location"
          onAction={() => router.push('/location-select')}
        />
      </ScreenContainer>
    );
  }

  const handleSearch = () => {
    setAppliedQuery(queryInput.trim());
  };

  const handleReset = () => {
    setQueryInput('');
    setAppliedQuery('');
    setDietary(undefined);
    setSort('DISTANCE_ASC');
  };

  const hasFilters = Boolean(appliedQuery || dietary || sort !== 'DISTANCE_ASC');
  const canLoadMore = items.length < totalCount;

  return (
    <ScreenContainer scrollable>
      <View style={styles.locationBar}>
        <View style={styles.locationCopy}>
          <Text style={typography.caption}>Searching near</Text>
          <Text style={typography.label} numberOfLines={1}>
            {selectedLocation.address}
          </Text>
        </View>
        <AppButton
          label="Change"
          variant="outline"
          onPress={() => router.push('/location-select')}
        />
      </View>

      <View style={styles.filterPanel}>
        <AppTextInput
          label="Search dishes or kitchens"
          placeholder="e.g. Biryani, Veg Thali, Fish"
          value={queryInput}
          onChangeText={setQueryInput}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
        />

        <View style={styles.chipRow}>
          {DIETARY_CHIPS.map((chip) => {
            const active = chip.value === dietary;
            return (
              <Pressable
                key={chip.label}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setDietary(chip.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.chipRow}>
          {SORT_CHIPS.map((chip) => {
            const active = chip.value === sort;
            return (
              <Pressable
                key={chip.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSort(chip.value)}
                style={[styles.chip, active && styles.chipSortActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <AppButton label="Search" onPress={handleSearch} style={styles.flexBtn} />
          {hasFilters ? (
            <AppButton label="Reset" variant="secondary" onPress={handleReset} />
          ) : null}
        </View>
      </View>

      {loading ? (
        <LoadingState message="Searching available dishes..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void fetchItems(0, false)} />
      ) : unserviceableMessage ? (
        <EmptyState
          title={copy.outOfServiceTitle}
          description={unserviceableMessage}
          actionLabel={copy.selectAnotherLocation}
          onAction={() => router.push('/location-select')}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching dishes"
          description={
            hasFilters
              ? 'No available dishes from restaurants serving this location match your search.'
              : copy.noServiceableRestaurants
          }
          actionLabel={hasFilters ? 'Reset search' : copy.selectAnotherLocation}
          onAction={hasFilters ? handleReset : () => router.push('/location-select')}
        />
      ) : (
        <View style={styles.resultsPanel}>
          <Text style={[typography.caption, styles.countText]}>
            {totalCount} dish{totalCount === 1 ? '' : 'es'} available for delivery
          </Text>
          {items.map((item) => (
            <Pressable
              key={item.itemId}
              accessibilityRole="button"
              accessibilityLabel={`${item.title} from ${item.restaurantName}`}
              onPress={() => router.push(`/restaurants/${encodeURIComponent(item.outletId)}/menu`)}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <MenuItemRow
                title={item.title}
                description={item.description}
                pricePaise={item.pricePaise}
                dietaryType={item.dietaryType}
                subtitle={item.restaurantName}
                metaLine={`${item.estimatedMinutes} min · ${item.distanceKm.toFixed(1)} km · ${formatRupeesFromPaise(item.deliveryFeePaise)} delivery`}
              />
            </Pressable>
          ))}
          {canLoadMore ? (
            <AppButton
              label="Load more dishes"
              variant="outline"
              loading={loadingMore}
              onPress={() => void fetchItems(items.length, true)}
              style={styles.loadMoreBtn}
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
  chipRow: {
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
    backgroundColor: colors.canvas,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipSortActive: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  chipText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.surface,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  resultsPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  countText: {
    marginBottom: spacing.xs,
  },
  pressed: {
    opacity: 0.78,
  },
  loadMoreBtn: {
    marginTop: spacing.md,
  },
});
