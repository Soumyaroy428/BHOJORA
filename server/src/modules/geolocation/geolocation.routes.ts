import { Router, type NextFunction, type Request, type Response } from 'express';
import { sendSuccess } from '../../contracts/api';
import { AppError } from '../../middleware/error-handler';
import {
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
} from './gangasagar-config.validator';
import {
  buildOutOfServiceGuidance,
  getRegionGeoJsonFeatureCollection,
  getSupportedLocalities,
  mapLocalityToRegion,
  resolveRegionOverlap,
  type RegionMatchMode,
} from './gangasagar-geo.service';
import { LocalGangasagarGeocodingProvider, type GeocodingProvider } from './geocoding.service';

export interface GeolocationRouterOptions {
  geoConfig?: GangasagarGeoConfig;
  geocodingProvider?: GeocodingProvider;
}

function wrapAsync(
  handler: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function getQueryString(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(raw) && typeof raw[0] === 'string') {
    const trimmed = raw[0].trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function parseFiniteCoord(raw: string, fieldName: 'lat' | 'lng'): number {
  const num = Number(raw);
  const [min, max] = fieldName === 'lat' ? [-90, 90] : [-180, 180];
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Query parameter ${fieldName} must be a finite number in [${min}, ${max}]`,
    );
  }
  return num;
}

function parseMatchMode(raw: unknown): RegionMatchMode {
  const value = getQueryString(raw);
  if (!value) {
    return 'RADIUS';
  }
  if (value === 'RADIUS' || value === 'POLYGON') {
    return value;
  }
  throw new AppError(
    400,
    'VALIDATION_ERROR',
    'Query parameter matchMode must be RADIUS or POLYGON',
  );
}

function parseOptionalBoolean(raw: unknown, fieldName: string): boolean {
  const value = getQueryString(raw);
  if (value === undefined || value === 'false') {
    return false;
  }
  if (value === 'true') {
    return true;
  }
  throw new AppError(400, 'VALIDATION_ERROR', `Query parameter ${fieldName} must be true or false`);
}

export function createGeolocationRouter(options: GeolocationRouterOptions = {}): Router {
  const router = Router();
  const config = options.geoConfig ?? loadDefaultGangasagarGeoConfig();
  const geocodingProvider =
    options.geocodingProvider ?? new LocalGangasagarGeocodingProvider(config);

  router.get('/geolocation/regions', (req: Request, res: Response) => {
    const includeInactive = parseOptionalBoolean(req.query.includeInactive, 'includeInactive');
    sendSuccess(res, 200, {
      cityCode: 'GANGASAGAR',
      crs: config.crs,
      sourceMode: config.sourceMode,
      overlapStrategy: config.overlapStrategy,
      overlapTieBreakPriority: [...config.overlapTieBreakPriority],
      regions: config.activePhase1Regions.map((region) => ({
        regionId: region.regionId,
        displayName: region.displayName,
        centerLat: region.centerLat,
        centerLng: region.centerLng,
        radiusKm: region.radiusKm,
        isCentralHub: region.isCentralHub,
        isActive: region.isActive,
        overlapPriority: region.overlapPriority,
        alternateCenterRef: region.alternateCenterRef,
        localities: [...region.localities],
        boundingBox: { ...region.boundingBox },
      })),
      inactiveRegionIds: includeInactive ? [...config.inactiveRegionIds] : [],
    });
  });

  router.get('/geolocation/regions.geojson', (_req: Request, res: Response) => {
    sendSuccess(res, 200, getRegionGeoJsonFeatureCollection(config));
  });

  router.get('/geolocation/regions/:regionId', (req: Request, res: Response) => {
    const regionId = String(req.params.regionId ?? '').trim();
    const active = config.activePhase1Regions.find((r) => r.regionId === regionId);
    if (active) {
      sendSuccess(res, 200, {
        ...active,
        localities: [...active.localities],
        boundingBox: { ...active.boundingBox },
        boundary: {
          type: 'Polygon' as const,
          coordinates: active.boundary.coordinates.map((ring) =>
            ring.map(([lng, lat]) => [lng, lat] as [number, number]),
          ),
        },
      });
      return;
    }

    const inactive = config.inactiveRegionIds.find((id) => id === regionId);
    if (inactive) {
      sendSuccess(res, 200, {
        regionId: inactive,
        isActive: false,
        status: 'COMING_SOON_REGION',
        boundary: null,
      });
      return;
    }

    throw new AppError(404, 'NOT_FOUND', `Delivery region "${regionId}" not found`);
  });

  router.get('/geolocation/localities', (_req: Request, res: Response) => {
    sendSuccess(res, 200, {
      cityCode: 'GANGASAGAR',
      regions: getSupportedLocalities(config),
      inactiveRegionIds: [...config.inactiveRegionIds],
    });
  });

  router.get(
    '/geolocation/serviceability',
    wrapAsync(async (req: Request, res: Response) => {
      const latRaw = getQueryString(req.query.lat);
      const lngRaw = getQueryString(req.query.lng);
      const locality = getQueryString(req.query.locality);
      const matchMode = parseMatchMode(req.query.matchMode);

      if ((latRaw !== undefined) !== (lngRaw !== undefined)) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Both lat and lng query parameters must be provided together',
        );
      }

      if (latRaw === undefined && lngRaw === undefined && locality === undefined) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Provide either lat and lng coordinates or a locality query parameter',
        );
      }

      if (latRaw !== undefined && lngRaw !== undefined) {
        const lat = parseFiniteCoord(latRaw, 'lat');
        const lng = parseFiniteCoord(lngRaw, 'lng');
        const resolved = resolveRegionOverlap(lat, lng, config.activePhase1Regions, { matchMode });

        if (!resolved.matched || !resolved.primaryRegion) {
          const outOfServiceGuidance = buildOutOfServiceGuidance({ lat, lng }, config);
          sendSuccess(res, 200, {
            serviceable: false,
            status: 'OUT_OF_SERVICE_AREA',
            cityCode: 'GANGASAGAR',
            matchSource: 'COORDINATES',
            matchMode,
            region: null,
            distanceKm: null,
            isOverlap: false,
            resolutionReason: resolved.resolutionReason,
            inactiveRegionId: null,
            candidateRegionIds: [],
            message: outOfServiceGuidance.messageEn,
            outOfServiceGuidance,
          });
          return;
        }

        const primary = resolved.primaryRegion;
        sendSuccess(res, 200, {
          serviceable: true,
          status: 'SERVICEABLE',
          cityCode: 'GANGASAGAR',
          matchSource: 'COORDINATES',
          matchMode,
          region: {
            regionId: primary.regionId,
            displayName: primary.displayName,
            radiusKm: primary.radiusKm,
            isCentralHub: primary.isCentralHub,
            localities: [...primary.localities],
          },
          distanceKm: resolved.distanceKm,
          isOverlap: resolved.isOverlap,
          resolutionReason: resolved.resolutionReason,
          inactiveRegionId: null,
          candidateRegionIds: resolved.candidates.map((c) => c.regionId),
          message: `Delivery available via ${primary.displayName}.`,
        });
        return;
      }

      const localityQuery = locality as string;
      const mapped = mapLocalityToRegion(localityQuery, config);

      if (mapped.status === 'ACTIVE_MATCH' && mapped.region) {
        sendSuccess(res, 200, {
          serviceable: true,
          status: 'SERVICEABLE',
          cityCode: 'GANGASAGAR',
          matchSource: 'LOCALITY',
          matchMode,
          region: {
            regionId: mapped.region.regionId,
            displayName: mapped.region.displayName,
            radiusKm: mapped.region.radiusKm,
            isCentralHub: mapped.region.isCentralHub,
            localities: [...mapped.region.localities],
          },
          distanceKm: null,
          isOverlap: false,
          resolutionReason: 'SINGLE_MATCH',
          inactiveRegionId: null,
          candidateRegionIds: [mapped.region.regionId],
          message: `Delivery available via ${mapped.region.displayName}.`,
        });
        return;
      }

      if (mapped.status === 'INACTIVE_REGION') {
        const outOfServiceGuidance = buildOutOfServiceGuidance(
          { inactiveRegionId: mapped.inactiveRegionId, locality: localityQuery },
          config,
        );
        sendSuccess(res, 200, {
          serviceable: false,
          status: 'COMING_SOON_REGION',
          cityCode: 'GANGASAGAR',
          matchSource: 'LOCALITY',
          matchMode,
          region: null,
          distanceKm: null,
          isOverlap: false,
          resolutionReason: 'NO_MATCH',
          inactiveRegionId: mapped.inactiveRegionId,
          candidateRegionIds: [],
          message: outOfServiceGuidance.messageEn,
          outOfServiceGuidance,
        });
        return;
      }

      const geocoded = await geocodingProvider.geocodeAddress(localityQuery);
      if (geocoded) {
        const resolved = resolveRegionOverlap(
          geocoded.lat,
          geocoded.lng,
          config.activePhase1Regions,
          { matchMode },
        );
        if (resolved.matched && resolved.primaryRegion) {
          const primary = resolved.primaryRegion;
          sendSuccess(res, 200, {
            serviceable: true,
            status: 'SERVICEABLE',
            cityCode: 'GANGASAGAR',
            matchSource: 'LOCALITY',
            matchMode,
            region: {
              regionId: primary.regionId,
              displayName: primary.displayName,
              radiusKm: primary.radiusKm,
              isCentralHub: primary.isCentralHub,
              localities: [...primary.localities],
            },
            distanceKm: resolved.distanceKm,
            isOverlap: resolved.isOverlap,
            resolutionReason: resolved.resolutionReason,
            inactiveRegionId: null,
            candidateRegionIds: resolved.candidates.map((c) => c.regionId),
            message: `Delivery available via ${primary.displayName}.`,
          });
          return;
        }
      }

      const outOfServiceGuidance = buildOutOfServiceGuidance({ locality: localityQuery }, config);
      sendSuccess(res, 200, {
        serviceable: false,
        status: 'OUT_OF_SERVICE_AREA',
        cityCode: 'GANGASAGAR',
        matchSource: 'LOCALITY',
        matchMode,
        region: null,
        distanceKm: null,
        isOverlap: false,
        resolutionReason: 'NO_MATCH',
        inactiveRegionId: null,
        candidateRegionIds: [],
        message: outOfServiceGuidance.messageEn,
        outOfServiceGuidance,
      });
    }),
  );

  return router;
}
