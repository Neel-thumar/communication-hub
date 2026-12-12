export interface RateLimitDecision {
  readonly allowed: boolean;
  /** How long until a request of the same cost would be allowed; 0 if allowed. */
  readonly retryAfterMs: number;
}

export interface TokenBucketOptions {
  /** The largest burst allowed. */
  readonly capacity: number;
  /** How many requests per second are allowed over time. */
  readonly refillPerSecond: number;
  /** Bounds memory: once exceeded, buckets that are full again are dropped. */
  readonly maxKeys?: number;
  readonly now?: () => number;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/**
 * A token-bucket limiter keyed by string (an IP address, a credential ID, ...).
 * In-process only: with several API replicas each keeps its own counts.
 */
export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;

  constructor(options: TokenBucketOptions) {
    if (options.capacity < 1 || options.refillPerSecond <= 0) {
      throw new Error("Rate limit capacity and refill rate must be positive.");
    }
    this.capacity = options.capacity;
    this.refillPerMs = options.refillPerSecond / 1000;
    this.maxKeys = options.maxKeys ?? 10_000;
    this.now = options.now ?? Date.now;
  }

  /** Spends `cost` tokens if the key has them. */
  take(key: string, cost = 1): RateLimitDecision {
    const bucket = this.refilled(key);
    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return { allowed: true, retryAfterMs: 0 };
    }
    return { allowed: false, retryAfterMs: this.waitFor(bucket, cost) };
  }

  /** Whether `cost` tokens are available, without spending them. */
  peek(key: string, cost = 1): RateLimitDecision {
    const existing = this.buckets.get(key);
    if (!existing) return { allowed: true, retryAfterMs: 0 };
    const bucket = this.refill(existing);
    return bucket.tokens >= cost
      ? { allowed: true, retryAfterMs: 0 }
      : { allowed: false, retryAfterMs: this.waitFor(bucket, cost) };
  }

  /** Spends tokens even if there are fewer than `cost` (never goes below zero). */
  penalize(key: string, cost = 1): void {
    const bucket = this.refilled(key);
    bucket.tokens = Math.max(0, bucket.tokens - cost);
  }

  get size(): number {
    return this.buckets.size;
  }

  private waitFor(bucket: Bucket, cost: number): number {
    return Math.ceil((cost - bucket.tokens) / this.refillPerMs);
  }

  private refill(bucket: Bucket): Bucket {
    const now = this.now();
    const elapsed = Math.max(0, now - bucket.updatedAt);
    bucket.tokens = Math.min(
      this.capacity,
      bucket.tokens + elapsed * this.refillPerMs,
    );
    bucket.updatedAt = now;
    return bucket;
  }

  private refilled(key: string): Bucket {
    const existing = this.buckets.get(key);
    if (existing) return this.refill(existing);
    if (this.buckets.size >= this.maxKeys) this.evict();
    const bucket = { tokens: this.capacity, updatedAt: this.now() };
    this.buckets.set(key, bucket);
    return bucket;
  }

  // A full bucket carries no information, so forgetting it changes nothing.
  private evict(): void {
    for (const [key, bucket] of this.buckets) {
      if (this.refill(bucket).tokens >= this.capacity) this.buckets.delete(key);
    }
    // If every key is mid-burst, drop the oldest so memory stays bounded.
    if (this.buckets.size >= this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }
  }
}
