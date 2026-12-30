/**
 * Typed location-aware restaurant & menu discovery API client (CP-06.07).
 * Consumes CP-06.06 backend endpoints; guests can browse with skipAuth: true.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';
import type { ValidatedLocationResponse } from '@/lib/locationApi';
import type { ActiveGangasagarRegionId } from '@/types/api';

export type DietaryType = 'PURE_VEG' | 'NON_VEG' | 'EGG';
export type FoodSortMode = 'DISTANCE_ASC' | 'PRICE_ASC' | 'PRICE_DESC';

export interface ServiceableRestaurant {
  outletId: string;
  restaurantId: string;
  name: string;
  brandName: string;
  cuisines: string[];
  locality: string;
  regionId: ActiveGangasagarRegionId;
  distanceKm: number;
  deliveryRadiusKm: number;
  estimatedMinutes: number;
  deliveryFeePaise: number;
  isOpenNow: boolean;
  liveStatusReason: string;
  status: 'PENDING_APPROVAL' | 'ACTIVE' | 'TEMPORARILY_CLOSED' | 'SUSPENDED';
  fssaiVerificationStatus: string;
}

export interface RestaurantCoverageResponse {
  outletId: string;
  restaurantId: string;
  name: string;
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
  outletRegionId: ActiveGangasagarRegionId | null;
  customerRegionId: ActiveGangasagarRegionId | null;
}

export interface AvailableMenuItem {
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

export interface OperatingSlot {
  dayOfWeek: 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface OutletDetail {
  outletId: string;
  restaurantId: string;
  brandName: string;
  outletName: string;
  slug: string;
  streetAddress: string;
  landmark: string;
  locality: string;
  city: string;
  postalCode: string;
  deliveryRadiusMeters: number;
  cuisines: string[];
  prepTimeMinutes: number;
  status: 'PENDING_APPROVAL' | 'ACTIVE' | 'TEMPORARILY_CLOSED' | 'SUSPENDED';
  operatingSlots: OperatingSlot[];
  fssaiLicenseNumber: string;
  fssaiExpiresOn: string;
  fssaiVerificationStatus: string;
}

export interface MenuCategory {
  categoryId: string;
  outletId: string;
  restaurantId: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuVariantOption {
  optionId: string;
  label: string;
  priceDeltaPaise: number;
  isDefault: boolean;
  isAvailable: boolean;
  dietaryType?: DietaryType;
}

export interface MenuVariantGroup {
  groupId: string;
  name: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  options: MenuVariantOption[];
}

export interface MenuAddonOption {
  optionId: string;
  label: string;
  pricePaise: number;
  dietaryType: DietaryType;
  allergens: string[];
  isAvailable: boolean;
}

export interface MenuAddonGroup {
  groupId: string;
  name: string;
  minSelections: number;
  maxSelections: number;
  options: MenuAddonOption[];
}

export interface OutletMenuItem {
  itemId: string;
  outletId: string;
  restaurantId: string;
  categoryId: string;
  title: string;
  description: string;
  pricePaise: number;
  formattedPriceInr: string;
  dietaryType: DietaryType;
  dietaryBadgeLabel: string;
  allergenLabels: string[];
  imageUrl: string | null;
  isAvailable: boolean;
  dailyStockRemaining: number | null;
  prepTimeMinutes?: number | null;
  variants?: MenuVariantGroup[];
  addonGroups?: MenuAddonGroup[];
}

export interface OutletCatalog {
  outletId: string;
  restaurantId: string;
  outletName: string;
  brandName: string;
  currency: 'INR';
  priceUnit: 'paise';
  categories: MenuCategory[];
  items: OutletMenuItem[];
  totalItems: number;
  availableItems: number;
}

export interface AvailableRestaurantsResponse {
  serviceability: ValidatedLocationResponse;
  restaurants: ServiceableRestaurant[];
  totalCount: number;
  limit: number;
  offset: number;
}

export interface AvailableMenuItemsResponse {
  serviceability: ValidatedLocationResponse;
  items: AvailableMenuItem[];
  totalCount: number;
  limit: number;
  offset: number;
}

export function formatRupeesFromPaise(paise: number): string {
  const rupees = paise / 100;
  return `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.join('&');
}

export function createDiscoveryApi(apiClient: BhojoraApiClient) {
  return {
    listAvailableRestaurants(
      params: {
        lat: number;
        lng: number;
        q?: string;
        cuisine?: string;
        limit?: number;
        offset?: number;
        enforceHours?: boolean;
      },
      signal?: AbortSignal,
    ): Promise<AvailableRestaurantsResponse> {
      const qs = buildQuery({
        lat: params.lat,
        lng: params.lng,
        q: params.q?.trim(),
        cuisine: params.cuisine?.trim(),
        limit: params.limit,
        offset: params.offset,
        enforceHours: params.enforceHours,
      });
      return apiClient.request<AvailableRestaurantsResponse>(`/restaurants/available?${qs}`, {
        skipAuth: true,
        signal,
      });
    },

    getOutletDetail(outletId: string, signal?: AbortSignal): Promise<{ outlet: OutletDetail }> {
      return apiClient.request<{ outlet: OutletDetail }>(
        `/outlets/${encodeURIComponent(outletId)}`,
        { skipAuth: true, signal },
      );
    },

    getRestaurantAvailability(
      outletId: string,
      lat: number,
      lng: number,
      signal?: AbortSignal,
    ): Promise<RestaurantCoverageResponse> {
      const qs = buildQuery({ lat, lng });
      return apiClient.request<RestaurantCoverageResponse>(
        `/restaurants/${encodeURIComponent(outletId)}/availability?${qs}`,
        { skipAuth: true, signal },
      );
    },

    getOutletMenu(
      outletId: string,
      options: { dietary?: DietaryType; availableOnly?: boolean } = {},
      signal?: AbortSignal,
    ): Promise<{ catalog: OutletCatalog }> {
      const qs = buildQuery({
        dietary: options.dietary,
        availableOnly: options.availableOnly ?? true,
      });
      return apiClient.request<{ catalog: OutletCatalog }>(
        `/outlets/${encodeURIComponent(outletId)}/menu?${qs}`,
        { skipAuth: true, signal },
      );
    },

    searchFood(
      params: {
        lat: number;
        lng: number;
        q?: string;
        dietary?: DietaryType;
        categoryId?: string;
        sort?: FoodSortMode;
        limit?: number;
        offset?: number;
      },
      signal?: AbortSignal,
    ): Promise<AvailableMenuItemsResponse> {
      const qs = buildQuery({
        lat: params.lat,
        lng: params.lng,
        q: params.q?.trim(),
        dietary: params.dietary,
        categoryId: params.categoryId,
        sort: params.sort,
        limit: params.limit,
        offset: params.offset,
      });
      return apiClient.request<AvailableMenuItemsResponse>(`/food/search?${qs}`, {
        skipAuth: true,
        signal,
      });
    },
  };
}
