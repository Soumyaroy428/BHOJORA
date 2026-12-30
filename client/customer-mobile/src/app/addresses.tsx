import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import {
  createAddressApi,
  type AddressLabel,
  type CreateAddressInput,
  type SavedAddress,
} from '@/lib/addressApi';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { createLocationApi, type ValidatedLocationResponse } from '@/lib/locationApi';
import { useLocationContext } from '@/lib/locationContext';

const LABELS: readonly AddressLabel[] = ['Home', 'Work', 'Other'];
const PIN_REGEX = /^[1-9]\d{5}$/;

interface FormState {
  label: AddressLabel;
  customLabel: string;
  recipientName: string;
  contactPhone: string;
  streetAddress: string;
  landmark: string;
  locality: string;
  city: string;
  postalCode: string;
  deliveryInstructions: string;
  lat: string;
  lng: string;
  isDefault: boolean;
}

function emptyForm(
  recipientName: string,
  activeLocation: { lat: number; lng: number; locality: string; postalCode?: string } | null,
): FormState {
  return {
    label: 'Home',
    customLabel: '',
    recipientName,
    contactPhone: '',
    streetAddress: '',
    landmark: '',
    locality: activeLocation?.locality ?? '',
    city: 'Gangasagar',
    postalCode: activeLocation?.postalCode ?? '743373',
    deliveryInstructions: '',
    lat: activeLocation ? String(activeLocation.lat) : '',
    lng: activeLocation ? String(activeLocation.lng) : '',
    isDefault: false,
  };
}

function formFromAddress(addr: SavedAddress): FormState {
  const [lng, lat] = addr.location.coordinates;
  return {
    label: addr.label,
    customLabel: addr.customLabel ?? '',
    recipientName: addr.recipientName,
    contactPhone: '',
    streetAddress: addr.streetAddress,
    landmark: addr.landmark,
    locality: addr.locality,
    city: addr.city,
    postalCode: addr.postalCode,
    deliveryInstructions: addr.deliveryInstructions ?? '',
    lat: String(lat),
    lng: String(lng),
    isDefault: addr.isDefault,
  };
}

/**
 * 24. Saved Addresses Management screen (CP-06.24).
 * Full CRUD against /api/v1/addresses + live Gangasagar serviceability validation
 * via POST /api/v1/locations/validate before activating a delivery location.
 */
export default function AddressesScreen() {
  const router = useRouter();
  const { apiClient, isAuthenticated, user } = useAuth();
  const { selectedLocation, setSelectedLocation } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const addressApi = useMemo(() => createAddressApi(apiClient), [apiClient]);
  const locationApi = useMemo(() => createLocationApi(apiClient), [apiClient]);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [outOfService, setOutOfService] = useState<ValidatedLocationResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(user?.name ?? '', selectedLocation));

  const validateAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);

  useEffect(() => () => validateAbortRef.current?.abort(), []);

  const loadAddresses = useCallback(async () => {
    if (!isAuthenticated) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await addressApi.listAddresses();
      if (seq !== loadSeqRef.current) return;
      setAddresses(res.addresses);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Could not load saved addresses.',
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [addressApi, isAuthenticated]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const openCreateForm = () => {
    setEditingId(null);
    setFormError(null);
    setOutOfService(null);
    setFeedback(null);
    setForm(emptyForm(user?.name ?? '', selectedLocation));
    setFormOpen(true);
  };

  const openEditForm = (addr: SavedAddress) => {
    setEditingId(addr.addressId);
    setFormError(null);
    setOutOfService(null);
    setFeedback(null);
    setForm(formFromAddress(addr));
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const fillFromCurrentLocation = () => {
    if (!selectedLocation) {
      setFormError('No active Gangasagar location selected yet.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      lat: String(selectedLocation.lat),
      lng: String(selectedLocation.lng),
      locality: prev.locality.trim() || selectedLocation.locality,
      postalCode: prev.postalCode.trim() || selectedLocation.postalCode || '743373',
    }));
    setFormError(null);
  };

  const handleSave = async () => {
    setFormError(null);
    setFeedback(null);

    const recipientName = form.recipientName.trim();
    const streetAddress = form.streetAddress.trim();
    const landmark = form.landmark.trim();
    const locality = form.locality.trim();
    const city = form.city.trim();
    const postalCode = form.postalCode.trim();
    const contactPhone = form.contactPhone.trim();
    const lat = Number(form.lat.trim());
    const lng = Number(form.lng.trim());

    if (!recipientName) {
      setFormError('Recipient name is required.');
      return;
    }
    if (streetAddress.length < 4) {
      setFormError('Enter street and building details (at least 4 characters).');
      return;
    }
    if (landmark.length < 2) {
      setFormError('Enter a nearby landmark (at least 2 characters).');
      return;
    }
    if (locality.length < 2) {
      setFormError('Enter a locality or village name (at least 2 characters).');
      return;
    }
    if (city.length < 2) {
      setFormError('Enter a valid city or area name.');
      return;
    }
    if (!PIN_REGEX.test(postalCode)) {
      setFormError('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (!form.lat.trim() || !form.lng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setFormError('Enter valid numeric latitude and longitude coordinates.');
      return;
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setFormError('Latitude must be between -90 and 90, longitude between -180 and 180.');
      return;
    }

    const basePayload: CreateAddressInput = {
      label: form.label,
      customLabel: form.customLabel.trim() || null,
      recipientName,
      streetAddress,
      landmark,
      locality,
      city,
      postalCode,
      deliveryInstructions: form.deliveryInstructions.trim() || null,
      coordinates: [lng, lat],
      isDefault: form.isDefault,
    };

    if (contactPhone) {
      basePayload.contactPhone = contactPhone;
    }

    setSaving(true);
    try {
      if (editingId) {
        await addressApi.updateAddress(editingId, basePayload);
        setFeedback('Address updated.');
      } else {
        await addressApi.createAddress(basePayload);
        setFeedback('Address saved.');
      }
      closeForm();
      await loadAddresses();
    } catch (err) {
      setFormError(err instanceof MobileApiError ? err.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleUseForDelivery = async (addr: SavedAddress) => {
    validateAbortRef.current?.abort();
    const controller = new AbortController();
    validateAbortRef.current = controller;

    setBusyId(addr.addressId);
    setErrorMessage(null);
    setOutOfService(null);
    setFeedback(null);

    const [lng, lat] = addr.location.coordinates;
    try {
      const check = await locationApi.validateLocation({ lat, lng }, controller.signal);
      if (!check.serviceable || !check.region || !check.coordinates) {
        setOutOfService(check);
        return;
      }

      await addressApi.selectAddress(addr.addressId);
      setSelectedLocation({
        lat: check.coordinates.lat,
        lng: check.coordinates.lng,
        address: `${addr.streetAddress}, ${addr.locality}`,
        locality: addr.locality,
        cityDistrict: addr.city,
        postalCode: addr.postalCode,
        regionId: check.region.regionId,
        regionDisplayName: check.region.displayName,
        serviceabilityStatus: 'SERVICEABLE',
      });
      router.replace('/(tabs)/home');
    } catch (err) {
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to verify delivery coverage.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefault = async (addr: SavedAddress) => {
    setBusyId(addr.addressId);
    setErrorMessage(null);
    setFeedback(null);
    try {
      await addressApi.setDefaultAddress(addr.addressId);
      setFeedback(`${addr.customLabel || addr.label} set as default.`);
      await loadAddresses();
    } catch (err) {
      setErrorMessage(
        err instanceof MobileApiError ? err.message : 'Unable to update default address.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = (addr: SavedAddress) => {
    const title = addr.customLabel || addr.label;
    Alert.alert('Delete address?', `Remove "${title} — ${addr.locality}" from your saved list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusyId(addr.addressId);
            setErrorMessage(null);
            setFeedback(null);
            try {
              await addressApi.deleteAddress(addr.addressId);
              setFeedback('Address deleted.');
              await loadAddresses();
            } catch (err) {
              setErrorMessage(
                err instanceof MobileApiError ? err.message : 'Unable to delete address.',
              );
            } finally {
              setBusyId(null);
            }
          })();
        },
      },
    ]);
  };

  if (!isAuthenticated || !user) {
    return (
      <ScreenContainer scrollable>
        <EmptyState
          title="Sign in to manage addresses"
          description="Save your Gangasagar delivery addresses for faster checkout and coverage checks."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      <View style={styles.header}>
        <Text style={typography.title}>{copy.savedAddressesHeading}</Text>
        <Text style={typography.body}>
          Manage your delivery spots and verify live Gangasagar coverage before ordering.
        </Text>
      </View>

      {errorMessage ? (
        <ErrorBanner message={errorMessage} onRetry={() => void loadAddresses()} />
      ) : null}

      {feedback ? (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{feedback}</Text>
        </View>
      ) : null}

      {outOfService ? (
        <View style={styles.outOfServiceCard} accessibilityRole="alert">
          <Text style={styles.outOfServiceTitle}>{copy.outOfServiceTitle}</Text>
          <Text style={styles.outOfServiceBody}>{copy.outOfServiceMessage}</Text>
          {outOfService.status === 'COMING_SOON_REGION' ? (
            <Text style={typography.caption}>{copy.comingSoonMessage}</Text>
          ) : null}
          {outOfService.outOfServiceGuidance?.nearestActiveRegion ? (
            <Text style={typography.caption}>
              Nearest active zone:{' '}
              {outOfService.outOfServiceGuidance.nearestActiveRegion.displayName} (
              {outOfService.outOfServiceGuidance.nearestActiveRegion.distanceKm.toFixed(1)} km)
            </Text>
          ) : null}
        </View>
      ) : null}

      {!formOpen ? (
        <AppButton label="Add new address" onPress={openCreateForm} />
      ) : (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={typography.heading}>
              {editingId ? 'Edit address' : 'New delivery address'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={closeForm}
              style={styles.inlineLink}
              hitSlop={8}
            >
              <Text style={styles.inlineLinkText}>Cancel</Text>
            </Pressable>
          </View>

          {formError ? <ErrorBanner message={formError} /> : null}

          <View style={styles.fieldGroup}>
            <Text style={typography.label}>Label</Text>
            <View style={styles.pillRow}>
              {LABELS.map((item) => {
                const active = form.label === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setForm((prev) => ({ ...prev, label: item }))}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{item}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {form.label === 'Other' ? (
            <AppTextInput
              label="Custom label (optional)"
              placeholder="e.g. Shop, Ferry ghat house"
              value={form.customLabel}
              onChangeText={(v) => setForm((prev) => ({ ...prev, customLabel: v }))}
            />
          ) : null}

          <AppTextInput
            label="Recipient name"
            value={form.recipientName}
            onChangeText={(v) => setForm((prev) => ({ ...prev, recipientName: v }))}
            autoCapitalize="words"
          />

          <AppTextInput
            label="Contact phone (optional)"
            placeholder="10-digit mobile number"
            value={form.contactPhone}
            onChangeText={(v) => setForm((prev) => ({ ...prev, contactPhone: v }))}
            keyboardType="phone-pad"
            helperText={editingId ? 'Leave blank to keep existing phone number.' : undefined}
          />

          <AppTextInput
            label="House / street address"
            placeholder="House no., para, road"
            value={form.streetAddress}
            onChangeText={(v) => setForm((prev) => ({ ...prev, streetAddress: v }))}
          />

          <AppTextInput
            label="Landmark"
            placeholder="e.g. Near Rudranagar Bazar Stand"
            value={form.landmark}
            onChangeText={(v) => setForm((prev) => ({ ...prev, landmark: v }))}
          />

          <AppTextInput
            label="Locality"
            placeholder="e.g. Rudranagar Bazar, Mandirtala, Kalibazar"
            value={form.locality}
            onChangeText={(v) => setForm((prev) => ({ ...prev, locality: v }))}
            autoCapitalize="words"
          />

          <View style={styles.splitRow}>
            <View style={styles.splitCol}>
              <AppTextInput
                label="City / area"
                value={form.city}
                onChangeText={(v) => setForm((prev) => ({ ...prev, city: v }))}
              />
            </View>
            <View style={styles.splitCol}>
              <AppTextInput
                label="PIN code"
                value={form.postalCode}
                onChangeText={(v) => setForm((prev) => ({ ...prev, postalCode: v }))}
                keyboardType="number-pad"
                maxLength={6}
              />
            </View>
          </View>

          <AppTextInput
            label="Delivery instructions (optional)"
            placeholder="Gate colour, call on arrival"
            value={form.deliveryInstructions}
            onChangeText={(v) => setForm((prev) => ({ ...prev, deliveryInstructions: v }))}
          />

          <View style={styles.fieldGroup}>
            <View style={styles.sectionHeader}>
              <Text style={typography.label}>Pin coordinates</Text>
              {selectedLocation ? (
                <Pressable accessibilityRole="button" onPress={fillFromCurrentLocation} hitSlop={8}>
                  <Text style={styles.inlineLinkText}>Use active location</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.splitRow}>
              <View style={styles.splitCol}>
                <AppTextInput
                  label="Latitude"
                  placeholder="21.7300"
                  value={form.lat}
                  onChangeText={(v) => setForm((prev) => ({ ...prev, lat: v }))}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.splitCol}>
                <AppTextInput
                  label="Longitude"
                  placeholder="88.1058"
                  value={form.lng}
                  onChangeText={(v) => setForm((prev) => ({ ...prev, lng: v }))}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: form.isDefault }}
            onPress={() => setForm((prev) => ({ ...prev, isDefault: !prev.isDefault }))}
            style={styles.defaultToggle}
          >
            <View style={[styles.checkbox, form.isDefault && styles.checkboxChecked]}>
              {form.isDefault ? <Text style={styles.checkboxMark}>✓</Text> : null}
            </View>
            <Text style={typography.label}>Set as default delivery address</Text>
          </Pressable>

          <AppButton
            label={editingId ? 'Save changes' : 'Save address'}
            loading={saving}
            onPress={() => void handleSave()}
          />
        </View>
      )}

      {loading ? (
        <LoadingState message="Loading saved addresses…" />
      ) : addresses.length === 0 ? (
        <EmptyState
          title="No saved addresses yet"
          description="Add a Gangasagar address to check delivery coverage quickly and speed up COD checkout."
        />
      ) : (
        addresses.map((addr) => {
          const [lng, lat] = addr.location.coordinates;
          const busy = busyId === addr.addressId;
          const heading = addr.customLabel ? `${addr.label} · ${addr.customLabel}` : addr.label;
          return (
            <View key={addr.addressId} style={styles.card}>
              <View style={styles.sectionHeader}>
                <Text style={typography.heading}>{heading}</Text>
                {addr.isDefault ? (
                  <View style={styles.defaultBadge}>
                    <Text style={styles.defaultBadgeText}>Default</Text>
                  </View>
                ) : null}
              </View>

              <Text style={typography.label}>
                {addr.recipientName}
                {addr.contactPhoneMasked ? ` · ${addr.contactPhoneMasked}` : ''}
              </Text>
              <Text style={typography.body}>
                {addr.streetAddress}, {addr.landmark}
              </Text>
              <Text style={typography.caption}>
                {addr.locality}, {addr.city} – {addr.postalCode}
              </Text>
              <Text style={typography.caption}>
                Coordinates: {lat.toFixed(5)}, {lng.toFixed(5)}
              </Text>
              {addr.deliveryInstructions ? (
                <Text style={typography.caption}>Note: {addr.deliveryInstructions}</Text>
              ) : null}

              <AppButton
                label="Use for delivery"
                loading={busy}
                onPress={() => void handleUseForDelivery(addr)}
              />

              <View style={styles.rowActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => openEditForm(addr)}
                  style={styles.actionChip}
                >
                  <Text style={styles.actionChipText}>Edit</Text>
                </Pressable>
                {!addr.isDefault ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void handleSetDefault(addr)}
                    style={styles.actionChip}
                  >
                    <Text style={styles.actionChipText}>Set default</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => confirmDelete(addr)}
                  style={[styles.actionChip, styles.deleteChip]}
                >
                  <Text style={[styles.actionChipText, styles.deleteChipText]}>Delete</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      <AppButton
        label="Pick on location selector"
        variant="secondary"
        onPress={() => router.push('/location-select')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  successBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  successText: {
    ...typography.label,
    color: colors.successInk,
  },
  outOfServiceCard: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.panel,
    padding: spacing.md,
    gap: spacing.xs,
  },
  outOfServiceTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  outOfServiceBody: {
    ...typography.body,
    color: colors.ink950,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  pillRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pill: {
    flex: 1,
    minHeight: touchTarget.min,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  pillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pillText: {
    ...typography.label,
    color: colors.ink600,
  },
  pillTextActive: {
    color: colors.primary,
  },
  splitRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  splitCol: {
    flex: 1,
  },
  inlineLink: {
    minHeight: touchTarget.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  inlineLinkText: {
    ...typography.label,
    color: colors.primary,
  },
  defaultToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.min,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radii.tag,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkboxMark: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '700',
  },
  defaultBadge: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  defaultBadgeText: {
    ...typography.caption,
    color: colors.successInk,
    fontWeight: '700',
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  actionChip: {
    minHeight: touchTarget.min,
    paddingHorizontal: spacing.md,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionChipText: {
    ...typography.label,
    color: colors.ink800,
  },
  deleteChip: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  deleteChipText: {
    color: colors.danger,
  },
});
