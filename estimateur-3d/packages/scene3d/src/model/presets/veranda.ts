import type { ResolvedVeranda } from '../../params';
import { buildVeranda } from '../veranda';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedVeranda> = {
  build: buildVeranda,
  animated: (p) => [p.openAmount],
  withAnimated: (p, v) => ({ ...p, openAmount: v[0] ?? p.openAmount }),
};
