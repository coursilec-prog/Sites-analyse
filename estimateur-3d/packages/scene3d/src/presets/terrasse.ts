import { describeTerrace, terraceNotice } from '../describe';
import { terrace as sketch } from '../fallback-svg';
import type { ResolvedTerrace } from '../params';
import { resolveTerrace } from '../params';
import type { TerraceParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<TerraceParams, ResolvedTerrace> = {
  resolve: resolveTerrace,
  defaults: () => ({ family: 'ground', preset: 'terrasse', length: 5, width: 4 }),
  describe: describeTerrace,
  notice: terraceNotice,
  sketch,
};
