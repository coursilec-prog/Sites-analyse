/**
 * Reading the form answers for the scene adapters (`./<trade>.ts`). An unknown option is left out:
 * the scene then falls back to its own default.
 */
import { ralHex } from '@e3d/core';
import type { HexColor, HousingKind } from '@e3d/scene3d';

export type Values = Readonly<Record<string, unknown>>;

export function text(values: Values, id: string): string | undefined {
  const value = values[id];
  return typeof value === 'string' ? value : undefined;
}

export function number(values: Values, id: string): number | undefined {
  const value = values[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function list(values: Values, id: string): string[] {
  const value = values[id];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Value of `table[key]`, or undefined for an unknown key (never an inherited property). */
export function pick<T>(table: Readonly<Record<string, T>>, key: string | undefined): T | undefined {
  return key !== undefined && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Drops the keys whose value is undefined, so that the scene applies its own defaults. */
export function compact<T extends object>(params: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) if (value !== undefined) out[key] = value;
  return out as T;
}

export function colorOf(values: Values, id = 'ral'): HexColor | undefined {
  const option = text(values, id);
  return option === undefined ? undefined : (ralHex(option).toLowerCase() as HexColor);
}

/** Housing kind, read by the heat pump and air conditioning adapters. */
export const PAC_HOUSING: Record<string, HousingKind> = {
  maison: 'house',
  appartement: 'apartment',
};
