import type { ResolvedRoof } from '../../params';
import { buildRoof } from '../roof';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedRoof> = { build: buildRoof };
