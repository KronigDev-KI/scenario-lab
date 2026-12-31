/** Puts the things of a place where a person would: beds along the wall, chairs around the table, trees at the edge. */
import { gates, touching } from '../../../server/src/map.ts';
import type { Place } from '../../../server/src/world.ts';
import { FOOT } from './props.ts';

/** Position inside the place, in the same units as its size. */
export type Set = { name: string; x: number; z: number; turn: number; w: number; d: number };
/** Repeatable chance, so a world looks the same on every visit. */
export const chance = (seed: string) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; };

const MIDDLE = ['table', 'campfire', 'well', 'statue', 'car', 'tent', 'pool', 'wreck', 'cave', 'rug', 'altar'], CORNER = ['lamp', 'plant', 'toilet', 'crate', 'barrel', 'stairs'], BIG = ['cave', 'wreck', 'pool', 'tent', 'car', 'table', 'campfire', 'well', 'statue'];
const order = (n: string) => (n === 'door' || n === 'window' ? 0 : BIG.includes(n) ? 1 + BIG.indexOf(n) / 10 : n === 'bed' || n === 'sofa' ? 2 : CORNER.includes(n) ? 4 : n === 'chair' ? 5 : 3);

export function arrange(p: Place, all: Place[], wet: (x: number, z: number) => boolean): Set[] {
  const out: Set[] = [], rnd = chance(p.id + p.name), tables: Set[] = [];
  const ways = all.filter((o) => o !== p && (o.exits.includes(p.id) || p.exits.includes(o.id))).map((o) => { const [[x, z]] = gates(p, o); return { x: x - p.x, z: z - p.y, door: p.indoor && (o.indoor ? touching(p, o) : true) }; });
  const edge = p.indoor ? 0.14 : 0.1;
  const fits = (s: Set, slack = 0.08) => {
    const flat = Math.abs(Math.sin(s.turn)) > 0.7, w = (flat ? s.d : s.w) / 2, d = (flat ? s.w : s.d) / 2;
    if (s.x - w < edge - 0.02 || s.x + w > p.w - edge + 0.02 || s.z - d < edge - 0.02 || s.z + d > p.h - edge + 0.02) return false;
    if (ways.some((g) => Math.abs(g.x - s.x) < w + 0.55 && Math.abs(g.z - s.z) < d + 0.55)) return false;
    return !out.some((o) => { if (o.name === 'rug') return false; const f = Math.abs(Math.sin(o.turn)) > 0.7, ow = (f ? o.d : o.w) / 2, od = (f ? o.w : o.d) / 2; return Math.abs(o.x - s.x) < w + ow + slack && Math.abs(o.z - s.z) < d + od + slack; });
  };
  const wall = (n: string, count = 0): Set | null => { // Along the back wall first, then the left one, then the right one.
    const [w, d] = FOOT[n] ?? [0.6, 0.6], gap = n === 'bed' ? 0.3 : 0.12;
    const start = n === 'bed' || count % 2 ? 0 : 0.25;
    for (let x = edge + w / 2 + start; x <= p.w - edge - w / 2; x += 0.2) { const s = { name: n, x, z: edge + d / 2, turn: 0, w, d }; if (fits(s, gap)) return s; }
    for (let z = edge + w / 2; z <= p.h - edge - w / 2; z += 0.2) { const s = { name: n, x: edge + d / 2, z, turn: Math.PI / 2, w, d }; if (fits(s, gap)) return s; }
    for (let z = edge + w / 2; z <= p.h - edge - w / 2; z += 0.2) { const s = { name: n, x: p.w - edge - d / 2, z, turn: -Math.PI / 2, w, d }; if (fits(s, gap)) return s; }
    return null;
  };
  const near = (n: string, x: number, z: number, turn = 0): Set | null => { // The free spot closest to a wish.
    const [w, d] = FOOT[n] ?? [0.6, 0.6]; let best: Set | null = null, far = Infinity;
    for (let i = 0.3; i < p.w; i += 0.25) for (let k = 0.3; k < p.h; k += 0.25) { const f = Math.hypot(i - x, k - z); if (f < far && fits({ name: n, x: i, z: k, turn, w, d }) && (n === 'boat' || !wet(p.x + i, p.y + k))) { best = { name: n, x: i, z: k, turn, w, d }; far = f; } }
    return best;
  };
  // Doors and windows sit in the walls: two doors face each other, windows go to the back.
  const inWall = (n: string, i: number): Set | null => {
    const [w, d] = [1, 0.3], c = p.h / 2, m = p.w / 2;
    const spots = n === 'door' ? [[0, c, Math.PI / 2], [p.w, c, -Math.PI / 2], [m, 0, 0], [m, p.h, Math.PI]] : [[p.w * 0.3, 0, 0], [p.w * 0.7, 0, 0], [0, p.h * 0.3, Math.PI / 2], [0, p.h * 0.72, Math.PI / 2]];
    for (let k = 0; k < spots.length; k++) {
      const [x, z, turn] = spots[(i + k) % spots.length] as [number, number, number];
      const shared = all.some((o) => o !== p && o.indoor && x + p.x >= o.x - 0.01 && x + p.x <= o.x + o.w + 0.01 && z + p.y >= o.y - 0.01 && z + p.y <= o.y + o.h + 0.01);
      if (!shared && !ways.some((g) => Math.hypot(g.x - x, g.z - z) < 1.1) && !out.some((o) => Math.hypot(o.x - x, o.z - z) < 1)) return { name: n, x, z, turn, w, d };
    }
    return null;
  };

  const seen: Record<string, number> = {};
  for (const n of [...p.props].sort((a, b) => order(a) - order(b))) {
    const i = (seen[n] = (seen[n] ?? 0) + 1) - 1, many = p.props.filter((x) => x === n).length;
    let s: Set | null = null;
    if (n === 'door' || n === 'window') s = inWall(n, i);
    else if (n === 'chair' && tables.length) { // Four seats per table, looking at it.
      for (let k = 0; k < tables.length * 4 && !s; k++) { const t = tables[Math.floor(k / 4)]!, [dx, dz, turn] = [[-0.3, 0.68, Math.PI], [0.3, -0.68, 0], [0.92, 0, -Math.PI / 2], [-0.92, 0, Math.PI / 2]][k % 4] as [number, number, number], c = { name: n, x: t.x + dx, z: t.z + dz, turn, w: 0.42, d: 0.42 }; if (fits(c, -0.06)) s = c; }
      s ??= wall(n, i);
    } else if (n === 'boat' || n === 'pier') { // At the line where water meets land.
      const shore: [number, number][] = []; for (let x = 0.7; x < p.w - 0.5; x += 0.3) for (let z = 0.7; z < p.h - 0.5; z += 0.3) if (wet(p.x + x, p.y + z) !== wet(p.x + x, p.y + z + 0.35)) shore.push([x, z]);
      const [x, z] = shore[Math.floor(shore.length * (0.3 + 0.4 * i))] ?? [p.w * 0.6, p.h * 0.4]; s = near(n, x, z - (n === 'pier' ? 0.9 : 0.15), n === 'boat' ? 0.5 : 0) ?? { name: n, x, z, turn: 0, w: 0.9, d: 1.8 };
    } else if (p.indoor) {
      if (n === 'rug') s = { name: n, x: p.w / 2, z: p.h / 2 + 0.1, turn: 0, w: 2, d: 1.35 };
      else if (MIDDLE.includes(n)) s = near(n, p.w * (many > 1 ? (i + 1) / (many + 1) : 0.52), p.h * (n === 'altar' ? 0.22 : 0.52));
      else if (CORNER.includes(n)) { const c = [[p.w, 0], [0, 0], [p.w, p.h], [0, p.h]] as const, [x, z] = c[(n === 'lamp' ? i * 2 : n === 'crate' || n === 'barrel' ? 0 : 1 + i) % 4]!; s = near(n, x, z, n === 'toilet' ? Math.PI / 2 : 0); }
      else s = wall(n, i) ?? near(n, p.w / 2, p.h / 2);
    } else if (n === 'cave' || n === 'wreck') s = near(n, p.w * 0.45, 0.9);
    else if (MIDDLE.includes(n)) s = near(n, p.w * (many > 1 ? (i + 1) / (many + 1) : 0.55), p.h * 0.45);
    else if (n === 'fence') { const w = 1.25; s = { name: n, x: 0.75 + i * w, z: 0.12, turn: 0, w, d: 0.2 }; if (s.x > p.w - 0.6) s = null; }
    else if (n === 'grave') s = near(n, p.w * 0.25 + (i % 4) * 0.85, 0.9 + Math.floor(i / 4) * 1.2);
    else { // Growth and stones keep to the edges, thickest at the back.
      const k = rnd(), side = n === 'reeds' ? 0.2 : k; s = side < 0.62 ? near(n, rnd() * p.w, 0.4 + rnd() * 0.8) : near(n, side < 0.82 ? 0.4 : p.w - 0.4, rnd() * p.h * 0.7);
      if (s) s.turn = 0;
    }
    if (!s) continue;
    if (n === 'table') tables.push(s);
    out.push(s);
  }
  return out;
}
