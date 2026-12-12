import type { ResolvedPool } from '../../params';
import { buildPool } from '../pool';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedPool> = { build: buildPool };
