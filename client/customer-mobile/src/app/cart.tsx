import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { RollingNumber } from '@/components/RollingNumber';
import { ScreenContainer } from '@/components/ScreenContainer';
import { triggerSelectionTick } from '@/lib/haptics';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { useAuth } from '@/lib/authContext';
import { useCart, buildCartLineKey } from '@/lib/cartContext';
import { formatRupeesFromPaise } from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

/**
 * 11. Location-Revalidated Cart screen (CP-06.13).
 * Blocks checkout unless POST /api/v1/cart/validate-location confirms delivery coverage,
 * item availability, stock, and authoritative server-calculated INR totals.
 */
export default function CartScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { selectedLocation } = useLocationContext();
  const {
    outletName,
    items,
    validation,
    validating,
    validationError,
    updateQuantity,
    clearCart,
    revalidateNow,
  } = useCart();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  if (items.length === 0) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Your cart is empty"
          description="Browse restaurants delivering to your selected Gangasagar area to add dishes."
          actionLabel="Browse restaurants"
          onAction={() => router.push('/restaurants')}
        />
      </ScreenContainer>
    );
  }

  const canCheckout = Boolean(
    selectedLocation && !validating && !validationError && validation?.valid,
  );
  const unavailableSet = new Set(validation?.unavailableItemIds ?? []);

  return (
    <ScreenContainer scrollable>
      <View style={styles.headerPanel}>
        <Text style={typography.caption}>Ordering from</Text>
        <Text style={typography.heading}>{outletName ?? 'Selected restaurant'}</Text>
        {selectedLocation ? (
          <Text style={typography.caption}>Deliver to: {selectedLocation.address}</Text>
        ) : (
          <Text style={styles.warningInline}>
            Select a delivery location to validate your cart.
          </Text>
        )}
      </View>

      {!selectedLocation ? (
        <AppButton
          label="Select Delivery Location"
          onPress={() => router.push('/location-select')}
        />
      ) : validating ? (
        <LoadingState message="Validating restaurant coverage & prices..." />
      ) : validationError ? (
        <ErrorBanner message={validationError} onRetry={revalidateNow} />
      ) : validation && !validation.valid ? (
        <View style={styles.blockedBox} accessibilityRole="alert">
          <Text style={styles.blockedTitle}>Cannot deliver this cart</Text>
          <Text style={styles.blockedBody}>
            {validation.message || copy.cartInvalidForLocation}
          </Text>
          <View style={styles.blockedActions}>
            <AppButton
              label={copy.selectAnotherLocation}
              variant="outline"
              onPress={() => router.push('/location-select')}
              style={styles.flexBtn}
            />
            <AppButton label="Clear cart" variant="secondary" onPress={clearCart} />
          </View>
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={typography.heading}>Items</Text>
        {items.map((item) => {
          const serverItem = validation?.items.find(
            (v) =>
              buildCartLineKey(v.itemId, v.selectedVariantOptionIds, v.selectedAddonOptionIds) ===
              item.lineKey,
          );
          const displayUnitPaise = serverItem?.unitPricePaise ?? item.unitPricePaise;
          const isBad = serverItem ? !serverItem.available : unavailableSet.has(item.itemId);
          const summary = serverItem?.selectionSummary || item.selectionSummary;

          return (
            <View key={item.lineKey} style={styles.itemRow}>
              <View style={styles.itemCopy}>
                <Text style={[typography.label, isBad && styles.badText]}>{item.title}</Text>
                {summary ? <Text style={typography.caption}>{summary}</Text> : null}
                <Text style={typography.caption}>
                  {formatRupeesFromPaise(displayUnitPaise)} each
                </Text>
                {isBad ? (
                  <Text style={styles.badText}>Unavailable ({serverItem?.reason})</Text>
                ) : null}
              </View>
              <View style={styles.qtyControl}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${item.title}`}
                  onPress={() => {
                    triggerSelectionTick();
                    updateQuantity(item.lineKey, item.quantity - 1);
                  }}
                  style={styles.qtyBtn}
                >
                  <Text style={styles.qtyText}>−</Text>
                </Pressable>
                <RollingNumber
                  value={String(item.quantity)}
                  style={styles.qtyCount}
                  lineHeight={22}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${item.title}`}
                  onPress={() => {
                    triggerSelectionTick();
                    updateQuantity(item.lineKey, item.quantity + 1);
                  }}
                  style={styles.qtyBtn}
                >
                  <Text style={styles.qtyText}>+</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>

      {validation ? (
        <View style={styles.panel}>
          <Text style={typography.heading}>Bill Summary (Server Verified)</Text>
          <View style={styles.billRow}>
            <Text style={typography.body}>Item subtotal</Text>
            <RollingNumber
              value={formatRupeesFromPaise(validation.subtotalPaise)}
              style={typography.label}
              lineHeight={20}
            />
          </View>
          <View style={styles.billRow}>
            <Text style={typography.body}>Delivery charge</Text>
            {validation.coverage?.serviceable ? (
              <RollingNumber
                value={formatRupeesFromPaise(validation.deliveryFeePaise)}
                style={typography.label}
                lineHeight={20}
              />
            ) : (
              <Text style={typography.label}>—</Text>
            )}
          </View>
          <View style={[styles.billRow, styles.totalRow]}>
            <Text style={typography.heading}>Total (COD)</Text>
            <RollingNumber
              value={formatRupeesFromPaise(validation.totalPaise)}
              style={styles.totalValue}
              lineHeight={26}
            />
          </View>
        </View>
      ) : null}

      <AppButton
        label={canCheckout ? 'Proceed to Checkout (COD)' : 'Checkout unavailable'}
        disabled={!canCheckout}
        onPress={() => router.push('/checkout')}
      />
      <AppButton
        label="Change delivery location"
        variant="secondary"
        onPress={() => router.push('/location-select')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: 2,
  },
  warningInline: {
    ...typography.caption,
    color: colors.danger,
  },
  blockedBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  blockedTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  blockedBody: {
    ...typography.body,
    color: colors.ink950,
  },
  blockedActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flexBtn: {
    flex: 1,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemCopy: {
    flex: 1,
    gap: 2,
  },
  badText: {
    ...typography.caption,
    color: colors.danger,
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
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalRow: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalValue: {
    ...typography.heading,
    color: colors.primary,
  },
});
