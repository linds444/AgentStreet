type Bucket = { count: number; expires: number };

export class RateLimit {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly limit: number, private readonly windowMs: number, private readonly capacity: number) {}

  allow(key: string, now = Date.now()) {
    const bucket = this.buckets.get(key);
    if (bucket && bucket.expires > now) {
      if (bucket.count >= this.limit) return false;
      bucket.count += 1;
      return true;
    }

    if (this.buckets.size >= this.capacity) {
      for (const [entry, value] of this.buckets) {
        if (value.expires <= now) this.buckets.delete(entry);
      }
      if (this.buckets.size >= this.capacity) return false;
    }

    this.buckets.set(key, { count: 1, expires: now + this.windowMs });
    return true;
  }
}
