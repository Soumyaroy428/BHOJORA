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
  const outerRing = polygon.coordinates[0];
  if (!outerRing || outerRing.length < 4) {
    return false;
  }
  if (!isPointInRing(lng, lat, outerRing)) {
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

export function isPointInRegionRadius(
  lat: number,
  lng: number,
  region: Pick<GangasagarRegionConfig, 'centerLat' | 'centerLng' | 'radiusKm'>,
): boolean {
  return computeHaversineKm(region.centerLat, region.centerLng, lat, lng) <= region.radiusKm;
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
