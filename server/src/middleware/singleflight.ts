interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export interface SingleflightCacheOptions {
  ttlMs: number;
  maxEntries?: number;
  now?: () => number;
}

/**
 * Coalesces concurrent rebuilds for the same key so only one loader runs on expiry.
 * Optional stale-while-revalidate fallback prevents thundering herds on transient errors.
 */
export class SingleflightCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options: SingleflightCacheOptions) {
    this.ttlMs = options.ttlMs;
    this.maxEntries = options.maxEntries ?? 256;
    this.now = options.now ?? (() => Date.now());
  }

  async getOrLoad(key: string, loader: () => Promise<T>): Promise<T> {
    const currentMs = this.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAtMs > currentMs) {
      return cached.value;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = (async () => {
      try {
        const fresh = await loader();
        if (this.entries.size >= this.maxEntries && !this.entries.has(key)) {
          const oldestKey = this.entries.keys().next().value;
          if (oldestKey !== undefined) {
            this.entries.delete(oldestKey);
          }
        }
        this.entries.set(key, { value: fresh, expiresAtMs: this.now() + this.ttlMs });
        return fresh;
      } catch (err) {
        if (cached) {
          return cached.value;
        }
        throw err;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  invalidate(key?: string): void {
    if (key === undefined) {
      this.entries.clear();
      return;
    }
    this.entries.delete(key);
  }
}
