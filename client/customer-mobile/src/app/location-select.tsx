import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { AppTextInput } from '@/components/AppTextInput';
import { GangasagarPinPad } from '@/components/GangasagarPinPad';
import { ScreenContainer } from '@/components/ScreenContainer';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/StateViews';
import { getCopy } from '@/config/i18n';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { createAddressApi, type SavedAddress } from '@/lib/addressApi';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import {
  createLocationApi,
  type ActiveRegionBounds,
  type SupportedLocalityGroup,
  type ValidatedLocationResponse,
} from '@/lib/locationApi';
import { useLocationContext } from '@/lib/locationContext';

/**
 * 5. Location Selection screen (CP-06.06).
 * Loads live Gangasagar localities from the backend, validates coordinates / localities
 * via POST /api/v1/locations/validate, and supports saved addresses when signed in.
 */
export default function LocationSelectScreen() {
  const router = useRouter();
  const { apiClient, isAuthenticated, user } = useAuth();
  const { selectedLocation, setSelectedLocation } = useLocationContext();
  const copy = getCopy(user?.languagePreference ?? 'en-IN');

  const locationApi = useMemo(() => createLocationApi(apiClient), [apiClient]);
  const addressApi = useMemo(() => createAddressApi(apiClient), [apiClient]);

  const [regions, setRegions] = useState<SupportedLocalityGroup[]>([]);
  const [regionBounds, setRegionBounds] = useState<ActiveRegionBounds[]>([]);
  const [loadingLocalities, setLoadingLocalities] = useState(true);
  const [localitiesError, setLocalitiesError] = useState<string | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [latInput, setLatInput] = useState(selectedLocation ? String(selectedLocation.lat) : '');
  const [lngInput, setLngInput] = useState(selectedLocation ? String(selectedLocation.lng) : '');
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(
    selectedLocation ? { lat: selectedLocation.lat, lng: selectedLocation.lng } : null,
  );
  const [localityInput, setLocalityInput] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);

  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [outOfService, setOutOfService] = useState<ValidatedLocationResponse | null>(null);

  const validateAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const loadLocalities = useCallback(() => {
    const controller = new AbortController();
    setLoadingLocalities(true);
    setLocalitiesError(null);
    Promise.all([
      locationApi.getLocalities(controller.signal),
      locationApi.getActiveRegions(controller.signal).catch(() => ({ regions: [] })),
    ])
      .then(([locRes, regRes]) => {
        setRegions(locRes.regions);
        setRegionBounds(regRes.regions);
      })
      .catch((err) => {
        if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') {
          return;
        }
        setLocalitiesError(
          err instanceof Error ? err.message : 'Could not load Gangasagar localities.',
        );
      })
      .finally(() => {
        setLoadingLocalities(false);
      });
    return () => controller.abort();
  }, [locationApi]);

  useEffect(() => loadLocalities(), [loadLocalities]);

  useEffect(() => {
    if (!isAuthenticated) {
      setSavedAddresses([]);
      return;
    }
    let active = true;
    addressApi
      .listAddresses()
      .then((res) => {
        if (active) setSavedAddresses(res.addresses);
      })
      .catch(() => {
        if (active) setSavedAddresses([]);
      });
    return () => {
      active = false;
    };
  }, [addressApi, isAuthenticated]);

  useEffect(() => () => validateAbortRef.current?.abort(), []);

  const runValidation = useCallback(
    async (
      input: { lat?: number; lng?: number; locality?: string },
      meta: { address: string; locality: string; cityDistrict?: string; postalCode?: string },
    ) => {
      validateAbortRef.current?.abort();
      const controller = new AbortController();
      validateAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setValidating(true);
      setValidationError(null);
      setOutOfService(null);

      try {
        const res = await locationApi.validateLocation(input, controller.signal);
        if (seq !== requestSeqRef.current) return;

        if (!res.serviceable || !res.region || !res.coordinates) {
          setOutOfService(res);
          return;
        }

        setSelectedLocation({
          lat: res.coordinates.lat,
          lng: res.coordinates.lng,
          address: meta.address,
          locality: meta.locality,
          cityDistrict: meta.cityDistrict ?? 'Gangasagar, South 24 Parganas',
          postalCode: meta.postalCode,
          regionId: res.region.regionId,
          regionDisplayName: res.region.displayName,
          serviceabilityStatus: 'SERVICEABLE',
        });
        router.replace('/(tabs)/home');
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
        setValidationError(err instanceof Error ? err.message : 'Unable to validate location.');
      } finally {
        if (seq === requestSeqRef.current) {
          setValidating(false);
        }
      }
    },
    [locationApi, router, setSelectedLocation],
  );

  const handleValidateLocality = () => {
    const trimmed = localityInput.trim();
    if (!trimmed) {
      setValidationError('Enter a Gangasagar locality or landmark.');
      return;
    }
    void runValidation({ locality: trimmed }, { address: trimmed, locality: trimmed });
  };

  const handleValidateCoords = () => {
    const lat = Number(latInput.trim());
    const lng = Number(lngInput.trim());
    if (!latInput.trim() || !lngInput.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setValidationError('Enter valid numeric latitude and longitude values.');
      return;
    }
    setPinCoords({ lat, lng });
    void runValidation(
      { lat, lng },
      { address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, locality: 'Pinned coordinates' },
    );
  };

  const handleConfirmPin = () => {
    if (!pinCoords) {
      setValidationError('Tap the Gangasagar zone pad first to place a pin.');
      return;
    }
    setLatInput(String(pinCoords.lat));
    setLngInput(String(pinCoords.lng));
    void runValidation(
      { lat: pinCoords.lat, lng: pinCoords.lng },
      {
        address: `${pinCoords.lat.toFixed(5)}, ${pinCoords.lng.toFixed(5)}`,
        locality: 'Pinned location',
      },
    );
  };

  const handleUseCurrentLocation = async () => {
    setValidationError(null);
    setOutOfService(null);
    setDetectingGps(true);
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setValidationError(
          'Location services are turned off. Enable GPS or select a Gangasagar locality below.',
        );
        return;
      }

      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setValidationError(
          'Location permission denied. You can pick a locality or place a pin manually below.',
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const lat = Number(position.coords.latitude.toFixed(6));
      const lng = Number(position.coords.longitude.toFixed(6));
      setLatInput(String(lat));
      setLngInput(String(lng));
      setPinCoords({ lat, lng });

      let locality = 'Current GPS location';
      let address = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      let cityDistrict = 'Gangasagar, South 24 Parganas';
      let postalCode: string | undefined;

      try {
        const [place] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (place) {
          const area = place.district ?? place.subregion ?? place.city ?? '';
          const street = [place.name, place.street].filter(Boolean).join(', ');
          if (area) locality = area;
          if (street || area) address = [street, area].filter(Boolean).join(', ');
          if (place.city || place.region) {
            cityDistrict = [place.city, place.region].filter(Boolean).join(', ');
          }
          if (place.postalCode) postalCode = place.postalCode;
        }
      } catch {
        // Best-effort reverse geocode — coordinates remain authoritative.
      }

      await runValidation({ lat, lng }, { address, locality, cityDistrict, postalCode });
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? `Could not detect current location: ${err.message}`
          : 'Could not detect current location. Please select a locality manually.',
      );
    } finally {
      setDetectingGps(false);
    }
  };

  return (
    <ScreenContainer scrollable>
      <View style={styles.header}>
        <Text style={typography.title}>Select Delivery Location</Text>
        <Text style={typography.body}>
          Choose a Gangasagar area or enter coordinates so Bhojora shows only restaurants that
          deliver to you.
        </Text>
      </View>

      {selectedLocation ? (
        <View style={styles.currentCard}>
          <Text style={typography.caption}>Current selection</Text>
          <Text style={typography.label}>{selectedLocation.address}</Text>
          <Text style={typography.caption}>
            {selectedLocation.regionDisplayName ?? selectedLocation.regionId ?? 'Unverified'}
          </Text>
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

      {validationError ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {validationError}
        </Text>
      ) : null}

      <View style={styles.panel}>
        <Text style={typography.heading}>Use device GPS</Text>
        <Text style={typography.caption}>
          Grant foreground location permission to check if your current position is inside
          Gangasagar Phase 1 delivery coverage.
        </Text>
        <AppButton
          label={copy.detectMyLocation}
          loading={detectingGps || validating}
          onPress={() => void handleUseCurrentLocation()}
        />
      </View>

      {regionBounds.length > 0 ? (
        <View style={styles.panel}>
          <Text style={typography.heading}>Pin your delivery spot</Text>
          <GangasagarPinPad
            regions={regionBounds}
            pin={pinCoords}
            onChangePin={(next) => {
              setPinCoords(next);
              setLatInput(String(next.lat));
              setLngInput(String(next.lng));
            }}
          />
          <AppButton
            label="Confirm pinned location"
            variant="outline"
            loading={validating}
            disabled={!pinCoords}
            onPress={handleConfirmPin}
          />
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={typography.heading}>Search by locality</Text>
        <AppTextInput
          label="Locality or landmark"
          placeholder="e.g. Rudranagar Bazar, Mandirtala, Kalibazar"
          value={localityInput}
          onChangeText={setLocalityInput}
          autoCapitalize="words"
        />
        <AppButton label="Check locality" loading={validating} onPress={handleValidateLocality} />
      </View>

      <View style={styles.panel}>
        <Text style={typography.heading}>Enter coordinates manually</Text>
        <View style={styles.coordRow}>
          <View style={styles.coordField}>
            <AppTextInput
              label="Latitude"
              placeholder="21.7300"
              value={latInput}
              onChangeText={setLatInput}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={styles.coordField}>
            <AppTextInput
              label="Longitude"
              placeholder="88.1058"
              value={lngInput}
              onChangeText={setLngInput}
              keyboardType="decimal-pad"
            />
          </View>
        </View>
        <AppButton
          label="Validate coordinates"
          variant="outline"
          loading={validating}
          onPress={handleValidateCoords}
        />
      </View>

      {isAuthenticated ? (
        <View style={styles.panel}>
          <Text style={typography.heading}>{copy.savedAddressesHeading}</Text>
          {savedAddresses.length === 0 ? (
            <Text style={typography.caption}>
              No saved addresses yet. Save your Gangasagar delivery spot for faster checkout.
            </Text>
          ) : (
            savedAddresses.map((addr) => {
              const [lng, lat] = addr.location.coordinates;
              return (
                <Pressable
                  key={addr.addressId}
                  accessibilityRole="button"
                  disabled={validating}
                  onPress={() =>
                    void runValidation(
                      { lat, lng },
                      {
                        address: `${addr.streetAddress}, ${addr.locality}`,
                        locality: addr.locality,
                        cityDistrict: addr.city,
                        postalCode: addr.postalCode,
                      },
                    )
                  }
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={typography.label}>
                    {addr.label} — {addr.locality}
                  </Text>
                  <Text style={typography.caption}>{addr.streetAddress}</Text>
                </Pressable>
              );
            })
          )}
          <AppButton
            label="Manage saved addresses"
            variant="secondary"
            onPress={() => router.push('/addresses')}
          />
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={typography.heading}>Active Phase 1 Regions</Text>
        {loadingLocalities ? (
          <LoadingState message="Loading Gangasagar service areas..." />
        ) : localitiesError ? (
          <ErrorBanner message={localitiesError} onRetry={loadLocalities} />
        ) : regions.length === 0 ? (
          <EmptyState title="No active regions" description="Check back once delivery opens." />
        ) : (
          regions.map((region) => (
            <View key={region.regionId} style={styles.regionBlock}>
              <Text style={typography.label}>{region.displayName}</Text>
              <View style={styles.chipWrap}>
                {region.localities.map((loc) => (
                  <Pressable
                    key={`${region.regionId}-${loc}`}
                    accessibilityRole="button"
                    disabled={validating}
                    onPress={() =>
                      void runValidation(
                        { locality: loc },
                        { address: `${loc}, Gangasagar`, locality: loc },
                      )
                    }
                    style={({ pressed }) => [styles.chip, pressed && styles.rowPressed]}
                  >
                    <Text style={styles.chipText}>{loc}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))
        )}
        <Text style={[typography.caption, styles.note]}>
          Kachuberia and Chemaguri–Dhablat remain inactive until separately configured.
        </Text>
      </View>

      <AppButton
        label="Back to Home"
        variant="secondary"
        onPress={() => router.replace('/(tabs)/home')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  currentCard: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.md,
    gap: 2,
    marginBottom: spacing.md,
  },
  outOfServiceCard: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.panel,
    padding: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  outOfServiceTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  outOfServiceBody: {
    ...typography.body,
    color: colors.ink950,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    marginBottom: spacing.sm,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  coordRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  coordField: {
    flex: 1,
  },
  row: {
    minHeight: touchTarget.min,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 2,
  },
  rowPressed: {
    opacity: 0.72,
  },
  regionBlock: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipText: {
    ...typography.caption,
    color: colors.ink950,
  },
  note: {
    marginTop: spacing.xs,
    color: colors.ink600,
  },
});
