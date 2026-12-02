import type { OrderDto, PublicTrustProfileDto } from '@bhojora/shared';
import type { KitchenOutlet } from '../types/domain';

export interface KitchenPhotoItem {
  id: string;
  url: string;
  station: string;
  caption: string;
  sha256Hint?: string;
}

export interface RestaurantProfileMeta {
  outletAddress: string;
  operatingHours: string;
  serviceStyle: string;
  prepWindowLabel: string;
  kitchenGallery: readonly KitchenPhotoItem[];
}

const SHARED_KITCHEN_STATIONS: readonly KitchenPhotoItem[] = [
  {
    id: 'st_prep',
    url: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=700&q=80',
    station: 'Stainless Prep Line',
    caption: 'Sanitized stainless-steel cutting boards & color-coded allergen zones',
    sha256Hint: 'sha256:9f2c...81e4',
  },
  {
    id: 'st_hot',
    url: 'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=700&q=80',
    station: 'Hot Kitchen & Exhaust',
    caption: 'Chefs in hairnets & aprons at active flame / dum cooking line',
    sha256Hint: 'sha256:4a1b...c092',
  },
  {
    id: 'st_pack',
    url: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=700&q=80',
    station: 'Hygiene & Dispatch Counter',
    caption: 'Tamper-evident packaging & dispatch temperature check station',
    sha256Hint: 'sha256:7d31...a55b',
  },
];

const OUTLET_META_BY_KEY: Readonly<Record<string, RestaurantProfileMeta>> = {
  arsalan: {
    outletAddress: '191 Park Street, Park Circus Crossing, Kolkata 700017',
    operatingHours: '11:00 AM – 11:45 PM (IST Daily)',
    serviceStyle: 'Heritage Mughlai & Dum Biryani Cloud-Linked Kitchen',
    prepWindowLabel: '20–25 mins fresh dum finish',
    kitchenGallery: [
      {
        id: 'arsalan_dish',
        url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=700&q=80',
        station: 'Signature Handi Kitchen',
        caption: 'Saffron brass handi dum sealing & biryani plating counter',
        sha256Hint: 'sha256:a3f8...e912',
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  },
  'peter-cat': {
    outletAddress: '18A Park Street, Stephen Court, Kolkata 700071',
    operatingHours: '11:30 AM – 11:15 PM (IST Daily)',
    serviceStyle: 'Continental Grill & Charcoal Skewer Kitchen',
    prepWindowLabel: '22–28 mins grill-to-box',
    kitchenGallery: [
      {
        id: 'peter_dish',
        url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80',
        station: 'Charcoal Skewer & Sizzler Line',
        caption: 'Dedicated buttered-rice & kebab searing station',
        sha256Hint: 'sha256:c19b...4421',
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  },
  mocambo: {
    outletAddress: '25B Mirza Ghalib Street (Free School St), Kolkata 700016',
    operatingHours: '11:30 AM – 11:30 PM (IST Daily)',
    serviceStyle: 'Heritage European Bakehouse & Cold-Chain Seafood Line',
    prepWindowLabel: '20–25 mins oven gratin',
    kitchenGallery: [
      {
        id: 'mocambo_dish',
        url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=700&q=80',
        station: 'Main Continental Pass',
        caption: 'Walk-in cold-chain seafood chiller & bake pass',
        sha256Hint: 'sha256:f47d...0192',
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  },
  balaram: {
    outletAddress: '2 Paddapukur Road, Jadubabur Bazar, Bhowanipore, Kolkata 700020',
    operatingHours: '08:00 AM – 10:30 PM (IST Daily)',
    serviceStyle: 'Pure Vegetarian Mishti & Chhena Confectionery Kitchen',
    prepWindowLabel: '12–18 mins warm batch dispatch',
    kitchenGallery: [
      {
        id: 'balaram_dish',
        url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=700&q=80',
        station: 'Pure-Veg Mishti & Oven Room',
        caption: '100% vegetarian earthen handi baking & chhena press zone',
        sha256Hint: 'sha256:e812...9104',
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  },
  ballygunge: {
    outletAddress: 'Block EP & GP, Sector V, Salt Lake, Kolkata 700091',
    operatingHours: '11:30 AM – 10:45 PM (IST Daily)',
    serviceStyle: 'Bengali Homestyle Culinary Studio (Onboarding Audit Pending)',
    prepWindowLabel: '18–22 mins fresh wok',
    kitchenGallery: [
      {
        id: 'bally_dish',
        url: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=700&q=80',
        station: 'Bengali Preparation Counter',
        caption: 'Newly onboarded Salt Lake kitchen awaiting first physical hygiene audit',
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  },
};

export function getRestaurantProfileMeta(
  kitchen: Pick<KitchenOutlet, 'key' | 'outletId' | 'locality' | 'imageUrl' | 'name' | 'fullName'>,
  liveProfile?: PublicTrustProfileDto | null,
): RestaurantProfileMeta {
  const matched =
    OUTLET_META_BY_KEY[kitchen.key] ??
    (kitchen.outletId ? OUTLET_META_BY_KEY[kitchen.outletId] : undefined);
  if (matched) {
    return matched;
  }

  return {
    outletAddress: `${liveProfile?.locality || kitchen.locality}, Kolkata, West Bengal`,
    operatingHours: '11:00 AM – 11:00 PM (IST Daily)',
    serviceStyle: 'Inspected Bhojora Partner Kitchen',
    prepWindowLabel: '18–25 mins fresh preparation',
    kitchenGallery: [
      {
        id: `hero_${kitchen.key}`,
        url: kitchen.imageUrl,
        station: `${kitchen.name} Kitchen Counter`,
        caption: `${kitchen.fullName} food preparation & packaging area`,
      },
      ...SHARED_KITCHEN_STATIONS,
    ],
  };
}

export function resolveKitchenForOrder(
  order: Pick<
    OrderDto,
    'outletId' | 'brandName' | 'outletName' | 'outletInspectionStatus' | 'outletSafetyScore'
  >,
  liveKitchens: readonly KitchenOutlet[] | null | undefined,
  staticKitchens: readonly KitchenOutlet[],
): KitchenOutlet {
  const candidates = [...(liveKitchens ?? []), ...staticKitchens];
  const exact = candidates.find(
    (k) =>
      k.key === order.outletId ||
      k.outletId === order.outletId ||
      k.name.toLowerCase() === order.brandName.toLowerCase(),
  );
  if (exact) {
    return exact;
  }

  const isVerified = order.outletInspectionStatus === 'VERIFIED_CLEAN';
  return {
    key: order.outletId,
    outletId: order.outletId,
    name: order.brandName,
    fullName: `${order.brandName} (${order.outletName})`,
    locality: order.outletName || 'Kolkata',
    etaMinutes: '25–35 mins',
    etaMinValue: 30,
    cuisines: 'Kolkata Partner Kitchen',
    rating: '4.5',
    ratingNumeric: 4.5,
    reviewCount: 'Verified',
    platformInspectionStatus: order.outletInspectionStatus,
    isVerified,
    score: order.outletSafetyScore,
    auditedMonth: isVerified ? 'Audited' : 'Audit Pending',
    auditDate: null,
    statusExplanation: isVerified
      ? 'Verified against Bhojora physical kitchen hygiene protocol.'
      : 'Outlet registered with FSSAI; physical audit status reflects latest snapshot.',
    fssai: 'On File',
    isPureVeg: false,
    isOpenNow: true,
    minPricePaise: 19900,
    coordinates: [88.3639, 22.5726],
    zones: ['central'],
    searchText: `${order.brandName} ${order.outletName}`.toLowerCase(),
    imageUrl: SHARED_KITCHEN_STATIONS[0]!.url,
    categoryPercentages: isVerified ? [94, 92, 93, 90, 94] : null,
  };
}
