import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { MenuItemDetailModal, type SelectedCustomization } from '@/components/MenuItemDetailModal';
import { MenuItemRow } from '@/components/MenuItemRow';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { useCart } from '@/lib/cartContext';
import {
  createDiscoveryApi,
  type DietaryType,
  type OutletCatalog,
  type OutletMenuItem,
  type RestaurantCoverageResponse,
} from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

const DIETARY_CHIPS: Array<{ label: string; value: DietaryType | undefined }> = [
  { label: 'All', value: undefined },
  { label: 'Pure Veg', value: 'PURE_VEG' },
  { label: 'Non-Veg', value: 'NON_VEG' },
  { label: 'Egg', value: 'EGG' },
];

/**
 * 10. Location-Aware Restaurant Menu screen (CP-06.09).
 * Verifies Gangasagar delivery coverage first; never displays orderable dishes when
 * the restaurant cannot deliver to selectedLocation.lat/lng.
 */
export default function RestaurantMenuScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const outletId = typeof restaurantId === 'string' ? restaurantId : '';
  const router = useRouter();
  const { apiClient, user } = useAuth();
  const {
    items: cartItems,
    totalItemCount,
    outletName: cartOutletName,
    addItem,
    updateQuantity,
    clearCart,
  } = useCart();
  const { selectedLocation } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const discoveryApi = useMemo(() => createDiscoveryApi(apiClient), [apiClient]);

  const [dietary, setDietary] = useState<DietaryType | undefined>(undefined);
  const [catalog, setCatalog] = useState<OutletCatalog | null>(null);
  const [coverage, setCoverage] = useState<RestaurantCoverageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState<OutletMenuItem | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadMenu = useCallback(async () => {
    if (!outletId || !selectedLocation) {
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setLoading(true);
    setError(null);
    setCatalog(null);
    setCoverage(null);

    try {
      const covRes = await discoveryApi.getRestaurantAvailability(
        outletId,
        selectedLocation.lat,
        selectedLocation.lng,
        controller.signal,
      );
      if (seq !== seqRef.current) return;
      setCoverage(covRes);

      if (!covRes.serviceable) {
        return;
      }

      const menuRes = await discoveryApi.getOutletMenu(
        outletId,
        { dietary, availableOnly: true },
        controller.signal,
      );
      if (seq !== seqRef.current) return;
      setCatalog(menuRes.catalog);
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setError(err instanceof Error ? err.message : 'Unable to load menu.');
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [dietary, discoveryApi, outletId, selectedLocation]);

  useEffect(() => {
    void loadMenu();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadMenu]);

  if (!selectedLocation) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Select a delivery location"
          description="Choose your Gangasagar location before viewing orderable dishes from this restaurant."
          actionLabel="Select Delivery Location"
          onAction={() => router.push('/location-select')}
        />
      </ScreenContainer>
    );
  }

  const orderableItems = (catalog?.items ?? []).filter(
    (item) =>
      item.isAvailable &&
      (item.dailyStockRemaining === null || item.dailyStockRemaining > 0) &&
      Number.isFinite(item.pricePaise) &&
      item.pricePaise > 0,
  );

  const groupedSections = (catalog?.categories ?? [])
    .filter((cat) => cat.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({
      category,
      items: orderableItems.filter((item) => item.categoryId === category.categoryId),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <ScreenContainer scrollable>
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

      {loading ? (
        <LoadingState message="Checking availability and loading menu..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadMenu()} />
      ) : coverage && !coverage.serviceable ? (
        <EmptyState
          title="Menu unavailable here"
          description={
            coverage.reason === 'CUSTOMER_OUT_OF_AREA'
              ? copy.outOfServiceMessage
              : 'This restaurant cannot deliver to your selected address right now.'
          }
          actionLabel={copy.selectAnotherLocation}
          onAction={() => router.push('/location-select')}
        />
      ) : groupedSections.length === 0 ? (
        <EmptyState
          title="No available dishes"
          description={
            dietary
              ? 'No items match this dietary filter right now.'
              : 'This restaurant has no available dishes at the moment.'
          }
          actionLabel={dietary ? 'Show all dishes' : 'Back to Restaurants'}
          onAction={() => (dietary ? setDietary(undefined) : router.replace('/restaurants'))}
        />
      ) : (
        <>
          {catalog ? (
            <View style={styles.headingBlock}>
              <Text style={typography.title}>{catalog.outletName}</Text>
              <Text style={typography.caption}>
                {orderableItems.length} available dish{orderableItems.length === 1 ? '' : 'es'} ·
                INR prices verified by backend
              </Text>
            </View>
          ) : null}

          {cartNotice ? (
            <View style={styles.conflictBox} accessibilityRole="alert">
              <Text style={styles.conflictText}>{cartNotice}</Text>
              <View style={styles.conflictActions}>
                <AppButton
                  label="Clear cart"
                  variant="secondary"
                  onPress={() => {
                    clearCart();
                    setCartNotice(null);
                  }}
                />
                <AppButton label="Dismiss" variant="outline" onPress={() => setCartNotice(null)} />
              </View>
            </View>
          ) : null}

          {groupedSections.map(({ category, items }) => (
            <View key={category.categoryId} style={styles.panel}>
              <Text style={typography.heading}>{category.name}</Text>
              {category.description ? (
                <Text style={typography.caption}>{category.description}</Text>
              ) : null}
              {items.map((item) => {
                const isCustomizable =
                  (item.variants?.length ?? 0) > 0 || (item.addonGroups?.length ?? 0) > 0;
                const matchingLines = cartItems.filter((c) => c.itemId === item.itemId);
                const itemTotalQty = matchingLines.reduce((sum, line) => sum + line.quantity, 0);
                const plainLine = matchingLines.find((line) => line.lineKey === item.itemId);
                return (
                  <MenuItemRow
                    key={item.itemId}
                    title={item.title}
                    description={item.description}
                    pricePaise={item.pricePaise}
                    dietaryType={item.dietaryType}
                    allergenLabels={item.allergenLabels}
                    customizable={isCustomizable}
                    onPress={() => setActiveItem(item)}
                    action={
                      !isCustomizable && plainLine ? (
                        <View style={styles.qtyControl}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease ${item.title}`}
                            onPress={() =>
                              updateQuantity(plainLine.lineKey, plainLine.quantity - 1)
                            }
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyCount}>{plainLine.quantity}</Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase ${item.title}`}
                            onPress={() =>
                              updateQuantity(plainLine.lineKey, plainLine.quantity + 1)
                            }
                            style={styles.qtyBtn}
                          >
                            <Text style={styles.qtyText}>+</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            isCustomizable ? `Customize ${item.title}` : `Add ${item.title}`
                          }
                          onPress={() => {
                            if (isCustomizable) {
                              setActiveItem(item);
                              return;
                            }
                            if (!catalog) return;
                            const status = addItem(
                              { outletId: catalog.outletId, outletName: catalog.outletName },
                              {
                                itemId: item.itemId,
                                title: item.title,
                                pricePaise: item.pricePaise,
                              },
                            );
                            if (status === 'DIFFERENT_RESTAURANT') {
                              setCartNotice(
                                `Your cart already has items from ${cartOutletName ?? 'another restaurant'}. Clear your cart to order from ${catalog.outletName}.`,
                              );
                            } else {
                              setCartNotice(null);
                            }
                          }}
                          style={styles.addBtn}
                        >
                          <Text style={styles.addBtnText}>
                            {isCustomizable
                              ? itemTotalQty > 0
                                ? `Add more (${itemTotalQty})`
                                : 'Customize'
                              : 'Add'}
                          </Text>
                        </Pressable>
                      )
                    }
                  />
                );
              })}
            </View>
          ))}

          <AppButton
            label={totalItemCount > 0 ? `View Cart (${totalItemCount})` : 'Go to Cart'}
            variant={totalItemCount > 0 ? 'primary' : 'outline'}
            onPress={() => router.push('/cart')}
          />
        </>
      )}

      <MenuItemDetailModal
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onAdd={(item: OutletMenuItem, customization: SelectedCustomization) => {
          if (!catalog) return;
          const status = addItem(
            { outletId: catalog.outletId, outletName: catalog.outletName },
            {
              itemId: item.itemId,
              title: item.title,
              pricePaise: customization.estimatedUnitPricePaise,
            },
            customization,
          );
          if (status === 'DIFFERENT_RESTAURANT') {
            setCartNotice(
              `Your cart already has items from ${cartOutletName ?? 'another restaurant'}. Clear your cart to order from ${catalog.outletName}.`,
            );
          } else {
            setCartNotice(null);
          }
          setActiveItem(null);
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.surface,
  },
  headingBlock: {
    gap: 2,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
  },
  conflictBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  conflictText: {
    ...typography.label,
    color: colors.danger,
  },
  conflictActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  addBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  addBtnText: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.input,
    backgroundColor: colors.primarySoft,
  },
  qtyBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
  qtyCount: {
    ...typography.label,
    color: colors.ink950,
    minWidth: 24,
    textAlign: 'center',
  },
});
