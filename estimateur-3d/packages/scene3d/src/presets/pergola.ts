import { describePergola } from '../describe';
import { pergola as sketch } from '../fallback-svg';
import type { ResolvedPergola } from '../params';
import { resolvePergola } from '../params';
import type { PergolaParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<PergolaParams, ResolvedPergola> = {
  resolve: resolvePergola,
  defaults: () => ({ family: 'frame', preset: 'pergola', width: 4, depth: 3, height: 2.5 }),
  describe: describePergola,
  notice: () => null,
  sketch,
};
