import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CartAddonSelectionDto,
  CartDto,
  CartVariantSelectionDto,
  CheckoutQuoteDto,
  CreateOrderResultDto,
  CuratedDiscoveryCategoryDef,
  DiscoveryDishMatchDto,
  DiscoveryOutletResultDto,
  DiscoverySearchResponseDto,
  DiscoverySortOption,
  FoodSafetyComplaintDto,
  MenuItemDto,
  OrderCancelReason,
  OrderDto,
  OrderEventDto,
  OrderListResponseDto,
  OrderReviewDto,
  OrderTrackingDto,
  PaginationMeta,
  PaymentAttemptDto,
  PublicCouponSummaryDto,
  SafetyComplaintCategory,
  SupportTicketCategory,
  SupportTicketDto,
} from '@bhojora/shared';
import { formatInrFromPaise } from '@bhojora/shared';
import { AppLoadingSplash } from './components/AppLoadingSplash';
import { BengaliBanner } from './components/BengaliBanner';
import { CornerLocationOutletPopover } from './components/CornerLocationOutletPopover';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { KitchenDiscovery } from './components/KitchenDiscovery';
import { KolkataZonesSection } from './components/KolkataZonesSection';
import { runWithViewTransition } from './lib/viewTransition';
import {
  formatFullSavedAddress,
  getSavedAddressDisplayTitle,
  LocationPermissionSheet,
  type CreateSavedAddressPayload,
} from './components/LocationPermissionSheet';

const RestaurantProfileDialog = lazy(() =>
  import('./components/RestaurantProfileDialog').then((m) => ({
    default: m.RestaurantProfileDialog,
  })),
);
const OutletMenuDialog = lazy(() =>
  import('./components/OutletMenuDialog').then((m) => ({ default: m.OutletMenuDialog })),
);
const AuthDialog = lazy(() =>
  import('./components/AuthDialog').then((m) => ({ default: m.AuthDialog })),
);
const CartCheckoutDialog = lazy(() =>
  import('./components/CartCheckoutDialog').then((m) => ({ default: m.CartCheckoutDialog })),
);
const CustomerOrdersDialog = lazy(() =>
  import('./components/CustomerOrdersDialog').then((m) => ({ default: m.CustomerOrdersDialog })),
);
import { KOLKATA_ZONE_OPTIONS, VERIFIED_KOLKATA_KITCHENS } from './data/kitchens';
import {
  apiRequest,
  detectLiveUserLocation,
  getZoneCoordinates,
  type DetectedLiveLocation,
} from './lib/apiClient';
import { initNativeStatusBar, setupNativeBackButton } from './lib/capacitorNative';
import { prefetchLikelyCustomerDialogs } from './lib/prefetchDialogs';
import {
  applyPreviewCartAddition,
  buildPreviewCheckoutQuote,
  createEmptyCart,
  KOLKATA_QUOTE_LOCATIONS,
  PREVIEW_PILOT_COUPONS,
  readStoredPreviewCart,
  recalculatePreviewCartTotals,
  writeStoredPreviewCart,
} from './lib/cartHelpers';
import {
  advancePreviewOrderBundle,
  buildPreviewOrderBundle,
  buildPreviewOrderComplaint,
  buildPreviewTracking,
  cancelPreviewOrderBundle,
  createClientIdempotencyKey,
  ORDER_COMPLAINT_CATEGORY_LABELS,
  readStoredPreviewComplaints,
  readStoredPreviewOrders,
  writeStoredPreviewComplaints,
  writeStoredPreviewOrders,
  type OrderComplaintSummary,
  type PreviewOrderBundle,
} from './lib/orderHelpers';
import { resolveKitchenForOrder } from './lib/restaurantProfileHelpers';
import type {
  AuthSessionState,
  KitchenOutlet,
  KolkataZoneId,
  LocationPermissionState,
  SavedAddressView,
} from './types/domain';

const HAS_CONFIGURED_API =
  typeof window !== 'undefined' && typeof window.BHOJORA_API_BASE === 'string'
    ? window.BHOJORA_API_BASE.trim().length > 0
    : Boolean(import.meta.env.VITE_API_BASE?.trim());

const RECENT_SEARCHES_KEY = 'bhojora_recent_searches_v1';
const SAVED_KITCHENS_KEY = 'bhojora_saved_kitchens_v1';
const SAVED_ADDRESSES_HISTORY_KEY = 'bhojora_saved_addresses_history_v1';
const ACTIVE_SAVED_ADDRESS_ID_KEY = 'bhojora_active_saved_address_id_v1';
const DEFAULT_OFFLINE_PAGE_SIZE = 4;

function sortAddressesBySelectionHistory(list: readonly SavedAddressView[]): SavedAddressView[] {
  return [...list].sort((a, b) => {
    const aCount = a.selectionCount ?? 0;
    const bCount = b.selectionCount ?? 0;
    if (aCount !== bCount) {
      return bCount - aCount;
    }
    const aLast = a.lastSelectedAt ? Date.parse(a.lastSelectedAt) : 0;
    const bLast = b.lastSelectedAt ? Date.parse(b.lastSelectedAt) : 0;
    if (aLast !== bLast) {
      return bLast - aLast;
    }
    if (a.isDefault !== b.isDefault) {
      return a.isDefault ? -1 : 1;
    }
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

function readStoredSavedAddresses(): SavedAddressView[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(SAVED_ADDRESSES_HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? sortAddressesBySelectionHistory(parsed as SavedAddressView[])
      : [];
  } catch {
    return [];
  }
}

function writeStoredSavedAddresses(items: readonly SavedAddressView[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(SAVED_ADDRESSES_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function readStoredActiveAddressId(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    return window.localStorage.getItem(ACTIVE_SAVED_ADDRESS_ID_KEY);
  } catch {
    return null;
  }
}

function writeStoredActiveAddressId(addressId: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    if (addressId) {
      window.localStorage.setItem(ACTIVE_SAVED_ADDRESS_ID_KEY, addressId);
    } else {
      window.localStorage.removeItem(ACTIVE_SAVED_ADDRESS_ID_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readStoredStringList(storageKey: string): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeStoredStringList(storageKey: string, items: readonly string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function toKitchenOutletFromApi(dto: DiscoveryOutletResultDto): KitchenOutlet {
  const isVerified = dto.trustBadge.isVerified;
  return {
    key: dto.outletId,
    outletId: dto.outletId,
    name: dto.brandName,
    fullName: `${dto.brandName} (${dto.outletName})`,
    locality: dto.locality,
    etaMinutes: `${Math.max(15, dto.estimatedDeliveryMinutes - 5)}–${dto.estimatedDeliveryMinutes + 5} mins`,
    etaMinValue: dto.estimatedDeliveryMinutes,
    cuisines: dto.cuisines.join(', '),
    rating: '4.6',
    ratingNumeric: 4.6,
    reviewCount: 'New',
    platformInspectionStatus: dto.trustBadge.status,
    isVerified,
    score: isVerified ? dto.trustBadge.score : null,
    auditedMonth:
      isVerified && dto.trustBadge.auditDate
        ? dto.trustBadge.auditDate.slice(0, 7)
        : 'Audit Pending',
    auditDate: isVerified ? dto.trustBadge.auditDate : null,
    statusExplanation: dto.trustBadge.explanation,
    fssai: dto.fssaiLicenseNumber,
    isPureVeg: dto.matchesPureVeg,
    isOpenNow: Boolean(dto.isOpenNow),
    minPricePaise: dto.minPricePaise ?? 24000,
    coordinates: dto.coordinates,
    distanceMeters: dto.distanceMeters,
    serviceable: dto.serviceable,
    zones: [dto.zoneId as Exclude<KolkataZoneId, 'all'>],
    searchText:
      `${dto.brandName} ${dto.outletName} ${dto.locality} ${dto.cuisines.join(' ')}`.toLowerCase(),
    imageUrl:
      'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=600&q=80',
    categoryPercentages: isVerified ? [94, 91, 93, 90, 92] : null,
    matchedDishes: dto.matchedDishes,
  };
}

export function App() {
  const initialParams = useMemo(
    () =>
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams(),
    [],
  );
  const [searchQuery, setSearchQuery] = useState(() => initialParams.get('q') ?? '');
  const [selectedZone, setSelectedZone] = useState<KolkataZoneId>('all');
  const [locationPermissionState, setLocationPermissionState] =
    useState<LocationPermissionState>('prompt');
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [cornerOutletOpen, setCornerOutletOpen] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressView[]>(() =>
    HAS_CONFIGURED_API ? [] : readStoredSavedAddresses(),
  );
  const [activeAddressId, setActiveAddressId] = useState<string | null>(() =>
    readStoredActiveAddressId(),
  );
  const [savingSheetAddress, setSavingSheetAddress] = useState(false);
  const [sheetAddressError, setSheetAddressError] = useState<string | null>(null);
  const [detectedGpsLocation, setDetectedGpsLocation] = useState<DetectedLiveLocation | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsLocationError, setGpsLocationError] = useState<string | null>(null);
  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(
    () => initialParams.get('cat') || null,
  );
  const [vegOnly, setVegOnly] = useState(() => initialParams.get('veg') === '1');
  const [openNowOnly, setOpenNowOnly] = useState(() => initialParams.get('open') === '1');
  const [savedOnly, setSavedOnly] = useState(false);
  const [maxEtaMinutes, setMaxEtaMinutes] = useState<number | null>(null);
  const [maxPricePaise, setMaxPricePaise] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<DiscoverySortOption>('relevance');
  const [viewMode, setViewMode] = useState<'list' | 'map'>(() =>
    initialParams.get('view') === 'map' ? 'map' : 'list',
  );
  const [offlinePageLimit, setOfflinePageLimit] = useState(DEFAULT_OFFLINE_PAGE_SIZE);
  const [bannerInEnglish, setBannerInEnglish] = useState(false);

  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readStoredStringList(RECENT_SEARCHES_KEY),
  );
  const [savedKitchenKeys, setSavedKitchenKeys] = useState<string[]>(() =>
    readStoredStringList(SAVED_KITCHENS_KEY),
  );

  const [liveResults, setLiveResults] = useState<KitchenOutlet[] | null>(null);
  const [liveDishes, setLiveDishes] = useState<DiscoveryDishMatchDto[] | null>(null);
  const [liveMeta, setLiveMeta] = useState<PaginationMeta | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveSourceNotice, setLiveSourceNotice] = useState<string | null>(null);

  const [selectedProfileKitchen, setSelectedProfileKitchen] = useState<KitchenOutlet | null>(null);
  const [selectedMenuKitchen, setSelectedMenuKitchen] = useState<KitchenOutlet | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSessionState | null>(null);
  const [cartModalOpen, setCartModalOpen] = useState(false);
  const [cart, setCart] = useState<CartDto>(() => readStoredPreviewCart());
  const [quote, setQuote] = useState<CheckoutQuoteDto | null>(null);
  const [availableCoupons, setAvailableCoupons] = useState<PublicCouponSummaryDto[]>(() => [
    ...PREVIEW_PILOT_COUPONS,
  ]);
  const [selectedQuoteLocationId, setSelectedQuoteLocationId] =
    useState<Exclude<KolkataZoneId, 'all'>>('salt-lake');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [tipPaise, setTipPaise] = useState(0);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [previewOrderBundles, setPreviewOrderBundles] = useState<PreviewOrderBundle[]>(() =>
    readStoredPreviewOrders(),
  );
  const [previewComplaints, setPreviewComplaints] = useState<OrderComplaintSummary[]>(() =>
    readStoredPreviewComplaints(),
  );
  const [liveOrders, setLiveOrders] = useState<OrderDto[]>([]);
  const [liveComplaints, setLiveComplaints] = useState<OrderComplaintSummary[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [liveTracking, setLiveTracking] = useState<OrderTrackingDto | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [ordersStatusMessage, setOrdersStatusMessage] = useState<string | null>(null);
  const [ordersErrorMessage, setOrdersErrorMessage] = useState<string | null>(null);

  const configuredApiBase = useMemo(() => {
    const windowBase =
      typeof window !== 'undefined' && typeof window.BHOJORA_API_BASE === 'string'
        ? window.BHOJORA_API_BASE.trim()
        : '';
    return windowBase || (import.meta.env.VITE_API_BASE?.trim() ?? '');
  }, []);

  const buildSearchQueryParams = useCallback(
    (cursor?: string | null) => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.set('q', searchQuery.trim());
      }
      if (selectedZone !== 'all') {
        params.set('zoneId', selectedZone);
      }
      if (vegOnly) {
        params.set('dietary', 'PURE_VEG');
      }
      if (openNowOnly) {
        params.set('openNow', 'true');
      }
      if (maxEtaMinutes !== null) {
        params.set('maxEtaMinutes', String(maxEtaMinutes));
      }
      if (maxPricePaise !== null) {
        params.set('maxPricePaise', String(maxPricePaise));
      }
      params.set('sort', sortBy);
      params.set('limit', '12');
      if (cursor) {
        params.set('cursor', cursor);
      }
      return params.toString();
    },
    [searchQuery, selectedZone, vegOnly, openNowOnly, maxEtaMinutes, maxPricePaise, sortBy],
  );

  useEffect(() => {
    if (!configuredApiBase) {
      setLiveResults(null);
      setLiveDishes(null);
      setLiveMeta(null);
      setLiveSourceNotice(null);
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    // Wait 300ms after the last keystroke/filter change and cancel any older in-flight request.
    const debounceId = setTimeout(() => {
      activeController = new AbortController();
      timeoutId = setTimeout(() => activeController?.abort(), 10_000);
      setLoadingLive(true);

      void (async () => {
        try {
          const apiBase = configuredApiBase.replace(/\/+$/, '');
          const searchEndpoint = apiBase.endsWith('/api/v1')
            ? `${apiBase}/search`
            : `${apiBase}/api/v1/search`;
          const res = await fetch(`${searchEndpoint}?${buildSearchQueryParams()}`, {
            headers: { 'X-Requested-With': 'fetch' },
            signal: activeController.signal,
          });
          const contentType = res.headers.get('content-type') ?? '';
          if (!res.ok || !contentType.includes('application/json')) {
            throw new Error('PREVIEW_NO_API');
          }
          const json = (await res.json()) as {
            success?: boolean;
            data?: DiscoverySearchResponseDto;
            meta?: PaginationMeta;
          };
          if (!cancelled && json.success && json.data) {
            setLiveResults(json.data.outlets.map(toKitchenOutletFromApi));
            setLiveDishes(json.data.dishes);
            setLiveMeta(json.meta ?? null);
            setLiveSourceNotice('Live API discovery feed');
          }
        } catch {
          if (!cancelled) {
            setLiveResults(null);
            setLiveDishes(null);
            setLiveMeta(null);
            setLiveSourceNotice('Gangasagar curated sample index');
          }
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
          if (!cancelled) {
            setLoadingLive(false);
          }
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(debounceId);
      if (timeoutId) clearTimeout(timeoutId);
      activeController?.abort();
    };
  }, [configuredApiBase, buildSearchQueryParams]);

  const handleLoadMoreLive = useCallback(async () => {
    if (!configuredApiBase || !liveMeta?.nextCursor) {
      return;
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    try {
      const apiBase = configuredApiBase.replace(/\/+$/, '');
      const searchEndpoint = apiBase.endsWith('/api/v1')
        ? `${apiBase}/search`
        : `${apiBase}/api/v1/search`;
      const res = await fetch(`${searchEndpoint}?${buildSearchQueryParams(liveMeta.nextCursor)}`, {
        headers: { 'X-Requested-With': 'fetch' },
        signal: controller.signal,
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: DiscoverySearchResponseDto;
        meta?: PaginationMeta;
      };
      if (json.success && json.data) {
        const nextPage = json.data.outlets.map(toKitchenOutletFromApi);
        setLiveResults((prev) => [...(prev ?? []), ...nextPage]);
        setLiveMeta(json.meta ?? null);
      }
    } catch {
      // Keep current results visible cleanly on network hiccup or timeout
    } finally {
      clearTimeout(timeoutId);
    }
  }, [configuredApiBase, liveMeta, buildSearchQueryParams]);

  const handleSubmitSearch = useCallback(
    (queryOverride?: string) => {
      const term = (queryOverride ?? searchQuery).trim();
      if (!term) {
        return;
      }
      setRecentSearches((prev) => {
        const next = [
          term,
          ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase()),
        ].slice(0, 5);
        writeStoredStringList(RECENT_SEARCHES_KEY, next);
        return next;
      });
    },
    [searchQuery],
  );

  const handleClearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    writeStoredStringList(RECENT_SEARCHES_KEY, []);
  }, []);

  const handleToggleSaveKitchen = useCallback((kitchenKey: string) => {
    setSavedKitchenKeys((prev) => {
      const next = prev.includes(kitchenKey)
        ? prev.filter((item) => item !== kitchenKey)
        : [...prev, kitchenKey];
      writeStoredStringList(SAVED_KITCHENS_KEY, next);
      return next;
    });
  }, []);

  const handleSelectCategory = useCallback((category: CuratedDiscoveryCategoryDef | null) => {
    setOfflinePageLimit(DEFAULT_OFFLINE_PAGE_SIZE);
    if (!category) {
      setActiveCategorySlug(null);
      setSearchQuery('');
      setVegOnly(false);
      setMaxEtaMinutes(null);
      return;
    }
    setActiveCategorySlug(category.slug);
    setSearchQuery(category.query ?? '');
    setVegOnly(category.dietary === 'PURE_VEG');
    setMaxEtaMinutes(category.maxEtaMinutes ?? null);
  }, []);

  const handleDetectGpsZone = useCallback(
    (
      zone: Exclude<KolkataZoneId, 'all'>,
      nextPerm: LocationPermissionState,
      localityLabel: string,
    ) => {
      setSelectedZone(zone);
      setLocationPermissionState(nextPerm);
      if (authSession?.tokens.accessToken) {
        void apiRequest('/customer/profile', {
          method: 'PATCH',
          token: authSession.tokens.accessToken,
          body: {
            savedDeliveryZoneId: zone,
            locationPermissionState: nextPerm,
            lastKnownLocalityLabel: localityLabel,
          },
        }).catch(() => {});
      }
    },
    [authSession],
  );

  const handleLoadingSplashFinished = useCallback(() => {
    setIsInitialLoading(false);
    // After 3s loading finishes, automatically show the Location Permission / Saved Address Sheet (Pic 1)
    setLocationSheetOpen(true);
  }, []);

  const applyDetectedLiveLocation = useCallback(
    (detected: DetectedLiveLocation) => {
      setDetectedGpsLocation(detected);
      setActiveAddressId(null);
      writeStoredActiveAddressId(null);
      setLocationPermissionState('granted');
      setGpsLocationError(null);
      setSheetAddressError(null);
      const nextZone: Exclude<KolkataZoneId, 'all'> = detected.coverage.nearestZoneId;
      setSelectedZone(detected.coverage.isCovered ? nextZone : 'all');
      setSelectedQuoteLocationId(nextZone);
      if (authSession?.tokens.accessToken) {
        void apiRequest('/customer/profile', {
          method: 'PATCH',
          token: authSession.tokens.accessToken,
          body: {
            savedDeliveryZoneId: nextZone,
            locationPermissionState: 'granted',
            lastKnownLocalityLabel: detected.properLocation,
          },
        }).catch(() => {});
      }
    },
    [authSession?.tokens.accessToken],
  );

  const handleEnableLocationFromSheet = useCallback(async () => {
    setDetectingGps(true);
    setSheetAddressError(null);
    setGpsLocationError(null);
    try {
      const detected = await detectLiveUserLocation();
      applyDetectedLiveLocation(detected);
      setLocationSheetOpen(false);
      setTimeout(() => {
        setCornerOutletOpen(true);
      }, 80);
    } catch (error) {
      setLocationPermissionState('denied');
      setSheetAddressError(
        error instanceof Error
          ? error.message
          : 'Unable to access GPS location. Please choose or add your proper address below.',
      );
    } finally {
      setDetectingGps(false);
    }
  }, [applyDetectedLiveLocation]);

  const activeSavedAddress = useMemo(
    () =>
      savedAddresses.find((item) => item.addressId === activeAddressId) ??
      savedAddresses[0] ??
      null,
    [savedAddresses, activeAddressId],
  );

  const handleSelectSavedAddressFromSheet = useCallback(
    (address: SavedAddressView) => {
      const targetZone = address.zoneId ?? 'salt-lake';
      setDetectedGpsLocation(null);
      setGpsLocationError(null);
      setActiveAddressId(address.addressId);
      writeStoredActiveAddressId(address.addressId);
      setSelectedZone(targetZone);
      setSelectedQuoteLocationId(targetZone);
      setLocationPermissionState('granted');
      setSheetAddressError(null);
      setLocationSheetOpen(false);

      if (HAS_CONFIGURED_API && authSession?.tokens.accessToken) {
        void apiRequest<{ address: SavedAddressView }>(
          `/addresses/${encodeURIComponent(address.addressId)}/select`,
          {
            method: 'POST',
            token: authSession.tokens.accessToken,
          },
        )
          .then((res) => {
            if (res.address) {
              setSavedAddresses((prev) =>
                sortAddressesBySelectionHistory(
                  prev.map((item) =>
                    item.addressId === res.address.addressId ? res.address : item,
                  ),
                ),
              );
            }
          })
          .catch(() => {});
      } else {
        const nowIso = new Date().toISOString();
        setSavedAddresses((prev) => {
          const updated = sortAddressesBySelectionHistory(
            prev.map((item) =>
              item.addressId === address.addressId
                ? {
                    ...item,
                    selectionCount: (item.selectionCount ?? 0) + 1,
                    lastSelectedAt: nowIso,
                    updatedAt: nowIso,
                  }
                : item,
            ),
          );
          writeStoredSavedAddresses(updated);
          return updated;
        });
      }

      setTimeout(() => {
        setCornerOutletOpen(true);
      }, 80);
    },
    [authSession?.tokens.accessToken],
  );

  const handleSaveNewAddressFromSheet = useCallback(
    async (payload: CreateSavedAddressPayload): Promise<boolean> => {
      setSheetAddressError(null);
      if (HAS_CONFIGURED_API && !authSession?.tokens.accessToken) {
        setSheetAddressError(
          'Please sign in to save your delivery address to your database account history.',
        );
        return false;
      }

      setSavingSheetAddress(true);
      try {
        if (HAS_CONFIGURED_API && authSession?.tokens.accessToken) {
          const created = await apiRequest<{ address: SavedAddressView }>('/addresses', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: {
              label: payload.label,
              customLabel: payload.customLabel ?? null,
              recipientName: payload.recipientName,
              streetAddress: payload.streetAddress,
              landmark: payload.landmark,
              locality: payload.locality,
              city: 'Kolkata',
              postalCode: payload.postalCode,
              zoneId: payload.zoneId,
              coordinates: getZoneCoordinates(payload.zoneId),
              isDefault: savedAddresses.length === 0,
            },
          });

          const selected = await apiRequest<{ address: SavedAddressView }>(
            `/addresses/${encodeURIComponent(created.address.addressId)}/select`,
            {
              method: 'POST',
              token: authSession.tokens.accessToken,
            },
          ).catch(() => created);

          const finalAddr = selected.address;
          setDetectedGpsLocation(null);
          setGpsLocationError(null);
          setSavedAddresses((prev) => sortAddressesBySelectionHistory([finalAddr, ...prev]));
          setActiveAddressId(finalAddr.addressId);
          writeStoredActiveAddressId(finalAddr.addressId);
          setSelectedZone(payload.zoneId);
          setSelectedQuoteLocationId(payload.zoneId);
          setLocationPermissionState('granted');
          setLocationSheetOpen(false);
          setTimeout(() => {
            setCornerOutletOpen(true);
          }, 80);
          return true;
        }

        const nowIso = new Date().toISOString();
        const localAddr: SavedAddressView = {
          addressId: `local_${Date.now()}`,
          userId: authSession?.user.id ?? 'guest',
          label: payload.label,
          customLabel: payload.customLabel ?? null,
          recipientName: payload.recipientName,
          contactPhoneMasked: null,
          streetAddress: payload.streetAddress,
          landmark: payload.landmark,
          locality: payload.locality,
          city: 'Kolkata',
          postalCode: payload.postalCode,
          zoneId: payload.zoneId,
          deliveryInstructions: null,
          location: { type: 'Point', coordinates: getZoneCoordinates(payload.zoneId) },
          isDefault: savedAddresses.length === 0,
          selectionCount: 1,
          lastSelectedAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextList = sortAddressesBySelectionHistory([localAddr, ...savedAddresses]);
        setDetectedGpsLocation(null);
        setGpsLocationError(null);
        setSavedAddresses(nextList);
        writeStoredSavedAddresses(nextList);
        setActiveAddressId(localAddr.addressId);
        writeStoredActiveAddressId(localAddr.addressId);
        setSelectedZone(payload.zoneId);
        setSelectedQuoteLocationId(payload.zoneId);
        setLocationPermissionState('granted');
        setLocationSheetOpen(false);
        setTimeout(() => {
          setCornerOutletOpen(true);
        }, 80);
        return true;
      } catch (err) {
        setSheetAddressError(err instanceof Error ? err.message : 'Unable to save address.');
        return false;
      } finally {
        setSavingSheetAddress(false);
      }
    },
    [authSession?.tokens.accessToken, authSession?.user.id, savedAddresses],
  );

  const handleUseMyLocationFromCorner = useCallback(async () => {
    setDetectingGps(true);
    setGpsLocationError(null);
    try {
      const detected = await detectLiveUserLocation();
      applyDetectedLiveLocation(detected);
      setCornerOutletOpen(false);
    } catch (error) {
      setLocationPermissionState('denied');
      setGpsLocationError(
        error instanceof Error
          ? error.message
          : 'Unable to detect GPS location. Choose Select manually to enter your proper address.',
      );
    } finally {
      setDetectingGps(false);
    }
  }, [applyDetectedLiveLocation]);

  const handleSelectManuallyFromCorner = useCallback(() => {
    setCornerOutletOpen(false);
    setLocationSheetOpen(true);
  }, []);

  const selectedZoneLabel = useMemo(() => {
    return KOLKATA_ZONE_OPTIONS.find((item) => item.id === selectedZone)?.label ?? 'All Kolkata';
  }, [selectedZone]);

  const headerZoneLabel = detectedGpsLocation
    ? detectedGpsLocation.properLocation
    : activeSavedAddress
      ? `${getSavedAddressDisplayTitle(activeSavedAddress)} · ${activeSavedAddress.streetAddress}, ${activeSavedAddress.locality}`
      : 'Select delivery address';
  const headerAddressTitle = detectedGpsLocation
    ? detectedGpsLocation.properLocation
    : activeSavedAddress
      ? `${getSavedAddressDisplayTitle(activeSavedAddress)}: ${formatFullSavedAddress(activeSavedAddress)}`
      : undefined;

  const { visibleKitchens, totalMatchedCount, hasMore, matchedDishes } = useMemo(() => {
    if (liveResults !== null) {
      const filteredLive = savedOnly
        ? liveResults.filter((item) => savedKitchenKeys.includes(item.key))
        : liveResults;
      return {
        visibleKitchens: filteredLive,
        totalMatchedCount: liveMeta?.totalCount ?? filteredLive.length,
        hasMore: Boolean(liveMeta?.hasMore),
        matchedDishes: liveDishes ?? [],
      };
    }

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filtered = VERIFIED_KOLKATA_KITCHENS.filter((kitchen) => {
      if (selectedZone !== 'all' && !kitchen.zones.includes(selectedZone)) {
        return false;
      }
      if (vegOnly && !kitchen.isPureVeg) {
        return false;
      }
      if (openNowOnly && !kitchen.isOpenNow) {
        return false;
      }
      if (savedOnly && !savedKitchenKeys.includes(kitchen.key)) {
        return false;
      }
      if (maxEtaMinutes !== null && kitchen.etaMinValue > maxEtaMinutes) {
        return false;
      }
      if (maxPricePaise !== null && kitchen.minPricePaise > maxPricePaise) {
        return false;
      }
      if (normalizedQuery) {
        const dishHit = (kitchen.matchedDishes ?? []).some((d) =>
          `${d.title} ${d.description}`.toLowerCase().includes(normalizedQuery),
        );
        if (!kitchen.searchText.includes(normalizedQuery) && !dishHit) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'eta':
          return a.etaMinValue - b.etaMinValue;
        case 'price_asc':
          return a.minPricePaise - b.minPricePaise;
        case 'price_desc':
          return b.minPricePaise - a.minPricePaise;
        case 'distance':
        case 'relevance':
        default:
          return Number(b.isOpenNow) - Number(a.isOpenNow) || a.etaMinValue - b.etaMinValue;
      }
    });

    const dishes: DiscoveryDishMatchDto[] = [];
    for (const kitchen of sorted) {
      for (const dish of kitchen.matchedDishes ?? []) {
        if (vegOnly && dish.dietaryType !== 'PURE_VEG') {
          continue;
        }
        if (maxPricePaise !== null && dish.pricePaise > maxPricePaise) {
          continue;
        }
        if (
          normalizedQuery &&
          !`${dish.title} ${dish.description} ${dish.brandName}`
            .toLowerCase()
            .includes(normalizedQuery)
        ) {
          continue;
        }
        if (normalizedQuery || vegOnly || maxPricePaise !== null) {
          dishes.push(dish);
        }
      }
    }

    return {
      visibleKitchens: sorted.slice(0, offlinePageLimit),
      totalMatchedCount: sorted.length,
      hasMore: sorted.length > offlinePageLimit,
      matchedDishes: dishes,
    };
  }, [
    liveResults,
    liveMeta,
    liveDishes,
    searchQuery,
    selectedZone,
    vegOnly,
    openNowOnly,
    savedOnly,
    savedKitchenKeys,
    maxEtaMinutes,
    maxPricePaise,
    sortBy,
    offlinePageLimit,
  ]);

  const signedInFirstName = authSession?.user.name
    ? (authSession.user.name.split(' ')[0] ?? 'Account')
    : null;

  const isLiveCartMode = HAS_CONFIGURED_API && Boolean(authSession?.tokens.accessToken);

  useEffect(() => {
    if (!HAS_CONFIGURED_API) {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    void apiRequest<{ coupons: PublicCouponSummaryDto[] }>('/coupons/available', {
      signal: controller.signal,
    })
      .then((res) => {
        if (!cancelled && Array.isArray(res.coupons) && res.coupons.length > 0) {
          setAvailableCoupons(res.coupons);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!isLiveCartMode) {
      writeStoredPreviewCart(cart);
    }
  }, [cart, isLiveCartMode]);

  useEffect(() => {
    if (!isLiveCartMode) {
      writeStoredPreviewOrders(previewOrderBundles);
    }
  }, [previewOrderBundles, isLiveCartMode]);

  useEffect(() => {
    if (!isLiveCartMode) {
      writeStoredPreviewComplaints(previewComplaints);
    }
  }, [previewComplaints, isLiveCartMode]);

  const loadCustomerComplaints = useCallback(
    async (ordersList?: readonly OrderDto[], signal?: AbortSignal) => {
      if (!isLiveCartMode || !authSession?.tokens.accessToken) {
        return;
      }
      const orderLookup = new Map((ordersList ?? liveOrders).map((o) => [o.orderId, o]));
      try {
        const [ticketsRes, safetyRes] = await Promise.all([
          apiRequest<{ tickets: SupportTicketDto[] }>('/support/tickets', {
            token: authSession.tokens.accessToken,
            signal,
          }).catch(() => ({ tickets: [] as SupportTicketDto[] })),
          apiRequest<{ complaints: FoodSafetyComplaintDto[] }>('/support/customer/complaints', {
            token: authSession.tokens.accessToken,
            signal,
          }).catch(() => ({ complaints: [] as FoodSafetyComplaintDto[] })),
        ]);
        const fromTickets: OrderComplaintSummary[] = (ticketsRes.tickets ?? [])
          .filter((t) => Boolean(t.orderId))
          .map((t) => {
            const ord = t.orderId ? orderLookup.get(t.orderId) : undefined;
            return {
              id: t.ticketId,
              orderId: t.orderId ?? '',
              orderNumber: ord?.orderNumber ?? t.orderId ?? 'Order',
              outletId: t.outletId ?? ord?.outletId ?? '',
              brandName: ord?.brandName ?? 'Bhojora Kitchen',
              kind: 'SUPPORT_TICKET',
              category: t.category,
              subject: t.subject,
              description: t.description,
              status: t.status,
              priority: t.priority,
              createdAt: t.createdAt,
            };
          });
        const fromSafety: OrderComplaintSummary[] = (safetyRes.complaints ?? []).map((c) => {
          const ord = orderLookup.get(c.orderId);
          return {
            id: c.complaintId,
            orderId: c.orderId,
            orderNumber: ord?.orderNumber ?? c.orderId,
            outletId: c.outletId,
            brandName: ord?.brandName ?? 'Bhojora Kitchen',
            kind: 'SAFETY_ALLEGATION',
            category: 'FOOD_SAFETY',
            safetyCategory: c.category,
            subject: `Food Safety (${c.category.replace(/_/g, ' ')})`,
            description: c.description,
            status: c.status,
            priority: c.severity,
            createdAt: c.createdAt,
          };
        });
        const merged = [...fromSafety, ...fromTickets].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
        );
        setLiveComplaints(merged);
      } catch {
        // Non-blocking complaint history sync
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken, liveOrders],
  );

  const loadOrderTracking = useCallback(
    async (orderId: string) => {
      if (!isLiveCartMode || !authSession?.tokens.accessToken) {
        return;
      }
      try {
        const tracking = await apiRequest<OrderTrackingDto>(
          `/orders/${encodeURIComponent(orderId)}/tracking`,
          { token: authSession.tokens.accessToken },
        );
        setLiveTracking(tracking);
        setOrdersErrorMessage(null);
      } catch (err) {
        setOrdersErrorMessage(
          err instanceof Error ? err.message : 'Unable to refresh order tracking.',
        );
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken],
  );

  const loadOrdersList = useCallback(
    async (preferredOrderId?: string) => {
      if (!isLiveCartMode || !authSession?.tokens.accessToken) {
        return;
      }
      setOrdersLoading(true);
      try {
        const res = await apiRequest<OrderListResponseDto>('/orders', {
          token: authSession.tokens.accessToken,
        });
        setLiveOrders(res.orders);
        const targetId =
          preferredOrderId ??
          (selectedOrderId && res.orders.some((o) => o.orderId === selectedOrderId)
            ? selectedOrderId
            : (res.orders[0]?.orderId ?? null));
        setSelectedOrderId(targetId);
        if (targetId) {
          await loadOrderTracking(targetId);
        } else {
          setLiveTracking(null);
        }
        void loadCustomerComplaints(res.orders);
      } catch (err) {
        setOrdersErrorMessage(err instanceof Error ? err.message : 'Unable to load orders.');
      } finally {
        setOrdersLoading(false);
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken, selectedOrderId, loadOrderTracking],
  );

  useEffect(() => {
    const token = authSession?.tokens.accessToken;
    if (!HAS_CONFIGURED_API || !token) {
      if (HAS_CONFIGURED_API && !token) {
        setSavedAddresses([]);
        setActiveAddressId(null);
        setLiveComplaints([]);
      }
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    void apiRequest<{ cart: CartDto }>('/cart', { token, signal: controller.signal })
      .then((res) => {
        if (!cancelled && res.cart) {
          setCart(res.cart);
        }
      })
      .catch(() => {});
    void apiRequest<OrderListResponseDto>('/orders', { token, signal: controller.signal })
      .then((res) => {
        if (!cancelled && Array.isArray(res.orders)) {
          setLiveOrders(res.orders);
        }
      })
      .catch(() => {});
    void apiRequest<{ addresses: SavedAddressView[] }>('/addresses', {
      token,
      signal: controller.signal,
    })
      .then((res) => {
        if (!cancelled && Array.isArray(res.addresses)) {
          const sorted = sortAddressesBySelectionHistory(res.addresses);
          setSavedAddresses(sorted);
          const top = sorted[0] ?? null;
          if (top) {
            setActiveAddressId((prev) =>
              prev && sorted.some((item) => item.addressId === prev) ? prev : top.addressId,
            );
            if (top.zoneId) {
              setSelectedZone(top.zoneId);
              setSelectedQuoteLocationId(top.zoneId);
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authSession?.tokens.accessToken]);

  const computeQuoteForState = useCallback(
    async (
      acceptPriceChanges = false,
      overrides?: {
        cartSnapshot?: CartDto;
        locationId?: Exclude<KolkataZoneId, 'all'>;
        couponCode?: string;
        nextTipPaise?: number;
      },
    ) => {
      const targetCart = overrides?.cartSnapshot ?? cart;
      const locId = overrides?.locationId ?? selectedQuoteLocationId;
      const code = overrides?.couponCode ?? appliedCouponCode;
      const nextTip = overrides?.nextTipPaise ?? tipPaise;

      if (!targetCart.outletId || targetCart.items.length === 0) {
        setQuote(null);
        setQuoteError(null);
        return;
      }

      if (isLiveCartMode && authSession?.tokens.accessToken) {
        const loc =
          KOLKATA_QUOTE_LOCATIONS.find((l) => l.id === locId) ?? KOLKATA_QUOTE_LOCATIONS[0]!;
        setQuoteLoading(true);
        setQuoteError(null);
        try {
          const res = await apiRequest<{ quote: CheckoutQuoteDto }>('/checkout/quote', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: {
              coordinates: [...loc.coordinates],
              couponCode: code.trim() ? code.trim().toUpperCase() : null,
              tipPaise: nextTip,
              acceptPriceChanges,
            },
          });
          setQuote(res.quote);
          if (acceptPriceChanges) {
            const refreshedCart = await apiRequest<{ cart: CartDto }>('/cart', {
              token: authSession.tokens.accessToken,
            });
            setCart(refreshedCart.cart);
          }
        } catch (err) {
          setQuoteError(err instanceof Error ? err.message : 'Unable to generate checkout quote.');
        } finally {
          setQuoteLoading(false);
        }
        return;
      }

      const matchedKitchen =
        liveResults?.find((k) => k.key === targetCart.outletId) ??
        VERIFIED_KOLKATA_KITCHENS.find((k) => k.key === targetCart.outletId);
      const preview = buildPreviewCheckoutQuote({
        cart: targetCart,
        kitchen: matchedKitchen,
        locationId: locId,
        couponCode: code,
        tipPaise: nextTip,
      });
      setQuoteError(preview.couponError);
      setQuote(preview.quote);
    },
    [
      cart,
      selectedQuoteLocationId,
      appliedCouponCode,
      tipPaise,
      isLiveCartMode,
      authSession?.tokens.accessToken,
      liveResults,
    ],
  );

  const handleOpenCartModal = useCallback(() => {
    setCartModalOpen(true);
    if (cart.items.length > 0) {
      void computeQuoteForState(false);
    }
  }, [cart.items.length, computeQuoteForState]);

  const handleAddToCart = useCallback(
    async (params: {
      kitchen: KitchenOutlet;
      item: MenuItemDto;
      selectedVariants: CartVariantSelectionDto[];
      selectedAddons: CartAddonSelectionDto[];
      replaceOutlet: boolean;
    }): Promise<'ADDED' | 'CONFLICT'> => {
      const { kitchen, item, selectedVariants, selectedAddons, replaceOutlet } = params;

      if (isLiveCartMode && authSession?.tokens.accessToken) {
        try {
          const res = await apiRequest<{ cart: CartDto }>('/cart/items', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: {
              outletId: kitchen.key,
              menuItemId: item.itemId,
              quantity: 1,
              replaceOutlet,
              selectedVariants: selectedVariants.map((v) => ({
                groupId: v.groupId,
                optionId: v.optionId,
              })),
              selectedAddons: selectedAddons.map((a) => ({
                groupId: a.groupId,
                optionId: a.optionId,
              })),
            },
          });
          setCart(res.cart);
          if (replaceOutlet) {
            setAppliedCouponCode('');
            setCouponInput('');
          }
          if (cartModalOpen) {
            void computeQuoteForState(false, {
              cartSnapshot: res.cart,
              couponCode: replaceOutlet ? '' : appliedCouponCode,
            });
          }
          return 'ADDED';
        } catch (err) {
          const errObj =
            typeof err === 'object' && err !== null
              ? (err as { status?: number; code?: string; message?: string })
              : null;
          if (
            errObj &&
            (errObj.status === 409 ||
              errObj.code === 'SINGLE_OUTLET_CONFLICT' ||
              errObj.code === 'CONFLICT')
          ) {
            if (
              errObj.code === 'SINGLE_OUTLET_CONFLICT' ||
              (typeof errObj.message === 'string' &&
                errObj.message.toLowerCase().includes('another outlet'))
            ) {
              return 'CONFLICT';
            }
          }
          throw err;
        }
      }

      const next = applyPreviewCartAddition({
        current: cart,
        kitchen,
        item,
        variants: selectedVariants,
        addons: selectedAddons,
        quantity: 1,
        replaceOutlet,
      });
      if (!next.ok) {
        return 'CONFLICT';
      }
      setCart(next.cart);
      if (replaceOutlet) {
        setAppliedCouponCode('');
        setCouponInput('');
      }
      if (cartModalOpen) {
        void computeQuoteForState(false, {
          cartSnapshot: next.cart,
          couponCode: replaceOutlet ? '' : appliedCouponCode,
        });
      }
      return 'ADDED';
    },
    [
      isLiveCartMode,
      authSession?.tokens.accessToken,
      cart,
      cartModalOpen,
      appliedCouponCode,
      computeQuoteForState,
    ],
  );

  const handleUpdateCartItemQty = useCallback(
    async (cartItemId: string, nextQty: number) => {
      if (isLiveCartMode && authSession?.tokens.accessToken) {
        try {
          const res =
            nextQty <= 0
              ? await apiRequest<{ cart: CartDto }>(
                  `/cart/items/${encodeURIComponent(cartItemId)}`,
                  {
                    method: 'DELETE',
                    token: authSession.tokens.accessToken,
                  },
                )
              : await apiRequest<{ cart: CartDto }>(
                  `/cart/items/${encodeURIComponent(cartItemId)}`,
                  {
                    method: 'PATCH',
                    token: authSession.tokens.accessToken,
                    body: { quantity: nextQty },
                  },
                );
          setCart(res.cart);
          void computeQuoteForState(false, { cartSnapshot: res.cart });
        } catch (err) {
          setQuoteError(err instanceof Error ? err.message : 'Unable to update cart item.');
        }
        return;
      }

      const updatedItems = cart.items
        .map((line) => {
          if (line.cartItemId !== cartItemId) {
            return line;
          }
          if (nextQty <= 0) {
            return { ...line, quantity: 0, lineTotalPaise: 0 };
          }
          const clamped = Math.min(20, nextQty);
          return {
            ...line,
            quantity: clamped,
            lineTotalPaise: line.effectiveUnitPricePaise * clamped,
            formattedLineTotalInr: formatInrFromPaise(line.effectiveUnitPricePaise * clamped),
          };
        })
        .filter((line) => line.quantity > 0);
      const next = recalculatePreviewCartTotals({ ...cart, items: updatedItems }).cart;
      setCart(next);
      void computeQuoteForState(false, { cartSnapshot: next });
    },
    [isLiveCartMode, authSession?.tokens.accessToken, cart, computeQuoteForState],
  );

  const handleClearCart = useCallback(async () => {
    if (isLiveCartMode && authSession?.tokens.accessToken) {
      try {
        const res = await apiRequest<{ cart: CartDto }>('/cart', {
          method: 'DELETE',
          token: authSession.tokens.accessToken,
        });
        setCart(res.cart);
      } catch {
        setCart(createEmptyCart());
      }
    } else {
      setCart(createEmptyCart());
    }
    setQuote(null);
    setQuoteError(null);
    setAppliedCouponCode('');
    setCouponInput('');
    setTipPaise(0);
  }, [isLiveCartMode, authSession?.tokens.accessToken]);

  const handleSelectQuoteLocation = useCallback(
    (locId: Exclude<KolkataZoneId, 'all'>) => {
      setSelectedQuoteLocationId(locId);
      void computeQuoteForState(false, { locationId: locId });
    },
    [computeQuoteForState],
  );

  const handleApplyCoupon = useCallback(
    (rawCode: string) => {
      const trimmed = rawCode.trim().toUpperCase();
      setCouponInput(trimmed);
      setAppliedCouponCode(trimmed);
      void computeQuoteForState(false, { couponCode: trimmed });
    },
    [computeQuoteForState],
  );

  const handleChangeTipPaise = useCallback(
    (nextTip: number) => {
      setTipPaise(nextTip);
      void computeQuoteForState(false, { nextTipPaise: nextTip });
    },
    [computeQuoteForState],
  );

  const displayedOrders = useMemo(
    () => (isLiveCartMode ? liveOrders : previewOrderBundles.map((b) => b.order)),
    [isLiveCartMode, liveOrders, previewOrderBundles],
  );

  const activeOrderCount = useMemo(
    () =>
      displayedOrders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length,
    [displayedOrders],
  );

  const activePreviewBundle = useMemo(() => {
    if (isLiveCartMode || previewOrderBundles.length === 0) {
      return null;
    }
    return (
      previewOrderBundles.find((b) => b.order.orderId === selectedOrderId) ??
      previewOrderBundles[0]!
    );
  }, [isLiveCartMode, previewOrderBundles, selectedOrderId]);

  const activeTrackingDto: OrderTrackingDto | null = useMemo(() => {
    if (isLiveCartMode) {
      return liveTracking;
    }
    return activePreviewBundle
      ? buildPreviewTracking(activePreviewBundle.order, activePreviewBundle.events)
      : null;
  }, [isLiveCartMode, liveTracking, activePreviewBundle]);

  const activeOrderEvents: readonly OrderEventDto[] = useMemo(() => {
    if (isLiveCartMode) {
      return liveTracking?.events ?? [];
    }
    return activePreviewBundle?.events ?? [];
  }, [isLiveCartMode, liveTracking, activePreviewBundle]);

  const handleOpenOrdersModal = useCallback(() => {
    setOrdersStatusMessage(null);
    setOrdersErrorMessage(null);
    setOrdersModalOpen(true);
    if (isLiveCartMode) {
      void loadOrdersList();
    } else if (!selectedOrderId && previewOrderBundles.length > 0) {
      setSelectedOrderId(previewOrderBundles[0]!.order.orderId);
    }
  }, [isLiveCartMode, loadOrdersList, selectedOrderId, previewOrderBundles]);

  const handlePlaceOrder = useCallback(
    async (specialInstructions: string) => {
      if (!quote || cart.items.length === 0) {
        return;
      }
      setPlacingOrder(true);
      setOrderError(null);
      try {
        if (isLiveCartMode && authSession?.tokens.accessToken) {
          const paymentRes = await apiRequest<{ payment: PaymentAttemptDto }>('/payments/create', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            headers: {
              'Idempotency-Key': createClientIdempotencyKey('pay'),
            },
            body: {
              quoteId: quote.quoteId,
              provider: 'SANDBOX_RAZORPAY',
              method: 'UPI',
              upiHandleHint: 'bhojora@okaxis',
              sandboxScenario: 'AUTO_CAPTURE',
            },
          });

          const verifiedRes = await apiRequest<{ payment: PaymentAttemptDto }>('/payments/verify', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: { paymentId: paymentRes.payment.paymentId },
          });

          const orderRes = await apiRequest<CreateOrderResultDto>('/orders', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            headers: {
              'Idempotency-Key': createClientIdempotencyKey('ord'),
            },
            body: {
              quoteId: quote.quoteId,
              paymentId: verifiedRes.payment.paymentId,
              ...(specialInstructions.trim()
                ? { specialInstructions: specialInstructions.trim() }
                : {}),
            },
          });

          setCart(createEmptyCart());
          setQuote(null);
          setAppliedCouponCode('');
          setCouponInput('');
          setTipPaise(0);
          setCartModalOpen(false);
          setSelectedOrderId(orderRes.order.orderId);
          setOrdersStatusMessage(
            `Order ${orderRes.order.orderNumber} placed and confirmed (${orderRes.order.formattedTotalPayableInr}).`,
          );
          setOrdersModalOpen(true);
          await loadOrdersList(orderRes.order.orderId);
          return;
        }

        const bundle = buildPreviewOrderBundle({ cart, quote, specialInstructions });
        setPreviewOrderBundles((prev) => [bundle, ...prev]);
        setCart(createEmptyCart());
        setQuote(null);
        setAppliedCouponCode('');
        setCouponInput('');
        setTipPaise(0);
        setCartModalOpen(false);
        setSelectedOrderId(bundle.order.orderId);
        setOrdersErrorMessage(null);
        setOrdersStatusMessage(
          `Order ${bundle.order.orderNumber} placed & confirmed (${bundle.order.formattedTotalPayableInr}).`,
        );
        setOrdersModalOpen(true);
      } catch (err) {
        setOrderError(err instanceof Error ? err.message : 'Unable to place order.');
      } finally {
        setPlacingOrder(false);
      }
    },
    [quote, cart, isLiveCartMode, authSession?.tokens.accessToken, loadOrdersList],
  );

  const handleSelectOrder = useCallback(
    (orderId: string) => {
      setSelectedOrderId(orderId);
      setOrdersStatusMessage(null);
      setOrdersErrorMessage(null);
      if (isLiveCartMode) {
        void loadOrderTracking(orderId);
      }
    },
    [isLiveCartMode, loadOrderTracking],
  );

  const handleCancelOrder = useCallback(
    async (orderId: string, reasonCode: OrderCancelReason, note: string) => {
      setCancellingOrder(true);
      setOrdersErrorMessage(null);
      setOrdersStatusMessage(null);
      try {
        if (isLiveCartMode && authSession?.tokens.accessToken) {
          const res = await apiRequest<{ order: OrderDto; events: OrderEventDto[] }>(
            `/orders/${encodeURIComponent(orderId)}/cancel`,
            {
              method: 'POST',
              token: authSession.tokens.accessToken,
              body: {
                reasonCode,
                ...(note.trim() ? { note: note.trim() } : {}),
              },
            },
          );
          setLiveOrders((prev) => prev.map((o) => (o.orderId === orderId ? res.order : o)));
          setOrdersStatusMessage(
            `Order ${res.order.orderNumber} cancelled (${res.order.cancellation?.refundStatus ?? 'QUEUED_FULL_REFUND'}).`,
          );
          await loadOrderTracking(orderId);
          return;
        }

        const target = previewOrderBundles.find((b) => b.order.orderId === orderId);
        if (!target) {
          return;
        }
        const outcome = cancelPreviewOrderBundle(target, reasonCode, note);
        if (!outcome.ok) {
          setOrdersErrorMessage(outcome.message);
          return;
        }
        setPreviewOrderBundles((prev) =>
          prev.map((b) => (b.order.orderId === orderId ? outcome.bundle : b)),
        );
        setOrdersStatusMessage(
          `Order ${outcome.bundle.order.orderNumber} cancelled (${outcome.bundle.order.cancellation?.refundStatus ?? 'NOT_REQUIRED'}).`,
        );
      } catch (err) {
        setOrdersErrorMessage(err instanceof Error ? err.message : 'Unable to cancel order.');
      } finally {
        setCancellingOrder(false);
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken, loadOrderTracking, previewOrderBundles],
  );

  const handleSimulatePreviewNextStep = useCallback((orderId: string) => {
    setOrdersErrorMessage(null);
    setPreviewOrderBundles((prev) =>
      prev.map((b) => (b.order.orderId === orderId ? advancePreviewOrderBundle(b) : b)),
    );
    setOrdersStatusMessage('Simulated kitchen/rider lifecycle stage update.');
  }, []);

  const handleReorderFromOrder = useCallback(
    (order: OrderDto) => {
      const matched = resolveKitchenForOrder(order, liveResults, VERIFIED_KOLKATA_KITCHENS);
      setOrdersModalOpen(false);
      setSelectedMenuKitchen(matched);
    },
    [liveResults],
  );

  const handleOpenRestaurantProfileFromOrder = useCallback(
    (order: OrderDto) => {
      const matched = resolveKitchenForOrder(order, liveResults, VERIFIED_KOLKATA_KITCHENS);
      setOrdersModalOpen(false);
      setSelectedProfileKitchen(matched);
    },
    [liveResults],
  );

  const displayedComplaints = useMemo(
    () => (isLiveCartMode ? liveComplaints : previewComplaints),
    [isLiveCartMode, liveComplaints, previewComplaints],
  );

  const handleSubmitOrderComplaint = useCallback(
    async (params: {
      order: OrderDto;
      category: SupportTicketCategory;
      safetyCategory?: SafetyComplaintCategory;
      subject?: string;
      description: string;
    }): Promise<boolean> => {
      const { order, category, safetyCategory, subject, description } = params;
      setSubmittingComplaint(true);
      setOrdersErrorMessage(null);
      try {
        if (isLiveCartMode && authSession?.tokens.accessToken) {
          const customerDisplayName = authSession.user.name || 'Verified Diner';
          if (category === 'FOOD_SAFETY' && order.status === 'DELIVERED') {
            const res = await apiRequest<{ complaint: FoodSafetyComplaintDto }>(
              '/support/complaints',
              {
                method: 'POST',
                token: authSession.tokens.accessToken,
                body: {
                  orderId: order.orderId,
                  category: safetyCategory ?? 'OTHER',
                  description,
                  customerDisplayName,
                },
              },
            );
            const c = res.complaint;
            const createdEntry: OrderComplaintSummary = {
              id: c.complaintId,
              orderId: c.orderId,
              orderNumber: order.orderNumber,
              outletId: c.outletId,
              brandName: order.brandName,
              kind: 'SAFETY_ALLEGATION',
              category: 'FOOD_SAFETY',
              safetyCategory: c.category,
              subject: `Food Safety (${c.category.replace(/_/g, ' ')})`,
              description: c.description,
              status: c.status,
              priority: c.severity,
              createdAt: c.createdAt,
            };
            setLiveComplaints((prev) => [createdEntry, ...prev]);
            setOrdersStatusMessage(
              `Safety allegation ${c.complaintId} recorded for ${order.orderNumber}.`,
            );
            return true;
          }

          const resolvedSubject =
            subject?.trim() ||
            `${ORDER_COMPLAINT_CATEGORY_LABELS[category]} — ${order.orderNumber} (${order.brandName})`;
          const res = await apiRequest<{ ticket: SupportTicketDto }>('/support/tickets', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: {
              category,
              subject: resolvedSubject.slice(0, 200),
              description,
              orderId: order.orderId,
              outletId: order.outletId,
              customerDisplayName,
            },
          });
          const t = res.ticket;
          const createdEntry: OrderComplaintSummary = {
            id: t.ticketId,
            orderId: t.orderId ?? order.orderId,
            orderNumber: order.orderNumber,
            outletId: t.outletId ?? order.outletId,
            brandName: order.brandName,
            kind: 'SUPPORT_TICKET',
            category: t.category,
            subject: t.subject,
            description: t.description,
            status: t.status,
            priority: t.priority,
            createdAt: t.createdAt,
          };
          setLiveComplaints((prev) => [createdEntry, ...prev]);
          setOrdersStatusMessage(
            `Support complaint ${t.ticketId} opened for ${order.orderNumber} (${t.priority}).`,
          );
          return true;
        }

        const previewEntry = buildPreviewOrderComplaint({
          order,
          category,
          safetyCategory,
          subject,
          description,
        });
        setPreviewComplaints((prev) => [previewEntry, ...prev]);
        setOrdersStatusMessage(
          `Complaint ${previewEntry.id} registered for ${order.orderNumber} (${previewEntry.priority}).`,
        );
        return true;
      } catch (err) {
        setOrdersErrorMessage(
          err instanceof Error ? err.message : 'Unable to submit order complaint.',
        );
        return false;
      } finally {
        setSubmittingComplaint(false);
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken, authSession?.user.name],
  );

  const handleSubmitOrderReview = useCallback(
    async (params: {
      order: OrderDto;
      foodRating: number;
      restaurantRating: number;
      deliveryRating: number;
      comment: string;
    }): Promise<boolean> => {
      const { order, foodRating, restaurantRating, deliveryRating, comment } = params;
      setOrdersErrorMessage(null);
      try {
        if (isLiveCartMode && authSession?.tokens.accessToken) {
          await apiRequest<{ review: OrderReviewDto }>('/support/reviews', {
            method: 'POST',
            token: authSession.tokens.accessToken,
            body: {
              orderId: order.orderId,
              foodRating,
              restaurantRating,
              deliveryRating,
              comment,
              customerDisplayName: authSession.user.name || 'Verified Diner',
            },
          });
        }
        setOrdersStatusMessage(`Thank you! Review recorded for ${order.orderNumber}.`);
        return true;
      } catch (err) {
        setOrdersErrorMessage(
          err instanceof Error ? err.message : 'Unable to submit verified order review.',
        );
        return false;
      }
    },
    [isLiveCartMode, authSession?.tokens.accessToken, authSession?.user.name],
  );

  // Native Android & Capacitor Polish
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    void initNativeStatusBar();
    prefetchLikelyCustomerDialogs();
  }, []);

  // Keep shareable discovery filters in the URL query string without polluting history
  useEffect(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (activeCategorySlug) params.set('cat', activeCategorySlug);
    if (vegOnly) params.set('veg', '1');
    if (openNowOnly) params.set('open', '1');
    if (viewMode === 'map') params.set('view', 'map');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [searchQuery, activeCategorySlug, vegOnly, openNowOnly, viewMode]);

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleCloseTopModal = useCallback(() => {
    if (selectedMenuKitchen) {
      setSelectedMenuKitchen(null);
    } else if (selectedProfileKitchen) {
      setSelectedProfileKitchen(null);
    } else if (cartModalOpen) {
      setCartModalOpen(false);
    } else if (ordersModalOpen) {
      setOrdersModalOpen(false);
    } else if (authModalOpen) {
      setAuthModalOpen(false);
    } else if (locationSheetOpen) {
      setLocationSheetOpen(false);
    } else if (cornerOutletOpen) {
      setCornerOutletOpen(false);
    }
  }, [
    selectedMenuKitchen,
    selectedProfileKitchen,
    cartModalOpen,
    ordersModalOpen,
    authModalOpen,
    locationSheetOpen,
    cornerOutletOpen,
  ]);

  useEffect(() => {
    const hasOpenModal = Boolean(
      selectedMenuKitchen ||
      selectedProfileKitchen ||
      cartModalOpen ||
      ordersModalOpen ||
      authModalOpen ||
      locationSheetOpen ||
      cornerOutletOpen,
    );

    return setupNativeBackButton(() => ({
      hasOpenModal,
      onCloseModal: handleCloseTopModal,
    }));
  }, [
    selectedMenuKitchen,
    selectedProfileKitchen,
    cartModalOpen,
    ordersModalOpen,
    authModalOpen,
    locationSheetOpen,
    cornerOutletOpen,
    handleCloseTopModal,
  ]);

  return (
    <>
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {isOffline && (
        <div
          role="alert"
          style={{
            backgroundColor: 'var(--terracotta, #8d352a)',
            color: '#ffffff',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            fontSize: '0.84rem',
            fontWeight: 600,
            position: 'sticky',
            top: 0,
            zIndex: 99999,
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          }}
        >
          <span>⚠️ No Internet Connection — Showing offline kitchen cache</span>
          <button
            type="button"
            onClick={() => {
              if (navigator.onLine) {
                setIsOffline(false);
                window.location.reload();
              }
            }}
            style={{
              background: '#ffffff',
              color: 'var(--terracotta, #8d352a)',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Retry ⟳
          </button>
        </div>
      )}

      <AppLoadingSplash isLoading={isInitialLoading} onFinished={handleLoadingSplashFinished} />

      <Header
        headerZoneLabel={headerZoneLabel}
        headerAddressTitle={headerAddressTitle}
        deliveryEtaText={
          cart.itemCount > 0
            ? detectedGpsLocation
              ? 'Delivering to current location'
              : 'Delivering to saved address'
            : detectedGpsLocation
              ? detectedGpsLocation.coverage.isCovered
                ? `Delivery in ${detectedGpsLocation.coverage.estimatedEtaLabel}`
                : 'Outside 15 km delivery range'
              : 'Delivery in 27 minutes'
        }
        signedInFirstName={signedInFirstName}
        cartItemCount={cart.itemCount}
        activeOrderCount={activeOrderCount}
        onOpenPilotInfo={() => setLocationSheetOpen(true)}
        onOpenLocationSheet={() => setLocationSheetOpen(true)}
        onToggleCornerOutlet={() => setCornerOutletOpen((prev) => !prev)}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onOpenCartModal={handleOpenCartModal}
        onOpenOrdersModal={handleOpenOrdersModal}
      />

      <CornerLocationOutletPopover
        open={cornerOutletOpen}
        currentZoneLabel={headerZoneLabel}
        currentAddressTitle={
          detectedGpsLocation
            ? 'Your Location'
            : activeSavedAddress
              ? getSavedAddressDisplayTitle(activeSavedAddress)
              : undefined
        }
        currentAddressSummary={
          detectedGpsLocation
            ? detectedGpsLocation.properLocation
            : activeSavedAddress
              ? formatFullSavedAddress(activeSavedAddress)
              : undefined
        }
        detectingLocation={detectingGps}
        locationError={gpsLocationError}
        onUseMyLocation={() => void handleUseMyLocationFromCorner()}
        onSelectManually={handleSelectManuallyFromCorner}
        onClose={() => setCornerOutletOpen(false)}
      />

      <main id="main-content" tabIndex={-1}>
        <HeroSection
          searchQuery={searchQuery}
          selectedZone={selectedZone}
          recentSearches={recentSearches}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setActiveCategorySlug(null);
          }}
          onSubmitSearch={handleSubmitSearch}
          onClearRecentSearches={handleClearRecentSearches}
          onSelectZone={(zone) => {
            setSelectedZone(zone);
            setOfflinePageLimit(DEFAULT_OFFLINE_PAGE_SIZE);
          }}
          onOpenPilotInfo={() => setLocationSheetOpen(true)}
        />

        <KitchenDiscovery
          kitchens={visibleKitchens}
          totalMatchedCount={totalMatchedCount}
          dishMatches={matchedDishes}
          selectedZoneLabel={selectedZoneLabel}
          activeCategorySlug={activeCategorySlug}
          vegOnly={vegOnly}
          openNowOnly={openNowOnly}
          savedOnly={savedOnly}
          savedKitchenKeys={savedKitchenKeys}
          maxEtaMinutes={maxEtaMinutes}
          maxPricePaise={maxPricePaise}
          sortBy={sortBy}
          viewMode={viewMode}
          hasMore={hasMore}
          loadingLive={loadingLive}
          liveSourceNotice={liveSourceNotice}
          onSelectCategory={handleSelectCategory}
          onToggleVegOnly={() => setVegOnly((prev) => !prev)}
          onToggleOpenNowOnly={() => setOpenNowOnly((prev) => !prev)}
          onToggleSavedOnly={() => setSavedOnly((prev) => !prev)}
          onToggleSaveKitchen={handleToggleSaveKitchen}
          onChangeMaxEta={setMaxEtaMinutes}
          onChangeMaxPrice={setMaxPricePaise}
          onChangeSortBy={setSortBy}
          onChangeViewMode={setViewMode}
          onLoadMore={() => {
            if (liveResults !== null) {
              void handleLoadMoreLive();
            } else {
              setOfflinePageLimit((prev) => prev + DEFAULT_OFFLINE_PAGE_SIZE);
            }
          }}
          onOpenProfile={(kitchen) =>
            runWithViewTransition(() => setSelectedProfileKitchen(kitchen))
          }
          onOpenMenu={(kitchen) => runWithViewTransition(() => setSelectedMenuKitchen(kitchen))}
        />

        <BengaliBanner
          inEnglish={bannerInEnglish}
          onToggleLanguage={() => setBannerInEnglish((prev) => !prev)}
        />

        <KolkataZonesSection
          selectedZone={selectedZone}
          liveUserLocation={detectedGpsLocation}
          onSelectZone={(zone) => {
            setSelectedZone(zone);
            setOfflinePageLimit(DEFAULT_OFFLINE_PAGE_SIZE);
          }}
          onOpenPilotDialog={() => setLocationSheetOpen(true)}
          onLocationDetected={applyDetectedLiveLocation}
          onDetectGpsZone={handleDetectGpsZone}
        />
      </main>

      {selectedProfileKitchen ? (
        <Suspense fallback={null}>
          <RestaurantProfileDialog
            kitchen={selectedProfileKitchen}
            onOpenMenu={(kitchen) => runWithViewTransition(() => setSelectedMenuKitchen(kitchen))}
            onClose={() => runWithViewTransition(() => setSelectedProfileKitchen(null))}
          />
        </Suspense>
      ) : null}

      {selectedMenuKitchen ? (
        <Suspense fallback={null}>
          <OutletMenuDialog
            kitchen={selectedMenuKitchen}
            activeCartCount={cart.itemCount}
            activeCartOutletName={cart.brandName ?? cart.outletName}
            activeCartOutletId={cart.outletId}
            onAddToCart={handleAddToCart}
            onOpenCart={() => {
              setSelectedMenuKitchen(null);
              handleOpenCartModal();
            }}
            onOpenProfile={(kitchen) => setSelectedProfileKitchen(kitchen)}
            onClose={() => setSelectedMenuKitchen(null)}
          />
        </Suspense>
      ) : null}

      <LocationPermissionSheet
        open={locationSheetOpen}
        addresses={savedAddresses}
        selectedAddressId={activeSavedAddress?.addressId ?? null}
        isAuthenticated={Boolean(authSession?.tokens.accessToken)}
        hasConfiguredApi={HAS_CONFIGURED_API}
        locationPermissionState={locationPermissionState}
        savingAddress={savingSheetAddress}
        addressError={sheetAddressError}
        defaultRecipientName={authSession?.user.name ?? 'Bhojora Customer'}
        onEnableLocation={() => void handleEnableLocationFromSheet()}
        onSelectAddress={handleSelectSavedAddressFromSheet}
        onSaveNewAddress={handleSaveNewAddressFromSheet}
        onOpenSignIn={() => {
          setLocationSheetOpen(false);
          setAuthModalOpen(true);
        }}
        onClose={() => setLocationSheetOpen(false)}
      />

      {authModalOpen ? (
        <Suspense fallback={null}>
          <AuthDialog
            open={authModalOpen}
            session={authSession}
            selectedZone={selectedZone}
            locationPermissionState={locationPermissionState}
            onSessionChange={setAuthSession}
            onSelectZone={setSelectedZone}
            onLocationPermissionChange={setLocationPermissionState}
            onAddressesChange={(next) => {
              const sorted = sortAddressesBySelectionHistory(next);
              setSavedAddresses(sorted);
              if (!HAS_CONFIGURED_API) {
                writeStoredSavedAddresses(sorted);
              }
            }}
            onClose={() => setAuthModalOpen(false)}
          />
        </Suspense>
      ) : null}

      {cartModalOpen ? (
        <Suspense fallback={null}>
          <CartCheckoutDialog
            open={cartModalOpen}
            cart={cart}
            quote={quote}
            availableCoupons={availableCoupons}
            selectedLocationId={selectedQuoteLocationId}
            activeSavedAddress={activeSavedAddress}
            couponInput={couponInput}
            tipPaise={tipPaise}
            quoteLoading={quoteLoading}
            quoteError={quoteError}
            placingOrder={placingOrder}
            orderError={orderError}
            isLiveServerMode={isLiveCartMode}
            onSelectLocation={handleSelectQuoteLocation}
            onChangeSavedAddress={() => {
              setCartModalOpen(false);
              setLocationSheetOpen(true);
            }}
            onChangeCouponInput={setCouponInput}
            onApplyCoupon={handleApplyCoupon}
            onChangeTipPaise={handleChangeTipPaise}
            onUpdateItemQty={handleUpdateCartItemQty}
            onClearCart={handleClearCart}
            onGenerateQuote={(acceptPriceChanges) =>
              void computeQuoteForState(Boolean(acceptPriceChanges))
            }
            onPlaceOrder={(notes) => void handlePlaceOrder(notes)}
            onOpenAuthModal={() => {
              setCartModalOpen(false);
              setAuthModalOpen(true);
            }}
            onClose={() => setCartModalOpen(false)}
          />
        </Suspense>
      ) : null}

      {ordersModalOpen ? (
        <Suspense fallback={null}>
          <CustomerOrdersDialog
            open={ordersModalOpen}
            orders={displayedOrders}
            selectedOrderId={selectedOrderId}
            tracking={activeTrackingDto}
            events={activeOrderEvents}
            complaints={displayedComplaints}
            isLiveServerMode={isLiveCartMode}
            loadingOrders={ordersLoading}
            cancellingOrder={cancellingOrder}
            submittingComplaint={submittingComplaint}
            statusMessage={ordersStatusMessage}
            errorMessage={ordersErrorMessage}
            onSelectOrder={handleSelectOrder}
            onRefreshTracking={(orderId) => void loadOrderTracking(orderId)}
            onCancelOrder={(orderId, reasonCode, note) =>
              void handleCancelOrder(orderId, reasonCode, note)
            }
            onSimulatePreviewNextStep={handleSimulatePreviewNextStep}
            onReorderItems={handleReorderFromOrder}
            onOpenRestaurantProfile={handleOpenRestaurantProfileFromOrder}
            onSubmitOrderComplaint={handleSubmitOrderComplaint}
            onSubmitOrderReview={handleSubmitOrderReview}
            onOpenAuthModal={() => {
              setOrdersModalOpen(false);
              setAuthModalOpen(true);
            }}
            onClose={() => setOrdersModalOpen(false)}
          />
        </Suspense>
      ) : null}
      <Footer />
    </>
  );
}
