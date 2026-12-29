import {
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
} from './gangasagar-config.validator';
import {
  assertValidLatLng,
  mapLocalityToRegion,
  resolveRegionOverlap,
} from './gangasagar-geo.service';

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
  locality: string | null;
  regionId: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  provider: string;
}

export interface ReverseGeocodeResult {
  formattedAddress: string;
  locality: string | null;
  regionId: string | null;
  provider: string;
}

export interface GeocodingProvider {
  readonly name: string;
  geocodeAddress(address: string): Promise<GeocodeResult | null>;
  reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult | null>;
}

const COORDINATE_PAIR_RE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

/**
 * Offline deterministic fallback adapter backed strictly by verified Phase 1 region centers.
 * Never fabricates street-level coordinates; returns null for inactive or unmapped areas.
 */
export class LocalGangasagarGeocodingProvider implements GeocodingProvider {
  readonly name = 'LOCAL_GANGASAGAR_CONFIG';

  constructor(private readonly config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig()) {}

  async geocodeAddress(address: string): Promise<GeocodeResult | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }

    const coordMatch = COORDINATE_PAIR_RE.exec(trimmed);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      assertValidLatLng(lat, lng, 'Address coordinate');
      const resolved = resolveRegionOverlap(lat, lng, this.config.activePhase1Regions);
      return {
        lat,
        lng,
        formattedAddress: resolved.primaryRegion?.displayName ?? `${lat}, ${lng}`,
        locality: resolved.primaryRegion?.localities[0] ?? null,
        regionId: resolved.primaryRegion?.regionId ?? null,
        confidence: 'HIGH',
        provider: this.name,
      };
    }

    const mapped = mapLocalityToRegion(trimmed, this.config);
    if (mapped.status !== 'ACTIVE_MATCH' || !mapped.region) {
      return null;
    }

    return {
      lat: mapped.region.centerLat,
      lng: mapped.region.centerLng,
      formattedAddress: mapped.region.displayName,
      locality: trimmed,
      regionId: mapped.region.regionId,
      confidence: mapped.matchedBy === 'EXACT_LOCALITY' ? 'HIGH' : 'MEDIUM',
      provider: this.name,
    };
  }

  async reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult | null> {
    assertValidLatLng(lat, lng, 'Reverse geocode');
    const resolved = resolveRegionOverlap(lat, lng, this.config.activePhase1Regions);
    if (!resolved.primaryRegion) {
      return null;
    }
    return {
      formattedAddress: resolved.primaryRegion.displayName,
      locality: resolved.primaryRegion.localities[0] ?? null,
      regionId: resolved.primaryRegion.regionId,
      provider: this.name,
    };
  }
}

const defaultGeocodingProvider = new LocalGangasagarGeocodingProvider();

export async function geocodeAddress(
  address: string,
  provider: GeocodingProvider = defaultGeocodingProvider,
): Promise<GeocodeResult | null> {
  const trimmed = address.trim();
  if (!trimmed) {
    return null;
  }
  const result = await provider.geocodeAddress(trimmed);
  if (!result) {
    return null;
  }
  // Trust boundary: never propagate invalid coordinates from external geocoding providers.
  assertValidLatLng(result.lat, result.lng, `Provider ${provider.name} result`);
  return result;
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  provider: GeocodingProvider = defaultGeocodingProvider,
): Promise<ReverseGeocodeResult | null> {
  assertValidLatLng(lat, lng, 'Reverse geocode');
  return provider.reverseGeocode(lat, lng);
}
