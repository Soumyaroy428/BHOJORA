import type { OrderDto, SafetyComplaintCategory, SupportTicketCategory } from '@bhojora/shared';

const PREVIEW_COMPLAINTS_STORAGE_KEY = 'bhojora_preview_order_complaints_v1';

export type OrderComplaintKind = 'SUPPORT_TICKET' | 'SAFETY_ALLEGATION';

export interface OrderComplaintSummary {
  id: string;
  orderId: string;
  orderNumber: string;
  outletId: string;
  brandName: string;
  kind: OrderComplaintKind;
  category: SupportTicketCategory;
  safetyCategory?: SafetyComplaintCategory;
  subject: string;
  description: string;
  status: string;
  priority: string;
  createdAt: string;
}

export const ORDER_COMPLAINT_CATEGORY_LABELS: Readonly<Record<SupportTicketCategory, string>> = {
  MISSING_ITEMS: 'Missing / Incomplete Items',
  WRONG_ORDER: 'Wrong Dish / Swapped Order',
  DELIVERY_DELAY: 'Delivery Delay / Rider Issue',
  PAYMENT_ISSUE: 'Payment / Billing / Refund Dispute',
  PARTNER_DISPUTE: 'Food Quality / Spilled Packaging',
  FOOD_SAFETY: 'Food Safety & Hygiene Hazard',
  GENERAL_QUERY: 'Other Order Complaint / Help',
};

export const SAFETY_CATEGORY_LABELS: Readonly<Record<SafetyComplaintCategory, string>> = {
  FOREIGN_OBJECT: 'Foreign Object in Food (Glass, Metal, Plastic)',
  UNDERCOOKED_FOOD: 'Undercooked or Raw Center',
  SPOILED_CONTAMINATED: 'Spoiled / Stale / Chemical Odor',
  FOOD_POISONING: 'Suspected Food Poisoning (Acute Symptoms)',
  ALLERGEN_MISLABELING: 'Undeclared Allergen Present',
  HYGIENE_PACKAGING: 'Damaged Hygiene Seal / Tampered Pack',
  OTHER: 'Other Food Safety Hazard',
};

export const ALL_ORDER_COMPLAINT_CATEGORIES: readonly SupportTicketCategory[] = [
  'MISSING_ITEMS',
  'WRONG_ORDER',
  'DELIVERY_DELAY',
  'PAYMENT_ISSUE',
  'PARTNER_DISPUTE',
  'FOOD_SAFETY',
  'GENERAL_QUERY',
];

export function readStoredPreviewComplaints(): OrderComplaintSummary[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(PREVIEW_COMPLAINTS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderComplaintSummary[]) : [];
  } catch {
    return [];
  }
}

export function writeStoredPreviewComplaints(complaints: OrderComplaintSummary[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      PREVIEW_COMPLAINTS_STORAGE_KEY,
      JSON.stringify(complaints.slice(0, 40)),
    );
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function buildPreviewOrderComplaint(params: {
  order: Pick<OrderDto, 'orderId' | 'orderNumber' | 'outletId' | 'brandName'>;
  category: SupportTicketCategory;
  safetyCategory?: SafetyComplaintCategory;
  subject?: string;
  description: string;
}): OrderComplaintSummary {
  const { order, category, safetyCategory, subject, description } = params;
  const nowIso = new Date().toISOString();
  const shortHex = Math.floor(100000 + Math.random() * 899999)
    .toString(16)
    .toUpperCase();
  const isSafety = category === 'FOOD_SAFETY';
  const priority =
    category === 'FOOD_SAFETY'
      ? 'P1_CRITICAL'
      : category === 'MISSING_ITEMS' || category === 'WRONG_ORDER'
        ? 'P2_HIGH'
        : category === 'GENERAL_QUERY'
          ? 'P4_LOW'
          : 'P3_MEDIUM';

  const resolvedSubject =
    subject?.trim() ||
    `${ORDER_COMPLAINT_CATEGORY_LABELS[category]} — ${order.orderNumber} (${order.brandName})`;

  return {
    id: isSafety ? `cmp_prev_${shortHex}` : `tkt_prev_${shortHex}`,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    outletId: order.outletId,
    brandName: order.brandName,
    kind: isSafety ? 'SAFETY_ALLEGATION' : 'SUPPORT_TICKET',
    category,
    ...(isSafety && safetyCategory ? { safetyCategory } : {}),
    subject: resolvedSubject.slice(0, 200),
    description: description.trim(),
    status: isSafety ? 'ALLEGATION_RECORDED' : 'OPEN',
    priority,
    createdAt: nowIso,
  };
}
