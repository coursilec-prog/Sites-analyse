import type { ResolvedRoofing } from '../../params';
import { buildToiture } from '../roofing';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedRoofing> = {
  build: buildToiture,
  animated: (p) => [p.cutaway],
  withAnimated: (p, v) => ({ ...p, cutaway: v[0] ?? p.cutaway }),
};
