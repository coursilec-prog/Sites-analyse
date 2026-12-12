import type { ResolvedFloorplan } from '../../params';
import { buildFloorplan } from '../floorplan';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedFloorplan> = { build: buildFloorplan };
