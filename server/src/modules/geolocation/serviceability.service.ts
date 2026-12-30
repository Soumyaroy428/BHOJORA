import type { DietaryType } from '@bhojora/shared';
import { AppError } from '../../middleware/error-handler';
import type { CatalogStore, MenuItemRecord } from '../catalog/catalog.types';
import { evaluateOutletOpenStatus } from '../outlet/outlet.geo';
import type { RestaurantOutletRecord, RestaurantStore } from '../restaurant/restaurant.types';
import {
  loadDefaultGangasagarGeoConfig,
  type GangasagarGeoConfig,
  type GangasagarRegionConfig,
} from './gangasagar-config.validator';
import {
  assertValidLatLng,
  associateRestaurantWithRegion,
  buildOutOfServiceGuidance,
  haversineDistanceKm,
  mapLocalityToRegion,
  resolveRegionOverlap,
  type OutOfServiceGuidance,
  type RegionMatchMode,
} from './gangasagar-geo.service';
import { LocalGangasagarGeocodingProvider, type GeocodingProvider } from './geocoding.service';

export const OUT_OF_SERVICE_MESSAGE = 'Sorry! Bhojora is not delivering to this location yet.';
const DEFAULT_OUTLET_DELIVERY_RADIUS_METERS = 5_000;
const BASE_DELIVERY_FEE_PAISE = 2_000; // INR 20 base Gangasagar delivery fee
const PER_KM_DELIVERY_FEE_PAISE = 500; // INR 5 per km beyond 2 km

export interface CustomerLocationInput {
  lat?: number;
  lng?: number;
  locality?: string;
  matchMode?: RegionMatchMode;
  // Explicitly ignored — never trust client-supplied regionId or serviceability flags
  regionId?: unknown;
  serviceable?: unknown;
}

export interface ValidatedLocationResult {
  serviceable: boolean;
  status: 'SERVICEABLE' | 'COMING_SOON_REGION' | 'OUT_OF_SERVICE_AREA';
  cityCode: 'GANGASAGAR';
  matchSource: 'COORDINATES' | 'LOCALITY';
  matchMode: RegionMatchMode;
  coordinates: { lat: number; lng: number } | null;
  region: {
    regionId: GangasagarRegionConfig['regionId'];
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

export interface RestaurantCoverageResult {
  serviceable: boolean;
  reason:
    | 'SERVICEABLE'
    | 'CUSTOMER_OUT_OF_AREA'
    | 'OUTLET_NOT_ACTIVE'
    | 'OUTLET_CLOSED'
    | 'OUTLET_OUTSIDE_ACTIVE_REGION'
    | 'OUTSIDE_DELIVERY_RADIUS';
  distanceKm: number | null;
  deliveryRadiusKm: number;
  outletRegionId: GangasagarRegionConfig['regionId'] | null;
  customerRegionId: GangasagarRegionConfig['regionId'] | null;
}

export interface ServiceableRestaurantDto {
  outletId: string;
  restaurantId: string;
  name: string;
  brandName: string;
  cuisines: string[];
  locality: string;
  regionId: GangasagarRegionConfig['regionId'];
  distanceKm: number;
  deliveryRadiusKm: number;
  estimatedMinutes: number;
  deliveryFeePaise: number;
  isOpenNow: boolean;
  liveStatusReason: string;
  status: RestaurantOutletRecord['status'];
  fssaiVerificationStatus: RestaurantOutletRecord['fssaiVerificationStatus'];
}

export interface AvailableMenuItemDto {
  itemId: string;
  outletId: string;
  restaurantId: string;
  restaurantName: string;
  categoryId: string;
  title: string;
  description: string;
  pricePaise: number;
  dietaryType: DietaryType;
  imageUrl: string | null;
  isAvailable: true;
  distanceKm: number;
  deliveryFeePaise: number;
  estimatedMinutes: number;
}

export function identifyDeliveryRegion(
  lat: number,
  lng: number,
  config: GangasagarGeoConfig = loadDefaultGangasagarGeoConfig(),
  matchMode: RegionMatchMode = 'RADIUS',
) {
  assertValidLatLng(lat, lng, 'Customer');
  return resolveRegionOverlap(lat, lng, config.activePhase1Regions, { matchMode });
}

function toRegionSummary(region: GangasagarRegionConfig) {
  return {
    regionId: region.regionId,
    displayName: region.displayName,
    radiusKm: region.radiusKm,
    isCentralHub: region.isCentralHub,
    localities: [...region.localities],
  };
}

function computeDeliveryFeePaise(distanceKm: number): number {
  const billableExtraKm = Math.max(0, Math.ceil(distanceKm - 2));
  return BASE_DELIVERY_FEE_PAISE + billableExtraKm * PER_KM_DELIVERY_FEE_PAISE;
}

export async function validateCustomerLocation(
  input: CustomerLocationInput,
  options: {
    config?: GangasagarGeoConfig;
    geocodingProvider?: GeocodingProvider;
  } = {},
): Promise<ValidatedLocationResult> {
  const config = options.config ?? loadDefaultGangasagarGeoConfig();
  const geocodingProvider =
    options.geocodingProvider ?? new LocalGangasagarGeocodingProvider(config);
  const matchMode: RegionMatchMode = input.matchMode ?? 'RADIUS';
  const hasLat = input.lat !== undefined;
  const hasLng = input.lng !== undefined;
  const locality = input.locality?.trim();

  if (hasLat !== hasLng) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Both lat and lng must be provided together');
  }
  if (!hasLat && !locality) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide either lat and lng coordinates or a locality',
    );
  }

  if (hasLat && hasLng) {
    const lat = input.lat as number;
    const lng = input.lng as number;
    assertValidLatLng(lat, lng, 'Customer');
    const resolved = identifyDeliveryRegion(lat, lng, config, matchMode);

    if (!resolved.matched || !resolved.primaryRegion) {
      const outOfServiceGuidance = buildOutOfServiceGuidance({ lat, lng }, config);
      return {
        serviceable: false,
        status: 'OUT_OF_SERVICE_AREA',
        cityCode: 'GANGASAGAR',
        matchSource: 'COORDINATES',
        matchMode,
        coordinates: { lat, lng },
        region: null,
        distanceKm: null,
        isOverlap: false,
        resolutionReason: resolved.resolutionReason,
        inactiveRegionId: null,
        candidateRegionIds: [],
        message: OUT_OF_SERVICE_MESSAGE,
        outOfServiceGuidance,
      };
    }

    return {
      serviceable: true,
      status: 'SERVICEABLE',
      cityCode: 'GANGASAGAR',
      matchSource: 'COORDINATES',
      matchMode,
      coordinates: { lat, lng },
      region: toRegionSummary(resolved.primaryRegion),
      distanceKm: resolved.distanceKm,
      isOverlap: resolved.isOverlap,
      resolutionReason: resolved.resolutionReason,
      inactiveRegionId: null,
      candidateRegionIds: resolved.candidates.map((c) => c.region.regionId),
      message: `Delivery available via ${resolved.primaryRegion.displayName}.`,
    };
  }

  const localityQuery = locality as string;
  const mapped = mapLocalityToRegion(localityQuery, config);

  if (mapped.status === 'ACTIVE_MATCH' && mapped.region) {
    return {
      serviceable: true,
      status: 'SERVICEABLE',
      cityCode: 'GANGASAGAR',
      matchSource: 'LOCALITY',
      matchMode,
      coordinates: { lat: mapped.region.centerLat, lng: mapped.region.centerLng },
      region: toRegionSummary(mapped.region),
      distanceKm: 0,
      isOverlap: false,
      resolutionReason: 'SINGLE_MATCH',
      inactiveRegionId: null,
      candidateRegionIds: [mapped.region.regionId],
      message: `Delivery available via ${mapped.region.displayName}.`,
    };
  }

  if (mapped.status === 'INACTIVE_REGION') {
    const outOfServiceGuidance = buildOutOfServiceGuidance(
      { inactiveRegionId: mapped.inactiveRegionId, locality: localityQuery },
      config,
    );
    return {
      serviceable: false,
      status: 'COMING_SOON_REGION',
      cityCode: 'GANGASAGAR',
      matchSource: 'LOCALITY',
      matchMode,
      coordinates: null,
      region: null,
      distanceKm: null,
      isOverlap: false,
      resolutionReason: 'NO_MATCH',
      inactiveRegionId: mapped.inactiveRegionId,
      candidateRegionIds: [],
      message: OUT_OF_SERVICE_MESSAGE,
      outOfServiceGuidance,
    };
  }

  const geocoded = await geocodingProvider.geocodeAddress(localityQuery);
  if (geocoded) {
    return validateCustomerLocation(
      { lat: geocoded.lat, lng: geocoded.lng, matchMode },
      { config, geocodingProvider },
    );
  }

  const outOfServiceGuidance = buildOutOfServiceGuidance({ locality: localityQuery }, config);
  return {
    serviceable: false,
    status: 'OUT_OF_SERVICE_AREA',
    cityCode: 'GANGASAGAR',
    matchSource: 'LOCALITY',
    matchMode,
    coordinates: null,
    region: null,
    distanceKm: null,
    isOverlap: false,
    resolutionReason: 'NO_MATCH',
    inactiveRegionId: null,
    candidateRegionIds: [],
    message: OUT_OF_SERVICE_MESSAGE,
    outOfServiceGuidance,
  };
}

export function validateRestaurantCoverage(
  outlet: RestaurantOutletRecord,
  customerLat: number,
  customerLng: number,
  options: {
    config?: GangasagarGeoConfig;
    matchMode?: RegionMatchMode;
    atDate?: Date;
    enforceHours?: boolean;
  } = {},
): RestaurantCoverageResult {
  const config = options.config ?? loadDefaultGangasagarGeoConfig();
  const radiusMeters = outlet.deliveryRadiusMeters ?? DEFAULT_OUTLET_DELIVERY_RADIUS_METERS;
  const deliveryRadiusKm = Number((radiusMeters / 1000).toFixed(3));

  const customerRegion = identifyDeliveryRegion(
    customerLat,
    customerLng,
    config,
    options.matchMode ?? 'RADIUS',
  );
  if (!customerRegion.matched || !customerRegion.primaryRegion) {
    return {
      serviceable: false,
      reason: 'CUSTOMER_OUT_OF_AREA',
      distanceKm: null,
      deliveryRadiusKm,
      outletRegionId: null,
      customerRegionId: null,
    };
  }

  if (outlet.status !== 'ACTIVE' || outlet.platformInspectionStatus === 'SUSPENDED') {
    return {
      serviceable: false,
      reason: 'OUTLET_NOT_ACTIVE',
      distanceKm: null,
      deliveryRadiusKm,
      outletRegionId: null,
      customerRegionId: customerRegion.primaryRegion.regionId,
    };
  }

  const [outletLng, outletLat] = outlet.location.coordinates;
  const outletAssociation = associateRestaurantWithRegion(
    { restaurantId: outlet.restaurantId, lat: outletLat, lng: outletLng },
    config,
  );
  if (!outletAssociation) {
    return {
      serviceable: false,
      reason: 'OUTLET_OUTSIDE_ACTIVE_REGION',
      distanceKm: null,
      deliveryRadiusKm,
      outletRegionId: null,
      customerRegionId: customerRegion.primaryRegion.regionId,
    };
  }

  const distanceKm = Number(
    haversineDistanceKm(customerLat, customerLng, outletLat, outletLng).toFixed(3),
  );
  if (distanceKm > deliveryRadiusKm) {
    return {
      serviceable: false,
      reason: 'OUTSIDE_DELIVERY_RADIUS',
      distanceKm,
      deliveryRadiusKm,
      outletRegionId: outletAssociation.primaryRegionId,
      customerRegionId: customerRegion.primaryRegion.regionId,
    };
  }

  if (options.enforceHours ?? false) {
    const liveStatus = evaluateOutletOpenStatus({
      status: outlet.status,
      slots: outlet.operatingSlots,
      atDate: options.atDate ?? new Date(),
    });
    if (!liveStatus.isOpenNow) {
      return {
        serviceable: false,
        reason: 'OUTLET_CLOSED',
        distanceKm,
        deliveryRadiusKm,
        outletRegionId: outletAssociation.primaryRegionId,
        customerRegionId: customerRegion.primaryRegion.regionId,
      };
    }
  }

  return {
    serviceable: true,
    reason: 'SERVICEABLE',
    distanceKm,
    deliveryRadiusKm,
    outletRegionId: outletAssociation.primaryRegionId,
    customerRegionId: customerRegion.primaryRegion.regionId,
  };
}

export async function getServiceableRestaurants(
  params: {
    lat: number;
    lng: number;
    matchMode?: RegionMatchMode;
    openOnly?: boolean;
    enforceHours?: boolean;
    cuisine?: string;
    search?: string;
    limit?: number;
    offset?: number;
    atDate?: Date;
  },
  deps: {
    restaurantStore: RestaurantStore;
    config?: GangasagarGeoConfig;
  },
): Promise<{
  serviceability: ValidatedLocationResult;
  restaurants: ServiceableRestaurantDto[];
  totalCount: number;
  limit: number;
  offset: number;
}> {
  const config = deps.config ?? loadDefaultGangasagarGeoConfig();
  const rawLimit = params.limit !== undefined && Number.isFinite(params.limit) ? params.limit : 20;
  const rawOffset =
    params.offset !== undefined && Number.isFinite(params.offset) ? params.offset : 0;
  const limit = Math.min(Math.max(Math.round(rawLimit), 1), 50);
  const offset = Math.max(Math.round(rawOffset), 0);
  const openOnly = params.openOnly ?? true;
  const enforceHours = params.enforceHours ?? false;
  const atDate = params.atDate ?? new Date();

  const serviceability = await validateCustomerLocation(
    { lat: params.lat, lng: params.lng, matchMode: params.matchMode },
    { config },
  );
  if (!serviceability.serviceable) {
    return { serviceability, restaurants: [], totalCount: 0, limit, offset };
  }

  const allOutlets = await deps.restaurantStore.listAllOutlets();
  const cuisineNeedle = params.cuisine?.trim().toLowerCase();
  const searchNeedle = params.search?.trim().toLowerCase();

  const eligible: ServiceableRestaurantDto[] = [];
  for (const outlet of allOutlets) {
    const coverage = validateRestaurantCoverage(outlet, params.lat, params.lng, {
      config,
      matchMode: params.matchMode,
      atDate,
      enforceHours: openOnly && enforceHours,
    });
    if (!coverage.serviceable || coverage.distanceKm === null || !coverage.outletRegionId) {
      continue;
    }

    if (cuisineNeedle && !outlet.cuisines.some((c) => c.toLowerCase().includes(cuisineNeedle))) {
      continue;
    }
    if (
      searchNeedle &&
      !outlet.name.toLowerCase().includes(searchNeedle) &&
      !outlet.brandName.toLowerCase().includes(searchNeedle) &&
      !outlet.cuisines.some((c) => c.toLowerCase().includes(searchNeedle))
    ) {
      continue;
    }

    const liveStatus = evaluateOutletOpenStatus({
      status: outlet.status,
      slots: outlet.operatingSlots,
      atDate,
    });
    if (openOnly && enforceHours && !liveStatus.isOpenNow) {
      continue;
    }

    const travelMinutes = Math.max(8, Math.round(coverage.distanceKm * 4));
    eligible.push({
      outletId: outlet.outletId,
      restaurantId: outlet.restaurantId,
      name: outlet.name,
      brandName: outlet.brandName,
      cuisines: [...outlet.cuisines],
      locality: outlet.locality,
      regionId: coverage.outletRegionId,
      distanceKm: coverage.distanceKm,
      deliveryRadiusKm: coverage.deliveryRadiusKm,
      estimatedMinutes: outlet.prepTimeMinutes + travelMinutes,
      deliveryFeePaise: computeDeliveryFeePaise(coverage.distanceKm),
      isOpenNow: enforceHours ? liveStatus.isOpenNow : outlet.status === 'ACTIVE',
      liveStatusReason: liveStatus.reason,
      status: outlet.status,
      fssaiVerificationStatus: outlet.fssaiVerificationStatus,
    });
  }

  eligible.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.name.localeCompare(b.name);
  });

  return {
    serviceability,
    restaurants: eligible.slice(offset, offset + limit),
    totalCount: eligible.length,
    limit,
    offset,
  };
}

export async function getAvailableMenuItems(
  params: {
    lat: number;
    lng: number;
    matchMode?: RegionMatchMode;
    q?: string;
    dietary?: DietaryType;
    categoryId?: string;
    sort?: 'DISTANCE_ASC' | 'PRICE_ASC' | 'PRICE_DESC';
    limit?: number;
    offset?: number;
    enforceHours?: boolean;
    atDate?: Date;
  },
  deps: {
    restaurantStore: RestaurantStore;
    catalogStore: CatalogStore;
    config?: GangasagarGeoConfig;
  },
): Promise<{
  serviceability: ValidatedLocationResult;
  items: AvailableMenuItemDto[];
  totalCount: number;
  limit: number;
  offset: number;
}> {
  const rawLimit = params.limit !== undefined && Number.isFinite(params.limit) ? params.limit : 20;
  const rawOffset =
    params.offset !== undefined && Number.isFinite(params.offset) ? params.offset : 0;
  const limit = Math.min(Math.max(Math.round(rawLimit), 1), 50);
  const offset = Math.max(Math.round(rawOffset), 0);
  const { serviceability, restaurants } = await getServiceableRestaurants(
    {
      lat: params.lat,
      lng: params.lng,
      matchMode: params.matchMode,
      enforceHours: params.enforceHours,
      atDate: params.atDate,
      limit: 50,
      offset: 0,
    },
    deps,
  );

  if (!serviceability.serviceable || restaurants.length === 0) {
    return { serviceability, items: [], totalCount: 0, limit, offset };
  }

  const byOutlet = new Map(restaurants.map((r) => [r.outletId, r]));
  const rawItems: MenuItemRecord[] = await deps.catalogStore.listPublicItemsForOutlets(
    restaurants.map((r) => r.outletId),
    params.dietary ? { dietary: params.dietary } : undefined,
  );

  const queryNeedle = params.q?.trim().toLowerCase();
  const available: AvailableMenuItemDto[] = [];

  for (const item of rawItems) {
    const restaurant = byOutlet.get(item.outletId);
    if (!restaurant) continue;
    if (!item.isAvailable) continue;
    if (item.dailyStockRemaining !== null && item.dailyStockRemaining <= 0) continue;
    if (!Number.isFinite(item.pricePaise) || item.pricePaise <= 0) continue;
    if (params.categoryId && item.categoryId !== params.categoryId) continue;
    if (
      queryNeedle &&
      !item.title.toLowerCase().includes(queryNeedle) &&
      !item.description.toLowerCase().includes(queryNeedle) &&
      !restaurant.name.toLowerCase().includes(queryNeedle)
    ) {
      continue;
    }

    available.push({
      itemId: item.itemId,
      outletId: item.outletId,
      restaurantId: item.restaurantId,
      restaurantName: restaurant.name,
      categoryId: item.categoryId,
      title: item.title,
      description: item.description,
      pricePaise: item.pricePaise,
      dietaryType: item.dietaryType,
      imageUrl: item.imageUrl,
      isAvailable: true,
      distanceKm: restaurant.distanceKm,
      deliveryFeePaise: restaurant.deliveryFeePaise,
      estimatedMinutes: restaurant.estimatedMinutes,
    });
  }

  const sortMode = params.sort ?? 'DISTANCE_ASC';
  available.sort((a, b) => {
    if (sortMode === 'PRICE_ASC' && a.pricePaise !== b.pricePaise) {
      return a.pricePaise - b.pricePaise;
    }
    if (sortMode === 'PRICE_DESC' && a.pricePaise !== b.pricePaise) {
      return b.pricePaise - a.pricePaise;
    }
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.title.localeCompare(b.title);
  });

  return {
    serviceability,
    items: available.slice(offset, offset + limit),
    totalCount: available.length,
    limit,
    offset,
  };
}

export interface CartValidationItemInput {
  itemId: string;
  quantity: number;
  selectedVariantOptionIds?: string[];
  selectedAddonOptionIds?: string[];
  // Explicitly ignored — never trust client-submitted prices.
  pricePaise?: unknown;
}

export interface CartValidatedItemDto {
  itemId: string;
  title: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  selectedVariantOptionIds?: string[];
  selectedAddonOptionIds?: string[];
  selectionSummary?: string;
  available: boolean;
  reason:
    | 'AVAILABLE'
    | 'NOT_FOUND'
    | 'WRONG_RESTAURANT'
    | 'UNAVAILABLE'
    | 'OUT_OF_STOCK'
    | 'INVALID_CUSTOMIZATION';
}

function normalizeUniqueIds(raw?: readonly string[]): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    const trimmed = String(id ?? '').trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Validates customer-selected variant and add-on option IDs against catalog rules
 * and computes the authoritative unit price in paise. Never trusts client prices.
 */
function resolveItemCustomizations(
  record: MenuItemRecord,
  rawVariantIds?: readonly string[],
  rawAddonIds?: readonly string[],
):
  | {
      ok: true;
      unitPricePaise: number;
      selectionSummary: string;
      variantIds: string[];
      addonIds: string[];
    }
  | { ok: false; variantIds: string[]; addonIds: string[] } {
  const variantIds = normalizeUniqueIds(rawVariantIds);
  const addonIds = normalizeUniqueIds(rawAddonIds);
  const variantSet = new Set(variantIds);
  const addonSet = new Set(addonIds);

  const matchedVariantIds = new Set<string>();
  const matchedAddonIds = new Set<string>();
  const labels: string[] = [];
  let extraPaise = 0;

  for (const group of record.variants ?? []) {
    const chosen = group.options.filter((opt) => variantSet.has(opt.optionId));
    if (chosen.some((opt) => !opt.isAvailable)) {
      return { ok: false, variantIds, addonIds };
    }
    const minReq = group.required ? Math.max(1, group.minSelections) : group.minSelections;
    if (chosen.length < minReq || chosen.length > group.maxSelections) {
      return { ok: false, variantIds, addonIds };
    }
    for (const opt of chosen) {
      matchedVariantIds.add(opt.optionId);
      extraPaise += opt.priceDeltaPaise;
      labels.push(opt.label);
    }
  }
  if (matchedVariantIds.size !== variantSet.size) {
    return { ok: false, variantIds, addonIds };
  }

  for (const group of record.addonGroups ?? []) {
    const chosen = group.options.filter((opt) => addonSet.has(opt.optionId));
    if (chosen.some((opt) => !opt.isAvailable)) {
      return { ok: false, variantIds, addonIds };
    }
    if (chosen.length < group.minSelections || chosen.length > group.maxSelections) {
      return { ok: false, variantIds, addonIds };
    }
    for (const opt of chosen) {
      matchedAddonIds.add(opt.optionId);
      extraPaise += opt.pricePaise;
      labels.push(`+ ${opt.label}`);
    }
  }
  if (matchedAddonIds.size !== addonSet.size) {
    return { ok: false, variantIds, addonIds };
  }

  const unitPricePaise = record.pricePaise + extraPaise;
  if (!Number.isInteger(unitPricePaise) || unitPricePaise <= 0) {
    return { ok: false, variantIds, addonIds };
  }

  return {
    ok: true,
    unitPricePaise,
    selectionSummary: labels.join(' · '),
    variantIds,
    addonIds,
  };
}

export interface CheckoutLocationValidationResult {
  valid: boolean;
  reason:
    | 'VALID'
    | 'CUSTOMER_OUT_OF_AREA'
    | 'OUTLET_NOT_FOUND'
    | 'OUTLET_NOT_ACTIVE'
    | 'OUTLET_CLOSED'
    | 'OUTLET_OUTSIDE_ACTIVE_REGION'
    | 'OUTSIDE_DELIVERY_RADIUS'
    | 'EMPTY_CART'
    | 'ITEMS_UNAVAILABLE';
  message: string;
  outletId: string;
  serviceability: ValidatedLocationResult;
  coverage: RestaurantCoverageResult | null;
  items: CartValidatedItemDto[];
  unavailableItemIds: string[];
  subtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
}

export async function validateDeliveryAddressAtCheckout(
  input: {
    lat: number;
    lng: number;
    outletId: string;
    items: CartValidationItemInput[];
    matchMode?: RegionMatchMode;
    enforceHours?: boolean;
    atDate?: Date;
  },
  deps: {
    restaurantStore: RestaurantStore;
    catalogStore: CatalogStore;
    config?: GangasagarGeoConfig;
  },
): Promise<CheckoutLocationValidationResult> {
  const config = deps.config ?? loadDefaultGangasagarGeoConfig();
  const outletId = input.outletId.trim();
  if (!outletId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'outletId is required');
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    const serviceability = await validateCustomerLocation(
      { lat: input.lat, lng: input.lng, matchMode: input.matchMode },
      { config },
    );
    return {
      valid: false,
      reason: 'EMPTY_CART',
      message: 'Your cart is empty.',
      outletId,
      serviceability,
      coverage: null,
      items: [],
      unavailableItemIds: [],
      subtotalPaise: 0,
      deliveryFeePaise: 0,
      totalPaise: 0,
    };
  }

  const serviceability = await validateCustomerLocation(
    { lat: input.lat, lng: input.lng, matchMode: input.matchMode },
    { config },
  );

  const allOutlets = await deps.restaurantStore.listAllOutlets();
  const outlet = allOutlets.find((o) => o.outletId === outletId || o.restaurantId === outletId);
  if (!outlet) {
    return {
      valid: false,
      reason: 'OUTLET_NOT_FOUND',
      message: 'The selected restaurant could not be found.',
      outletId,
      serviceability,
      coverage: null,
      items: [],
      unavailableItemIds: input.items.map((i) => i.itemId),
      subtotalPaise: 0,
      deliveryFeePaise: 0,
      totalPaise: 0,
    };
  }

  const coverage = validateRestaurantCoverage(outlet, input.lat, input.lng, {
    config,
    matchMode: input.matchMode,
    atDate: input.atDate,
    enforceHours: input.enforceHours,
  });

  const validatedItems: CartValidatedItemDto[] = [];
  const unavailableItemIds: string[] = [];
  let subtotalPaise = 0;

  for (const rawItem of input.items) {
    const itemId = String(rawItem.itemId ?? '').trim();
    const quantity = Number(rawItem.quantity);
    if (!itemId || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Each cart item must have a non-empty itemId and integer quantity between 1 and 50',
      );
    }

    const record = await deps.catalogStore.getMenuItemById(itemId);
    if (!record) {
      unavailableItemIds.push(itemId);
      validatedItems.push({
        itemId,
        title: 'Unknown item',
        quantity,
        unitPricePaise: 0,
        lineTotalPaise: 0,
        available: false,
        reason: 'NOT_FOUND',
      });
      continue;
    }

    if (record.outletId !== outlet.outletId) {
      unavailableItemIds.push(itemId);
      validatedItems.push({
        itemId,
        title: record.title,
        quantity,
        unitPricePaise: record.pricePaise,
        lineTotalPaise: 0,
        available: false,
        reason: 'WRONG_RESTAURANT',
      });
      continue;
    }

    if (!record.isAvailable || !Number.isFinite(record.pricePaise) || record.pricePaise <= 0) {
      unavailableItemIds.push(itemId);
      validatedItems.push({
        itemId,
        title: record.title,
        quantity,
        unitPricePaise: Math.max(0, record.pricePaise),
        lineTotalPaise: 0,
        available: false,
        reason: 'UNAVAILABLE',
      });
      continue;
    }

    if (record.dailyStockRemaining !== null && record.dailyStockRemaining < quantity) {
      unavailableItemIds.push(itemId);
      validatedItems.push({
        itemId,
        title: record.title,
        quantity,
        unitPricePaise: record.pricePaise,
        lineTotalPaise: 0,
        available: false,
        reason: 'OUT_OF_STOCK',
      });
      continue;
    }

    const custom = resolveItemCustomizations(
      record,
      rawItem.selectedVariantOptionIds,
      rawItem.selectedAddonOptionIds,
    );
    if (!custom.ok) {
      unavailableItemIds.push(itemId);
      validatedItems.push({
        itemId,
        title: record.title,
        quantity,
        unitPricePaise: record.pricePaise,
        lineTotalPaise: 0,
        ...(custom.variantIds.length > 0 ? { selectedVariantOptionIds: custom.variantIds } : {}),
        ...(custom.addonIds.length > 0 ? { selectedAddonOptionIds: custom.addonIds } : {}),
        available: false,
        reason: 'INVALID_CUSTOMIZATION',
      });
      continue;
    }

    const lineTotalPaise = custom.unitPricePaise * quantity;
    subtotalPaise += lineTotalPaise;
    validatedItems.push({
      itemId,
      title: record.title,
      quantity,
      unitPricePaise: custom.unitPricePaise,
      lineTotalPaise,
      ...(custom.variantIds.length > 0 ? { selectedVariantOptionIds: custom.variantIds } : {}),
      ...(custom.addonIds.length > 0 ? { selectedAddonOptionIds: custom.addonIds } : {}),
      ...(custom.selectionSummary ? { selectionSummary: custom.selectionSummary } : {}),
      available: true,
      reason: 'AVAILABLE',
    });
  }

  const deliveryFeePaise =
    coverage.serviceable && coverage.distanceKm !== null
      ? computeDeliveryFeePaise(coverage.distanceKm)
      : 0;

  if (!coverage.serviceable) {
    const failureReason = coverage.reason === 'SERVICEABLE' ? 'OUTLET_NOT_ACTIVE' : coverage.reason;
    const message =
      failureReason === 'CUSTOMER_OUT_OF_AREA'
        ? OUT_OF_SERVICE_MESSAGE
        : `${outlet.name} cannot deliver to your selected address.`;
    return {
      valid: false,
      reason: failureReason,
      message,
      outletId: outlet.outletId,
      serviceability,
      coverage,
      items: validatedItems,
      unavailableItemIds,
      subtotalPaise,
      deliveryFeePaise: 0,
      totalPaise: subtotalPaise,
    };
  }

  if (unavailableItemIds.length > 0) {
    return {
      valid: false,
      reason: 'ITEMS_UNAVAILABLE',
      message:
        'Some items in your cart are unavailable, out of stock, or belong to another restaurant.',
      outletId: outlet.outletId,
      serviceability,
      coverage,
      items: validatedItems,
      unavailableItemIds,
      subtotalPaise,
      deliveryFeePaise,
      totalPaise: subtotalPaise + deliveryFeePaise,
    };
  }

  return {
    valid: true,
    reason: 'VALID',
    message: `${outlet.name} can deliver your cart to the selected address.`,
    outletId: outlet.outletId,
    serviceability,
    coverage,
    items: validatedItems,
    unavailableItemIds: [],
    subtotalPaise,
    deliveryFeePaise,
    totalPaise: subtotalPaise + deliveryFeePaise,
  };
}
