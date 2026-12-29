/**
 * Bhojora Customer Mobile — Shared-aligned API & domain types (CP-06.01).
 * Mirrors server/src/modules/identity/identity.types.ts and CP-04 geolocation contracts.
 */

export type ActiveUserRole =
  | 'CUSTOMER'
  | 'RESTAURANT_OWNER'
  | 'RESTAURANT_MANAGER'
  | 'KITCHEN_STAFF'
  | 'DELIVERY_PARTNER'
  | 'SUPPORT_AGENT'
  | 'OPS_ADMIN'
  | 'FINANCE_ADMIN'
  | 'SUPER_ADMIN';

export type OtpPurpose = 'auth' | 'recovery' | 'mfa';
export type OtpChannel = 'sms' | 'email';

export type ActiveGangasagarRegionId =
  'region_2_krishnanagar' | 'region_4_kalibazar' | 'region_5_rudranagar_bazar';

export type ServiceabilityStatus =
  'UNSELECTED' | 'SERVICEABLE' | 'COMING_SOON_REGION' | 'OUT_OF_SERVICE_AREA';

export interface SelectedLocation {
  lat: number;
  lng: number;
  address: string;
  locality: string;
  cityDistrict?: string;
  postalCode?: string;
  regionId: ActiveGangasagarRegionId | null;
  regionDisplayName?: string | null;
  serviceabilityStatus: ServiceabilityStatus;
}

export interface AuthTokens {
  tokenType: 'Bearer';
  accessToken: string;
  refreshToken: string;
  accessExpiresInSeconds: number;
  refreshExpiresInSeconds: number;
}

export interface CustomerUserSummary {
  id: string;
  name: string;
  emailMasked?: string | null;
  phoneMasked?: string | null;
  roles: string[];
  activeRole: string;
  languagePreference: 'en-IN' | 'bn-IN';
}

export interface AuthSessionSummary {
  sessionId: string;
  deviceName: string;
  createdAt: string;
  lastRotatedAt: string;
  expiresAt: string;
  current: boolean;
  mfaVerified: boolean;
}

export interface AuthSessionResponse {
  user: CustomerUserSummary;
  tokens: AuthTokens;
  session: AuthSessionSummary;
}

export interface OtpSendResponse {
  challengeId: string;
  channel: OtpChannel;
  maskedDestination: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface PendingOtpChallenge {
  challengeId: string;
  identifier: string;
  channel: OtpChannel;
  maskedDestination: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Array<{ field?: string; issue: string; code?: string }>;
  };
}
