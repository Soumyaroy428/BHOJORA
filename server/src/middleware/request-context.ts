import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Logger } from '../config/logger';

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,64}$/;
const MAX_SAMPLES_PER_ROUTE = 100;
const MAX_TRACKED_ROUTES = 200;
const SLOW_P95_THRESHOLD_MS = 500;
const MIN_SAMPLES_FOR_ALERT = 10;
const ALERT_COOLDOWN_MS = 60_000;

export function resolveRequestId(rawHeader: string | string[] | undefined): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (SAFE_REQUEST_ID_PATTERN.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
}

/**
 * Normalizes dynamic path segments (UUIDs, hex IDs, prefixed record IDs, integers)
 * so per-route latency tracking stays strictly bounded in memory.
 */
export function normalizeRoutePath(rawPath: string): string {
  const pathOnly = rawPath.split('?')[0] ?? '/';
  return pathOnly
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\b[0-9a-f]{24}\b/gi, ':id')
    .replace(/\b(?:ord|out|rest|del|pay|ref|tkt|off|asgn|usr|doc|cat|itm)_[A-Za-z0-9_-]+\b/g, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
}

export function calculateP95Ms(samples: readonly number[]): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);
  return Number((sorted[idx] ?? 0).toFixed(2));
}

export class RouteLatencyTracker {
  private readonly samplesByRoute = new Map<string, number[]>();
  private readonly lastAlertAtMs = new Map<string, number>();

  constructor(
    private readonly thresholdMs = SLOW_P95_THRESHOLD_MS,
    private readonly minSamples = MIN_SAMPLES_FOR_ALERT,
    private readonly cooldownMs = ALERT_COOLDOWN_MS,
  ) {}

  public record(
    method: string,
    rawPath: string,
    durationMs: number,
    nowMs = Date.now(),
  ): { routeKey: string; p95Ms: number; sampleCount: number; shouldAlert: boolean } {
    const routeKey = `${method.toUpperCase()} ${normalizeRoutePath(rawPath)}`;
    let bucket = this.samplesByRoute.get(routeKey);
    if (!bucket) {
      if (this.samplesByRoute.size >= MAX_TRACKED_ROUTES) {
        const oldestKey = this.samplesByRoute.keys().next().value;
        if (oldestKey) {
          this.samplesByRoute.delete(oldestKey);
          this.lastAlertAtMs.delete(oldestKey);
        }
      }
      bucket = [];
      this.samplesByRoute.set(routeKey, bucket);
    }

    bucket.push(Math.max(0, durationMs));
    if (bucket.length > MAX_SAMPLES_PER_ROUTE) {
      bucket.shift();
    }

    const p95Ms = calculateP95Ms(bucket);
    const lastAlert = this.lastAlertAtMs.get(routeKey);
    const shouldAlert =
      bucket.length >= this.minSamples &&
      p95Ms > this.thresholdMs &&
      (lastAlert === undefined || nowMs - lastAlert >= this.cooldownMs);

    if (shouldAlert) {
      this.lastAlertAtMs.set(routeKey, nowMs);
    }

    return { routeKey, p95Ms, sampleCount: bucket.length, shouldAlert };
  }

  public getSnapshot(): Array<{ routeKey: string; sampleCount: number; p95Ms: number }> {
    return Array.from(this.samplesByRoute.entries()).map(([routeKey, samples]) => ({
      routeKey,
      sampleCount: samples.length,
      p95Ms: calculateP95Ms(samples),
    }));
  }
}

export function createRequestContextMiddleware(logger: Logger) {
  const tracker = new RouteLatencyTracker();

  return (req: Request, res: Response, next: NextFunction): void => {
    const requestId = resolveRequestId(req.headers['x-request-id']);
    const startNs = process.hrtime.bigint();

    res.locals['requestId'] = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      const roundedMs = Number(durationMs.toFixed(2));
      logger.info('http.request.completed', {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: roundedMs,
      });

      const stats = tracker.record(req.method, req.path, roundedMs);
      if (stats.shouldAlert) {
        logger.warn('http.route.slow_p95', {
          requestId,
          route: stats.routeKey,
          p95Ms: stats.p95Ms,
          sampleCount: stats.sampleCount,
          thresholdMs: SLOW_P95_THRESHOLD_MS,
        });
      }
    });

    next();
  };
}
