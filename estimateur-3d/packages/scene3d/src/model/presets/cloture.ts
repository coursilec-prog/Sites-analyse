import type { ResolvedFence } from '../../params';
import { drawnFence } from '../../params';
import { buildFence } from '../fence';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedFence> = {
  build: buildFence,
  animated: (p) => [p.gate ? p.gate.open : 0, p.length],
  withAnimated: (p, [open, length = p.length]) => ({
    ...p,
    ...drawnFence(length),
    gate: p.gate && { ...p.gate, open: open ?? p.gate.open },
  }),
};
