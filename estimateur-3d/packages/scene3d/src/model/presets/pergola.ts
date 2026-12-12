import type { ResolvedPergola } from '../../params';
import { buildPergola } from '../pergola';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedPergola> = {
  build: buildPergola,
  animated: (p) => [p.louverAngle, p.canvasDeployed],
  withAnimated: (p, v) => ({ ...p, louverAngle: v[0] ?? p.louverAngle, canvasDeployed: v[1] ?? p.canvasDeployed }),
};
