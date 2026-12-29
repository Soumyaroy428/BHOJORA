/**
 * Validated public runtime configuration for Bhojora Customer Mobile (NO secrets).
 */

export interface CustomerMobileEnv {
  apiBaseUrl: string;
  cityCode: 'GANGASAGAR';
  requestTimeoutMs: number;
}

const DEFAULT_API_BASE_URL = 'http://10.0.2.2:4000/api/v1';
const DEFAULT_TIMEOUT_MS = 15_000;

export function loadMobileEnv(): CustomerMobileEnv {
  const rawBaseUrl = process.env['EXPO_PUBLIC_API_BASE_URL']?.trim();
  const rawCity = process.env['EXPO_PUBLIC_CITY_CODE']?.trim().toUpperCase();
  const rawTimeout = Number(process.env['EXPO_PUBLIC_REQUEST_TIMEOUT_MS']);

  const apiBaseUrl = (
    rawBaseUrl && rawBaseUrl.length > 0 ? rawBaseUrl : DEFAULT_API_BASE_URL
  ).replace(/\/+$/, '');

  const cityCode = rawCity === 'GANGASAGAR' || !rawCity ? 'GANGASAGAR' : 'GANGASAGAR';
  const requestTimeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 1_000 && rawTimeout <= 60_000
      ? Math.round(rawTimeout)
      : DEFAULT_TIMEOUT_MS;

  return {
    apiBaseUrl,
    cityCode,
    requestTimeoutMs,
  };
}

export const mobileEnv = loadMobileEnv();
