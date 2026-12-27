export const BUSINESS_MODEL_MODES = ['GANGASAGAR_MARKETPLACE'] as const;
export type BusinessModelMode = (typeof BUSINESS_MODEL_MODES)[number];

export const GANGASAGAR_PHASE1_REGION_IDS = [
  'region_2_krishnanagar',
  'region_5_rudranagar_bazar',
  'region_4_kalibazar',
] as const;
export type GangasagarRegionId = (typeof GANGASAGAR_PHASE1_REGION_IDS)[number];

export const GANGASAGAR_INACTIVE_REGION_IDS = ['kachuberia', 'chemaguri_dhablat'] as const;
export type GangasagarInactiveRegionId = (typeof GANGASAGAR_INACTIVE_REGION_IDS)[number];

/**
 * Overlap resolution tie-break order specified in Part 4.3: Region 2 -> Region 4 -> Region 5.
 */
export const GANGASAGAR_OVERLAP_PRIORITY: readonly GangasagarRegionId[] = [
  'region_2_krishnanagar',
  'region_4_kalibazar',
  'region_5_rudranagar_bazar',
] as const;

export interface GangasagarRegionSummaryDto {
  readonly regionId: GangasagarRegionId;
  readonly displayName: string;
  readonly centerLat: number;
  readonly centerLng: number;
  readonly radiusKm: number;
  readonly isCentralHub: boolean;
  readonly isActive: true;
  readonly localities: readonly string[];
}

export const GANGASAGAR_PHASE1_REGIONS: readonly GangasagarRegionSummaryDto[] = [
  {
    regionId: 'region_2_krishnanagar',
    displayName: 'Region 2 – Krishnanagar',
    centerLat: 21.777352,
    centerLng: 88.092519,
    radiusKm: 5,
    isCentralHub: false,
    isActive: true,
    localities: ['Mandirtala', 'Phuldubi', 'Krishnanagar'],
  },
  {
    regionId: 'region_5_rudranagar_bazar',
    displayName: 'Region 5 – Rudranagar Bazar',
    centerLat: 21.73,
    centerLng: 88.10575,
    radiusKm: 10,
    isCentralHub: true,
    isActive: true,
    localities: ['Rudranagar Bazar', 'Rudranagar', 'Harinbari', 'Sagar Rural Hospital area'],
  },
  {
    regionId: 'region_4_kalibazar',
    displayName: 'Region 4 – Kalibazar',
    centerLat: 21.670843,
    centerLng: 88.078756,
    radiusKm: 5,
    isCentralHub: false,
    isActive: true,
    localities: [
      'Light House More Bus Stand',
      'Gangasagar',
      'Kapil Muni Temple area',
      'K1 Bus Stand area',
    ],
  },
] as const;

export const GANGASAGAR_LAUNCH_METADATA = {
  brandName: 'Bhojora',
  regionName: 'Gangasagar',
  district: 'South 24 Parganas',
  state: 'West Bengal',
  country: 'IN',
  regionCode: 'GANGASAGAR',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
} as const;

export const BHOJORA_COMMERCIAL_DEFAULTS = {
  defaultCommissionBps: 1800,
  commissionGstBps: 1800,
  platformFeePaise: 500,
  deliveryPerKmPaise: 600,
} as const;

export interface BhojoraBusinessConfigDto {
  readonly businessModelMode: BusinessModelMode;
  readonly launchLocation: typeof GANGASAGAR_LAUNCH_METADATA;
  readonly payments: {
    readonly primaryMethod: 'COD';
    readonly codEnabled: boolean;
    readonly onlinePaymentsEnabled: boolean;
    readonly allowedMethods: readonly ('COD' | 'UPI' | 'CARD' | 'NETBANKING')[];
  };
  readonly compliance: {
    readonly fssaiMandatory: true;
    readonly gstinSupported: true;
    readonly trustScoresEnabled: false;
    readonly trustCardsEnabled: false;
    readonly laboratoryWorkflowsEnabled: false;
  };
  readonly regions: {
    readonly crs: 'EPSG:4326';
    readonly activePhase1Regions: readonly GangasagarRegionSummaryDto[];
    readonly inactiveRegionIds: readonly GangasagarInactiveRegionId[];
    readonly overlapTieBreakPriority: readonly GangasagarRegionId[];
  };
  readonly commercialDefaults: typeof BHOJORA_COMMERCIAL_DEFAULTS;
}
