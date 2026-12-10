import { TRADE_IDS, isDepartmentCode } from '@e3d/core';
import type { TradeId } from '@e3d/core';
import type { JobContext } from '../context';
import { RefusalError } from '../context';

export function requireTrade(ctx: JobContext): TradeId {
  const trade = ctx.options.trade;
  if (!trade || !(TRADE_IDS as readonly string[]).includes(trade)) {
    throw new RefusalError(`--trade attendu parmi : ${TRADE_IDS.join(', ')}.`);
  }
  return trade as TradeId;
}

export function requireDepartment(ctx: JobContext): string {
  const department = ctx.options.departement?.toUpperCase();
  if (!department || !isDepartmentCode(department)) throw new RefusalError('--departement attendu (01 à 95, 2A, 2B, 971 à 976).');
  return department;
}

export function limitOf(ctx: JobContext, fallback: number): number {
  return ctx.options.limit ?? fallback;
}

export function operatorOf(ctx: JobContext): string {
  const by = ctx.options.by?.trim() || ctx.config.agents.operator;
  if (!by) throw new RefusalError('Une approbation porte le nom de son auteur (--by).');
  return by;
}

/** Optional filters of the batch jobs: checked when given, `null` otherwise. */
export function tradeFilter(ctx: JobContext): TradeId | null {
  return ctx.options.trade === undefined ? null : requireTrade(ctx);
}

export function departmentFilter(ctx: JobContext): string | null {
  return ctx.options.departement === undefined ? null : requireDepartment(ctx);
}
