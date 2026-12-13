import type { ResolvedJoinery } from '../../params';
import { buildJoinery } from '../joinery';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedJoinery> = {
  build: buildJoinery,
  animated: ({ motion: m }) => [m.casement, m.tiltTurn, m.sliding, m.pocket, m.door, m.shutter],
  withAnimated: (p, v) => ({
    ...p,
    motion: {
      casement: v[0] ?? p.motion.casement,
      tiltTurn: v[1] ?? p.motion.tiltTurn,
      sliding: v[2] ?? p.motion.sliding,
      pocket: v[3] ?? p.motion.pocket,
      door: v[4] ?? p.motion.door,
      shutter: v[5] ?? p.motion.shutter,
    },
  }),
};
