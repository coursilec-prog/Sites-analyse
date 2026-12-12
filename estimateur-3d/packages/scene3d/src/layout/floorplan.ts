/**
 * Pure layout of the `floorplan` scene: rooms packed in rows with their exact areas, an indoor
 * unit per room on its back wall (the face the viewer sees), an outdoor unit per row on the right
 * side, and the refrigerant run of each row. Plan coordinates as in the other scenes: X to the
 * right, Z towards the viewer, origin at the centre of the plan.
 */
import type { ResolvedFloorplan } from '../params';

export const FLOORPLAN = {
  wall: 0.15,
  /** Height of the walls: the plan is a model cut at this height. */
  cutHeight: 1.1,
  /** Width / depth ratio aimed at for the rooms of a row. */
  roomAspect: 1.25,
  minRowDepth: 2.6,
  maxRowDepth: 6.5,
  roomsPerRow: 4,
  /** Two fans on an outdoor unit beyond this total power of its indoor units. */
  oneFanMaxKw: 10,
  /** Distance drawn between the wall and an outdoor unit on the ground: line length / 3, 0,4 to 4 m. */
  maxGroundGap: 4,
  /** Height of the roof slab carrying an outdoor unit placed on the roof. */
  roofY: 2.6,
} as const;

export type Point3 = [number, number, number];

export interface PlanRoom {
  index: number;
  row: number;
  area: number;
  kw: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface PlanRow {
  index: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  rooms: PlanRoom[];
}

export interface PlanBox {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface OutdoorUnit extends PlanBox {
  row: number;
  fans: number;
  /** Total power of the indoor units it serves (kW). */
  kw: number;
  /** Indoor units served. */
  units: number;
}

export interface FloorplanLayout {
  rows: PlanRow[];
  rooms: PlanRoom[];
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Wall, console or cassette units, one per room (none for a ducted system). */
  indoor: Array<PlanBox & { room: number }>;
  /** Ducted system: the hidden unit, its supply outlets (one per room) and its ducts. */
  ducted: { unit: PlanBox; outlets: Array<PlanBox & { room: number }>; ducts: Array<[Point3, Point3]> } | null;
  outdoor: OutdoorUnit[];
  balconies: Array<{ x0: number; x1: number; z0: number; z1: number }>;
  /** Roof slabs under outdoor units placed on the roof. */
  roofSlabs: PlanBox[];
  /** Refrigerant run per outdoor unit: the part inside the rooms, then the part outside. */
  runs: Array<{ inside: Point3[]; stubs: Array<[Point3, Point3]>; outside: Point3[]; unit: number }>;
  /** Gap drawn between the wall and an outdoor unit on the ground (m). */
  groundGap: number;
}

/** Rooms per row: one row up to 2 rooms, then two rows as even as possible (5 → 3 + 2). */
export function floorplanRows(count: number): number[] {
  if (count <= 0) return [];
  if (count <= 2) return [count];
  return [Math.ceil(count / 2), Math.floor(count / 2)];
}

/**
 * Rows served by each outdoor unit: one unit for up to 4 indoor units (a quadrisplit at most) or
 * for a ducted system, otherwise one per row.
 */
export function outdoorGroups(rowCount: number, roomCount: number, ducted: boolean): number[][] {
  const rows = Array.from({ length: rowCount }, (_, index) => index);
  if (rows.length === 0) return [];
  return ducted || roomCount <= FLOORPLAN.roomsPerRow ? [rows] : rows.map((row) => [row]);
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

export function floorplanLayout(p: ResolvedFloorplan): FloorplanLayout {
  const t = FLOORPLAN.wall;
  const H = FLOORPLAN.cutHeight;
  const counts = floorplanRows(p.rooms.length);

  /* Rows: a common depth per row, each room as wide as its area requires. */
  let cursor = 0;
  const shapes = counts.map((count) => {
    const rooms = p.rooms.slice(cursor, cursor + count).map((room, i) => ({ ...room, index: cursor + i }));
    cursor += count;
    const total = rooms.reduce((sum, room) => sum + room.area, 0);
    // Depth that balances the proportions of the largest and the smallest room of the row.
    const largest = Math.max(...rooms.map((room) => room.area));
    const smallest = Math.min(...rooms.map((room) => room.area));
    const balanced = Math.sqrt(Math.sqrt(largest * smallest) / FLOORPLAN.roomAspect);
    const depth = round3(clamp(balanced, FLOORPLAN.minRowDepth, FLOORPLAN.maxRowDepth));
    return { rooms, depth, width: total / depth };
  });
  const maxWidth = Math.max(...shapes.map((shape) => shape.width));
  const totalDepth = shapes.reduce((sum, shape) => sum + shape.depth, 0);
  const x0 = round3(-maxWidth / 2);
  let z = round3(-totalDepth / 2);
  const rows: PlanRow[] = shapes.map((shape, index) => {
    let x = x0;
    const rooms: PlanRoom[] = shape.rooms.map((room) => {
      const width = room.area / shape.depth;
      const planned: PlanRoom = { index: room.index, row: index, area: room.area, kw: room.kw, x0: round3(x), x1: round3(x + width), z0: z, z1: round3(z + shape.depth) };
      x += width;
      return planned;
    });
    const row: PlanRow = { index, x0, x1: round3(x), z0: z, z1: round3(z + shape.depth), rooms };
    z = row.z1;
    return row;
  });
  const rooms = rows.flatMap((row) => row.rooms);

  /* Indoor units on the back wall of each room (cassettes in the middle of the ceiling). */
  const indoor: FloorplanLayout['indoor'] = [];
  if (p.unitKind !== 'ducted') {
    for (const room of rooms) {
      const cx = (room.x0 + room.x1) / 2;
      const face = room.z0 + t / 2;
      if (p.unitKind === 'wall') {
        const width = round3(0.7 + (room.kw - 2) * 0.06);
        indoor.push({ room: room.index, x: cx, y: H - 0.14, z: face + 0.1, width, height: 0.28, depth: 0.2 });
      } else if (p.unitKind === 'console') {
        indoor.push({ room: room.index, x: cx, y: 0.34, z: face + 0.1, width: 0.75, height: 0.62, depth: 0.2 });
      } else {
        indoor.push({ room: room.index, x: cx, y: H + 0.12, z: (room.z0 + room.z1) / 2, width: 0.62, height: 0.07, depth: 0.62 });
      }
    }
  }

  /* Ducted system: the unit above the back row, within every row, an outlet at the top of each back wall. */
  let ducted: FloorplanLayout['ducted'] = null;
  const first = rows[0];
  if (p.unitKind === 'ducted' && first) {
    const unitX = Math.min(...rows.map((row) => row.x1)) - 0.9;
    const unit: PlanBox = { x: round3(unitX), y: H + 0.3, z: first.z0 + 0.6, width: 1.1, height: 0.32, depth: 0.6 };
    // Ceiling outlets in front of the duct, each on a short branch.
    const outlets = rooms.map((room) => ({ room: room.index, x: (room.x0 + room.x1) / 2, y: H + 0.08, z: room.z0 + 0.65, width: 0.6, height: 0.04, depth: 0.25 }));
    const ducts: Array<[Point3, Point3]> = [];
    const ductY = H + 0.14;
    for (const outlet of outlets) {
      const row = rows[(rooms[outlet.room] as PlanRoom).row] as PlanRow;
      ducts.push([[outlet.x, ductY, row.z0 + 0.25], [outlet.x, ductY, outlet.z - outlet.depth / 2]]);
    }
    for (const row of rows) {
      const lineZ = row.z0 + 0.25;
      const xs = row.rooms.map((room) => (room.x0 + room.x1) / 2);
      const left = Math.min(...xs);
      const right = Math.max(...xs, unit.x);
      ducts.push([[left, ductY, lineZ], [right, ductY, lineZ]]);
      if (row.index > 0) ducts.push([[unit.x, ductY, unit.z], [unit.x, ductY, lineZ]]);
    }
    ducted = { unit, outlets, ducts };
  }

  /* Outdoor units on the right side: one per group of rows, against the widest row of the group. */
  const groundGap = round3(clamp(p.lineLength / 3, 0.4, FLOORPLAN.maxGroundGap));
  const outdoor: OutdoorUnit[] = [];
  const balconies: FloorplanLayout['balconies'] = [];
  const roofSlabs: PlanBox[] = [];
  const runs: FloorplanLayout['runs'] = [];
  for (const group of outdoorGroups(rows.length, rooms.length, p.unitKind === 'ducted')) {
    const groupRows = group.map((index) => rows[index] as PlanRow);
    const groupRooms = groupRows.flatMap((row) => row.rooms);
    const target = groupRows.reduce((best, row) => (row.x1 > best.x1 + 1e-6 ? row : best));
    const kw = groupRooms.reduce((sum, room) => sum + room.kw, 0);
    const fans = kw > FLOORPLAN.oneFanMaxKw ? 2 : 1;
    const height = fans === 2 ? 1.2 : 0.62;
    const width = 0.85;
    const depth = 0.32;
    const rowDepth = target.z1 - target.z0;
    // Near the back of a single row; near the junction of two rows served by one unit.
    const wanted = groupRows.length > 1 ? (groupRows[1] as PlanRow).z0 : target.z0 + Math.min(1.25, rowDepth / 2);
    const uz = round3(clamp(wanted, target.z0 + 0.7, target.z1 - 0.7));
    const outer = target.x1 + t / 2;
    const base = { row: target.index, z: uz, width, height, depth, fans, kw, units: p.unitKind === 'ducted' ? 1 : groupRooms.length };
    let unit: OutdoorUnit;
    if (p.outdoor === 'ground') {
      unit = { ...base, x: round3(outer + groundGap + depth / 2), y: 0.1 };
    } else if (p.outdoor === 'wall') {
      unit = { ...base, x: round3(outer + 0.12 + depth / 2), y: 0.3, height: Math.min(height, 0.75), fans: 1 };
    } else if (p.outdoor === 'balcony') {
      const z0 = round3(clamp(uz - 1.2, target.z0 + 0.15, target.z1 - 2.55));
      const b = { x0: outer, x1: round3(outer + 1.3), z0, z1: round3(Math.min(target.z1 - 0.15, z0 + 2.4)) };
      balconies.push(b);
      unit = { ...base, x: round3(outer + 0.15 + depth / 2), y: 0.12, z: round3((b.z0 + b.z1) / 2) };
    } else {
      roofSlabs.push({ x: round3(target.x1 - 0.55), y: FLOORPLAN.roofY, z: uz, width: 1.5, height: 0.1, depth: 1.5 });
      unit = { ...base, x: round3(target.x1 - 0.7), y: FLOORPLAN.roofY + 0.05 };
    }
    outdoor.push(unit);

    /*
     * Refrigerant runs: along the back wall of each row (or from the ducted unit), through its right
     * wall, round to the right side of the group if the row is narrower, then to the unit.
     */
    const xGroup = round3(outer + 0.05);
    const sources: Array<{ inside: Point3[]; stubs: Array<[Point3, Point3]>; y: number; z: number; x: number }> = [];
    if (p.unitKind === 'ducted' && ducted) {
      const u = ducted.unit;
      sources.push({ inside: [[u.x + u.width / 2, u.y, u.z], [xGroup, u.y, u.z]], stubs: [], y: u.y, z: u.z, x: xGroup });
    } else {
      for (const row of groupRows) {
        // In a trunking along the back wall; inside the walls, drawn on the top of the back wall.
        const y = p.concealedLines ? H + 0.035 : p.unitKind === 'console' ? 0.12 : p.unitKind === 'cassette' ? H + 0.05 : H - 0.1;
        const z = p.concealedLines ? row.z0 : row.z0 + t / 2 + 0.05;
        const xOut = round3(row.x1 + t / 2 + 0.05);
        const left = Math.min(...row.rooms.map((room) => (room.x0 + room.x1) / 2));
        const stubs: Array<[Point3, Point3]> = [];
        if (p.unitKind === 'cassette') {
          for (const room of row.rooms) {
            const cx = (room.x0 + room.x1) / 2;
            stubs.push([[cx, y, (room.z0 + room.z1) / 2], [cx, y, z]]);
          }
        }
        sources.push({ inside: [[left, y, z], [xOut, y, z]], stubs, y, z, x: xOut });
      }
    }
    for (const source of sources) {
      const { y: runY, z: runZ } = source;
      const outside: Point3[] = [[source.x, runY, runZ]];
      if (source.x < xGroup - 1e-6) outside.push([xGroup, runY, runZ]);
      if (p.outdoor === 'roof') {
        const top = unit.y + 0.2;
        outside.push([xGroup, top, runZ], [xGroup, top, unit.z], [unit.x + depth / 2, top, unit.z]);
      } else if (p.outdoor === 'wall') {
        const y = unit.y + 0.15;
        outside.push([xGroup, y, runZ], [xGroup, y, runZ < unit.z ? unit.z - width / 2 : unit.z + width / 2]);
      } else {
        const y = unit.y + 0.15;
        outside.push([xGroup, y, runZ], [xGroup, y, unit.z], [unit.x - depth / 2, y, unit.z]);
      }
      runs.push({ inside: source.inside, stubs: source.stubs, outside, unit: outdoor.length - 1 });
    }
  }

  return {
    rows,
    rooms,
    x0,
    x1: Math.max(...rows.map((row) => row.x1)),
    z0: rows[0]?.z0 ?? 0,
    z1: rows[rows.length - 1]?.z1 ?? 0,
    indoor,
    ducted,
    outdoor,
    balconies,
    roofSlabs,
    runs,
    groundGap,
  };
}
