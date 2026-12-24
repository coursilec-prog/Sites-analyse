/**
 * The product as a GLB file, for trials outside the page (Android viewers, control renders). Only scripts
 * import it: the page has no use for it, no phone opens a GLB made on the spot.
 */
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Baked } from './bake';

export async function glbOf(baked: Baked): Promise<Uint8Array<ArrayBuffer>> {
  baked.group.updateMatrixWorld(true);
  const bytes = await new GLTFExporter().parseAsync(baked.group, { binary: true, maxTextureSize: 1024 });
  return new Uint8Array(bytes as ArrayBuffer);
}
