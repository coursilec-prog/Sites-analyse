import type { ResolvedTerrace } from '../../params';
import { buildTerrace } from '../terrace';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedTerrace> = { build: buildTerrace };
