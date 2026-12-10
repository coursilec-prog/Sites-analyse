/** Time, injectable so that retention, budgets and schedules are tested with fixed dates. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export interface FixedClock extends Clock {
  set(iso: string): void;
  advance(ms: number): void;
}

export function fixedClock(iso: string): FixedClock {
  let current = new Date(iso).getTime();
  if (Number.isNaN(current)) throw new Error(`Invalid date: ${iso}`);
  return {
    now: () => new Date(current),
    set(next) {
      current = new Date(next).getTime();
    },
    advance(ms) {
      current += ms;
    },
  };
}

export const DAY_MS = 86_400_000;

const parisParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day in Paris, `YYYY-MM-DD`. */
export function parisDay(date: Date): string {
  const parts = Object.fromEntries(parisParts.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Calendar month in Paris, `YYYY-MM`: the period of the spending cap. */
export function parisMonth(date: Date): string {
  return parisDay(date).slice(0, 7);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Adds calendar years (29 February falls back to 28 February). */
export function addYears(date: Date, years: number): Date {
  const next = new Date(date.getTime());
  next.setUTCFullYear(next.getUTCFullYear() + years);
  if (next.getUTCDate() !== date.getUTCDate()) next.setUTCDate(0);
  return next;
}

/** File-name friendly timestamp: `2026-12-10T13-05-00-000Z`. */
export function stamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-');
}
