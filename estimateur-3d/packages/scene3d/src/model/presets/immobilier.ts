import type { ResolvedProperty } from '../../params';
import { buildProperty } from '../building';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedProperty> = { build: buildProperty };
