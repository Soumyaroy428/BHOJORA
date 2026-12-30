/**
 * Typed location & serviceability API client for Bhojora Customer Mobile (CP-06.06).
 * Talks directly to the CP-04 / CP-06.06 backend endpoints; never sends client-trusted regionId.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';
import type { ActiveGangasagarRegionId, ServiceabilityStatus } from '@/types/api';

export interface SupportedLocalityGroup {
  regionId: ActiveGangasagarRegionId;
  displayName: string;
  isActive: boolean;
  localities: string[];
}

export interface LocalitiesResponse {
  cityCode: 'GANGASAGAR';
  regions: SupportedLocalityGroup[];
  inactiveRegionIds: string[];
}

export interface ActiveRegionBounds {
  regionId: ActiveGangasagarRegionId;
  displayName: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  isCentralHub: boolean;
  isActive: boolean;
  localities: string[];
  boundingBox: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  };
}

export interface RegionsResponse {
  cityCode: 'GANGASAGAR';
  regions: ActiveRegionBounds[];
}

export interface OutOfServiceGuidance {
  allowOrdering: false;
  message: string;
  inactiveRegionId?: string | null;
  nearestActiveRegion?: {
    regionId: ActiveGangasagarRegionId;
    displayName: string;
    distanceKm: number;
  } | null;
}

export interface ValidatedLocationResponse {
  serviceable: boolean;
  status: Exclude<ServiceabilityStatus, 'UNSELECTED'>;
  cityCode: 'GANGASAGAR';
  matchSource: 'COORDINATES' | 'LOCALITY';
  matchMode: 'RADIUS' | 'POLYGON';
  coordinates: { lat: number; lng: number } | null;
  region: {
    regionId: ActiveGangasagarRegionId;
    displayName: string;
    radiusKm: number;
    isCentralHub: boolean;
    localities: string[];
  } | null;
  distanceKm: number | null;
  isOverlap: boolean;
  resolutionReason: 'NO_MATCH' | 'SINGLE_MATCH' | 'NEAREST_CENTER' | 'TIE_BREAK_PRIORITY';
  inactiveRegionId: string | null;
  candidateRegionIds: string[];
  message: string;
  outOfServiceGuidance?: OutOfServiceGuidance;
}

export function createLocationApi(apiClient: BhojoraApiClient) {
  return {
    getLocalities(signal?: AbortSignal): Promise<LocalitiesResponse> {
      return apiClient.request<LocalitiesResponse>('/geolocation/localities', {
        skipAuth: true,
        signal,
      });
    },

    getActiveRegions(signal?: AbortSignal): Promise<RegionsResponse> {
      return apiClient.request<RegionsResponse>('/geolocation/regions', {
        skipAuth: true,
        signal,
      });
    },

    checkServiceability(
      params: { lat: number; lng: number } | { locality: string },
      signal?: AbortSignal,
    ): Promise<ValidatedLocationResponse> {
      const qs =
        'locality' in params
          ? `locality=${encodeURIComponent(params.locality)}`
          : `lat=${encodeURIComponent(String(params.lat))}&lng=${encodeURIComponent(String(params.lng))}`;
      return apiClient.request<ValidatedLocationResponse>(`/regions/serviceability?${qs}`, {
        skipAuth: true,
        signal,
      });
    },

    validateLocation(
      input: { lat?: number; lng?: number; locality?: string },
      signal?: AbortSignal,
    ): Promise<ValidatedLocationResponse> {
      return apiClient.request<ValidatedLocationResponse>('/locations/validate', {
        method: 'POST',
        body: input,
        skipAuth: true,
        signal,
      });
    },
  };
}
