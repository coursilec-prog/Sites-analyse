/**
 * Minimum spacing between two calls. Documented limits: ADEME data-fair 10 calls/s per IP,
 * API Recherche d'entreprises 7 requests/s. The pipeline stays below them (8/s and 6/s), and keeps
 * at least the configured delay (2 s by default) between two pages of the same website.
 */
export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const API_LIMITS = {
  /** data.ademe.fr: 10 calls per second and per IP (documented); 8/s used. */
  ademe: { documentedPerSecond: 10, minIntervalMs: 125 },
  /** recherche-entreprises.api.gouv.fr: 7 requests per second (documented); 6/s used. */
  rechercheEntreprises: { documentedPerSecond: 7, minIntervalMs: 167 },
} as const;

export class RateLimiter {
  private last = Number.NEGATIVE_INFINITY;

  constructor(
    private minIntervalMs: number,
    private readonly sleep: Sleep = realSleep,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get interval(): number {
    return this.minIntervalMs;
  }

  /** Raises the spacing (a robots.txt Crawl-delay larger than ours). Never lowers it. */
  atLeast(ms: number): void {
    if (ms > this.minIntervalMs) this.minIntervalMs = ms;
  }

  async wait(): Promise<void> {
    const wait = this.last + this.minIntervalMs - this.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Math.max(this.now(), this.last + this.minIntervalMs);
  }
}

/** A virtual clock for tests: `sleep` advances time instead of waiting. */
export function virtualTime(start = 0): { now: () => number; sleep: Sleep; slept: number[] } {
  let current = start;
  const slept: number[] = [];
  return {
    now: () => current,
    sleep: async (ms) => {
      slept.push(ms);
      current += ms;
    },
    slept,
  };
}
