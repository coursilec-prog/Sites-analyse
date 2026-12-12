/**
 * Global monthly spending cap. Every metered call (LLM, paid API) reserves its maximum cost first;
 * when the month's total plus the reservation would exceed the cap, the call is refused and the job
 * stops with the status `budget-stopped`, which stops the chain.
 *
 * The month is the calendar month in Paris. Simulation and live mode have separate databases, so
 * simulated costs never eat into the real budget.
 */
import type { Clock } from './clock';
import { parisMonth } from './clock';
import type { Database } from './db';
import type { RunJournal } from './runs';

export class BudgetExceededError extends Error {
  override name = 'BudgetExceededError';
}

export class Budget {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    readonly monthlyCapUsd: number,
    private readonly journal: RunJournal,
  ) {}

  /** Total recorded this month (every run, this one included). */
  spentThisMonth(): number {
    const month = parisMonth(this.clock.now());
    const row = this.db.get<{ total: number | null }>('SELECT SUM(cost_usd) AS total FROM job_runs WHERE month = ?', [month]);
    return Math.round((row?.total ?? 0) * 1e6) / 1e6;
  }

  remaining(): number {
    return Math.max(0, Math.round((this.monthlyCapUsd - this.spentThisMonth()) * 1e6) / 1e6);
  }

  /** Throws when `maxUsd` more would exceed the cap. */
  reserve(maxUsd: number, what: string): void {
    if (!Number.isFinite(maxUsd) || maxUsd < 0) throw new BudgetExceededError(`Réservation invalide pour ${what}.`);
    const spent = this.spentThisMonth();
    if (spent + maxUsd > this.monthlyCapUsd + 1e-9) {
      throw new BudgetExceededError(
        `Plafond mensuel atteint : ${spent.toFixed(4)} USD dépensés, ${maxUsd.toFixed(4)} USD demandés pour ${what}, ` +
          `plafond ${this.monthlyCapUsd.toFixed(2)} USD. La chaîne s'arrête.`,
      );
    }
  }

  /** Records what a call actually cost. */
  charge(usd: number): void {
    this.journal.addCost(usd);
  }
}
