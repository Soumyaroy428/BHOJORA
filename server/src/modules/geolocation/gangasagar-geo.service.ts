import {
  computeHaversineKm,
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
  type GangasagarRegionConfig,
} from './gangasagar-config.validator';

const EARTH_RADIUS_KM = 6371.0088;

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: Array<Array<[number, number]>>;
}

export interface BoundingBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export interface RegionFeatureCollection {
  type: 'FeatureCollection';
  crs: 'EPSG:4326';
  features: Array<{
    type: 'Feature';
    id: string;
    properties: {
      regionId: string;
      displayName: string;
      radiusKm: number;
      isCentralHub: boolean;
      isActive: boolean;
      overlapPriority: number;
      localities: string[];
      centerLat: number;
      centerLng: number;
      sourceMode: GangasagarGeoConfig['sourceMode'];
    };
    geometry: GeoJsonPolygon;
  }>;
}

export function assertValidLatLng(lat: number, lng: number, label = 'Coordinate'): void {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError(`${label} latitude must be a finite number in [-90, 90]`);
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError(`${label} longitude must be a finite number in [-180, 180]`);
  }
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  assertValidLatLng(lat1, lng1, 'Origin');
  assertValidLatLng(lat2, lng2, 'Destination');
  if (lat1 === lat2 && lng1 === lng2) {
    return 0;
  }
  return computeHaversineKm(lat1, lng1, lat2, lng2);
}

export interface RegionDistanceEntry<
  T extends Pick<
    GangasagarRegionConfig,
    'regionId' | 'centerLat' | 'centerLng' | 'overlapPriority'
  >,
> {
  region: T;
  distanceKm: number;
}

export function sortRegionsByDistance<
  T extends Pick<
    GangasagarRegionConfig,
    'regionId' | 'centerLat' | 'centerLng' | 'overlapPriority'
  >,
>(lat: number, lng: number, regions: ReadonlyArray<T>): Array<RegionDistanceEntry<T>> {
  assertValidLatLng(lat, lng, 'Query');
  return regions
    .map((region) => ({
      region,
      distanceKm: haversineDistanceKm(lat, lng, region.centerLat, region.centerLng),
    }))
    .sort((a, b) => {
      if (a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.region.overlapPriority !== b.region.overlapPriority) {
        return a.region.overlapPriority - b.region.overlapPriority;
      }
      return a.region.regionId.localeCompare(b.region.regionId);
    });
}

export function computeDestinationPoint(
  lat: number,
  lng: number,
  distanceKm: number,
  bearingDeg: number,
): [number, number] {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const br = toRad(bearingDeg);
  const dR = distanceKm / EARTH_RADIUS_KM;
  const lat1 = toRad(lat);
  const lng1 = toRad(lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(dR) + Math.cos(lat1) * Math.sin(dR) * Math.cos(br),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(br) * Math.sin(dR) * Math.cos(lat1),
      Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2),
    );

  return [Number(toDeg(lng2).toFixed(6)), Number(toDeg(lat2).toFixed(6))];
}

/**
 * Generates a closed GeoJSON Polygon approximating a circle in EPSG:4326 ([lng, lat] order).
 */
export function buildCirclePolygon(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
  segments = 8,
): GeoJsonPolygon {
  if (segments < 3) {
    throw new Error('Polygon requires at least 3 segments');
  }
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < segments; i += 1) {
    ring.push(computeDestinationPoint(centerLat, centerLng, radiusKm, (360 / segments) * i));
  }
  const first = ring[0];
  if (first) {
    ring.push([first[0], first[1]]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

export function isValidBoundingBox(box: BoundingBox): boolean {
  return (
    Number.isFinite(box.minLng) &&
    Number.isFinite(box.minLat) &&
    Number.isFinite(box.maxLng) &&
    Number.isFinite(box.maxLat) &&
    box.minLng >= -180 &&
    box.maxLng <= 180 &&
    box.minLat >= -90 &&
    box.maxLat <= 90 &&
    box.minLng < box.maxLng &&
    box.minLat < box.maxLat
  );
}

export function isPointInBoundingBox(lat: number, lng: number, box: BoundingBox): boolean {
  assertValidLatLng(lat, lng, 'Query');
  return lng >= box.minLng && lng <= box.maxLng && lat >= box.minLat && lat <= box.maxLat;
}

function isPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  eps = 1e-10,
): boolean {
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > eps) {
    return false;
  }
  const minX = Math.min(ax, bx) - eps;
  const maxX = Math.max(ax, bx) + eps;
  const minY = Math.min(ay, by) - eps;
  const maxY = Math.max(ay, by) + eps;
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}

function isPointOnRingBoundary(
  lng: number,
  lat: number,
  ring: ReadonlyArray<[number, number]>,
): boolean {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const pi = ring[i];
    const pj = ring[j];
    if (!pi || !pj) continue;
    if (isPointOnSegment(lng, lat, pj[0], pj[1], pi[0], pi[1])) {
      return true;
    }
  }
  return false;
}

/**
 * Ray-casting point-in-polygon check for GeoJSON [lng, lat] rings.
 */
export function isPointInRing(
  lng: number,
  lat: number,
  ring: ReadonlyArray<[number, number]>,
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const pi = ring[i];
    const pj = ring[j];
    if (!pi || !pj) continue;
    const [xi, yi] = pi;
    const [xj, yj] = pj;
    const intersects = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

export function isPointInPolygon(lat: number, lng: number, polygon: GeoJsonPolygon): boolean {
  assertValidLatLng(lat, lng, 'Query');
  const outerRing = polygon.coordinates[0];
  if (!outerRing || outerRing.length < 4) {
    return false;
  }
  const onOuterBoundary = isPointOnRingBoundary(lng, lat, outerRing);
  if (!onOuterBoundary && !isPointInRing(lng, lat, outerRing)) {
    return false;
  }
  for (let h = 1; h < polygon.coordinates.length; h += 1) {
    const hole = polygon.coordinates[h];
    if (hole && isPointInRing(lng, lat, hole)) {
      return false;
    }
  }
  return true;
}

export interface PolygonMatchEntry<
  T extends Pick<
    GangasagarRegionConfig,
    | 'regionId'
    | 'centerLat'
    | 'centerLng'
    | 'boundingBox'
    | 'boundary'
    | 'overlapPriority'
    | 'isActive'
  >,
> {
  region: T;
  regionId: string;
  distanceKm: number;
}

export function findRegionsContainingPoint<
  T extends Pick<
    GangasagarRegionConfig,
    | 'regionId'
    | 'centerLat'
    | 'centerLng'
    | 'boundingBox'
    | 'boundary'
    | 'overlapPriority'
    | 'isActive'
  >,
>(
  lat: number,
  lng: number,
  regions: ReadonlyArray<T>,
  options: { activeOnly?: boolean } = {},
): Array<PolygonMatchEntry<T>> {
  assertValidLatLng(lat, lng, 'Query');
  const activeOnly = options.activeOnly ?? true;
  const matches: Array<PolygonMatchEntry<T>> = [];

  for (const region of regions) {
    if (activeOnly && !region.isActive) {
      continue;
    }
    if (!isPointInBoundingBox(lat, lng, region.boundingBox)) {
      continue;
    }
    if (isPointInPolygon(lat, lng, region.boundary)) {
      matches.push({
        region,
        regionId: region.regionId,
        distanceKm: haversineDistanceKm(lat, lng, region.centerLat, region.centerLng),
      });
    }
  }

  return matches.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.region.overlapPriority !== b.region.overlapPriority) {
      return a.region.overlapPriority - b.region.overlapPriority;
    }
    return a.regionId.localeCompare(b.regionId);
  });
}

export interface RadiusCheckResult {
  regionId: string;
  inside: boolean;
  distanceKm: number;
  radiusKm: number;
  marginKm: number;
}

export function checkPointInRegionRadius(
  lat: number,
  lng: number,
  region: Pick<GangasagarRegionConfig, 'regionId' | 'centerLat' | 'centerLng' | 'radiusKm'>,
): RadiusCheckResult {
  if (!Number.isFinite(region.radiusKm) || region.radiusKm <= 0) {
    throw new RangeError(`Region ${region.regionId} radiusKm must be a finite positive number`);
  }
  const distanceKm = haversineDistanceKm(region.centerLat, region.centerLng, lat, lng);
  return {
    regionId: region.regionId,
    inside: distanceKm <= region.radiusKm,
    distanceKm,
    radiusKm: region.radiusKm,
    marginKm: Number((region.radiusKm - distanceKm).toFixed(6)),
  };
}

export function isPointInRegionRadius(
  lat: number,
  lng: number,
  region: Pick<GangasagarRegionConfig, 'regionId' | 'centerLat' | 'centerLng' | 'radiusKm'>,
): boolean {
  return checkPointInRegionRadius(lat, lng, region).inside;
}

export interface RadiusMatchEntry<
  T extends Pick<
    GangasagarRegionConfig,
    'regionId' | 'centerLat' | 'centerLng' | 'radiusKm' | 'overlapPriority' | 'isActive'
  >,
> extends RadiusCheckResult {
  region: T;
}

export function findRegionsWithinRadius<
  T extends Pick<
    GangasagarRegionConfig,
    'regionId' | 'centerLat' | 'centerLng' | 'radiusKm' | 'overlapPriority' | 'isActive'
  >,
>(
  lat: number,
  lng: number,
  regions: ReadonlyArray<T>,
  options: { activeOnly?: boolean } = {},
): Array<RadiusMatchEntry<T>> {
  assertValidLatLng(lat, lng, 'Query');
  const activeOnly = options.activeOnly ?? true;
  const matches: Array<RadiusMatchEntry<T>> = [];

  for (const region of regions) {
    if (activeOnly && !region.isActive) {
      continue;
    }
    const result = checkPointInRegionRadius(lat, lng, region);
    if (result.inside) {
      matches.push({ ...result, region });
    }
  }

  return matches.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.region.overlapPriority !== b.region.overlapPriority) {
      return a.region.overlapPriority - b.region.overlapPriority;
    }
    return a.regionId.localeCompare(b.regionId);
  });
}

export function getRegionGeoJsonFeatureCollection(
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): RegionFeatureCollection {
  return {
    type: 'FeatureCollection',
    crs: config.crs,
    features: config.activePhase1Regions.map((region) => ({
      type: 'Feature',
      id: region.regionId,
      properties: {
        regionId: region.regionId,
        displayName: region.displayName,
        radiusKm: region.radiusKm,
        isCentralHub: region.isCentralHub,
        isActive: region.isActive,
        overlapPriority: region.overlapPriority,
        localities: [...region.localities],
        centerLat: region.centerLat,
        centerLng: region.centerLng,
        sourceMode: config.sourceMode,
      },
      geometry: {
        type: 'Polygon',
        coordinates: region.boundary.coordinates.map((ring) =>
          ring.map(([lng, lat]) => [lng, lat]),
        ),
      },
    })),
  };
}

export type RegionMatchMode = 'RADIUS' | 'POLYGON';

export interface OverlapCandidate<T> {
  region: T;
  regionId: string;
  distanceKm: number;
  overlapPriority: number;
}

export interface OverlapResolutionResult<T> {
  strategy: GangasagarGeoConfig['overlapStrategy'];
  matchMode: RegionMatchMode;
  matched: boolean;
  isOverlap: boolean;
  primaryRegion: T | null;
  distanceKm: number | null;
  resolutionReason: 'NO_MATCH' | 'SINGLE_MATCH' | 'NEAREST_CENTER' | 'TIE_BREAK_PRIORITY';
  candidates: Array<OverlapCandidate<T>>;
}

export function resolveRegionOverlap<
  T extends Pick<
    GangasagarRegionConfig,
    | 'regionId'
    | 'centerLat'
    | 'centerLng'
    | 'radiusKm'
    | 'boundingBox'
    | 'boundary'
    | 'overlapPriority'
    | 'isActive'
  >,
>(
  lat: number,
  lng: number,
  regions: ReadonlyArray<T>,
  options: { matchMode?: RegionMatchMode; activeOnly?: boolean } = {},
): OverlapResolutionResult<T> {
  assertValidLatLng(lat, lng, 'Query');
  const matchMode = options.matchMode ?? 'RADIUS';
  const activeOnly = options.activeOnly ?? true;

  const rawMatches =
    matchMode === 'POLYGON'
      ? findRegionsContainingPoint(lat, lng, regions, { activeOnly })
      : findRegionsWithinRadius(lat, lng, regions, { activeOnly });

  const candidates: Array<OverlapCandidate<T>> = rawMatches.map((entry) => ({
    region: entry.region,
    regionId: entry.regionId,
    distanceKm: entry.distanceKm,
    overlapPriority: entry.region.overlapPriority,
  }));

  const primary = candidates[0] ?? null;
  const second = candidates[1] ?? null;
  const isOverlap = candidates.length > 1;

  let resolutionReason: OverlapResolutionResult<T>['resolutionReason'] = 'NO_MATCH';
  if (primary && !second) {
    resolutionReason = 'SINGLE_MATCH';
  } else if (primary && second) {
    resolutionReason =
      primary.distanceKm === second.distanceKm ? 'TIE_BREAK_PRIORITY' : 'NEAREST_CENTER';
  }

  return {
    strategy: 'NEAREST_HAVERSINE_CENTER',
    matchMode,
    matched: primary !== null,
    isOverlap,
    primaryRegion: primary ? primary.region : null,
    distanceKm: primary ? primary.distanceKm : null,
    resolutionReason,
    candidates,
  };
}

export interface LocalityMappingResult {
  query: string;
  normalizedQuery: string;
  status: 'ACTIVE_MATCH' | 'INACTIVE_REGION' | 'UNMAPPED';
  region: GangasagarRegionConfig | null;
  inactiveRegionId: string | null;
  matchedBy: 'EXACT_LOCALITY' | 'REGION_NAME' | 'SUBSTRING_LOCALITY' | 'INACTIVE_REGION_ID' | null;
}

export interface SupportedRegionLocalities {
  regionId: GangasagarRegionConfig['regionId'];
  displayName: string;
  isActive: boolean;
  localities: string[];
}

export function normalizeLocalityKey(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim()
    .replaceAll(/\s+/g, ' ');
}

function extractRegionBaseName(displayName: string): string {
  return displayName.replace(/^region\s+\d+\s*[–-]\s*/i, '');
}

export function getSupportedLocalities(
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): SupportedRegionLocalities[] {
  return config.activePhase1Regions.map((region) => ({
    regionId: region.regionId,
    displayName: region.displayName,
    isActive: region.isActive,
    localities: [...region.localities],
  }));
}

export function mapLocalityToRegion(
  locality: string,
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): LocalityMappingResult {
  const normalizedQuery = normalizeLocalityKey(locality);
  if (!normalizedQuery) {
    return {
      query: locality,
      normalizedQuery,
      status: 'UNMAPPED',
      region: null,
      inactiveRegionId: null,
      matchedBy: null,
    };
  }

  for (const region of config.activePhase1Regions) {
    if (!region.isActive) continue;
    for (const entry of region.localities) {
      if (normalizeLocalityKey(entry) === normalizedQuery) {
        return {
          query: locality,
          normalizedQuery,
          status: 'ACTIVE_MATCH',
          region,
          inactiveRegionId: null,
          matchedBy: 'EXACT_LOCALITY',
        };
      }
    }
  }

  for (const region of config.activePhase1Regions) {
    if (!region.isActive) continue;
    const regionAliases = [
      normalizeLocalityKey(region.regionId),
      normalizeLocalityKey(region.displayName),
      normalizeLocalityKey(extractRegionBaseName(region.displayName)),
    ];
    if (regionAliases.includes(normalizedQuery)) {
      return {
        query: locality,
        normalizedQuery,
        status: 'ACTIVE_MATCH',
        region,
        inactiveRegionId: null,
        matchedBy: 'REGION_NAME',
      };
    }
  }

  for (const inactiveId of config.inactiveRegionIds) {
    if (normalizeLocalityKey(inactiveId) === normalizedQuery) {
      return {
        query: locality,
        normalizedQuery,
        status: 'INACTIVE_REGION',
        region: null,
        inactiveRegionId: inactiveId,
        matchedBy: 'INACTIVE_REGION_ID',
      };
    }
  }

  // Only perform substring fallback when query is specific and resolves to one unique active region.
  if (normalizedQuery.length >= 4) {
    const matchedRegions = new Map<string, { region: GangasagarRegionConfig; score: number }>();
    for (const region of config.activePhase1Regions) {
      if (!region.isActive) continue;
      for (const entry of region.localities) {
        const normalizedEntry = normalizeLocalityKey(entry);
        if (
          normalizedEntry.includes(normalizedQuery) ||
          normalizedQuery.includes(normalizedEntry)
        ) {
          const prev = matchedRegions.get(region.regionId);
          if (!prev || normalizedEntry.length > prev.score) {
            matchedRegions.set(region.regionId, { region, score: normalizedEntry.length });
          }
        }
      }
    }
    if (matchedRegions.size === 1) {
      const only = matchedRegions.values().next().value;
      if (only) {
        return {
          query: locality,
          normalizedQuery,
          status: 'ACTIVE_MATCH',
          region: only.region,
          inactiveRegionId: null,
          matchedBy: 'SUBSTRING_LOCALITY',
        };
      }
    }
  }

  return {
    query: locality,
    normalizedQuery,
    status: 'UNMAPPED',
    region: null,
    inactiveRegionId: null,
    matchedBy: null,
  };
}

export interface RestaurantLocationInput {
  restaurantId: string;
  lat?: number;
  lng?: number;
  locality?: string;
}

export interface RestaurantRegionAssociation {
  restaurantId: string;
  primaryRegionId: GangasagarRegionConfig['regionId'];
  displayName: string;
  servingRegionIds: Array<GangasagarRegionConfig['regionId']>;
  distanceFromCenterKm: number;
  isOverlap: boolean;
  assignmentSource: 'COORDINATES' | 'LOCALITY';
  resolutionReason: OverlapResolutionResult<GangasagarRegionConfig>['resolutionReason'];
}

export function associateRestaurantWithRegion(
  input: RestaurantLocationInput,
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): RestaurantRegionAssociation | null {
  const restaurantId = input.restaurantId.trim();
  if (!restaurantId) {
    throw new RangeError('restaurantId is required');
  }

  const hasLat = input.lat !== undefined;
  const hasLng = input.lng !== undefined;
  if (hasLat !== hasLng) {
    throw new RangeError('Both lat and lng must be provided together');
  }

  if (hasLat && hasLng) {
    const resolved = resolveRegionOverlap(
      input.lat as number,
      input.lng as number,
      config.activePhase1Regions,
    );
    if (!resolved.matched || !resolved.primaryRegion || resolved.distanceKm === null) {
      return null;
    }
    return {
      restaurantId,
      primaryRegionId: resolved.primaryRegion.regionId,
      displayName: resolved.primaryRegion.displayName,
      servingRegionIds: resolved.candidates.map((c) => c.region.regionId),
      distanceFromCenterKm: resolved.distanceKm,
      isOverlap: resolved.isOverlap,
      assignmentSource: 'COORDINATES',
      resolutionReason: resolved.resolutionReason,
    };
  }

  const locality = input.locality?.trim();
  if (!locality) {
    throw new RangeError('Provide either lat/lng coordinates or a locality');
  }

  const mapped = mapLocalityToRegion(locality, config);
  if (mapped.status !== 'ACTIVE_MATCH' || !mapped.region) {
    return null;
  }

  return {
    restaurantId,
    primaryRegionId: mapped.region.regionId,
    displayName: mapped.region.displayName,
    servingRegionIds: [mapped.region.regionId],
    distanceFromCenterKm: 0,
    isOverlap: false,
    assignmentSource: 'LOCALITY',
    resolutionReason: 'SINGLE_MATCH',
  };
}

export function canRestaurantServeRegion(
  association: Pick<RestaurantRegionAssociation, 'primaryRegionId' | 'servingRegionIds'>,
  targetRegionId: string,
): boolean {
  return (
    association.primaryRegionId === targetRegionId ||
    association.servingRegionIds.some((id) => id === targetRegionId)
  );
}

export interface RiderLocationInput {
  riderId: string;
  lat?: number;
  lng?: number;
  locality?: string;
  preferredRegionIds?: ReadonlyArray<GangasagarRegionConfig['regionId']>;
}

export interface RiderRegionAssociation {
  riderId: string;
  homeRegionId: GangasagarRegionConfig['regionId'];
  displayName: string;
  activeRegionIds: Array<GangasagarRegionConfig['regionId']>;
  distanceFromCenterKm: number;
  isOverlap: boolean;
  assignmentSource: 'COORDINATES' | 'LOCALITY';
  resolutionReason: OverlapResolutionResult<GangasagarRegionConfig>['resolutionReason'];
}

function mergeActiveRegionIds(
  baseIds: ReadonlyArray<GangasagarRegionConfig['regionId']>,
  preferredIds: ReadonlyArray<GangasagarRegionConfig['regionId']> | undefined,
  config: GangasagarGeoConfig,
): Array<GangasagarRegionConfig['regionId']> {
  const validActive = new Set(
    config.activePhase1Regions.filter((r) => r.isActive).map((r) => r.regionId),
  );
  const result: Array<GangasagarRegionConfig['regionId']> = [];
  for (const id of [...baseIds, ...(preferredIds ?? [])]) {
    if (validActive.has(id) && !result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export function associateRiderWithRegion(
  input: RiderLocationInput,
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): RiderRegionAssociation | null {
  const riderId = input.riderId.trim();
  if (!riderId) {
    throw new RangeError('riderId is required');
  }

  const hasLat = input.lat !== undefined;
  const hasLng = input.lng !== undefined;
  if (hasLat !== hasLng) {
    throw new RangeError('Both lat and lng must be provided together');
  }

  if (hasLat && hasLng) {
    const resolved = resolveRegionOverlap(
      input.lat as number,
      input.lng as number,
      config.activePhase1Regions,
    );
    if (!resolved.matched || !resolved.primaryRegion || resolved.distanceKm === null) {
      return null;
    }
    const baseIds = resolved.candidates.map((c) => c.region.regionId);
    return {
      riderId,
      homeRegionId: resolved.primaryRegion.regionId,
      displayName: resolved.primaryRegion.displayName,
      activeRegionIds: mergeActiveRegionIds(baseIds, input.preferredRegionIds, config),
      distanceFromCenterKm: resolved.distanceKm,
      isOverlap: resolved.isOverlap,
      assignmentSource: 'COORDINATES',
      resolutionReason: resolved.resolutionReason,
    };
  }

  const locality = input.locality?.trim();
  if (!locality) {
    throw new RangeError('Provide either lat/lng coordinates or a locality');
  }

  const mapped = mapLocalityToRegion(locality, config);
  if (mapped.status !== 'ACTIVE_MATCH' || !mapped.region) {
    return null;
  }

  return {
    riderId,
    homeRegionId: mapped.region.regionId,
    displayName: mapped.region.displayName,
    activeRegionIds: mergeActiveRegionIds(
      [mapped.region.regionId],
      input.preferredRegionIds,
      config,
    ),
    distanceFromCenterKm: 0,
    isOverlap: false,
    assignmentSource: 'LOCALITY',
    resolutionReason: 'SINGLE_MATCH',
  };
}

export function isRiderEligibleForRegion(
  association: Pick<RiderRegionAssociation, 'homeRegionId' | 'activeRegionIds'>,
  targetRegionId: string,
): boolean {
  return (
    association.homeRegionId === targetRegionId ||
    association.activeRegionIds.some((id) => id === targetRegionId)
  );
}

export interface RiderDispatchCandidate extends RiderRegionAssociation {
  currentLat: number;
  currentLng: number;
}

export function selectNearestEligibleRider<T extends RiderDispatchCandidate>(
  pickupLat: number,
  pickupLng: number,
  targetRegionId: string,
  riders: ReadonlyArray<T>,
): { rider: T; distanceKm: number } | null {
  assertValidLatLng(pickupLat, pickupLng, 'Pickup');
  let best: { rider: T; distanceKm: number } | null = null;

  for (const rider of riders) {
    if (!isRiderEligibleForRegion(rider, targetRegionId)) {
      continue;
    }
    const distanceKm = haversineDistanceKm(
      pickupLat,
      pickupLng,
      rider.currentLat,
      rider.currentLng,
    );
    if (
      !best ||
      distanceKm < best.distanceKm ||
      (distanceKm === best.distanceKm && rider.riderId.localeCompare(best.rider.riderId) < 0)
    ) {
      best = { rider, distanceKm };
    }
  }

  return best;
}

export interface OutOfServiceGuidance {
  code: 'OUT_OF_SERVICE_AREA' | 'COMING_SOON_REGION';
  allowOrdering: false;
  inactiveRegionId: string | null;
  nearestActiveRegion: {
    regionId: GangasagarRegionConfig['regionId'];
    displayName: string;
    distanceKm: number;
    radiusKm: number;
    outsideByKm: number;
  } | null;
  activeRegionNames: string[];
  messageEn: string;
  messageBn: string;
  suggestedActions: Array<'CHANGE_LOCATION' | 'PICK_LOCALITY' | 'CHECK_LATER'>;
}

export function buildOutOfServiceGuidance(
  params: {
    lat?: number;
    lng?: number;
    inactiveRegionId?: string | null;
    locality?: string;
  },
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): OutOfServiceGuidance {
  const activeRegions = config.activePhase1Regions.filter((r) => r.isActive);
  const activeRegionNames = activeRegions.map((r) => r.displayName);
  const hasLat = params.lat !== undefined;
  const hasLng = params.lng !== undefined;
  if (hasLat !== hasLng) {
    throw new RangeError('Both lat and lng must be provided together');
  }

  let nearestActiveRegion: OutOfServiceGuidance['nearestActiveRegion'] = null;
  if (hasLat && hasLng) {
    const sorted = sortRegionsByDistance(params.lat as number, params.lng as number, activeRegions);
    const closest = sorted[0];
    if (closest) {
      nearestActiveRegion = {
        regionId: closest.region.regionId,
        displayName: closest.region.displayName,
        distanceKm: Number(closest.distanceKm.toFixed(3)),
        radiusKm: closest.region.radiusKm,
        outsideByKm: Number(Math.max(0, closest.distanceKm - closest.region.radiusKm).toFixed(3)),
      };
    }
  }

  const inactiveRegionId = params.inactiveRegionId ?? null;
  if (inactiveRegionId) {
    const label = params.locality?.trim() || inactiveRegionId;
    return {
      code: 'COMING_SOON_REGION',
      allowOrdering: false,
      inactiveRegionId,
      nearestActiveRegion,
      activeRegionNames,
      messageEn: `${label} is planned for a future expansion phase and is not active for delivery yet.`,
      messageBn: `${label} এলাকাটি ভবিষ্যতের সম্প্রসারণ পর্বে চালু হবে; এখনই ডেলিভারি উপলব্ধ নেই।`,
      suggestedActions: ['PICK_LOCALITY', 'CHANGE_LOCATION', 'CHECK_LATER'],
    };
  }

  const nearSuffix = nearestActiveRegion
    ? ` Nearest active zone: ${nearestActiveRegion.displayName} (${nearestActiveRegion.outsideByKm} km beyond service radius).`
    : '';
  return {
    code: 'OUT_OF_SERVICE_AREA',
    allowOrdering: false,
    inactiveRegionId: null,
    nearestActiveRegion,
    activeRegionNames,
    messageEn: `Delivery is currently unavailable at this location. Bhojora Phase 1 serves Krishnanagar, Rudranagar Bazar, and Kalibazar in Gangasagar.${nearSuffix}`,
    messageBn:
      'এই ঠিকানায় এখন ডেলিভারি উপলব্ধ নেই। ভোজোরা ফেজ ১ বর্তমানে গঙ্গাসাগরের কৃষ্ণনগর, রুদ্রনগর বাজার ও কালী বাজারে পরিষেবা দেয়।',
    suggestedActions: ['CHANGE_LOCATION', 'PICK_LOCALITY'],
  };
}

export interface OutOfServiceGuidance {
  code: 'OUT_OF_SERVICE_AREA' | 'COMING_SOON_REGION';
  allowOrdering: false;
  inactiveRegionId: string | null;
  nearestActiveRegion: {
    regionId: GangasagarRegionConfig['regionId'];
    displayName: string;
    distanceKm: number;
    radiusKm: number;
    outsideByKm: number;
  } | null;
  activeRegionNames: string[];
  messageEn: string;
  messageBn: string;
  suggestedActions: Array<'CHANGE_LOCATION' | 'PICK_LOCALITY' | 'CHECK_LATER'>;
}

export function buildOutOfServiceGuidance(
  params: {
    lat?: number;
    lng?: number;
    inactiveRegionId?: string | null;
    locality?: string;
  },
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
): OutOfServiceGuidance {
  const activeRegions = config.activePhase1Regions.filter((r) => r.isActive);
  const activeRegionNames = activeRegions.map((r) => r.displayName);
  const hasLat = params.lat !== undefined;
  const hasLng = params.lng !== undefined;
  if (hasLat !== hasLng) {
    throw new RangeError('Both lat and lng must be provided together');
  }

  let nearestActiveRegion: OutOfServiceGuidance['nearestActiveRegion'] = null;
  if (hasLat && hasLng) {
    const sorted = sortRegionsByDistance(params.lat as number, params.lng as number, activeRegions);
    const closest = sorted[0];
    if (closest) {
      nearestActiveRegion = {
        regionId: closest.region.regionId,
        displayName: closest.region.displayName,
        distanceKm: Number(closest.distanceKm.toFixed(3)),
        radiusKm: closest.region.radiusKm,
        outsideByKm: Number(Math.max(0, closest.distanceKm - closest.region.radiusKm).toFixed(3)),
      };
    }
  }

  const inactiveRegionId = params.inactiveRegionId ?? null;
  if (inactiveRegionId) {
    const label = params.locality?.trim() || inactiveRegionId;
    return {
      code: 'COMING_SOON_REGION',
      allowOrdering: false,
      inactiveRegionId,
      nearestActiveRegion,
      activeRegionNames,
      messageEn: `${label} is planned for a future expansion phase and is not active for delivery yet.`,
      messageBn: `${label} এলাকাটি ভবিষ্যতের সম্প্রসারণ পর্বে চালু হবে; এখনই ডেলিভারি উপলব্ধ নেই।`,
      suggestedActions: ['PICK_LOCALITY', 'CHANGE_LOCATION', 'CHECK_LATER'],
    };
  }

  const nearSuffix = nearestActiveRegion
    ? ` Nearest active zone: ${nearestActiveRegion.displayName} (${nearestActiveRegion.outsideByKm} km beyond service radius).`
    : '';
  return {
    code: 'OUT_OF_SERVICE_AREA',
    allowOrdering: false,
    inactiveRegionId: null,
    nearestActiveRegion,
    activeRegionNames,
    messageEn: `Delivery is currently unavailable at this location. Bhojora Phase 1 serves Krishnanagar, Rudranagar Bazar, and Kalibazar in Gangasagar.${nearSuffix}`,
    messageBn:
      'এই ঠিকানায় এখন ডেলিভারি উপলব্ধ নেই। ভোজোরা ফেজ ১ বর্তমানে গঙ্গাসাগরের কৃষ্ণনগর, রুদ্রনগর বাজার ও কালী বাজারে পরিষেবা দেয়।',
    suggestedActions: ['CHANGE_LOCATION', 'PICK_LOCALITY'],
  };
}
