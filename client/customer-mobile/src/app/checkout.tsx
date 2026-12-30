import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, typography } from '@/config/theme';
import { useAuth } from '@/lib/authContext';
import { useCart } from '@/lib/cartContext';
import { formatRupeesFromPaise } from '@/lib/discoveryApi';
import { useLocationContext } from '@/lib/locationContext';

/**
 * 12. Checkout screen — Auth & Live Location Revalidation Gate (CP-06.14).
 * Enforces login + fresh backend POST /api/v1/cart/validate-location check before COD checkout.
 * Order creation itself connects in Phase 09 (no fake/stubbed orders here).
 */
export default function CheckoutScreen() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { selectedLocation } = useLocationContext();
  const { outletName, items, validation, validating, validationError, revalidateNow } = useCart();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  useEffect(() => {
    if (isAuthenticated && selectedLocation && items.length > 0) {
      revalidateNow();
    }
  }, [isAuthenticated, items.length, revalidateNow, selectedLocation]);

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

  const readyToPlace = Boolean(!validating && !validationError && validation?.valid);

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
          <View key={item.itemId} style={styles.lineRow}>
            <Text style={typography.body}>
              {item.quantity} × {item.title}
            </Text>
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
              <Text style={styles.totalValue}>{formatRupeesFromPaise(validation.totalPaise)}</Text>
            </View>
          </>
        ) : null}
      </View>

      <View style={styles.codPanel}>
        <Text style={styles.codTitle}>Payment Method: Cash on Delivery (COD)</Text>
        <Text style={typography.caption}>
          Pay directly in cash when your order arrives. Online payment is not required.
        </Text>
      </View>

      <AppButton
        label={
          readyToPlace
            ? 'Verified for COD (Order Engine connects in Phase 09)'
            : 'Checkout unavailable'
        }
        disabled
        onPress={() => undefined}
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
