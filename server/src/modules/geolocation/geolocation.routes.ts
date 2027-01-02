import { createHash } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { DietaryType } from '@bhojora/shared';
import { sendSuccess } from '../../contracts/api';
import { AppError } from '../../middleware/error-handler';
import { DIETARY_TYPES, type CatalogStore } from '../catalog/catalog.types';
import type { RestaurantStore } from '../restaurant/restaurant.types';
import {
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
} from './gangasagar-config.validator';
import {
  getRegionGeoJsonFeatureCollection,
  getSupportedLocalities,
  type RegionMatchMode,
} from './gangasagar-geo.service';
import { LocalGangasagarGeocodingProvider, type GeocodingProvider } from './geocoding.service';
import {
  getAvailableMenuItems,
  getServiceableRestaurants,
  validateCustomerLocation,
  validateDeliveryAddressAtCheckout,
  validateRestaurantCoverage,
} from './serviceability.service';

export interface GeolocationRouterOptions {
  geoConfig?: GangasagarGeoConfig;
  geocodingProvider?: GeocodingProvider;
  restaurantStore?: RestaurantStore;
  catalogStore?: CatalogStore;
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
    const payload = {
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
    };
    const etag = `"${createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 20)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.removeHeader('Pragma');
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    sendSuccess(res, 200, payload);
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

  const handleServiceability = wrapAsync(async (req: Request, res: Response) => {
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

    const result = await validateCustomerLocation(
      {
        ...(latRaw !== undefined && lngRaw !== undefined
          ? { lat: parseFiniteCoord(latRaw, 'lat'), lng: parseFiniteCoord(lngRaw, 'lng') }
          : {}),
        ...(locality !== undefined ? { locality } : {}),
        matchMode,
      },
      { config, geocodingProvider },
    );

    sendSuccess(res, 200, result);
  });

  router.get('/geolocation/serviceability', handleServiceability);
  router.get('/regions/serviceability', handleServiceability);

  router.post(
    '/locations/validate',
    wrapAsync(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const hasLat = body.lat !== undefined;
      const hasLng = body.lng !== undefined;
      if (hasLat !== hasLng) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Both lat and lng must be provided together');
      }

      const lat =
        hasLat && typeof body.lat === 'number'
          ? parseFiniteCoord(String(body.lat), 'lat')
          : undefined;
      const lng =
        hasLng && typeof body.lng === 'number'
          ? parseFiniteCoord(String(body.lng), 'lng')
          : undefined;
      if ((hasLat && lat === undefined) || (hasLng && lng === undefined)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'lat and lng must be valid finite numbers');
      }

      const locality = typeof body.locality === 'string' ? body.locality.trim() : undefined;
      const matchMode = parseMatchMode(body.matchMode);

      // Client-submitted regionId / serviceable fields are deliberately ignored.
      const result = await validateCustomerLocation(
        {
          ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
          ...(locality ? { locality } : {}),
          matchMode,
        },
        { config, geocodingProvider },
      );

      sendSuccess(res, 200, result);
    }),
  );

  router.get(
    '/restaurants/available',
    wrapAsync(async (req: Request, res: Response) => {
      if (!options.restaurantStore) {
        throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Restaurant store is not configured');
      }
      const latRaw = getQueryString(req.query.lat);
      const lngRaw = getQueryString(req.query.lng);
      if (!latRaw || !lngRaw) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Both lat and lng query parameters are required',
        );
      }
      const lat = parseFiniteCoord(latRaw, 'lat');
      const lng = parseFiniteCoord(lngRaw, 'lng');
      const matchMode = parseMatchMode(req.query.matchMode);
      const limitRaw = getQueryString(req.query.limit);
      const offsetRaw = getQueryString(req.query.offset);
      const cuisine = getQueryString(req.query.cuisine);
      const search = getQueryString(req.query.q);
      const enforceHours = parseOptionalBoolean(req.query.enforceHours, 'enforceHours');

      const result = await getServiceableRestaurants(
        {
          lat,
          lng,
          matchMode,
          enforceHours,
          ...(cuisine ? { cuisine } : {}),
          ...(search ? { search } : {}),
          ...(limitRaw ? { limit: Number(limitRaw) } : {}),
          ...(offsetRaw ? { offset: Number(offsetRaw) } : {}),
        },
        { restaurantStore: options.restaurantStore, config },
      );
      sendSuccess(res, 200, result);
    }),
  );

  router.get(
    '/restaurants/:restaurantId/availability',
    wrapAsync(async (req: Request, res: Response) => {
      if (!options.restaurantStore) {
        throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Restaurant store is not configured');
      }
      const latRaw = getQueryString(req.query.lat);
      const lngRaw = getQueryString(req.query.lng);
      if (!latRaw || !lngRaw) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Both lat and lng query parameters are required',
        );
      }
      const lat = parseFiniteCoord(latRaw, 'lat');
      const lng = parseFiniteCoord(lngRaw, 'lng');
      const matchMode = parseMatchMode(req.query.matchMode);
      const restaurantIdParam = String(req.params.restaurantId ?? '').trim();

      const allOutlets = await options.restaurantStore.listAllOutlets();
      const outlet =
        allOutlets.find(
          (o) => o.outletId === restaurantIdParam || o.restaurantId === restaurantIdParam,
        ) ?? null;
      if (!outlet) {
        throw new AppError(404, 'NOT_FOUND', `Restaurant "${restaurantIdParam}" not found`);
      }

      const coverage = validateRestaurantCoverage(outlet, lat, lng, { config, matchMode });
      sendSuccess(res, 200, {
        outletId: outlet.outletId,
        restaurantId: outlet.restaurantId,
        name: outlet.name,
        ...coverage,
      });
    }),
  );

  const handleAvailableFood = wrapAsync(async (req: Request, res: Response) => {
    if (!options.restaurantStore || !options.catalogStore) {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Menu discovery stores are not configured');
    }
    const latRaw = getQueryString(req.query.lat);
    const lngRaw = getQueryString(req.query.lng);
    if (!latRaw || !lngRaw) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Both lat and lng query parameters are required');
    }
    const lat = parseFiniteCoord(latRaw, 'lat');
    const lng = parseFiniteCoord(lngRaw, 'lng');
    const matchMode = parseMatchMode(req.query.matchMode);
    const q = getQueryString(req.query.q);
    const categoryId = getQueryString(req.query.categoryId);
    const dietaryRaw = getQueryString(req.query.dietary);
    if (dietaryRaw && !(DIETARY_TYPES as readonly string[]).includes(dietaryRaw)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid dietary filter value');
    }
    const sortRaw = getQueryString(req.query.sort);
    const sort =
      sortRaw === 'PRICE_ASC' || sortRaw === 'PRICE_DESC' || sortRaw === 'DISTANCE_ASC'
        ? sortRaw
        : 'DISTANCE_ASC';
    const limitRaw = getQueryString(req.query.limit);
    const offsetRaw = getQueryString(req.query.offset);
    const enforceHours = parseOptionalBoolean(req.query.enforceHours, 'enforceHours');

    const result = await getAvailableMenuItems(
      {
        lat,
        lng,
        matchMode,
        sort,
        enforceHours,
        ...(q ? { q } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(dietaryRaw ? { dietary: dietaryRaw as DietaryType } : {}),
        ...(limitRaw ? { limit: Number(limitRaw) } : {}),
        ...(offsetRaw ? { offset: Number(offsetRaw) } : {}),
      },
      { restaurantStore: options.restaurantStore, catalogStore: options.catalogStore, config },
    );
    sendSuccess(res, 200, result);
  });

  router.get('/menu/available', handleAvailableFood);
  router.get('/food/search', handleAvailableFood);

  router.post(
    '/cart/validate-location',
    wrapAsync(async (req: Request, res: Response) => {
      if (!options.restaurantStore || !options.catalogStore) {
        throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Cart validation stores are not configured');
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
        throw new AppError(400, 'VALIDATION_ERROR', 'lat and lng must be valid finite numbers');
      }
      const lat = parseFiniteCoord(String(body.lat), 'lat');
      const lng = parseFiniteCoord(String(body.lng), 'lng');
      const outletId = typeof body.outletId === 'string' ? body.outletId.trim() : '';
      if (!outletId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'outletId is required');
      }
      const rawItems = Array.isArray(body.items) ? body.items : null;
      if (!rawItems) {
        throw new AppError(400, 'VALIDATION_ERROR', 'items must be an array');
      }
      const items = rawItems.map((entry) => {
        const obj = (entry ?? {}) as Record<string, unknown>;
        const selectedVariantOptionIds = Array.isArray(obj.selectedVariantOptionIds)
          ? obj.selectedVariantOptionIds.filter((v): v is string => typeof v === 'string')
          : undefined;
        const selectedAddonOptionIds = Array.isArray(obj.selectedAddonOptionIds)
          ? obj.selectedAddonOptionIds.filter((v): v is string => typeof v === 'string')
          : undefined;
        return {
          itemId: typeof obj.itemId === 'string' ? obj.itemId : '',
          quantity: typeof obj.quantity === 'number' ? obj.quantity : Number.NaN,
          ...(selectedVariantOptionIds ? { selectedVariantOptionIds } : {}),
          ...(selectedAddonOptionIds ? { selectedAddonOptionIds } : {}),
        };
      });
      const matchMode = parseMatchMode(body.matchMode);
      const enforceHours = body.enforceHours === true;

      // Client-submitted pricePaise / regionId / serviceable fields are deliberately ignored.
      const result = await validateDeliveryAddressAtCheckout(
        { lat, lng, outletId, items, matchMode, enforceHours },
        { restaurantStore: options.restaurantStore, catalogStore: options.catalogStore, config },
      );
      sendSuccess(res, 200, result);
    }),
  );

  return router;
}
