import assert from 'node:assert/strict';
import {
  ALL_ORDER_COMPLAINT_CATEGORIES,
  buildPreviewOrderComplaint,
  ORDER_COMPLAINT_CATEGORY_LABELS,
  SAFETY_CATEGORY_LABELS,
} from '../src/lib/orderComplaintHelpers.ts';
import {
  getRestaurantProfileMeta,
  resolveKitchenForOrder,
} from '../src/lib/restaurantProfileHelpers.ts';
import { generateQrCode } from '../src/utils/qrCode.ts';

console.log('--- Starting Customer Orders Complaints Unit Tests ---');

assert.ok(
  ALL_ORDER_COMPLAINT_CATEGORIES.includes('MISSING_ITEMS'),
  'All-orders complaint categories must include MISSING_ITEMS',
);
assert.ok(
  ALL_ORDER_COMPLAINT_CATEGORIES.includes('FOOD_SAFETY'),
  'All-orders complaint categories must include FOOD_SAFETY',
);
for (const cat of ALL_ORDER_COMPLAINT_CATEGORIES) {
  assert.ok(ORDER_COMPLAINT_CATEGORY_LABELS[cat], `Missing label for category ${cat}`);
}
assert.ok(
  SAFETY_CATEGORY_LABELS.FOREIGN_OBJECT && SAFETY_CATEGORY_LABELS.HYGIENE_PACKAGING,
  'Safety complaint sub-categories must have display labels',
);

// Complaint builder works for non-delivered active/cancelled orders as well as delivered orders
const confirmedOrder = {
  orderId: 'ord_test_confirmed_1',
  orderNumber: 'BHJ-2026-CONF01',
  outletId: 'arsalan',
  outletName: 'Park Circus',
  brandName: 'Arsalan',
  status: 'CONFIRMED',
  formattedTotalPayableInr: '₹420.00',
};

const ticketComplaint = buildPreviewOrderComplaint({
  order: confirmedOrder,
  category: 'DELIVERY_DELAY',
  description: 'Kitchen has held order at confirmed state past 25 minutes.',
});
assert.equal(ticketComplaint.kind, 'SUPPORT_TICKET');
assert.equal(ticketComplaint.orderId, confirmedOrder.orderId);
assert.equal(ticketComplaint.outletId, 'arsalan');
assert.equal(ticketComplaint.status, 'OPEN');
assert.equal(ticketComplaint.priority, 'P3_MEDIUM');

const deliveredOrder = { ...confirmedOrder, orderId: 'ord_test_del_2', status: 'DELIVERED' };
const safetyComplaint = buildPreviewOrderComplaint({
  order: deliveredOrder,
  category: 'FOOD_SAFETY',
  safetyCategory: 'HYGIENE_PACKAGING',
  description: 'Tamper-evident seal was torn on arrival at door handover.',
});
assert.equal(safetyComplaint.kind, 'SAFETY_ALLEGATION');
assert.equal(safetyComplaint.priority, 'P1_CRITICAL');
assert.equal(safetyComplaint.status, 'ALLEGATION_RECORDED');
assert.equal(safetyComplaint.safetyCategory, 'HYGIENE_PACKAGING');

console.log('ALL CUSTOMER ORDERS COMPLAINT TESTS PASSED CLEANLY.');

console.log('--- Starting Restaurant Profile & Kitchen Gallery Unit Tests ---');

const arsalanSample = {
  key: 'arsalan',
  outletId: 'arsalan',
  name: 'Arsalan',
  fullName: 'Arsalan (Park Circus)',
  locality: 'Park Circus',
  imageUrl:
    'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
};
const arsalanMeta = getRestaurantProfileMeta(arsalanSample);
assert.ok(arsalanMeta.outletAddress.includes('Kolkata'), 'Outlet address must include Kolkata');
assert.ok(arsalanMeta.operatingHours.includes('IST'), 'Operating hours must indicate IST');
assert.ok(
  arsalanMeta.kitchenGallery.length >= 4,
  'Kitchen gallery must include multiple station photos',
);
assert.ok(
  arsalanMeta.kitchenGallery.every(
    (p) => p.url.startsWith('https://') && p.station.length > 0 && p.caption.length > 0,
  ),
  'Every kitchen gallery photo must include valid URL, station title, and caption',
);

// Resolving an order whose outlet exists in static catalog matches exact curated profile
const resolvedKnown = resolveKitchenForOrder(confirmedOrder, null, [
  {
    ...arsalanSample,
    etaMinutes: '25-35 mins',
    etaMinValue: 30,
    cuisines: 'Mughlai',
    rating: '4.5',
    ratingNumeric: 4.5,
    reviewCount: '2.4k',
    platformInspectionStatus: 'VERIFIED_CLEAN',
    isVerified: true,
    score: 94,
    auditedMonth: 'Oct 2026',
    auditDate: '14 Oct 2026',
    statusExplanation: 'Verified',
    fssai: '12821008000491',
    isPureVeg: false,
    isOpenNow: true,
    minPricePaise: 29500,
    coordinates: [88.366, 22.543],
    zones: ['central'],
    searchText: 'arsalan',
    categoryPercentages: [96, 92, 95, 90, 96],
  },
]);
assert.equal(resolvedKnown.key, 'arsalan');
assert.equal(resolvedKnown.score, 94);

// Resolving an order from a dynamic live outlet falls back cleanly with valid KitchenOutlet + gallery
const resolvedDynamic = resolveKitchenForOrder(
  {
    outletId: 'outlet_saltlake_99',
    brandName: 'Bhoj Kitchen',
    outletName: 'Sector V',
    outletInspectionStatus: 'VERIFIED_CLEAN',
    outletSafetyScore: 91,
  },
  null,
  [],
);
assert.equal(resolvedDynamic.key, 'outlet_saltlake_99');
assert.equal(resolvedDynamic.isVerified, true);
const dynamicMeta = getRestaurantProfileMeta(resolvedDynamic);
assert.ok(
  dynamicMeta.kitchenGallery.length >= 4,
  'Fallback live kitchen profile must include gallery',
);

// QR Code generator creates valid square finder matrices & SVG paths
const qrShort = generateQrCode('https://bhojora.app/trust/arsalan');
assert.equal(qrShort.modules.length, qrShort.size);
assert.equal(qrShort.modules[0].length, qrShort.size);
// Top-left finder corners (0..6) must be dark, (1,1) white, (2,2) dark
assert.equal(qrShort.modules[0][0], true);
assert.equal(qrShort.modules[1][1], false);
assert.equal(qrShort.modules[2][2], true);
assert.equal(qrShort.modules[0][qrShort.size - 1], true);
assert.equal(qrShort.modules[qrShort.size - 1][0], true);
assert.ok(qrShort.svgPath.startsWith('M'), 'QR svgPath must draw module paths');
assert.equal(qrShort.viewBox, `0 0 ${qrShort.size + 8} ${qrShort.size + 8}`);

const qrLongUrl = generateQrCode(
  'https://customer-web-phi-ten.vercel.app/?trust=out_arsalan_001&qr=qr_bhj_arsalan_0491',
);
assert.ok(qrLongUrl.version >= 4 && qrLongUrl.size >= 33, 'Long trust URL encodes cleanly');
assert.equal(qrLongUrl.modules.length, qrLongUrl.size);

console.log('ALL RESTAURANT PROFILE & KITCHEN GALLERY TESTS PASSED CLEANLY.');
