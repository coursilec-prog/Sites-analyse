import type { ResolvedExtension } from '../../params';
import { buildExtension } from '../volume';
import type { ModelKit } from './types';

export const model: ModelKit<ResolvedExtension> = { build: buildExtension };
