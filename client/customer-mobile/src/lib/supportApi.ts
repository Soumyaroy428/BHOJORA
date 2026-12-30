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
  };
}
