export const ACTIVE_USER_ROLES = [
  'CUSTOMER',
  'RESTAURANT_OWNER',
  'RESTAURANT_MANAGER',
  'KITCHEN_STAFF',
  'DELIVERY_PARTNER',
  'SUPPORT_AGENT',
  'OPS_ADMIN',
  'FINANCE_ADMIN',
  'SUPER_ADMIN',
] as const;

export type ActiveUserRole = (typeof ACTIVE_USER_ROLES)[number];

export const LEGACY_RETIRED_ROLES = ['INSPECTOR', 'INSPECTION_REVIEWER', 'TRUST_ADMIN'] as const;

export type LegacyRetiredRole = (typeof LEGACY_RETIRED_ROLES)[number];

/**
 * Full enum retained for backward-compatible reads/saves on historical DB user documents.
 * New role assignments must validate against ACTIVE_USER_ROLES.
 */
export const USER_ROLES = [
  'CUSTOMER',
  'RESTAURANT_OWNER',
  'RESTAURANT_MANAGER',
  'KITCHEN_STAFF',
  'DELIVERY_PARTNER',
  'INSPECTOR',
  'INSPECTION_REVIEWER',
  'SUPPORT_AGENT',
  'OPS_ADMIN',
  'TRUST_ADMIN',
  'FINANCE_ADMIN',
  'SUPER_ADMIN',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function isActiveUserRole(role: string): role is ActiveUserRole {
  return (ACTIVE_USER_ROLES as readonly string[]).includes(role);
}

export const ACCOUNT_STATUSES = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'LOCKED',
  'DEACTIVATED',
  'DELETION_REQUESTED',
] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const LANGUAGE_PREFERENCES = ['en-IN', 'bn-IN'] as const;
export type LanguagePreference = (typeof LANGUAGE_PREFERENCES)[number];

export type OtpChannel = 'sms' | 'email';
export type OtpPurpose = 'auth' | 'recovery' | 'mfa';
export type ChallengePurpose = 'otp_auth' | 'password_recovery' | 'mfa_step_up';
export const AUTH_LOGIN_METHODS = [
  'password',
  'otp_sms',
  'otp_email',
  'register',
  'mfa_step_up',
] as const;
export type AuthLoginMethod = (typeof AUTH_LOGIN_METHODS)[number];
export const AUTH_LOGIN_OUTCOMES = [
  'SUCCESS',
  'FAILED_INVALID_CREDENTIALS',
  'FAILED_RATE_LIMITED',
  'FAILED_INACTIVE_ACCOUNT',
] as const;
export type AuthLoginOutcome = (typeof AUTH_LOGIN_OUTCOMES)[number];
export const RATE_LIMIT_SCOPES = [
  'otp_send',
  'otp_verify',
  'login_fail',
  'recovery_send',
  'recovery_verify',
  'mfa_verify',
] as const;
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number];

export const CONSENT_TYPES = [
  'TERMS_AND_PRIVACY',
  'ORDER_NOTIFICATIONS',
  'SAFETY_ALERTS',
  'MARKETING_PROMOTIONS',
  'PRECISE_LOCATION',
  'ACCOUNT_DELETION',
] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export const CONSENT_SOURCES = [
  'register',
  'otp_register',
  'profile_preferences',
  'location_prompt',
  'account_deletion',
] as const;

export type ConsentSource = (typeof CONSENT_SOURCES)[number];

export const ACCOUNT_STATUS_TRANSITIONS: Readonly<Record<AccountStatus, readonly AccountStatus[]>> =
  {
    PENDING_VERIFICATION: ['ACTIVE', 'DEACTIVATED', 'DELETION_REQUESTED'],
    ACTIVE: ['SUSPENDED', 'LOCKED', 'DEACTIVATED', 'DELETION_REQUESTED'],
    SUSPENDED: ['ACTIVE', 'DEACTIVATED', 'DELETION_REQUESTED'],
    LOCKED: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'DELETION_REQUESTED'],
    DEACTIVATED: ['ACTIVE', 'DELETION_REQUESTED'],
    DELETION_REQUESTED: [],
  };

export function canTransitionAccountStatus(from: AccountStatus, to: AccountStatus): boolean {
  if (from === to) {
    return true;
  }
  return ACCOUNT_STATUS_TRANSITIONS[from].includes(to);
}

export interface Clock {
  now(): Date;
}

export const SYSTEM_CLOCK: Clock = {
  now: () => new Date(),
};

export interface OtpDeliveryMessage {
  challengeId: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
  destination: string;
  maskedDestination: string;
  code: string;
  bodyText: string;
  expiresAt: Date;
}

export interface OtpSenderAdapter {
  sendOtp(message: OtpDeliveryMessage): Promise<void>;
}

export interface RequestMetadata {
  ipAddress: string;
  userAgent?: string;
  deviceName?: string;
  requestId?: string;
}

export interface UserRecord {
  id: string;
  name: string;
  emailNormalized?: string | null;
  phoneNormalized?: string | null;
  passwordHash?: string | null;
  roles: UserRole[];
  status: AccountStatus;
  languagePreference: LanguagePreference;
  phoneVerified: boolean;
  emailVerified: boolean;
  lastLoginAt?: Date | null;
  passwordChangedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSessionRecord {
  id: string;
  sessionId: string;
  userId: string;
  tokenFamilyId: string;
  currentGeneration: number;
  currentRefreshTokenHash: string;
  deviceName: string;
  ipHash: string;
  userAgentSummary: string;
  expiresAt: Date;
  lastRotatedAt: Date;
  revokedAt?: Date | null;
  revocationReason?: string | null;
  mfaVerifiedAt?: Date | null;
  createdAt: Date;
}

export interface UserLoginRecord {
  id: string;
  loginId: string;
  userId?: string | null;
  sessionId?: string | null;
  identifierMasked: string;
  authMethod: AuthLoginMethod;
  outcome: AuthLoginOutcome;
  failureReason?: string | null;
  deviceName: string;
  ipHash: string;
  userAgentSummary: string;
  loggedInAt: Date;
  createdAt: Date;
}

export interface AuthChallengeRecord {
  id: string;
  challengeId: string;
  purpose: ChallengePurpose;
  channel: OtpChannel;
  identifierNormalized: string;
  userId?: string | null;
  secretHash: string;
  attempts: number;
  maxAttempts: number;
  invalidatedAt?: Date | null;
  usedAt?: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentType;
  granted: boolean;
  policyVersion: string;
  acceptedAt: Date;
  source: ConsentSource;
  note?: string | null;
}

export interface UserProfileDto {
  id: string;
  name: string;
  emailMasked?: string | null;
  phoneMasked?: string | null;
  roles: UserRole[];
  activeRole: UserRole;
  status: AccountStatus;
  languagePreference: LanguagePreference;
  phoneVerified: boolean;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthSessionSummaryDto {
  sessionId: string;
  deviceName: string;
  createdAt: string;
  lastRotatedAt: string;
  expiresAt: string;
  current: boolean;
  mfaVerified: boolean;
}

export interface UserLoginDto {
  loginId: string;
  sessionId?: string | null;
  identifierMasked: string;
  authMethod: AuthLoginMethod;
  outcome: AuthLoginOutcome;
  failureReason?: string | null;
  deviceName: string;
  userAgentSummary: string;
  loggedInAt: string;
}

export interface AuthTokensDto {
  tokenType: 'Bearer';
  accessToken: string;
  refreshToken: string;
  accessExpiresInSeconds: number;
  refreshExpiresInSeconds: number;
}

export interface AuthSessionResponseDto {
  user: UserProfileDto;
  tokens: AuthTokensDto;
  session: AuthSessionSummaryDto;
}

export interface OtpSendResponseDto {
  challengeId: string;
  channel: OtpChannel;
  maskedDestination: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface ForgotPasswordResponseDto {
  accepted: true;
  message: string;
  expiresInSeconds: number;
}

export interface RateLimitState {
  allowed: boolean;
  retryAfterSeconds: number;
  count: number;
}

export type CreateUserInput = {
  name: string;
  emailNormalized?: string | null;
  phoneNormalized?: string | null;
  passwordHash?: string | null;
  roles: UserRole[];
  status: AccountStatus;
  languagePreference: LanguagePreference;
  phoneVerified: boolean;
  emailVerified: boolean;
  now: Date;
};

export type CreateSessionInput = {
  sessionId: string;
  userId: string;
  tokenFamilyId: string;
  currentGeneration: number;
  currentRefreshTokenHash: string;
  deviceName: string;
  ipHash: string;
  userAgentSummary: string;
  expiresAt: Date;
  now: Date;
};

export type CreateUserLoginInput = {
  loginId: string;
  userId?: string | null;
  sessionId?: string | null;
  identifierMasked: string;
  authMethod: AuthLoginMethod;
  outcome: AuthLoginOutcome;
  failureReason?: string | null;
  deviceName: string;
  ipHash: string;
  userAgentSummary: string;
  loggedInAt: Date;
};

export type CreateChallengeInput = {
  challengeId: string;
  purpose: ChallengePurpose;
  channel: OtpChannel;
  identifierNormalized: string;
  userId?: string | null;
  secretHash: string;
  maxAttempts: number;
  expiresAt: Date;
  now: Date;
};

export interface IdentityStore {
  findUserById(userId: string): Promise<UserRecord | null>;
  findUserByIdentifier(identifier: {
    emailNormalized?: string;
    phoneNormalized?: string;
  }): Promise<UserRecord | null>;
  createUserWithConsent(
    userInput: CreateUserInput,
    consent?: {
      consentType: 'TERMS_AND_PRIVACY';
      policyVersion: string;
      source: 'register' | 'otp_register';
    },
  ): Promise<UserRecord>;
  appendConsentRecord(input: {
    userId: string;
    consentType: ConsentType;
    granted: boolean;
    policyVersion: string;
    source: ConsentSource;
    note?: string | null;
    now: Date;
  }): Promise<ConsentRecord>;
  listConsentRecordsForUser(userId: string, limit?: number): Promise<ConsentRecord[]>;
  listUsers(options?: {
    role?: UserRole;
    status?: AccountStatus;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ users: UserRecord[]; totalCount: number }>;
  updateUser(
    userId: string,
    patch: Partial<
      Pick<
        UserRecord,
        | 'name'
        | 'roles'
        | 'languagePreference'
        | 'status'
        | 'phoneVerified'
        | 'emailVerified'
        | 'passwordHash'
        | 'passwordChangedAt'
        | 'lastLoginAt'
      >
    >,
    now: Date,
  ): Promise<UserRecord | null>;

  createSession(input: CreateSessionInput): Promise<UserSessionRecord>;
  findSessionById(sessionId: string): Promise<UserSessionRecord | null>;
  listActiveSessionsForUser(userId: string, now: Date): Promise<UserSessionRecord[]>;
  rotateSessionRefreshHash(params: {
    sessionId: string;
    expectedRefreshTokenHash: string;
    nextRefreshTokenHash: string;
    nextGeneration: number;
    nextExpiresAt: Date;
    now: Date;
  }): Promise<UserSessionRecord | null>;
  markSessionMfaVerified(sessionId: string, mfaVerifiedAt: Date): Promise<UserSessionRecord | null>;
  revokeSession(sessionId: string, reason: string, now: Date): Promise<boolean>;
  revokeAllUserSessions(userId: string, reason: string, now: Date): Promise<number>;

  recordUserLogin(input: CreateUserLoginInput): Promise<UserLoginRecord>;
  listUserLogins(userId: string, limit?: number): Promise<UserLoginRecord[]>;

  createChallenge(input: CreateChallengeInput): Promise<AuthChallengeRecord>;
  findLatestActiveChallenge(
    identifierNormalized: string,
    purpose: ChallengePurpose,
    now: Date,
  ): Promise<AuthChallengeRecord | null>;
  findChallengeById(challengeId: string): Promise<AuthChallengeRecord | null>;
  recordFailedChallengeAttempt(challengeId: string, now: Date): Promise<AuthChallengeRecord | null>;
  consumeChallengeAtomically(challengeId: string, now: Date): Promise<AuthChallengeRecord | null>;

  consumeRateLimitWindow(params: {
    scope: RateLimitScope;
    subjectKey: string;
    maxCount: number;
    windowSeconds: number;
    blockSeconds: number;
    now: Date;
  }): Promise<RateLimitState>;
  getRateLimitBlockStatus(params: {
    scope: RateLimitScope;
    subjectKey: string;
    now: Date;
  }): Promise<RateLimitState>;
  resetRateLimit(scope: RateLimitScope, subjectKey: string): Promise<void>;
}
