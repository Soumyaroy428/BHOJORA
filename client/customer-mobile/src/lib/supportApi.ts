/**
 * Typed customer support tickets API client for Bhojora Customer Mobile.
 * Consumes existing backend GET/POST /api/v1/support/tickets.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';

export type SupportTicketCategory =
  | 'GENERAL_QUERY'
  | 'DELIVERY_DELAY'
  | 'MISSING_ITEMS'
  | 'WRONG_ORDER'
  | 'PAYMENT_ISSUE'
  | 'FOOD_SAFETY';

export interface SupportTicketSummary {
  ticketId: string;
  category: SupportTicketCategory;
  priority: string;
  status: string;
  subject: string;
  description: string;
  orderId?: string | null;
  createdAt: string;
}

export interface CreateSupportTicketInput {
  category: SupportTicketCategory;
  subject: string;
  description: string;
  orderId?: string;
}

export interface PublicReview {
  reviewId: string;
  outletId: string;
  customerDisplayName: string;
  foodRating: number;
  restaurantRating: number;
  deliveryRating: number | null;
  overallRating: number;
  comment: string;
  restaurantResponse?: {
    responseText: string;
    respondedAt: string;
  };
  createdAt: string;
}

export interface OutletReviewsSummary {
  outletId: string;
  averageFoodRating: number;
  averageRestaurantRating: number;
  averageDeliveryRating: number | null;
  overallAverageRating: number;
  totalReviews: number;
  ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
  reviews: PublicReview[];
}

export interface CreateOrderReviewInput {
  orderId: string;
  foodRating: number;
  restaurantRating: number;
  deliveryRating?: number;
  comment: string;
  customerDisplayName?: string;
}

export interface OrderReviewResult {
  reviewId: string;
  orderId: string;
  status: 'PENDING_MODERATION' | 'APPROVED' | 'FLAGGED' | 'REJECTED';
  overallRating: number;
  createdAt: string;
}

export function createSupportApi(apiClient: BhojoraApiClient) {
  return {
    listTickets(
      signal?: AbortSignal,
    ): Promise<{ tickets: SupportTicketSummary[]; totalCount: number }> {
      return apiClient.request<{ tickets: SupportTicketSummary[]; totalCount: number }>(
        '/support/tickets',
        { signal },
      );
    },

    createTicket(input: CreateSupportTicketInput): Promise<{ ticket: SupportTicketSummary }> {
      return apiClient.request<{ ticket: SupportTicketSummary }>('/support/tickets', {
        method: 'POST',
        body: input,
      });
    },

    getOutletReviews(
      outletId: string,
      limit = 20,
      signal?: AbortSignal,
    ): Promise<{ summary: OutletReviewsSummary }> {
      return apiClient.request<{ summary: OutletReviewsSummary }>(
        `/support/outlets/${encodeURIComponent(outletId)}/reviews?limit=${encodeURIComponent(String(limit))}`,
        { skipAuth: true, signal },
      );
    },

    submitOrderReview(input: CreateOrderReviewInput): Promise<{ review: OrderReviewResult }> {
      return apiClient.request<{ review: OrderReviewResult }>('/support/reviews', {
        method: 'POST',
        body: input,
      });
    },
  };
}
