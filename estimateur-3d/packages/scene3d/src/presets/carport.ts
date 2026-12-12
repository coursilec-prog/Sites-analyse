import { carportNotice, describeCarport } from '../describe';
import { carport as sketch } from '../fallback-svg';
import type { ResolvedCarport } from '../params';
import { resolveCarport } from '../params';
import type { CarportParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<CarportParams, ResolvedCarport> = {
  resolve: resolveCarport,
  defaults: () => ({ family: 'frame', preset: 'carport', width: 6, depth: 5, height: 2.3, vehicles: 2 }),
  describe: describeCarport,
  notice: carportNotice,
  sketch,
};
