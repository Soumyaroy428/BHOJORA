import type { GangasagarRegionId } from '@bhojora/shared';
import type { Model } from 'mongoose';
import type { DeliveryRegionRecord } from './delivery-region.model';
import {
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
  type GangasagarRegionConfig,
} from './gangasagar-config.validator';

export interface RegionImportResult {
  regionId: GangasagarRegionId;
  upserted: boolean;
  matched: boolean;
  modified: boolean;
}

export function buildDeliveryRegionDocument(
  region: GangasagarRegionConfig,
  crs: 'EPSG:4326',
  sourceMode: GangasagarGeoConfig['sourceMode'],
): DeliveryRegionRecord {
  return {
    regionId: region.regionId,
    displayName: region.displayName,
    crs,
    centerLat: region.centerLat,
    centerLng: region.centerLng,
    centerPoint: {
      type: 'Point',
      coordinates: [region.centerLng, region.centerLat],
    },
    radiusKm: region.radiusKm,
    boundingBox: { ...region.boundingBox },
    boundary: {
      type: 'Polygon',
      coordinates: region.boundary.coordinates.map((ring) => ring.map(([lng, lat]) => [lng, lat])),
    },
    localities: [...region.localities],
    isCentralHub: region.isCentralHub,
    isActive: region.isActive,
    overlapPriority: region.overlapPriority,
    alternateCenterRef: region.alternateCenterRef ? { ...region.alternateCenterRef } : null,
    sourceMode,
  };
}

export async function importGangasagarRegionById(params: {
  model: Model<DeliveryRegionRecord>;
  regionId: GangasagarRegionId;
  config?: GangasagarGeoConfig;
}): Promise<RegionImportResult> {
  const config = params.config ?? loadDefaultGangasagarGeoConfig();
  const region = config.activePhase1Regions.find((item) => item.regionId === params.regionId);
  if (!region) {
    throw new Error(`Gangasagar region not found in config: ${params.regionId}`);
  }

  const doc = buildDeliveryRegionDocument(region, config.crs, config.sourceMode);
  const res = await params.model.updateOne(
    { regionId: doc.regionId },
    { $set: doc },
    { upsert: true, runValidators: true },
  );

  return {
    regionId: region.regionId,
    upserted: (res.upsertedCount ?? 0) > 0,
    matched: (res.matchedCount ?? 0) > 0,
    modified: (res.modifiedCount ?? 0) > 0,
  };
}
