/**
 * Read-only reference IDs for Bhojora Phase 1 active Gangasagar regions (CP-04).
 * Authoritative coordinates, boundaries, and overlap rules always live on the backend.
 */

import type { ActiveGangasagarRegionId } from '@/types/api';

export interface RegionReference {
  regionId: ActiveGangasagarRegionId;
  displayName: string;
}

export const ACTIVE_PHASE_1_REGIONS: readonly RegionReference[] = [
  { regionId: 'region_2_krishnanagar', displayName: 'Region 2 – Krishnanagar' },
  { regionId: 'region_4_kalibazar', displayName: 'Region 4 – Kalibazar' },
  { regionId: 'region_5_rudranagar_bazar', displayName: 'Region 5 – Rudranagar Bazar' },
] as const;

export const INACTIVE_EXPANSION_REGION_IDS = ['kachuberia', 'chemaguri_dhablat'] as const;

export const OUT_OF_SERVICE_MESSAGE = 'Sorry! Bhojora is not delivering to this location yet.';
