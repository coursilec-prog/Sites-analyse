import type { ResolvedFence } from '../../params';
import { buildFence } from '../fence';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedFence> = {
  build: buildFence,
  animated: (p) => [p.gate ? p.gate.open : 0],
  withAnimated: (p, v) => (p.gate ? { ...p, gate: { ...p.gate, open: v[0] ?? p.gate.open } } : p),
};
