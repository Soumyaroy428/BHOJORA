import { type Connection, type Model, Schema } from 'mongoose';
import {
  applyBaseSchemaConventions,
  COLLECTION_NAMES,
  createGeoPointSubSchema,
  createGeoPolygonSubSchema,
} from '../../database/conventions';

export interface DeliveryRegionRecord {
  regionId: string;
  displayName: string;
  crs: 'EPSG:4326';
  centerLat: number;
  centerLng: number;
  centerPoint: {
    type: 'Point';
    coordinates: [number, number];
  };
  radiusKm: number;
  boundingBox: {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  };
  boundary: {
    type: 'Polygon';
    coordinates: Array<Array<[number, number]>>;
  };
  localities: string[];
  isCentralHub: boolean;
  isActive: boolean;
  overlapPriority: number;
  alternateCenterRef: {
    centerLat: number;
    centerLng: number;
    note: string;
  } | null;
  sourceMode: 'OWNER_SUPPLIED_JSON' | 'DERIVED_FROM_VERIFIED_CENTERS';
  createdAt?: Date;
  updatedAt?: Date;
}

const boundingBoxSubSchema = new Schema(
  {
    minLng: { type: Number, required: true, min: -180, max: 180 },
    minLat: { type: Number, required: true, min: -90, max: 90 },
    maxLng: { type: Number, required: true, min: -180, max: 180 },
    maxLat: { type: Number, required: true, min: -90, max: 90 },
  },
  { _id: false },
);

const alternateCenterSubSchema = new Schema(
  {
    centerLat: { type: Number, required: true, min: -90, max: 90 },
    centerLng: { type: Number, required: true, min: -180, max: 180 },
    note: { type: String, required: true, trim: true },
  },
  { _id: false },
);

export const DeliveryRegionSchema = applyBaseSchemaConventions(
  new Schema<DeliveryRegionRecord>(
    {
      regionId: { type: String, required: true, trim: true },
      displayName: { type: String, required: true, trim: true },
      crs: { type: String, enum: ['EPSG:4326'], required: true, default: 'EPSG:4326' },
      centerLat: { type: Number, required: true, min: -90, max: 90 },
      centerLng: { type: Number, required: true, min: -180, max: 180 },
      centerPoint: { type: createGeoPointSubSchema(), required: true },
      radiusKm: { type: Number, required: true, min: 0.1, max: 100 },
      boundingBox: { type: boundingBoxSubSchema, required: true },
      boundary: { type: createGeoPolygonSubSchema(), required: true },
      localities: { type: [String], required: true, default: [] },
      isCentralHub: { type: Boolean, required: true, default: false },
      isActive: { type: Boolean, required: true, default: false },
      overlapPriority: { type: Number, required: true, min: 1, max: 99, default: 99 },
      alternateCenterRef: { type: alternateCenterSubSchema, required: false, default: null },
      sourceMode: {
        type: String,
        enum: ['OWNER_SUPPLIED_JSON', 'DERIVED_FROM_VERIFIED_CENTERS'],
        required: true,
        default: 'DERIVED_FROM_VERIFIED_CENTERS',
      },
    },
    { collection: COLLECTION_NAMES.deliveryRegions },
  ),
);

export function getDeliveryRegionModel(connection: Connection): Model<DeliveryRegionRecord> {
  const existing = connection.models['DeliveryRegion'] as Model<DeliveryRegionRecord> | undefined;
  return existing ?? connection.model<DeliveryRegionRecord>('DeliveryRegion', DeliveryRegionSchema);
}
