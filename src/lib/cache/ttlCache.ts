interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** Result of a cache read: `hit` with the value, or a miss. */
export interface CacheLookupResult<T> {
  hit: boolean;
  value?: T;
}

/**
 * Bounded in-memory TTL cache with automatic expiry and least-recently-used (LRU) eviction.
 */
export class TTLCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;

  /**
   * Creates a bounded TTL cache.
   * @param maxEntries Maximum number of cached items before evicting the oldest entry.
   * @param defaultTtlMs Default time-to-live in milliseconds.
   */
  constructor(maxEntries: number, defaultTtlMs: number) {
    this.maxEntries = Math.max(1, maxEntries);
    this.defaultTtlMs = Math.max(1, defaultTtlMs);
  }

  /**
   * Retrieves a non-expired value by key.
   */
  get(key: string, now: number = Date.now()): CacheLookupResult<T> {
    const entry = this.store.get(key);
    if (!entry) {
      return { hit: false };
    }
    if (now >= entry.expiresAt) {
      this.store.delete(key);
      return { hit: false };
    }
    // Re-insert so Map order tracks recency: eviction then removes the least recently used key.
    this.store.delete(key);
    this.store.set(key, entry);
    return { hit: true, value: entry.value };
  }

  /**
   * Stores a value with optional custom TTL, evicting expired or oldest entries if full.
   */
  set(key: string, value: T, ttlMs: number = this.defaultTtlMs, now: number = Date.now()): void {
    this.pruneExpired(now);
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: now + Math.max(1, ttlMs),
    });
  }

  /**
   * Removes all expired entries from the cache.
   */
  pruneExpired(now: number = Date.now()): void {
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Clears all entries from the cache.
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Current number of entries stored in the cache.
   */
  get size(): number {
    return this.store.size;
  }
}
