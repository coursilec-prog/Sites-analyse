import type { ResolvedBathroom } from '../../params';
import { buildBathroom } from '../bathroom';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedBathroom> = { build: buildBathroom };
