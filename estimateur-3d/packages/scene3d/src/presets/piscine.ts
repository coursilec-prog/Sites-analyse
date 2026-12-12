import { describePool } from '../describe';
import { pool as sketch } from '../fallback-svg';
import type { ResolvedPool } from '../params';
import { resolvePool } from '../params';
import type { PoolParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<PoolParams, ResolvedPool> = {
  resolve: resolvePool,
  defaults: () => ({ family: 'pool', preset: 'piscine', length: 8, width: 4, deck: 20 }),
  describe: describePool,
  notice: () => null,
  sketch,
};
