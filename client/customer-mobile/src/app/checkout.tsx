import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { HoldToConfirmButton } from '@/components/HoldToConfirmButton';
import { RollingNumber } from '@/components/RollingNumber';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { useAuth } from '@/lib/authContext';
import { useCart, buildCartLineKey } from '@/lib/cartContext';
import { formatRupeesFromPaise } from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';
import { createOrdersApi } from '@/lib/ordersApi';

function createAttemptKey(): string {
  return `cod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 12. Checkout screen — Auth, Live Location Revalidation & Real COD Order Placement (CP-09.03).
 * Submits to POST /api/v1/orders/cod with an Idempotency-Key; clears cart on success and
 * navigates to /orders/[orderId] live tracking.
 */
export default function CheckoutScreen() {
  const router = useRouter();
  const { apiClient, isAuthenticated, user } = useAuth();
  const { selectedLocation } = useLocationContext();
  const {
    outletId,
    outletName,
    items,
    validation,
    validating,
    validationError,
    revalidateNow,
    clearCart,
  } = useCart();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');
  const ordersApi = useMemo(() => createOrdersApi(apiClient), [apiClient]);

  const [instructions, setInstructions] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const attemptKeyRef = useRef<string>(createAttemptKey());

  useEffect(() => {
    if (isAuthenticated && selectedLocation && items.length > 0) {
      revalidateNow();
    }
  }, [isAuthenticated, items.length, revalidateNow, selectedLocation]);

  // Rotate idempotency key when cart/location context meaningfully changes.
  useEffect(() => {
    attemptKeyRef.current = createAttemptKey();
  }, [outletId, items.length, selectedLocation?.lat, selectedLocation?.lng]);

  if (!isAuthenticated) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Sign in to checkout"
          description={copy.loginRequiredCheckout}
          actionLabel="Login or Register"
          onAction={() => router.push('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  if (items.length === 0) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Your cart is empty"
          description="Add dishes from a serviceable Gangasagar restaurant before checking out."
          actionLabel="Browse restaurants"
          onAction={() => router.push('/restaurants')}
        />
      </ScreenContainer>
    );
  }

  if (!selectedLocation) {
    return (
      <ScreenContainer>
        <EmptyState
          title="Select a delivery address"
          description="Choose your delivery location so Bhojora can re-verify restaurant coverage before checkout."
          actionLabel="Select Delivery Location"
          onAction={() => router.push('/location-select')}
        />
      </ScreenContainer>
    );
  }

  const readyToPlace = Boolean(
    outletId && !validating && !validationError && validation?.valid && !placing,
  );

  const handlePlaceCodOrder = async () => {
    if (!readyToPlace || !outletId) return;
    setPlacing(true);
    setPlaceError(null);
    try {
      const res = await ordersApi.placeCodOrder(
        {
          outletId,
          lat: selectedLocation.lat,
          lng: selectedLocation.lng,
          address: selectedLocation.address,
          locality: selectedLocation.locality,
          ...(selectedLocation.postalCode ? { postalCode: selectedLocation.postalCode } : {}),
          items: items.map((item) => ({
            itemId: item.itemId,
            quantity: item.quantity,
            ...(item.selectedVariantOptionIds.length > 0
              ? { selectedVariantOptionIds: item.selectedVariantOptionIds }
              : {}),
            ...(item.selectedAddonOptionIds.length > 0
              ? { selectedAddonOptionIds: item.selectedAddonOptionIds }
              : {}),
          })),
          ...(instructions.trim() ? { specialInstructions: instructions.trim() } : {}),
        },
        attemptKeyRef.current,
      );
      const placedOrderId = res.order.orderId;
      clearCart();
      attemptKeyRef.current = createAttemptKey();
      router.replace(`/orders/${encodeURIComponent(placedOrderId)}`);
    } catch (err) {
      setPlaceError(
        err instanceof Error ? err.message : 'Unable to place your Cash on Delivery order.',
      );
      revalidateNow();
    } finally {
      setPlacing(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <View style={styles.panel}>
        <Text style={typography.caption}>Delivery address</Text>
        <Text style={typography.heading}>{selectedLocation.locality}</Text>
        <Text style={typography.body}>{selectedLocation.address}</Text>
        {selectedLocation.regionDisplayName ? (
          <Text style={typography.caption}>{selectedLocation.regionDisplayName}</Text>
        ) : null}
        <AppButton
          label="Change location"
          variant="secondary"
          onPress={() => router.push('/location-select')}
        />
      </View>

      {validating ? (
        <LoadingState message="Re-verifying restaurant coverage & prices..." />
      ) : validationError ? (
        <ErrorBanner message={validationError} onRetry={revalidateNow} />
      ) : validation && !validation.valid ? (
        <View style={styles.blockedBox} accessibilityRole="alert">
          <Text style={styles.blockedTitle}>Checkout blocked</Text>
          <Text style={styles.blockedBody}>
            {validation.message || copy.cartInvalidForLocation}
          </Text>
          <AppButton
            label="Return to Cart"
            variant="outline"
            onPress={() => router.replace('/cart')}
          />
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={typography.heading}>{outletName ?? 'Selected restaurant'}</Text>
        {(validation?.items ?? []).map((item) => (
          <View
            key={buildCartLineKey(
              item.itemId,
              item.selectedVariantOptionIds,
              item.selectedAddonOptionIds,
            )}
            style={styles.lineRow}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={typography.body}>
                {item.quantity} × {item.title}
              </Text>
              {item.selectionSummary ? (
                <Text style={typography.caption}>{item.selectionSummary}</Text>
              ) : null}
            </View>
            <Text style={typography.label}>
              {item.available ? formatRupeesFromPaise(item.lineTotalPaise) : 'Unavailable'}
            </Text>
          </View>
        ))}

        {validation ? (
          <>
            <View style={[styles.lineRow, styles.dividerTop]}>
              <Text style={typography.body}>Item subtotal</Text>
              <Text style={typography.label}>
                {formatRupeesFromPaise(validation.subtotalPaise)}
              </Text>
            </View>
            <View style={styles.lineRow}>
              <Text style={typography.body}>Delivery charge</Text>
              <Text style={typography.label}>
                {validation.coverage?.serviceable
                  ? formatRupeesFromPaise(validation.deliveryFeePaise)
                  : '—'}
              </Text>
            </View>
            <View style={[styles.lineRow, styles.dividerTop]}>
              <Text style={typography.heading}>Total payable</Text>
              <RollingNumber
                value={formatRupeesFromPaise(validation.totalPaise)}
                style={styles.totalValue}
                lineHeight={26}
              />
            </View>
          </>
        ) : null}
      </View>

      <View style={styles.panel}>
        <AppTextInput
          label="Delivery instructions (optional)"
          placeholder="e.g. Near temple gate, call on arrival"
          value={instructions}
          onChangeText={setInstructions}
          maxLength={240}
        />
      </View>

      <View style={styles.codPanel}>
        <Text style={styles.codTitle}>Payment Method: Cash on Delivery (COD)</Text>
        <Text style={typography.caption}>
          Pay directly in cash when your order arrives. Online payment is not required.
        </Text>
      </View>

      {placeError ? <ErrorBanner message={placeError} /> : null}

      <HoldToConfirmButton
        label={readyToPlace ? 'Place Cash on Delivery Order' : 'Checkout unavailable'}
        holdHint={readyToPlace ? 'Hold 1s to confirm COD order' : undefined}
        confirmDialogTitle="Place Cash on Delivery Order"
        confirmDialogMessage={
          validation?.coverage?.serviceable
            ? `Confirm COD order for ${formatRupeesFromPaise(validation.totalPaise)}?`
            : 'Confirm Cash on Delivery order?'
        }
        disabled={!readyToPlace}
        loading={placing}
        onConfirm={() => void handlePlaceCodOrder()}
      />
      <AppButton label="Back to Cart" variant="outline" onPress={() => router.replace('/cart')} />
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
    gap: spacing.sm,
  },
  blockedBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  blockedTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  blockedBody: {
    ...typography.body,
    color: colors.ink950,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dividerTop: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalValue: {
    ...typography.heading,
    color: colors.primary,
  },
  codPanel: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: 2,
  },
  codTitle: {
    ...typography.label,
    color: colors.successInk,
    fontWeight: '700',
  },
});
