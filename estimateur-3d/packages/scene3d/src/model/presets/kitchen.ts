import type { ResolvedKitchen } from '../../params';
import { buildKitchen } from '../kitchen';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedKitchen> = { build: buildKitchen };
