import { describeVeranda } from '../describe';
import { veranda as sketch } from '../fallback-svg';
import type { ResolvedVeranda } from '../params';
import { resolveVeranda } from '../params';
import type { VerandaParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<VerandaParams, ResolvedVeranda> = {
  resolve: resolveVeranda,
  defaults: () => ({ family: 'glazed', preset: 'veranda', width: 5, depth: 3.5 }),
  describe: describeVeranda,
  notice: () => null,
  sketch,
};
