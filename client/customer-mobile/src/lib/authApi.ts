/**
 * Typed authentication API client wrappers for the existing CP-05 backend endpoints.
 * Zero duplicate auth logic — all validation, hashing, lockout & OTP live on the server.
 */

import type { BhojoraApiClient } from '@/lib/apiClient';
import type {
  AuthSessionResponse,
  AuthSessionSummary,
  CustomerUserSummary,
  OtpChannel,
  OtpSendResponse,
} from '@/types/api';

export interface LoginWithPasswordInput {
  identifier: string;
  password: string;
  deviceName?: string;
}

export interface RegisterAccountInput {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  languagePreference?: 'en-IN' | 'bn-IN';
  acceptTerms: true;
  deviceName?: string;
}

export interface SendOtpInput {
  identifier: string;
  channel?: OtpChannel;
}

export interface VerifyOtpInput {
  challengeId: string;
  identifier: string;
  otp: string;
  name?: string;
  languagePreference?: 'en-IN' | 'bn-IN';
  acceptTerms?: boolean;
  deviceName?: string;
}

export interface UpdateProfileInput {
  name?: string;
  languagePreference?: 'en-IN' | 'bn-IN';
}

export interface ForgotPasswordResponse {
  accepted: true;
  message: string;
  expiresInSeconds: number;
}

export interface ResetPasswordInput {
  identifier: string;
  token: string;
  newPassword: string;
}

export function createAuthApi(apiClient: BhojoraApiClient) {
  return {
    loginWithPassword(input: LoginWithPasswordInput): Promise<AuthSessionResponse> {
      return apiClient.request<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
    },

    registerAccount(input: RegisterAccountInput): Promise<AuthSessionResponse> {
      return apiClient.request<AuthSessionResponse>('/auth/register', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
    },

    sendOtp(input: SendOtpInput): Promise<OtpSendResponse> {
      return apiClient.request<OtpSendResponse>('/auth/otp/send', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
    },

    verifyOtp(input: VerifyOtpInput): Promise<AuthSessionResponse> {
      return apiClient.request<AuthSessionResponse>('/auth/otp/verify', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
    },

    getMyProfile(): Promise<CustomerUserSummary> {
      return apiClient.request<CustomerUserSummary>('/users/me');
    },

    updateProfile(input: UpdateProfileInput): Promise<CustomerUserSummary> {
      return apiClient.request<CustomerUserSummary>('/users/me', {
        method: 'PATCH',
        body: input,
      });
    },

    listSessions(): Promise<{ sessions: AuthSessionSummary[] }> {
      return apiClient.request<{ sessions: AuthSessionSummary[] }>('/auth/sessions');
    },

    revokeSession(sessionId: string): Promise<{ revoked: boolean; sessionId: string }> {
      return apiClient.request<{ revoked: boolean; sessionId: string }>(
        `/auth/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' },
      );
    },

    logoutAll(): Promise<{ loggedOutAll: boolean; revokedCount: number }> {
      return apiClient.request<{ loggedOutAll: boolean; revokedCount: number }>(
        '/auth/logout-all',
        { method: 'POST' },
      );
    },

    forgotPassword(identifier: string): Promise<ForgotPasswordResponse> {
      return apiClient.request<ForgotPasswordResponse>('/auth/forgot-password', {
        method: 'POST',
        body: { identifier },
        skipAuth: true,
      });
    },

    resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
      return apiClient.request<{ reset: boolean }>('/auth/reset-password', {
        method: 'POST',
        body: input,
        skipAuth: true,
      });
    },
  };
}
