/**
 * Mobile API client foundation wired to the existing Bhojora Express backend (/api/v1).
 * Uses Bearer token authentication + single-flight refresh hook (no cookie/CSRF mode).
 */

import { mobileEnv } from '@/config/env';
import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@/types/api';

export class MobileApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ field?: string; issue: string; code?: string }>,
  ) {
    super(message);
    this.name = 'MobileApiError';
  }
}

export interface ApiClientConfig {
  baseUrl?: string;
  timeoutMs?: number;
  getAccessToken?: () => Promise<string | null>;
  refreshAccessToken?: () => Promise<string | null>;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  signal?: AbortSignal;
}

export class BhojoraApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly getAccessToken: () => Promise<string | null>;
  private readonly refreshAccessToken: () => Promise<string | null>;
  private refreshPromise: Promise<string | null> | null = null;

  constructor(config: ApiClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? mobileEnv.apiBaseUrl).replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? mobileEnv.requestTimeoutMs;
    this.getAccessToken = config.getAccessToken ?? (async () => null);
    this.refreshAccessToken = config.refreshAccessToken ?? (async () => null);
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private async runRefreshOnce(): Promise<string | null> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.refreshAccessToken().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  async request<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...options.headers,
      };
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (!options.skipAuth) {
        const token = await this.getAccessToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      }

      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (response.status === 401 && !options.skipAuth && !retried) {
        const nextToken = await this.runRefreshOnce();
        if (nextToken) {
          return this.request<T>(path, options, true);
        }
      }

      const json = (await response.json().catch(() => null)) as
        ApiSuccessEnvelope<T> | ApiErrorEnvelope | null;

      if (!response.ok) {
        const errObj = json && 'error' in json ? json.error : null;
        throw new MobileApiError(
          response.status,
          errObj?.code ?? 'REQUEST_FAILED',
          errObj?.message ?? `Request failed with status ${response.status}`,
          errObj?.details,
        );
      }

      if (json && 'data' in json) {
        return json.data;
      }
      return json as T;
    } catch (error) {
      if (error instanceof MobileApiError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new MobileApiError(0, 'REQUEST_TIMEOUT', 'Request timed out or was cancelled');
      }
      throw new MobileApiError(
        0,
        'NETWORK_ERROR',
        error instanceof Error ? error.message : 'Unable to reach Bhojora servers',
      );
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
