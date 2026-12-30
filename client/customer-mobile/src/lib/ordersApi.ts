/**
 * Typed customer orders & tracking API client for Bhojora Customer Mobile.
 * Consumes existing backend GET /api/v1/orders and GET /api/v1/orders/:orderId/tracking.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';

export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderSummary {
  orderId: string;
  orderNumber: string;
  outletId: string;
  outletName: string;
  brandName: string;
  status: OrderStatus;
  formattedTotalPayableInr: string;
  estimatedDeliveryMinutes: number;
  items: Array<{ orderItemId: string; title: string; quantity: number }>;
  createdAt: string;
}

export interface OrderListResponse {
  orders: OrderSummary[];
  nextCursor: string | null;
  totalCount: number;
}

export interface OrderTrackingStep {
  status: Exclude<OrderStatus, 'CANCELLED'>;
  label: string;
  state: 'completed' | 'current' | 'upcoming' | 'skipped';
  timestamp: string | null;
}

export interface OrderTracking {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  outletId: string;
  outletName: string;
  estimatedDeliveryMinutes: number;
  deliveryOtp: string | null;
  cancellation: { reasonCode: string; note: string | null } | null;
  steps: OrderTrackingStep[];
  updatedAt: string;
}

export interface PlaceCodOrderInput {
  outletId: string;
  lat: number;
  lng: number;
  address: string;
  locality: string;
  postalCode?: string;
  items: Array<{
    itemId: string;
    quantity: number;
    selectedVariantOptionIds?: string[];
    selectedAddonOptionIds?: string[];
  }>;
  specialInstructions?: string;
}

export interface PlaceCodOrderResponse {
  idempotentReplay: boolean;
  paymentAttached: boolean;
  order: OrderSummary & { deliveryOtp: string | null };
}

export function createOrdersApi(apiClient: BhojoraApiClient) {
  return {
    listOrders(signal?: AbortSignal): Promise<OrderListResponse> {
      return apiClient.request<OrderListResponse>('/orders', { signal });
    },

    getOrderTracking(orderId: string, signal?: AbortSignal): Promise<OrderTracking> {
      return apiClient.request<OrderTracking>(`/orders/${encodeURIComponent(orderId)}/tracking`, {
        signal,
      });
    },

    placeCodOrder(
      input: PlaceCodOrderInput,
      idempotencyKey: string,
    ): Promise<PlaceCodOrderResponse> {
      return apiClient.request<PlaceCodOrderResponse>('/orders/cod', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: input,
      });
    },
  };
}
