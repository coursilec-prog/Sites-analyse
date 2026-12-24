/** The product as a USDZ file, made on the device: AR Quick Look on the iPhone and the iPad reads nothing else. */
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import type { ResolvedPool } from '../params';
import type { SceneParams } from '../types';
import type { Baked } from './bake';
import { bake } from './bake';
import { flatPool } from './pool-top';
import { productOf } from './product';

/** Product ready for a viewer that draws over the picture of the camera without hiding anything. */
export function bakeForViewer(params: SceneParams): Baked {
  const product = productOf(params);
  const textureSize = product.mode === 'table' ? 512 : 1024;
  const flat = product.params.preset === 'piscine' ? flatPool(product.params as ResolvedPool, product.model, textureSize) : null;
  return flat ? bake({ ...product, model: flat.model }, { textureSize, floor: flat.floor, drawings: flat.drawings }) : bake(product, { textureSize });
}

export async function usdzOf(baked: Baked): Promise<Uint8Array<ArrayBuffer>> {
  baked.group.updateMatrixWorld(true);
  const bytes = await new USDZExporter().parseAsync(baked.group, { quickLookCompatible: true, maxTextureSize: 1024 });
  return new Uint8Array(bytes);
}
