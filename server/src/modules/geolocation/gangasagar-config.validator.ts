import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  GANGASAGAR_INACTIVE_REGION_IDS_RUNTIME,
  GANGASAGAR_OVERLAP_PRIORITY_RUNTIME,
} from '../../config/business-config';

const EARTH_RADIUS_KM = 6371.0088;

const lngSchema = z.number().finite().min(-180).max(180);
const latSchema = z.number().finite().min(-90).max(90);

const geoJsonPositionSchema = z.tuple([lngSchema, latSchema]);

const boundingBoxSchema = z
  .object({
    minLng: lngSchema,
    minLat: latSchema,
    maxLng: lngSchema,
    maxLat: latSchema,
  })
  .refine((box) => box.minLng < box.maxLng && box.minLat < box.maxLat, {
    message: 'Bounding box min values must be strictly less than max values',
  });

const polygonSchema = z
  .object({
    type: z.literal('Polygon'),
    coordinates: z.array(z.array(geoJsonPositionSchema).min(4)).min(1),
  })
  .refine(
    (poly) => {
      const ring = poly.coordinates[0];
      if (!ring) return false;
      const first = ring[0];
      const last = ring[ring.length - 1];
      return Boolean(first && last && first[0] === last[0] && first[1] === last[1]);
    },
    { message: 'GeoJSON Polygon outer ring must be closed (first coordinate === last coordinate)' },
  );

export const gangasagarRegionConfigSchema = z
  .object({
    regionId: z.enum(['region_2_krishnanagar', 'region_5_rudranagar_bazar', 'region_4_kalibazar']),
    displayName: z.string().trim().min(3),
    centerLat: latSchema,
    centerLng: lngSchema,
    radiusKm: z.number().finite().positive().max(50),
    isCentralHub: z.boolean(),
    isActive: z.boolean(),
    overlapPriority: z.number().int().min(1).max(3),
    alternateCenterRef: z
      .object({
        centerLat: latSchema,
        centerLng: lngSchema,
        note: z.string().trim().min(1),
      })
      .nullable(),
    localities: z.array(z.string().trim().min(1)).min(1),
    boundingBox: boundingBoxSchema,
    boundary: polygonSchema,
  })
  .superRefine((region, ctx) => {
    const outerRing = region.boundary.coordinates[0] ?? [];
    for (let i = 0; i < outerRing.length; i += 1) {
      const pos = outerRing[i];
      if (!pos) continue;
      const [lng, lat] = pos;
      if (
        lng < region.boundingBox.minLng ||
        lng > region.boundingBox.maxLng ||
        lat < region.boundingBox.minLat ||
        lat > region.boundingBox.maxLat
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['boundary', 'coordinates', 0, i],
          message: `Polygon vertex [${lng}, ${lat}] lies outside boundingBox`,
        });
      }
      const distKm = computeHaversineKm(region.centerLat, region.centerLng, lat, lng);
      if (Math.abs(distKm - region.radiusKm) > 0.15) {
        ctx.addIssue({
          code: 'custom',
          path: ['boundary', 'coordinates', 0, i],
          message: `Polygon vertex distance ${distKm.toFixed(3)} km diverges from radiusKm ${region.radiusKm}`,
        });
      }
    }
  });

export const gangasagarGeoConfigSchema = z.object({
  schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  crs: z.literal('EPSG:4326'),
  sourceMode: z.enum(['OWNER_SUPPLIED_JSON', 'DERIVED_FROM_VERIFIED_CENTERS']),
  sourceNote: z.string().trim().min(10),
  overlapStrategy: z.literal('NEAREST_HAVERSINE_CENTER'),
  overlapTieBreakPriority: z.tuple([
    z.literal(GANGASAGAR_OVERLAP_PRIORITY_RUNTIME[0]),
    z.literal(GANGASAGAR_OVERLAP_PRIORITY_RUNTIME[1]),
    z.literal(GANGASAGAR_OVERLAP_PRIORITY_RUNTIME[2]),
  ]),
  activePhase1Regions: z.array(gangasagarRegionConfigSchema).length(3),
  inactiveRegionIds: z
    .array(z.enum(['kachuberia', 'chemaguri_dhablat']))
    .refine(
      (ids) => GANGASAGAR_INACTIVE_REGION_IDS_RUNTIME.every((required) => ids.includes(required)),
      { message: 'Both kachuberia and chemaguri_dhablat must remain listed as inactive' },
    ),
});

export type GangasagarGeoConfig = z.infer<typeof gangasagarGeoConfigSchema>;
export type GangasagarRegionConfig = z.infer<typeof gangasagarRegionConfigSchema>;

export function computeHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
}

export function validateGangasagarGeoConfig(input: unknown): GangasagarGeoConfig {
  return gangasagarGeoConfigSchema.parse(input);
}

export function loadDefaultGangasagarGeoConfig(): GangasagarGeoConfig {
  const candidates = [
    path.resolve(__dirname, 'gangasagar-regions.config.json'),
    path.resolve(__dirname, '../../../src/modules/geolocation/gangasagar-regions.config.json'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    throw new Error('gangasagar-regions.config.json not found');
  }
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return validateGangasagarGeoConfig(parsed);
}
