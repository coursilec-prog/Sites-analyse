import { describeFence, fenceNotice } from '../describe';
import { fence as sketch } from '../fallback-svg';
import type { ResolvedFence } from '../params';
import { resolveFence } from '../params';
import type { FenceParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<FenceParams, ResolvedFence> = {
  resolve: resolveFence,
  defaults: () => ({
    family: 'fence',
    preset: 'cloture',
    length: 20,
    height: 1.5,
    gate: { kind: 'swing', width: 3.5 },
  }),
  describe: describeFence,
  notice: fenceNotice,
  sketch,
};
