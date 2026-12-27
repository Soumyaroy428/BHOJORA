import type {
  BhojoraBusinessConfigDto,
  GangasagarInactiveRegionId,
  GangasagarRegionId,
  GangasagarRegionSummaryDto,
} from '@bhojora/shared';
import type { AppConfig } from './env-types';

export type BusinessConfigInput = Pick<
  AppConfig,
  'businessModelMode' | 'codEnabled' | 'onlinePaymentsEnabled'
>;

export const GANGASAGAR_INACTIVE_REGION_IDS_RUNTIME = [
  'kachuberia',
  'chemaguri_dhablat',
] as const satisfies readonly GangasagarInactiveRegionId[];

export const GANGASAGAR_OVERLAP_PRIORITY_RUNTIME = [
  'region_2_krishnanagar',
  'region_4_kalibazar',
  'region_5_rudranagar_bazar',
] as const satisfies readonly GangasagarRegionId[];

export const GANGASAGAR_PHASE1_REGIONS_RUNTIME = [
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
] as const satisfies readonly GangasagarRegionSummaryDto[];

export const GANGASAGAR_LAUNCH_METADATA_RUNTIME = {
  brandName: 'Bhojora',
  regionName: 'Gangasagar',
  district: 'South 24 Parganas',
  state: 'West Bengal',
  country: 'IN',
  regionCode: 'GANGASAGAR',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
} as const satisfies BhojoraBusinessConfigDto['launchLocation'];

export const BHOJORA_COMMERCIAL_DEFAULTS_RUNTIME = {
  defaultCommissionBps: 1800,
  commissionGstBps: 1800,
  platformFeePaise: 500,
  deliveryPerKmPaise: 600,
} as const satisfies BhojoraBusinessConfigDto['commercialDefaults'];

/**
 * Builds the immutable Gangasagar Marketplace business configuration from validated server env flags.
 */
export function buildBhojoraBusinessConfig(input: BusinessConfigInput): BhojoraBusinessConfigDto {
  if (!input.codEnabled && !input.onlinePaymentsEnabled) {
    throw new Error('At least one payment mode (COD or optional online) must be enabled');
  }

  const allowedMethods: Array<'COD' | 'UPI' | 'CARD' | 'NETBANKING'> = [];
  if (input.codEnabled) {
    allowedMethods.push('COD');
  }
  if (input.onlinePaymentsEnabled) {
    allowedMethods.push('UPI', 'CARD', 'NETBANKING');
  }

  return Object.freeze({
    businessModelMode: input.businessModelMode,
    launchLocation: GANGASAGAR_LAUNCH_METADATA_RUNTIME,
    payments: Object.freeze({
      primaryMethod: 'COD' as const,
      codEnabled: input.codEnabled,
      onlinePaymentsEnabled: input.onlinePaymentsEnabled,
      allowedMethods: Object.freeze(allowedMethods),
    }),
    compliance: Object.freeze({
      fssaiMandatory: true as const,
      gstinSupported: true as const,
      trustScoresEnabled: false as const,
      trustCardsEnabled: false as const,
      laboratoryWorkflowsEnabled: false as const,
    }),
    regions: Object.freeze({
      crs: 'EPSG:4326' as const,
      activePhase1Regions: GANGASAGAR_PHASE1_REGIONS_RUNTIME,
      inactiveRegionIds: GANGASAGAR_INACTIVE_REGION_IDS_RUNTIME,
      overlapTieBreakPriority: GANGASAGAR_OVERLAP_PRIORITY_RUNTIME,
    }),
    commercialDefaults: BHOJORA_COMMERCIAL_DEFAULTS_RUNTIME,
  });
}
