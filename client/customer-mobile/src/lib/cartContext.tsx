/**
 * Single-restaurant mobile cart with automatic backend location revalidation (CP-06.13 / CP-06.15).
 * Keys lines by itemId + sorted variant/add-on option IDs so distinct customizations stay separate.
 * Revalidates against POST /api/v1/cart/validate-location whenever location or cart changes.
 * Never trusts client prices.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { MobileApiError } from '@/lib/apiClient';
import { useAuth } from '@/lib/authContext';
import { useLocationContext } from '@/lib/locationContext';

export interface CartCustomizationInput {
  selectedVariantOptionIds?: string[];
  selectedAddonOptionIds?: string[];
  selectionSummary?: string;
}

export interface CartItemEntry {
  lineKey: string;
  itemId: string;
  title: string;
  unitPricePaise: number;
  quantity: number;
  selectedVariantOptionIds: string[];
  selectedAddonOptionIds: string[];
  selectionSummary: string;
}

export interface CartValidatedItem {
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

export interface CartValidationResult {
  valid: boolean;
  reason: string;
  message: string;
  outletId: string;
  coverage: {
    serviceable: boolean;
    reason: string;
    distanceKm: number | null;
    deliveryRadiusKm: number;
  } | null;
  items: CartValidatedItem[];
  unavailableItemIds: string[];
  subtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
}

function sortUnique(ids?: readonly string[]): string[] {
  if (!ids || ids.length === 0) return [];
  return Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean))).sort();
}

export function buildCartLineKey(
  itemId: string,
  variantIds?: readonly string[],
  addonIds?: readonly string[],
): string {
  const v = sortUnique(variantIds).join(',');
  const a = sortUnique(addonIds).join(',');
  if (!v && !a) return itemId;
  return `${itemId}|v:${v}|a:${a}`;
}

interface CartContextValue {
  outletId: string | null;
  outletName: string | null;
  items: CartItemEntry[];
  totalItemCount: number;
  validation: CartValidationResult | null;
  validating: boolean;
  validationError: string | null;
  addItem: (
    outlet: { outletId: string; outletName: string },
    item: { itemId: string; title: string; pricePaise: number },
    customization?: CartCustomizationInput,
  ) => 'ADDED' | 'DIFFERENT_RESTAURANT';
  updateQuantity: (lineKey: string, quantity: number) => void;
  removeItem: (lineKey: string) => void;
  clearCart: () => void;
  revalidateNow: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { apiClient } = useAuth();
  const { selectedLocation, locationKey, locationVersion } = useLocationContext();

  const [outletId, setOutletId] = useState<string | null>(null);
  const [outletName, setOutletName] = useState<string | null>(null);
  const [items, setItems] = useState<CartItemEntry[]>([]);
  const [validation, setValidation] = useState<CartValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [manualTick, setManualTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const itemsSignature = useMemo(
    () => items.map((i) => `${i.lineKey}:${i.quantity}`).join('|'),
    [items],
  );

  const revalidate = useCallback(async () => {
    abortRef.current?.abort();

    if (!outletId || items.length === 0 || !selectedLocation) {
      setValidation(null);
      setValidationError(null);
      setValidating(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setValidating(true);
    setValidationError(null);

    try {
      const res = await apiClient.request<CartValidationResult>('/cart/validate-location', {
        method: 'POST',
        skipAuth: true,
        signal: controller.signal,
        body: {
          lat: selectedLocation.lat,
          lng: selectedLocation.lng,
          outletId,
          items: items.map((i) => ({
            itemId: i.itemId,
            quantity: i.quantity,
            ...(i.selectedVariantOptionIds.length > 0
              ? { selectedVariantOptionIds: i.selectedVariantOptionIds }
              : {}),
            ...(i.selectedAddonOptionIds.length > 0
              ? { selectedAddonOptionIds: i.selectedAddonOptionIds }
              : {}),
          })),
        },
      });
      if (seq !== seqRef.current) return;
      setValidation(res);
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof MobileApiError && err.code === 'REQUEST_TIMEOUT') return;
      setValidation(null);
      setValidationError(err instanceof Error ? err.message : 'Unable to validate cart.');
    } finally {
      if (seq === seqRef.current) {
        setValidating(false);
      }
    }
  }, [apiClient, items, outletId, selectedLocation]);

  useEffect(() => {
    void revalidate();
    return () => {
      abortRef.current?.abort();
    };
  }, [locationKey, locationVersion, itemsSignature, manualTick, outletId]);

  const addItem = useCallback(
    (
      outlet: { outletId: string; outletName: string },
      item: { itemId: string; title: string; pricePaise: number },
      customization?: CartCustomizationInput,
    ): 'ADDED' | 'DIFFERENT_RESTAURANT' => {
      if (outletId && outletId !== outlet.outletId && items.length > 0) {
        return 'DIFFERENT_RESTAURANT';
      }
      const selectedVariantOptionIds = sortUnique(customization?.selectedVariantOptionIds);
      const selectedAddonOptionIds = sortUnique(customization?.selectedAddonOptionIds);
      const lineKey = buildCartLineKey(
        item.itemId,
        selectedVariantOptionIds,
        selectedAddonOptionIds,
      );
      const selectionSummary = customization?.selectionSummary?.trim() ?? '';

      setOutletId(outlet.outletId);
      setOutletName(outlet.outletName);
      setItems((prev) => {
        const idx = prev.findIndex((entry) => entry.lineKey === lineKey);
        const existing = idx >= 0 ? prev[idx] : undefined;
        if (existing) {
          const next = [...prev];
          next[idx] = { ...existing, quantity: Math.min(50, existing.quantity + 1) };
          return next;
        }
        return [
          ...prev,
          {
            lineKey,
            itemId: item.itemId,
            title: item.title,
            unitPricePaise: item.pricePaise,
            quantity: 1,
            selectedVariantOptionIds,
            selectedAddonOptionIds,
            selectionSummary,
          },
        ];
      });
      return 'ADDED';
    },
    [items.length, outletId],
  );

  const updateQuantity = useCallback((lineKey: string, quantity: number) => {
    setItems((prev) => {
      if (quantity <= 0) {
        const next = prev.filter((entry) => entry.lineKey !== lineKey);
        if (next.length === 0) {
          setOutletId(null);
          setOutletName(null);
        }
        return next;
      }
      return prev.map((entry) =>
        entry.lineKey === lineKey ? { ...entry, quantity: Math.min(50, quantity) } : entry,
      );
    });
  }, []);

  const removeItem = useCallback(
    (lineKey: string) => {
      updateQuantity(lineKey, 0);
    },
    [updateQuantity],
  );

  const clearCart = useCallback(() => {
    abortRef.current?.abort();
    setOutletId(null);
    setOutletName(null);
    setItems([]);
    setValidation(null);
    setValidationError(null);
  }, []);

  const revalidateNow = useCallback(() => {
    setManualTick((prev) => prev + 1);
  }, []);

  const totalItemCount = useMemo(
    () => items.reduce((sum, entry) => sum + entry.quantity, 0),
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      outletId,
      outletName,
      items,
      totalItemCount,
      validation,
      validating,
      validationError,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      revalidateNow,
    }),
    [
      addItem,
      clearCart,
      items,
      outletId,
      outletName,
      removeItem,
      revalidateNow,
      totalItemCount,
      updateQuantity,
      validating,
      validation,
      validationError,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
