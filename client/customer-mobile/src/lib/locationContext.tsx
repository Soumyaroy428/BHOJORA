/**
 * Customer selected-location state foundation (CP-06.01).
 * Backend CP-04 serviceability API integration lands in CP-06.06+.
 * Never trust client-supplied region IDs for ordering without backend verification.
 */

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { SelectedLocation } from '@/types/api';

interface LocationContextValue {
  selectedLocation: SelectedLocation | null;
  setSelectedLocation: (location: SelectedLocation | null) => void;
  clearSelectedLocation: () => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [selectedLocation, setSelectedLocationState] = useState<SelectedLocation | null>(null);

  const setSelectedLocation = useCallback((location: SelectedLocation | null) => {
    setSelectedLocationState(location);
  }, []);

  const clearSelectedLocation = useCallback(() => {
    setSelectedLocationState(null);
  }, []);

  const value = useMemo<LocationContextValue>(
    () => ({
      selectedLocation,
      setSelectedLocation,
      clearSelectedLocation,
    }),
    [clearSelectedLocation, selectedLocation, setSelectedLocation],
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
