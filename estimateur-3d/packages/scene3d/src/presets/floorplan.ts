import { describeFloorplan, floorplanNotice } from '../describe';
import { floorplan as sketch } from '../fallback-svg';
import type { ResolvedFloorplan } from '../params';
import { resolveFloorplan } from '../params';
import type { FloorplanParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<FloorplanParams, ResolvedFloorplan> = {
  resolve: resolveFloorplan,
  defaults: () => ({ family: 'energy', preset: 'floorplan', rooms: [{ area: 28, kw: 3.5 }, { area: 12, kw: 2 }] }),
  describe: describeFloorplan,
  notice: floorplanNotice,
  sketch,
};
