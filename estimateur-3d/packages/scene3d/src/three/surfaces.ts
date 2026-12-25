/**
 * Surfaces of the « studio » look: from the material ids of the models to patterns and finishes.
 * The models stay as they are; only this table knows how each material should catch the light.
 */
import { Color, LinearSRGBColorSpace, SRGBColorSpace } from 'three';
import type { MeshStandardMaterial } from 'three';
import type { MaterialSpec } from '../model/parts';
import type { Pattern } from './patterns';

export interface Surface {
  pattern?: Pattern;
  /** The pattern runs on from one part to the next: walls cut in pieces, paving, roads. */
  across?: boolean;
  color?: string;
  roughness?: number;
  metalness?: number;
  /** Strength of the reflections of the sky, 1 by default. */
  env?: number;
  /** Radius of the softened edges, in metres. 0 on pieces that continue one another. */
  edge?: number;
  /** How far apart the tones of two boards may be, 0 to 1. */
  tone?: number;
  matter?: 'glass' | 'pane' | 'glow' | undefined;
}

/** Boards of one floor or one fence: enough to tell them apart, not to make a pattern. */
export const BOARDS = 0.16;

/** Hue, saturation and lightness (0 to 1) of a `#rrggbb` colour. */
const hsl = (color: string): { h: number; s: number } => new Color(color).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);

/** Roof coverings are told apart by their finish: metal is the smooth one, clay the warm one. */
function covering(spec: MaterialSpec): Surface {
  const { h, s } = hsl(spec.color);
  if ((spec.roughness ?? 0.85) < 0.55) return { roughness: 0.55, metalness: 0.25, env: 0.45 };
  if (s > 0.06 && h > 0.5 && h < 0.72) return { pattern: 'slate', roughness: 0.55, env: 0.8 };
  // Whatever its tint: a concrete tile is flat and rough, a clay tile is curved.
  if ((spec.roughness ?? 0) > 0.92) return { pattern: 'shingle', env: 0.5 };
  if ((spec.roughness ?? 0) > 0.88) return { pattern: 'flat-tile', env: 0.6 };
  return { pattern: 'clay-tile', env: 0.6 };
}

/** Real boards are paler and less orange than a flat colour chosen for a plain drawing. Mixed as the eye sees them. */
const weathered = (color: string): string => `#${new Color(color).convertLinearToSRGB().lerp(new Color(0.788, 0.722, 0.624), 0.24).getHexString(LinearSRGBColorSpace)}`;

/** Planted parts of the models, in the greens of the studio trees. */
const LEAVES: Record<string, string> = { shrub: '#6f8a4c', hedge: '#5f7d43', crown: '#6b8a4a' };
export const PLANTED = /^(decor-)?(shrub|hedge|crown|plant|plant-top|plant-leaf)$/;
/** Lawns, old and new: drawn by the ground of the scene. */
export const LAWNS = /^(lawn|lawn-new|turf-\d)$/;

const WOOD = /^(decor-wood|cladding|cladding-board|batten|rafter|planter|stool-seat|entrance-door|door|floor|floor-alt|kitchen-floor|bath-floor|vinyl-floor|vanity|plant-room|plant-lid)$/;
const CHROME = /^(chrome|sink-steel|bar-handle|handle-steel|grab-bar)$/;
const METAL = /^(gutter|roof-gutter|new-roof|new-roof-seam|bay-frame|pv-rail|scaffold|drain)$/;
/** Masonry and floors: pieces of one surface, whose drawing must not start again at every joint. */
const RENDER = /^(wall|facade|masonry|render|chimney|decor-gable|road|new-slab|base-plate|old-yard|paver-edge)$/;
const PAVED = /^(slab|pad|pavement|sidewalk|paving|decor-paving)$/;
const STONE = /^(coping|stone-sill|masonry-cap|doorstep|deck-masonry|trim|chimney-cap)$/;

export function surfaceOf(id: string, spec: MaterialSpec): Surface {
  if (spec.kind === 'glass') return { matter: 'glass' };
  if (id === 'glow') return { matter: 'glow' };
  if (spec.kind !== 'solid' || spec.grain === 'ripple') return {};
  // Rooms seen through real windows: the light of the sky hardly gets there.
  if (/^interior-/.test(id)) return { color: id === 'interior-floor' ? '#7c5f45' : '#8f877c', env: 0.2, edge: 0 };
  if (RENDER.test(id) || spec.grain === 'stucco') return { pattern: 'render', across: true, edge: 0, env: 0.3 };
  if (id === 'gravel' || id === 'yard' || spec.grain === 'aggregate') return { pattern: 'gravel', across: true, edge: 0, env: 0.2 };
  if (PAVED.test(id)) return { pattern: 'paving', across: true, edge: 0, env: 0.4, roughness: 0.85 };
  if (id === 'pavers') return { pattern: 'pavers', across: true, edge: 0, env: 0.35, roughness: 0.9 };
  if (id === 'floor-tile') return { pattern: 'stone', across: true, edge: 0, env: 0.8, roughness: 0.42 };
  if (STONE.test(id)) return { pattern: 'stone', across: true, edge: 0.008, env: 0.5, roughness: 0.8 };
  // The flat roof of a recent house is a membrane, not a covering.
  if (id === 'roof' && hsl(spec.color).s < 0.301) return { env: 0.4 };
  if (/^(roof|roof-cover|house-roof|new-roof-tiles|roof-tiles|tiles|decor-roof)$/.test(id)) return { edge: 0, ...covering(spec) };
  if (id === 'tile-course') return { env: 0.3 };
  if (PLANTED.test(id)) return { color: LEAVES[id.replace('decor-', '')] ?? spec.color, env: 0.4 };
  if (/^(window|opening)$/.test(id)) return { matter: 'pane', color: '#a7bfce', roughness: 0.08, metalness: 0.55, edge: 0 };
  if (/^(pv|pv-module|solar-cell)$/.test(id)) return { pattern: 'solar', color: '#e9edf5', roughness: 0.5, metalness: 0, edge: 0 };
  if (id === 'pv-black') return { pattern: 'solar-black', color: '#f2f4f7', roughness: 0.45, metalness: 0, edge: 0 };
  if (CHROME.test(id)) return { color: '#e3e8eb', roughness: 0.22, metalness: 0.9, env: 1.3 };
  if (/^(mirror|black-glass)$/.test(id)) return { pattern: 'gloss', color: id === 'mirror' ? '#d3dfe2' : '#40474d', roughness: 0.08 };
  if (/^(ceramic|sink-basin|tub-inner)$/.test(id)) return { roughness: 0.15, edge: 0.05 };
  if (METAL.test(id)) return { roughness: 0.4, metalness: 0.5 };
  // Boxes whose edges are as wide as they are: round for the light.
  if (/^decor-(gutter|ridge)$/.test(id)) return { edge: 0.055 };
  if (id.startsWith('car-body')) return { roughness: 0.22, edge: 0.05 };
  const { h, s } = hsl(spec.color);
  const brown = h > 0.034 && h < 0.1222 && s > 0.16;
  // Boards of a deck, a fence or a kitchen: wood when their colour is one and their finish is not stone.
  if ((WOOD.test(id) && brown) || spec.surface === 'wood') return { pattern: 'wood', color: weathered(spec.color), env: 0.5, tone: BOARDS };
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
  }
#endif`,
    );
  };
  material.customProgramCacheKey = () => (along ? 'metres-along' : 'metres');
}
