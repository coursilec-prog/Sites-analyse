/**
 * Surfaces of the « studio » look: from the material ids of the models to patterns and finishes.
 * The models stay as they are; only this table knows how each material should catch the light.
 */
import type { MeshStandardMaterial } from 'three';
import type { MaterialSpec } from '../model/parts';
import type { Pattern } from './studio';

export interface Surface {
  pattern?: Pattern;
  color?: string;
  roughness?: number;
  metalness?: number;
  env?: number;
}

/** Hue in degrees, saturation and lightness (0 to 1) of a `#rrggbb` colour. */
function hsl(color: string): { h: number; s: number; l: number } {
  const n = Number.parseInt(color.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(2 * l - 1)), l };
}

/** Roof coverings are told apart by their finish: metal is the smooth one, clay the warm one. */
function covering(spec: MaterialSpec): Surface {
  const { h, s } = hsl(spec.color);
  if ((spec.roughness ?? 0.85) < 0.55) return { roughness: 0.55, metalness: 0.25, env: 0.45 };
  if (s > 0.06 && h > 180 && h < 260) return { pattern: 'slate', roughness: 0.55, env: 0.8 };
  // Whatever its tint: a concrete tile is flat and rough, a clay tile is curved.
  if ((spec.roughness ?? 0) > 0.92) return { pattern: 'shingle', env: 0.5 };
  if ((spec.roughness ?? 0) > 0.88) return { pattern: 'flat-tile', env: 0.6 };
  return { pattern: 'clay-tile', env: 0.6 };
}

/** Real boards are paler and less orange than a flat colour chosen for a plain drawing. */
function weathered(color: string): string {
  const n = Number.parseInt(color.slice(1), 16);
  const mix = (shift: number, to: number): string => Math.round(((n >> shift) & 255) * 0.76 + to * 0.24).toString(16).padStart(2, '0');
  return `#${mix(16, 0xc9)}${mix(8, 0xb8)}${mix(0, 0x9f)}`;
}

/** Planted parts of the models, in the greens of the studio trees. */
const LEAVES: Record<string, string> = { shrub: '#93a87a', hedge: '#7e9566', crown: '#8fa673' };

const WOOD = /^(cladding|cladding-board|batten|rafter|planter|stool-seat|entrance-door|door|interior-floor|floor|floor-alt|enclosure-base|plant-room|plant-lid|beam|purlin)$/;
const MIRROR = /^(chrome|sink-steel|bar-handle|handle-steel|mirror|grab-bar)$/;
const METAL = /^(gutter|new-roof|new-roof-seam|bay-frame|pv-rail)$/;

export function surfaceOf(id: string, spec: MaterialSpec): Surface {
  if (spec.kind !== 'solid' || spec.grain) return {};
  // The flat roof of a recent house is a membrane, not a covering.
  if (id === 'roof' && hsl(spec.color).s <= 0.3) return { env: 0.5 };
  if (/^(roof|roof-cover|house-roof|roof-tiles|tiles)$/.test(id)) return covering(spec);
  if (id === 'tile-course') return { env: 0.4 };
  // Flat roof of the generic house behind a product: quieter than the product.
  if (id === 'roof-edge') return { color: '#857a70' };
  if (/^(shrub|hedge|crown)$/.test(id)) return { color: LEAVES[id], env: 0.5 };
  if (/^(plant|plant-top|plant-leaf)$/.test(id)) return { env: 0.6 };
  if (/^(window|opening)$/.test(id)) return { color: '#a7bfce', roughness: 0.08, metalness: 0.55, env: 1.2 };
  if (/^(pv-module|solar-cell)$/.test(id)) return { pattern: 'solar', color: '#e9edf5', roughness: 0.62, metalness: 0, env: 0.45 };
  if (MIRROR.test(id)) return { roughness: id === 'mirror' ? 0.03 : 0.2, metalness: 0.9, env: 1.1 };
  if (id === 'black-glass') return { roughness: 0.07, env: 1 };
  if (METAL.test(id)) return { roughness: 0.4, metalness: 0.5 };
  const { h, s } = hsl(spec.color);
  const brown = h > 12 && h < 44 && s > 0.16;
  if (WOOD.test(id) && brown) return { pattern: 'wood', color: weathered(spec.color) };
  // Boards of a deck, a fence or a kitchen: wood when their colour is one and their finish is not stone.
  if (spec.surface === 'wood') return { pattern: 'wood', color: weathered(spec.color) };
  return {};
}

/**
 * Texture coordinates in metres on scaled boxes: the unit cube is stretched by its instance, so the
 * pattern is laid out from the real size of each face. Wood runs along the longest side, from a
 * different place on every board.
 */
export function layInMetres(material: MeshStandardMaterial, along: boolean): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
#ifdef USE_INSTANCING
  {
    vec3 size = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
    vec2 side = abs( normal.x ) > 0.5 ? size.zy : ( abs( normal.y ) > 0.5 ? size.xz : size.xy );
    vec2 metres = uv * side;
    ${along ? `if ( side.y > side.x ) metres = metres.yx;
    metres.x *= 0.45;
    metres += fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 50.0 + 0.5 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * vec2( 437.585, 214.731 ) );` : ''}
    #ifdef USE_MAP
      vMapUv = ( mapTransform * vec3( metres, 1.0 ) ).xy;
    #endif
    #ifdef USE_BUMPMAP
      vBumpMapUv = ( bumpMapTransform * vec3( metres, 1.0 ) ).xy;
    #endif
  }
#endif`,
    );
  };
  material.customProgramCacheKey = () => (along ? 'metres-along' : 'metres');
}
