import { describeRoof, roofNotice } from '../describe';
import { roof as sketch } from '../fallback-svg';
import type { ResolvedRoof } from '../params';
import { resolveRoof } from '../params';
import type { RoofParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<RoofParams, ResolvedRoof> = {
  resolve: resolveRoof,
  defaults: () => ({ family: 'energy', preset: 'roof', roofShape: 'gable', panArea: 30, pitch: 30, facing: 'south' }),
  describe: describeRoof,
  notice: roofNotice,
  sketch,
};
