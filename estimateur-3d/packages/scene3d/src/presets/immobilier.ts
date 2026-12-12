import { describeProperty, propertyNotice } from '../describe';
import { property as sketch } from '../fallback-svg';
import type { ResolvedProperty } from '../params';
import { resolveProperty } from '../params';
import type { PropertyParams } from '../types';
import type { PresetKit } from './types';

export const preset: PresetKit<PropertyParams, ResolvedProperty> = {
  resolve: resolveProperty,
  defaults: () => ({ family: 'building', preset: 'immobilier', kind: 'house', area: 110, rooms: 5, plot: 500, garden: true }),
  describe: describeProperty,
  notice: propertyNotice,
  sketch,
};
