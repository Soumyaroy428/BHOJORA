/**
 * Customer selected-location state foundation (CP-06.01, updated CP-06.12).
 * Exposes deterministic locationKey and monotonic locationVersion so every screen
 * and future CartContext (CP-06.13) can invalidate stale data immediately on location change.
 * Never trust client-supplied region IDs for ordering without backend verification.
 */

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { SelectedLocation } from '@/types/api';

interface LocationContextValue {
  selectedLocation: SelectedLocation | null;
  locationKey: string | null;
  locationVersion: number;
  setSelectedLocation: (location: SelectedLocation | null) => void;
  clearSelectedLocation: () => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function buildLocationKey(location: SelectedLocation | null): string | null {
  if (!location) {
    return null;
  }
  return `${location.lat.toFixed(5)}:${location.lng.toFixed(5)}:${location.regionId ?? 'none'}`;
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [selectedLocation, setSelectedLocationState] = useState<SelectedLocation | null>(null);
  const [locationVersion, setLocationVersion] = useState(0);

  const setSelectedLocation = useCallback((location: SelectedLocation | null) => {
    setSelectedLocationState(location);
    setLocationVersion((prev) => prev + 1);
  }, []);

  const clearSelectedLocation = useCallback(() => {
    setSelectedLocationState(null);
    setLocationVersion((prev) => prev + 1);
  }, []);

  const locationKey = useMemo(() => buildLocationKey(selectedLocation), [selectedLocation]);

  const value = useMemo<LocationContextValue>(
    () => ({
      selectedLocation,
      locationKey,
      locationVersion,
      setSelectedLocation,
      clearSelectedLocation,
    }),
    [clearSelectedLocation, locationKey, locationVersion, selectedLocation, setSelectedLocation],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocationContext(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocationContext must be used inside LocationProvider');
  }
  return ctx;
}
