/**
 * Shading of the « studio » look, added to the standard material of three: edges that catch the light,
 * patterns that run on from one part to the next, contact shade read from the plan of the site, quiet
 * shadow edges, glass that reflects, and window panes with a room behind them.
 */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, Matrix4, RGBAFormat, ShaderChunk, Vector3, Vector4 } from 'three';
import type { IUniform, MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';
import type { SiteShade } from '../layout/site';

/** Contact shade of a model, shared by the materials of its parts and by the ground around them. */
export class SitePlan {
  readonly uniforms = {
    siteMap: { value: blank() },
    /** Corner of the plan, then one over its size. */
    siteRect: { value: new Vector4(0, 0, 1, 1) },
    siteLevels: { value: new Vector3() },
    /** From the world to the space of the model, when its group is moved. */
    siteFrame: { value: new Matrix4() },
    /** Lamps of the product once the evening has come: their place, then their strength. */
    siteLamp: { value: new Vector4(0, 0, 0, 0) },
    /** Light of the lamps that are in the water, when others are lit around it. */
    siteGlow: { value: 0 },
    /** Strength of the contact shade: they come with the pieces that cast them. */
    siteFade: { value: 1 },
  };

  set(shade: SiteShade): void {
    const { siteMap, siteRect, siteLevels } = this.uniforms;
    const { image } = siteMap.value;
    if (image.width === shade.columns && image.height === shade.rows) {
      image.data = shade.data;
    } else {
      siteMap.value.dispose();
      siteMap.value = smooth(new DataTexture(shade.data, shade.columns, shade.rows, RGBAFormat));
    }
    siteMap.value.needsUpdate = true;
    siteRect.value.set(shade.x, shade.z, 1 / shade.width, 1 / shade.depth);
    siteLevels.value.set(...shade.levels);
  }

  dispose(): void {
    this.uniforms.siteMap.value.dispose();
  }
}

function smooth(texture: DataTexture): DataTexture {
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  return texture;
}

function blank(): DataTexture {
  const texture = smooth(new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat));
  texture.needsUpdate = true;
  return texture;
}

const VERTEX_PARS = /* glsl */ `
#include <common>
uniform mat4 siteFrame;
attribute float facet;
#ifdef STUDIO_BATCH
attribute vec4 finish;
varying vec4 vFinish;
#endif
varying vec4 vSite;
varying vec4 vFace;
varying vec4 vFaceU;
varying vec4 vFaceV;`;

/**
 * Where a part is and how large, then its place on the drawing of its matter. The third number of
 * `finish` tells how the drawing is laid, see `Way`.
 */
const VERTEX_UV = /* glsl */ `
#include <uv_vertex>
vec3 partSize = vec3( 1.0 );
mat3 partTurn = mat3( 1.0 );
vec4 partSpot = vec4( position, 1.0 );
vec2 partSeed = vec2( 0.5 );
#ifdef USE_INSTANCING
partSize = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
partTurn = mat3( instanceMatrix[ 0 ].xyz / partSize.x, instanceMatrix[ 1 ].xyz / partSize.y, instanceMatrix[ 2 ].xyz / partSize.z );
partSpot = instanceMatrix * partSpot;
partSeed = fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 50.0 + 0.5 ), vec3( 26.651, 8.233, 47.719 ) ) ) * vec2( 397.585, 114.731 ) );
#endif
float partTone = 1.0;
#ifdef STUDIO_BATCH
float way = floor( finish.z * 0.5 );
#ifdef STUDIO_TONE
if ( way == 1.0 ) partTone += STUDIO_TONE * ( partSeed.x - 0.5 );
#endif
#else
float way = 0.0;
#ifdef STUDIO_TONE
partTone += STUDIO_TONE * ( partSeed.x - 0.5 );
#endif
#endif
#if defined( USE_MAP ) && ( defined( STUDIO_BATCH ) || defined( STUDIO_ACROSS ) )
{
vec3 a = abs( normal );
vec3 q = partSpot.xyz * partTurn;
vec3 across = vec3( a.x > 0.5 ? q.zy : ( a.y > 0.5 ? q.xz : q.xy ), 1.0 );
if ( way > 0.5 ) {
vec2 side = way > 2.5 ? vec2( 1.0 ) : ( a.x > 0.5 ? partSize.zy : ( a.y > 0.5 ? partSize.xz : partSize.xy ) );
across.xy = uv * side;
if ( way < 1.5 ) across.xy = ( side.y > side.x ? across.yx : across.xy ) * vec2( 0.45, 1.0 ) + partSeed * 7.0;
}
vMapUv = ( mapTransform * across ).xy;
}
#endif`;

const VERTEX_END = /* glsl */ `
#include <fog_vertex>
{
vec3 a = abs( normal );
vec3 u = a.x > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
vec3 v = a.y > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
mat3 turn = mat3( modelViewMatrix ) * partTurn;
vFaceU = vec4( turn * u, partTone );
vFaceV = vec4( turn * v, partSeed.y );
vFace = facet > 0.5 ? vec4( dot( position * partSize, u ), dot( position * partSize, v ), dot( partSize, u ) * 0.5, dot( partSize, v ) * 0.5 ) : vec4( 0.0, 0.0, 99.0, 99.0 );
mat4 frame = siteFrame * modelMatrix;
vSite = vec4( ( frame * partSpot ).xyz, normalize( mat3( frame ) * partTurn * ( normal / partSize ) ).y );
#ifdef STUDIO_BATCH
vFinish = vec4( finish.xy, finish.z - 2.0 * way, finish.w );
#endif
}`;

const FRAGMENT_PARS = /* glsl */ `
#include <common>
uniform sampler2D siteMap;
uniform vec4 siteRect;
uniform vec3 siteLevels;
uniform vec4 siteLamp;
uniform float siteGlow;
uniform float siteFade;
#ifdef STUDIO_BATCH
varying vec4 vFinish;
#else
uniform vec4 vFinish;
#endif
varying vec4 vSite;
varying vec4 vFace;
varying vec4 vFaceU;
varying vec4 vFaceV;
#ifdef STUDIO_WATER
uniform vec3 waterFloor;
uniform vec3 waterDeep;
#endif
float siteShade( const in vec4 spot ) {
vec4 s = texture2D( siteMap, ( spot.xz - siteRect.xy ) * siteRect.zw );
vec3 over = spot.y - siteLevels + 0.02;
float flatness = clamp( spot.w, 0.0, 1.0 );
vec3 near = s.rgb * step( 0.0, over ) * exp( - over / mix( 0.3, 0.06, flatness ) );
return siteFade * clamp( max( near.r, max( near.g, near.b ) ) + max( 0.0, s.a - 0.55 ) * 0.9 * ( 1.0 - flatness ), 0.0, 0.88 );
}`;

/** Nine taps weighted like a tent over five texels: a soft edge without the grain of the random disc. */
const SOFT_SHADOW = /* glsl */ `
vec2 at = shadowCoord.xy * shadowMapSize;
vec2 base = floor( at + 0.5 );
vec2 f = at + 0.5 - base;
base = ( base - 0.5 ) / shadowMapSize;
vec3 wu = vec3( 4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x );
vec3 wv = vec3( 4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y );
vec3 du = vec3( ( 3.0 - 2.0 * f.x ) / wu.x - 2.0, ( 3.0 + f.x ) / 7.0, f.x / wu.z + 2.0 ) / shadowMapSize.x;
vec3 dv = vec3( ( 3.0 - 2.0 * f.y ) / wv.x - 2.0, ( 3.0 + f.y ) / 7.0, f.y / wv.z + 2.0 ) / shadowMapSize.y;
shadow = 0.0;
for ( int j = 0; j < 3; j ++ ) for ( int i = 0; i < 3; i ++ ) shadow += wu[ i ] * wv[ j ] * texture( shadowMap, vec3( base + vec2( du[ i ], dv[ j ] ), shadowCoord.z ) );
shadow /= 144.0;
}
return mix( 1.0, shadow, shadowIntensity );
}
#elif defined( SHADOWMAP_TYPE_VSM )`;

/** The shadow functions of three, with the filter above for the lights that use `getShadow`. */
export const SHADOW_PARS = ShaderChunk.shadowmap_pars_fragment.replace(
  /vec2 texelSize ?=[\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/,
  SOFT_SHADOW,
);

/** The holes between small leaves would close up with the distance: their cover is kept level by level. */
const COLOR = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb *= vFaceU.w;
#ifdef STUDIO_LEAF
{
vec2 at = vMapUv * float( textureSize( map, 0 ).x );
diffuseColor.a *= 1.0 + max( 0.0, 0.5 * log2( max( dot( dFdx( at ), dFdx( at ) ), dot( dFdy( at ), dFdy( at ) ) ) ) ) * 0.32;
}
#endif`;

/** Cut on a thin line: a wide one lets the sky through wherever two leaves meet. */
const LEAF_EDGE = /* glsl */ `
#ifdef STUDIO_LEAF
diffuseColor.a = smoothstep( alphaTest, alphaTest + 0.4 * fwidth( diffuseColor.a ), diffuseColor.a );
if ( diffuseColor.a == 0.0 ) discard;
#endif`;

const FINISH = /* glsl */ `
#include <metalnessmap_fragment>
#ifdef STUDIO_BATCH
roughnessFactor *= vFinish.x;
#ifdef STUDIO_GLASS
diffuseColor.a = vFinish.y;
#else
metalnessFactor = vFinish.y;
#endif
#endif`;

/**
 * Near an edge, the normal leans towards the next face: a rounded edge for the light, not for the outline.
 * Less on a part a few pixels wide, where it would only flicker.
 */
const EDGES = /* glsl */ `
#include <normal_fragment_begin>
#ifdef STUDIO_LEAF
normal = nonPerturbedNormal = normalize( vNormal );
#else
{
vec2 px = max( fwidth( vFace.xy ), 1e-5 );
vec2 r = min( max( vec2( vFinish.w ), px * 1.25 ), vFace.zw * 0.5 );
vec2 k = clamp( 1.0 - ( vFace.zw - abs( vFace.xy ) ) / max( r, vec2( 1e-5 ) ), 0.0, 1.0 ) * step( 1e-4, vFinish.w );
k *= k * 0.8 * clamp( vFace.zw / px * 0.2 - 0.2, 0.0, 1.0 );
normal = normalize( normal + normalize( vFaceU.xyz ) * sign( vFace.x ) * k.x + normalize( vFaceV.xyz ) * sign( vFace.y ) * k.y );
}
#endif`;

/** A plant stands in its own print: it only gets a little of that shade. The lamps are one wide light, those of a pool light its water. */
const CONTACT = /* glsl */ `
{
#ifdef STUDIO_WATER
reflectedLight.directDiffuse += max( siteGlow, - siteLamp.w ) * diffuseColor.rgb;
#else
vec3 lamp = siteLamp.xyz - vSite.xyz;
reflectedLight.directDiffuse += max( 0.0, siteLamp.w ) * vec3( 1.0, 0.6, 0.3 ) * diffuseColor.rgb * max( 0.0, dot( normal, mat3( viewMatrix ) * lamp ) ) / ( 0.2 + dot( lamp, lamp ) );
#endif
float open = 1.0 - siteShade( vSite );
#ifdef STUDIO_LEAF
open = mix( 1.0, open, 0.35 );
#endif
reflectedLight.indirectDiffuse *= open;
reflectedLight.indirectSpecular *= open * vFinish.z;
reflectedLight.directDiffuse *= mix( 1.0, open, 0.55 );
reflectedLight.directSpecular *= open;
}`;

/** Glass keeps its reflections whatever its transparency. */
const GLASS = /* glsl */ `
#if defined( STUDIO_GLASS ) && defined( USE_ENVMAP )
{
float mirror = ( 0.07 + 0.8 * pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 4.0 ) ) * vFinish.z;
float a = 1.0 - ( 1.0 - diffuseColor.a ) * ( 1.0 - mirror );
vec3 sky = getIBLRadiance( normalize( vViewPosition ), normal, 0.08 );
outgoingLight = ( totalDiffuse * diffuseColor.a + sky * mirror + reflectedLight.directSpecular ) / a;
diffuseColor.a = a;
}
#endif`;

/** Light on a floor: nothing but its own colour, fading from the middle of the sheet to its edges. */
const HALO = /* glsl */ `
#ifdef STUDIO_GLOW
{
float far = min( 1.0, length( vFace.xy / vFace.zw ) );
diffuseColor.a *= step( 0.5, vSite.w ) * ( 1.0 - far ) * ( 1.0 - far ) * ( 1.0 + 2.0 * far );
outgoingLight = diffuseColor.rgb;
}
#endif`;

/**
 * An opaque pane shows a room: the line of sight is carried on to the floor, the ceiling, the walls
 * and the curtains of a box behind the window. A few lights slide over the glass as the view turns.
 */
const PANE = /* glsl */ `
#if defined( STUDIO_PANE ) && defined( USE_ENVMAP )
{
vec3 eye = normalize( vViewPosition );
vec3 dir = - vec3( dot( eye, normalize( vFaceU.xyz ) ), dot( eye, normalize( vFaceV.xyz ) ), max( dot( eye, nonPerturbedNormal ), 0.12 ) );
float low = mod( max( vSite.y - vFace.y - 0.3, 0.0 ), 2.7 ) + 0.3;
vec2 wall = mix( vec2( - vFace.z - 0.8, - low ), vec2( vFace.z + 0.8, 2.55 - low ), step( 0.0, dir.xy ) );
vec2 side = ( wall - vFace.xy ) / ( dir.xy + ( step( 0.0, dir.xy ) - 0.5 ) * 2e-3 );
float deep = min( 3.4 / - dir.z, min( side.x, side.y ) );
float back = clamp( - dir.z * deep / 3.4, 0.0, 1.0 );
vec3 room = deep == side.y ? ( dir.y < 0.0 ? vec3( 0.36, 0.25, 0.16 ) : vec3( 0.5, 0.48, 0.44 ) ) : ( deep == side.x ? vec3( 0.46, 0.42, 0.36 ) : vec3( 0.4, 0.37, 0.32 ) );
room *= mix( 0.62, 0.16, sqrt( back ) );
float across = vFace.x + dir.x * 0.16 / - dir.z;
float cloth = step( 0.3, fract( vFaceV.w * 7.3 ) ) * smoothstep( 0.0, 0.02, abs( across ) - vFace.z * mix( 0.62, 0.8, vFaceV.w ) );
room = mix( room, vec3( 0.74, 0.7, 0.62 ) * ( 0.4 + 0.1 * sin( across * 62.0 ) ), cloth ) * ( 1.0 + min( 1.0, abs( siteLamp.w ) ) * vec3( 4.4, 2.6, 1.2 ) );
float mirror = 0.2 + 0.75 * pow( 1.0 - saturate( dot( eye, normal ) ), 4.0 );
float slant = ( vFace.x * 0.8 + vFace.y + dir.x * 1.6 ) / ( vFace.z + vFace.w );
float gleam = 1.6 - smoothstep( 0.12, 0.16, abs( slant - 0.22 ) ) - 0.6 * smoothstep( 0.035, 0.065, abs( slant - 0.525 ) );
vec3 bounce = transformDirectionByInverseViewMatrix( reflect( - eye, normal ), viewMatrix );
vec3 sky = textureLod( envMap, envMapRotation * normalize( vec3( bounce.x, abs( bounce.y ) + 0.18, bounce.z ) ), roughnessToMip( 0.12 ) ).rgb * envMapIntensity;
outgoingLight = room * ( 1.0 - mirror ) + sky * ( mirror + 0.16 * gleam ) + reflectedLight.directSpecular;
}
#endif`;

/**
 * Water over a real basin: the line of sight goes on, bent, to the bottom. The longer its way, the more
 * it is tinted; a net of light moves over the bottom; the sky shows at grazing angles.
 */
const WATER = /* glsl */ `
#if defined( STUDIO_WATER ) && defined( USE_ENVMAP )
{
vec3 eye = normalize( vViewPosition );
vec3 wave = transformDirectionByInverseViewMatrix( normal, viewMatrix );
vec3 under = refract( transformDirectionByInverseViewMatrix( - eye, viewMatrix ), normalize( vec3( wave.x, 2.0 * wave.y, wave.z ) ), 0.75 );
float depth = max( vSite.y - waterFloor.x - waterFloor.y * vSite.x, 0.1 );
vec2 at = vSite.xz + under.xz / - under.y * depth;
// Bent out of its grid, or the net would show its period from above.
at = at * 2.7 + 1.5 * sin( at.yx * vec2( 1.7, 1.3 ) + vec2( 0.0, 1.0 ) ) + 0.6 * sin( at.yx * 3.1 );
vec2 i = at;
float net = 1.0;
for ( int n = 1; n < 5; n ++ ) {
float t = 7.0 + waterFloor.z * ( 1.0 - 3.5 / float( n + 1 ) );
i = at + vec2( cos( t - i.x ) + sin( t + i.y ), sin( t - i.y ) + cos( t + i.x ) );
vec2 k = vec2( sin( i.x + t ), cos( i.y + t ) );
net += 0.8 * abs( k.x * k.y ) / ( length( k ) + 1e-3 );
}
net = pow( abs( 1.17 - pow( net * 0.25, 1.4 ) ), 7.0 );
float murk = 1.0 - exp( depth / under.y * 0.5 );
vec3 calm = normalize( normal + 3.0 * nonPerturbedNormal );
float mirror = 0.03 + 0.9 * pow( 1.0 - saturate( dot( eye, calm ) ), 5.0 );
vec3 light = totalDiffuse / max( diffuseColor.rgb, vec3( 0.01 ) );
vec3 tint = light * mix( diffuseColor.rgb, waterDeep, saturate( depth * 0.4 ) );
float a = mix( 0.18 + 0.72 * murk, 1.0, mirror );
vec3 sky = getIBLRadiance( eye, calm, 0.06 );
outgoingLight = mix( tint + light * net * 0.3 * ( 1.0 - murk ) / a, sky, mirror ) + reflectedLight.directSpecular * 0.25;
diffuseColor.a = a;
}
#endif`;

/** How a drawing is laid on a part, written in its finish: `env + 2 * way`. */
export const Way = {
  /** Runs on from one part to the next, along the axes of the part. */
  across: 0,
  /** Along the longest side of a board, from another place on each of them. */
  board: 1,
  /** In metres, from the corner of the face. */
  corner: 2,
  /** One drawing per face. */
  face: 3,
} as const;

export interface StudioShader {
  plan: SitePlan;
  /** Finish, colour and layout read from the parts (`finish` attribute) instead of the material. */
  batch?: boolean;
  /** Outside of a batch: the drawing runs on from one part to the next (`Way.across`). */
  across?: boolean | undefined;
  /** How far apart the tones of two boards may be, 0 to 1. */
  tone?: number | undefined;
  /** Reflection of the sky, and radius of the edges in metres, when the finish is the one of the material. */
  env?: number;
  edge?: number;
  matter?: 'leaf' | 'glass' | 'pane' | 'water' | 'glow' | undefined;
  /** What the water needs to know of its basin: `waterFloor` and `waterDeep`. */
  basin?: Record<string, IUniform>;
}

/** Adds the studio shading to a material, after whatever already changes its shader. */
export function shadeStudio(material: MeshStandardMaterial, o: StudioShader): void {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const finish = { value: new Vector4(1, 0, o.env ?? 1, o.edge ?? 0) };
  // Those of the material stay (`PHYSICAL` for real glass), only a previous dressing goes.
  const own = (material.defines ?? {}) as Record<string, string>;
  const defines = Object.fromEntries(Object.entries(own).filter(([name]) => !name.startsWith('STUDIO_')));
  if (o.batch) defines.STUDIO_BATCH = '';
  if (o.across) defines.STUDIO_ACROSS = '';
  if (o.tone) defines.STUDIO_TONE = o.tone.toFixed(3);
  if (o.matter) defines[`STUDIO_${o.matter.toUpperCase()}`] = '';
  material.defines = defines;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, o.plan.uniforms, o.basin);
    if (!o.batch) shader.uniforms.vFinish = finish;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS)
      .replace('#include <uv_vertex>', VERTEX_UV)
      .replace('#include <fog_vertex>', VERTEX_END);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_PARS)
      .replace('#include <shadowmap_pars_fragment>', SHADOW_PARS)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <alphatest_fragment>', LEAF_EDGE)
      .replace('#include <metalnessmap_fragment>', FINISH)
      .replace('#include <normal_fragment_begin>', EDGES)
      .replace('#include <aomap_fragment>', CONTACT)
      .replace('#include <opaque_fragment>', `${GLASS}${HALO}${PANE}${WATER}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `studio ${key}`;
}
