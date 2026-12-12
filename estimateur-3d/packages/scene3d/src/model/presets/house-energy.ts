import type { ResolvedHouseEnergy } from '../../params';
import { buildHouseEnergy } from '../energy';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedHouseEnergy> = { build: buildHouseEnergy };
