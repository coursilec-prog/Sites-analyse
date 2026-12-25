/**
 * Clock of the staging: plays the works, opens and closes the model, dims what is not looked at, and
 * brings in what a choice of the client adds. Knows nothing about the renderer.
 */
import type { Aside, MaterialSpec, PolyPart, SceneModel, Vec3 } from '../model/parts';
import { layerOf } from './layers';
import type { Layer, Piece } from './layers';
import { stripsOf } from './strips';
import { comeAt, openAt, openHull, planOf } from './works';
import type { Moment, Plan } from './works';

/** Lengths in ms: the works, a new piece, a wave of colour, a piece that leaves, the model that opens. */
export const WORKS_MS = 2800;
const FRESH_MS = 900;
const WAVE_MS = 800;
const LEAVE_MS = 260;
const OPEN_MS = 1100;
const PALE_MS = 260;
/** A slow device skips pictures rather than time, but never the start of a movement. */
const STEP_MS = 100;

const round = (v: Vec3): string => v.map((x) => Math.round(x * 50)).join();
const keyOf = (piece: Piece): string => `${piece.tag ?? ''}|${piece.mat}|${round(piece.p)}|${'s' in piece ? round(piece.s) : piece.key}`;
/** What makes a matter, apart from its colour. */
const matterOf = ({ kind, grain, surface }: MaterialSpec): string => `${kind},${grain ?? ''},${surface ?? ''}`;
const towards = (from: number, to: number, step: number): number => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

/** Pieces of a layer, by name and place, with their materials: what they are, then their colours. */
interface Cast {
  keys: Set<string>;
  matters: string;
  colours: string;
}

function castOf({ parts, polys, materials }: SceneModel, layers: readonly Layer[]): Cast[] {
  const casts = layers.map(() => ({ keys: new Set<string>(), mats: new Set<string>() }));
  for (const piece of [...parts, ...polys]) {
    const cast = casts[layerOf(layers, piece)];
    cast?.keys.add(keyOf(piece));
    cast?.mats.add(piece.mat);
  }
  return casts.map(({ keys, mats }) => {
    const specs = [...mats].sort().map((id) => [id, materials[id]] as const);
    return {
      keys,
      matters: specs.map(([id, spec]) => `${id}:${spec ? matterOf(spec) : ''}`).join('|'),
      colours: specs.map(([, spec]) => spec?.color ?? '').join('|'),
    };
  });
}

/** Around the project: a trim that moves by a few centimetres has not just been put up. */
const FIXED = /^(maison|jardin|terrain|murs|piece|rue)/;

/** Sheets with a mesh of their own: they cannot be drawn twice. */
const SINGLE = /^(water|water-deep|lawn)$/;

export class Staging {
  readonly moment: Moment;
  /** Colours before the last change, while its wave passes. */
  readonly tints = new Map<string, string>();
  private model: SceneModel | null = null;
  private casts: Cast[] | null = null;
  private known: Plan | null = null;
  /** What the works and the opening add to the model, once they have asked for it. */
  private hidden: Aside | null | undefined;
  /** What came with the last change: layers that are new as a whole, then pieces by name and place. */
  private readonly newLayers = new Set<number>();
  private readonly newKeys = new Set<string>();
  /** What went away with it, and its materials. */
  private gone: Piece[] = [];
  private goneMaterials: SceneModel['materials'] = {};
  private progress = 1;
  private playing = false;
  /** How far the model is open, and where that goes: to the end, or as far as the page leads it. */
  private opening = 0;
  private open = false;
  private led: number | null = null;
  private lit: ReadonlySet<string> | null = null;
  private last = -1;

  /** `still`: every change is made at once. `whole`: what the works add is drawn all the time, a story goes back and forth. */
  constructor(
    private readonly layers: readonly Layer[],
    private readonly still = false,
    private readonly whole = false,
  ) {
    const all = (value: number): number[] => layers.map(() => value);
    this.moment = { come: all(1), open: all(0), pale: all(0), fresh: all(1), wave: all(1), leave: 1 };
  }

  /* --------------------------------------------------------------- model */

  /**
   * Takes over a new model. `how`: a choice has changed it, a dimension is being animated, or has just
   * arrived: only the first one brings pieces in.
   */
  follow(model: SceneModel, how: 'changed' | 'moving' | 'moved' = 'changed'): void {
    const before = this.model;
    this.model = model;
    this.known = null;
    this.hidden = undefined;
    if (how === 'moving') return;
    const casts = castOf(model, this.layers);
    const old = this.casts;
    this.casts = casts;
    if (old && before && how === 'changed' && !this.still && this.progress >= 1) this.compare(model, before, casts, old);
  }

  /** What is new in the model comes in, what is gone goes out, a new colour runs over the pieces. */
  private compare(model: SceneModel, before: SceneModel, casts: Cast[], old: Cast[]): void {
    const { moment } = this;
    this.newLayers.clear();
    this.newKeys.clear();
    this.gone = [];
    const share = (some: Set<string>, others: Set<string>): number => (some.size ? [...some].filter((key) => others.has(key)).length / some.size : 0);
    casts.forEach((cast, i) => {
      const was = old[i] as Cast;
      const site = this.layers[i]?.site;
      const other = cast.matters !== was.matters && !site;
      const recoloured = !other && cast.matters === was.matters && cast.colours !== was.colours;
      if (cast.keys.size && (!was.keys.size || other)) {
        this.newLayers.add(i);
        moment.fresh[i] = 0;
      } else if (cast.keys.size && !(site && FIXED.test(this.layers[i]?.id ?? '')) && share(cast.keys, was.keys) > 0.35) {
        // When everything has moved, the model has another size: nothing was added to it.
        const added = [...cast.keys].filter((key) => !was.keys.has(key));
        for (const key of added) this.newKeys.add(key);
        if (added.length) moment.fresh[i] = 0;
      }
      if (recoloured) moment.wave[i] = 0;
    });
    this.tints.clear();
    for (const [id, { color }] of Object.entries(before.materials)) if (model.materials[id] && model.materials[id]?.color !== color) this.tints.set(id, color);

    // Pieces that the new model has no longer: they are drawn for a moment where they were.
    this.gone = [...before.parts, ...before.polys].filter((piece) => {
      const i = layerOf(this.layers, piece);
      const [now, was] = [casts[i] as Cast, old[i] as Cast];
      if (now.keys.has(keyOf(piece)) || SINGLE.test(piece.mat)) return false;
      const spec = model.materials[piece.mat];
      // The same name for another matter: the old one cannot be drawn next to the new one.
      if (spec && JSON.stringify(spec) !== JSON.stringify(before.materials[piece.mat])) return false;
      return !now.keys.size || share(was.keys, now.keys) > 0.35;
    });
    if (this.gone.length > 400) this.gone = [];
    this.goneMaterials = before.materials;
    moment.leave = this.gone.length ? 0 : 1;
  }

  /** What `drawn()` is made of at this moment: when it changes, the model has to be drawn again. */
  get cast(): string {
    return this.whole ? 'whole' : `${this.progress < 1 ? 'works' : ''},${this.open || this.opening > 0 ? 'open' : ''},${this.gone.length}`;
  }

  /** The model to draw: with what the works or the opening show, and with the pieces on their way out. */
  drawn(): SceneModel | null {
    const { model, gone } = this;
    if (!model) return null;
    const opened = this.open || this.opening > 0;
    const aside = opened || this.whole || this.progress < 1 ? this.aside(model) : null;
    const extra = opened ? aside?.open : aside?.works;
    const laid = (this.whole || (!opened && this.progress < 1)) && this.layers.some(({ strips }) => strips);
    if (!extra && !gone.length && !laid) return model;
    const stays = (piece: Piece): boolean => !aside?.instead.has(piece);
    const polys = [...model.polys.filter(stays), ...(extra?.polys ?? [])];
    return {
      ...model,
      parts: [...model.parts.filter(stays), ...(extra?.parts ?? []), ...gone.flatMap((piece) => ('s' in piece ? [piece] : []))],
      polys: [...(laid ? polys.flatMap((poly) => this.strips(poly)) : polys), ...gone.flatMap((piece) => ('outline' in piece ? [piece as PolyPart] : []))],
      materials: { ...(gone.length ? this.goneMaterials : {}), ...aside?.materials, ...model.materials },
    };
  }

  private strips(sheet: PolyPart): PolyPart[] {
    const { strips } = this.layers[layerOf(this.layers, sheet)] ?? {};
    return strips ? stripsOf(sheet, strips) : [sheet];
  }

  private aside(model: SceneModel): Aside | null {
    if (this.hidden === undefined) this.hidden = model.aside?.() ?? null;
    return this.hidden;
  }

  /** Moves of the pieces that are drawn. */
  get plan(): Plan {
    if (this.known) return this.known;
    const drawn = this.drawn();
    const plan: Plan = drawn ? planOf(drawn, this.layers) : { layers: this.layers, moves: new Map(), turns: this.layers.map(() => null), clear: new Set() };
    if (this.newLayers.size || this.newKeys.size) {
      for (const [piece, move] of plan.moves) if (this.newLayers.has(move.layer) || this.newKeys.has(keyOf(piece))) move.fresh = true;
    }
    for (const piece of this.gone) {
      const move = plan.moves.get(piece);
      if (move) move.leaving = true;
    }
    this.known = plan;
    this.refresh(plan);
    return plan;
  }

  /* --------------------------------------------------------------- orders */

  /** Plays the works from the start. */
  play(): void {
    this.playing = !this.still;
    this.put(this.still ? 1 : 0);
  }

  /** Puts the works at a given point, 0 to 1, for a page that leads them. */
  setProgress(progress: number): void {
    this.playing = false;
    this.put(this.still ? 1 : Math.min(1, Math.max(0, progress)));
  }

  private put(progress: number): void {
    const { cast } = this;
    this.progress = progress;
    if (cast !== this.cast) this.known = null;
    this.refresh(this.plan);
  }

  /** Opens the model to show its layers, or closes it. */
  explode(open: boolean): void {
    this.setOpening(open ? 1 : 0, !this.still);
  }

  /** Opens it as far as `share`, 0 to 1, at once or in its own time. */
  setOpening(share: number, slowly = false): void {
    const { cast } = this;
    this.led = share;
    this.open = share > 0;
    if (!slowly) this.opening = share;
    if (cast !== this.cast) this.known = null;
    this.refresh(this.plan);
  }

  /** Keeps the colours of these layers only. Null: those of all of them. */
  highlight(ids: readonly string[] | null): void {
    this.lit = ids?.length ? new Set(ids) : null;
    if (this.still) this.moment.pale.forEach((_, i) => (this.moment.pale[i] = this.paleness(i)));
  }

  get isOpen(): boolean {
    return this.open;
  }

  /** Points to frame once the model is open. */
  hull(): Vec3[] {
    return this.model ? openHull(this.model, this.plan) : [];
  }

  /** Whether some piece is out of its place, hidden or pale: otherwise the model is drawn as it is. */
  get posed(): boolean {
    const { fresh, wave, pale, leave } = this.moment;
    return this.whole || this.progress < 1 || this.opening > 0 || this.open || leave < 1 || fresh.some((v) => v < 1) || wave.some((v) => v < 1) || pale.some((v) => v > 0);
  }

  /** Strength of the contact shades: they come with the works, and fade once the layers have left. */
  get shade(): number {
    return this.progress ** 1.5 * (1 - 0.7 * this.opening);
  }

  /* ---------------------------------------------------------------- clock */

  private paleness(i: number): number {
    return this.lit && !this.lit.has(this.layers[i]?.id ?? '') ? 1 : 0;
  }

  private refresh(plan: Plan): void {
    const come = comeAt(plan, this.progress);
    const open = openAt(plan, this.opening);
    this.layers.forEach((_, i) => {
      this.moment.come[i] = come[i] ?? 1;
      this.moment.open[i] = open[i] ?? 0;
    });
  }

  /** Moves the clock to `now` (ms). Returns false when nothing moves any more. */
  tick(now: number): boolean {
    const { moment, cast } = this;
    const goal = this.led ?? 0;
    const running = this.playing || this.opening !== goal || moment.leave < 1 || [moment.fresh, moment.wave].some((list) => list.some((v) => v < 1)) || moment.pale.some((v, i) => v !== this.paleness(i));
    if (!running) {
      this.last = -1;
      return false;
    }
    const dt = this.last < 0 ? 16 : Math.min(STEP_MS, Math.max(0, now - this.last));
    this.last = now;
    if (this.playing) {
      this.progress = Math.min(1, this.progress + dt / WORKS_MS);
      this.playing = this.progress < 1;
    }
    this.opening = towards(this.opening, goal, dt / OPEN_MS);
    for (let i = 0; i < this.layers.length; i++) {
      moment.fresh[i] = Math.min(1, (moment.fresh[i] ?? 1) + dt / FRESH_MS);
      moment.wave[i] = Math.min(1, (moment.wave[i] ?? 1) + dt / WAVE_MS);
      moment.pale[i] = towards(moment.pale[i] ?? 0, this.paleness(i), dt / PALE_MS);
    }
    moment.leave = Math.min(1, moment.leave + dt / LEAVE_MS);
    if (moment.leave >= 1) this.gone = [];
    if (cast !== this.cast) this.known = null;
    this.refresh(this.plan);
    return true;
  }

  /** Runs `job` on the finished and closed model, then puts everything back: for a picture of it. */
  finished<T>(job: () => T): T {
    const { progress, opening, open, gone, moment } = this;
    const kept = { pale: [...moment.pale], fresh: [...moment.fresh], wave: [...moment.wave], leave: moment.leave };
    this.progress = 1;
    this.opening = 0;
    this.open = false;
    this.gone = [];
    this.known = null;
    moment.pale.fill(0);
    moment.fresh.fill(1);
    moment.wave.fill(1);
    moment.leave = 1;
    try {
      return job();
    } finally {
      Object.assign(this, { progress, opening, open, gone, known: null });
      Object.assign(moment, kept);
      this.refresh(this.plan);
    }
  }
}
