import type { ResolvedCarport } from '../../params';
import { buildCarport } from '../carport';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedCarport> = { build: buildCarport };
