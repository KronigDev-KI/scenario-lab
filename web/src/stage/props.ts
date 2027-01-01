/** Furniture and landscape built from simple solids, like the parts of an architect's model. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Look = { rough?: number; metal?: number; glow?: number };
const mats = new Map<string, THREE.MeshStandardMaterial>();
export const mat = (color: string, o: Look = {}) => {
  const key = `${color}${o.rough}${o.metal}${o.glow}`;
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: THREE.DoubleSide }); if (o.glow) { m.emissive = new THREE.Color(color); m.emissiveIntensity = o.glow; m.userData.glow = o.glow; } mats.set(key, m); }
  return m;
};
/** Things that shine get brighter in the dark. */
export const shine = (dark: number) => { for (const m of mats.values()) if (m.userData.glow) m.emissiveIntensity = (m.userData.glow as number) * (0.35 + dark * 0.9); };

const WOOD = '#b98a5e', DARK = '#6d4c36', STEEL = '#98a3ad', CLOTH = '#e3ddd2', STONE = '#a3a09a', LEAF = ['#5f9a5b', '#74ad62', '#4d8656'];
const put = <T extends THREE.Object3D>(m: T, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); return m; };
export const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, o: Look = {}) => put(new THREE.Mesh(Math.min(w, h, d) > 0.08 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.12) : new THREE.BoxGeometry(w, h, d), mat(c, o)), x, y + h / 2, z);
const cyl = (r1: number, r2: number, h: number, c: string, x = 0, y = 0, z = 0, n = 16, o: Look = {}) => put(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), mat(c, o)), x, y + h / 2, z);
const turn = <T extends THREE.Object3D>(m: T, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
/** An uneven, faceted lump: stones and treetops. */
export function lump(r: number, c: string, x = 0, y = 0, z = 0, detail = 1, flat = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), k = 1 + 0.13 * Math.sin(a * 9 / r + x * 7) * Math.cos(d * 7 / r + z * 5) + 0.07 * Math.sin(b * 11 / r); p.setXYZ(i, a * k, b * k * flat, d * k); }
  g.computeVertexNormals(); return put(new THREE.Mesh(g, mat(c)), x, y, z);
}
const legs = (w: number, d: number, h: number, c: string) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.05, h, 0.05, c, (a! * w) / 2, 0, (b! * d) / 2));
/** A leaf that arches over and hangs down. */
function frond(len: number, width: number, up: number, drop: number, c: string, angle: number, y: number, x = 0) {
  const n = 6, pos: number[] = [], at = (i: number) => { const k = i / n; return [k * len, up * Math.sin(k * 2.2) - drop * k * k, width * Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI) ** 0.7] as const; };
  for (let i = 0; i < n; i++) { const [x0, y0, w0] = at(i), [x1, y1, w1] = at(i + 1), s = 0.35; for (const q of [-1, 1]) pos.push(x0, y0, 0, x1, y1, 0, x0, y0 - w0 * s, q * w0, x1, y1, 0, x1, y1 - w1 * s, q * w1, x0, y0 - w0 * s, q * w0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return turn(put(new THREE.Mesh(g, mat(c)), x, y, 0), 0, angle, 0);
}
const pine = (snow: boolean) => [cyl(0.07, 0.11, 0.5, DARK), ...[[0.58, 0.8, 0.35], [0.46, 0.7, 0.8], [0.32, 0.62, 1.22]].flatMap(([r, h, y], i) => [cyl(0.02, r!, h!, ['#3f7358', '#4a8163', '#588f6e'][i]!, 0, y, 0, 9), ...(snow ? [cyl(0.015, r! * 0.74, h! * 0.66, '#f4f8fb', 0, y! + h! * 0.36, 0, 9)] : [])])];
const tuft = (n: number, h: number, c: string[]) => Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = 0.06 + (i % 4) * 0.055; return turn(cyl(0.004, 0.02, h * (0.75 + (i % 3) * 0.18), c[i % c.length]!, Math.cos(a) * r, 0, Math.sin(a) * r, 4), Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); });

const make: Record<string, () => THREE.Object3D[]> = {
  bed: () => [box(0.82, 0.2, 1.42, DARK), box(0.82, 0.5, 0.07, DARK, 0, 0, -0.7), box(0.76, 0.14, 1.32, CLOTH, 0, 0.18), box(0.52, 0.1, 0.28, '#fbf8f2', 0, 0.3, -0.46), box(0.79, 0.08, 0.82, '#7f9bb5', 0, 0.28, 0.24), box(0.79, 0.09, 0.14, '#dfe7ec', 0, 0.285, -0.18)],
  table: () => [box(1.25, 0.08, 0.78, WOOD, 0, 0.5), ...legs(1.05, 0.6, 0.5, DARK)],
  chair: () => [box(0.38, 0.05, 0.38, WOOD, 0, 0.3), box(0.38, 0.09, 0.04, WOOD, 0, 0.62, -0.17), box(0.38, 0.06, 0.04, WOOD, 0, 0.47, -0.17), box(0.04, 0.4, 0.04, DARK, -0.17, 0.3, -0.17), box(0.04, 0.4, 0.04, DARK, 0.17, 0.3, -0.17), ...legs(0.32, 0.32, 0.3, DARK)],
  bench: () => [box(1.3, 0.07, 0.36, WOOD, 0, 0.3), box(0.08, 0.3, 0.3, DARK, -0.5), box(0.08, 0.3, 0.3, DARK, 0.5)],
  shelf: () => [box(1.15, 1.3, 0.04, DARK, 0, 0, -0.15), box(0.05, 1.3, 0.34, WOOD, -0.56), box(0.05, 1.3, 0.34, WOOD, 0.56), ...[0.04, 0.44, 0.84, 1.25].map((y) => box(1.12, 0.05, 0.34, WOOD, 0, y)), ...Array.from({ length: 11 }, (_, i) => box(0.06, 0.2 + (i % 3) * 0.045, 0.2, ['#c4584c', '#4f7f96', '#d6a746', '#6c8f5e', '#7c6388'][i % 5]!, -0.46 + (i % 6) * 0.075 + (i > 5 ? 0.42 : 0), i > 5 ? 0.89 : 0.49)), cyl(0.09, 0.07, 0.17, '#d8cdb9', 0.32, 0.49)],
  wardrobe: () => [box(0.95, 1.4, 0.46, WOOD), box(0.43, 1.24, 0.03, '#a87a50', -0.225, 0.08, 0.235), box(0.43, 1.24, 0.03, '#a87a50', 0.225, 0.08, 0.235), box(0.03, 0.12, 0.03, STEEL, -0.04, 0.66, 0.26), box(0.03, 0.12, 0.03, STEEL, 0.04, 0.66, 0.26)],
  crate: () => [box(0.52, 0.46, 0.46, '#c79a6a', 0, 0.01), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(0.08, 0.5, 0.08, '#94683f', x * 0.24, 0, z * 0.21))), ...[0, 0.42].flatMap((y) => [-1, 1].flatMap((s) => [box(0.52, 0.085, 0.03, '#94683f', 0, y, s * 0.24), box(0.03, 0.085, 0.46, '#94683f', s * 0.27, y, 0)])), box(0.46, 0.03, 0.05, '#94683f', 0, 0.47)],
  barrel: () => [cyl(0.22, 0.26, 0.32, '#8c6344', 0, 0.3), cyl(0.26, 0.22, 0.32, '#8c6344'), cyl(0.265, 0.265, 0.04, STEEL, 0, 0.3), cyl(0.238, 0.23, 0.04, STEEL, 0, 0.05), cyl(0.23, 0.238, 0.04, STEEL, 0, 0.54), cyl(0.2, 0.2, 0.02, WOOD, 0, 0.61)],
  lamp: () => [cyl(0.15, 0.17, 0.04, DARK), cyl(0.02, 0.02, 1.2, DARK), cyl(0.12, 0.21, 0.26, '#ffdc9a', 0, 1.12, 0, 18, { glow: 1.5 })],
  stove: () => [box(0.78, 0.66, 0.54, '#e6e4de'), box(0.8, 0.04, 0.56, '#3b4046', 0, 0.65), box(0.5, 0.26, 0.02, '#2b2f34', 0, 0.16, 0.275), box(0.5, 0.03, 0.04, STEEL, 0, 0.47, 0.29), cyl(0.1, 0.1, 0.02, '#ff7a45', -0.18, 0.69, 0, 16, { glow: 0.5 }), cyl(0.13, 0.12, 0.13, STEEL, 0.18, 0.69, 0, 16, { metal: 0.4, rough: 0.4 })],
  sink: () => [box(0.62, 0.56, 0.44, '#d8cdb9'), box(0.66, 0.07, 0.48, '#f3f1ec', 0, 0.56), cyl(0.17, 0.12, 0.03, '#9fc3cf', 0, 0.61, 0.03, 16, { rough: 0.3 }), cyl(0.02, 0.02, 0.2, STEEL, 0, 0.63, -0.17), box(0.03, 0.03, 0.14, STEEL, 0, 0.81, -0.11)],
  toilet: () => [cyl(0.19, 0.13, 0.32, '#f3f1ec', 0, 0, 0.06, 20), cyl(0.2, 0.2, 0.04, '#dfe5e6', 0, 0.32, 0.06, 20), box(0.4, 0.4, 0.16, '#f3f1ec', 0, 0.3, -0.16)],
  bathtub: () => [...legs(1.15, 0.42, 0.08, STEEL), box(1.5, 0.42, 0.72, '#f3f1ec', 0, 0.07), box(1.56, 0.05, 0.78, '#fbf8f2', 0, 0.47), box(1.3, 0.02, 0.52, '#9fc3cf', 0, 0.51, 0, { rough: 0.2 }), cyl(0.02, 0.02, 0.2, STEEL, -0.71, 0.52), box(0.16, 0.03, 0.03, STEEL, -0.64, 0.7)],
  sofa: () => [box(1.5, 0.26, 0.68, '#4f7c86', 0, 0.06), box(1.5, 0.46, 0.18, '#467079', 0, 0.2, -0.27), box(0.18, 0.36, 0.68, '#467079', -0.7, 0.1), box(0.18, 0.36, 0.68, '#467079', 0.7, 0.1), box(0.56, 0.12, 0.46, '#5d8d97', -0.3, 0.3, 0.07), box(0.56, 0.12, 0.46, '#5d8d97', 0.3, 0.3, 0.07), turn(box(0.26, 0.24, 0.09, '#e0a94a', -0.44, 0.42, -0.08), -0.3)],
  campfire: () => [...Array.from({ length: 9 }, (_, i) => lump(0.1, STONE, Math.cos(i * 0.7) * 0.36, 0.05, Math.sin(i * 0.7) * 0.36, 0)), ...[0, 1, 2].map((i) => turn(cyl(0.045, 0.05, 0.5, DARK, 0, -0.02, 0, 7), 1.25, i * 2.1, 0)), cyl(0, 0.15, 0.42, '#ff8a3c', 0, 0.08, 0, 7, { glow: 2.6 }), cyl(0, 0.08, 0.3, '#ffd27a', 0.05, 0.08, 0.05, 6, { glow: 3 })],
  tree: () => [turn(cyl(0.07, 0.12, 0.8, DARK), 0, 0, 0.05), lump(0.5, LEAF[0]!, 0, 1.12, 0), lump(0.38, LEAF[1]!, 0.3, 0.92, 0.18), lump(0.36, LEAF[2]!, -0.3, 0.95, -0.1), lump(0.32, LEAF[1]!, 0.02, 1.5, 0.04)],
  pine: () => pine(false), snowpine: () => pine(true),
  palm: () => [...Array.from({ length: 6 }, (_, i) => turn(cyl(0.075 - i * 0.006, 0.085 - i * 0.006, 0.32, i % 2 ? '#a07a54' : '#94704c', 0.02 * i * i, i * 0.29, 0, 8), 0, 0, -0.045 * i)), ...Array.from({ length: 9 }, (_, i) => frond(0.95 + (i % 3) * 0.12, 0.15, 0.3 + (i % 2) * 0.12, 0.55 + (i % 3) * 0.12, LEAF[i % 3]!, i * 0.7, 1.75, 0.52)), ...[0, 1, 2].map((i) => lump(0.07, '#7a5637', 0.52 + Math.cos(i * 2) * 0.09, 1.66, Math.sin(i * 2) * 0.09))],
  bush: () => [lump(0.3, LEAF[0]!, 0, 0.2, 0, 1, 0.85), lump(0.22, LEAF[2]!, 0.27, 0.14, 0.08, 1, 0.85), lump(0.2, LEAF[1]!, -0.22, 0.14, 0.1, 1, 0.85)],
  reeds: () => [...tuft(20, 0.7, ['#8fa055', '#a9a860', '#78914f']), ...[0, 1, 2].map((i) => cyl(0.022, 0.022, 0.13, '#7a5637', (i - 1) * 0.13, 0.6 + i * 0.05, 0.05, 6))],
  rock: () => [lump(0.36, STONE, 0, 0.14, 0, 1, 0.8), lump(0.2, '#8f8c87', 0.34, 0.07, 0.14, 1, 0.8), lump(0.12, '#b2afa8', -0.3, 0.05, 0.2, 0)],
  cactus: () => [cyl(0.12, 0.13, 0.95, '#5f8f5c', 0, 0, 0, 9), lump(0.12, '#6b9b66', 0, 0.95, 0), cyl(0.07, 0.07, 0.36, '#5f8f5c', 0.27, 0.45, 0, 8), turn(cyl(0.07, 0.07, 0.26, '#5f8f5c', 0.15, 0.32, 0, 8), 0, 0, 1.57)],
  cave: () => [lump(0.95, '#8f8c87', -0.75, 0.35, -0.25, 1, 1.15), lump(0.85, '#99968f', 0.8, 0.3, -0.2, 1, 1.05), lump(0.95, STONE, 0, 1.15, -0.4, 1, 0.62), lump(0.6, '#86837e', 0, 0.35, -0.75), turn(put(new THREE.Mesh(new THREE.CircleGeometry(0.48, 20), mat('#1b1a20')), 0, 0.36, 0.1), -0.08), lump(0.16, STONE, 0.55, 0.06, 0.55, 0), lump(0.4, '#7ba564', 0.1, 1.62, -0.45, 1, 0.3)],
  wreck: () => {
    const hull = new THREE.Group(), tube = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 2.7, 22, 1, true, 0.5, 5.2), mat('#eef0ef', { rough: 0.5 })); tube.rotation.z = Math.PI / 2; tube.rotation.x = -0.9;
    hull.add(tube, ...[-0.95, -0.55, -0.15, 0.25, 0.65].map((x) => box(0.16, 0.2, 0.05, '#34434e', x, 0.12, 0.69)), box(2.6, 0.09, 0.03, '#d4543f', 0, -0.12, 0.72), box(2.4, 0.05, 1, '#8b9299', 0, -0.4, 0));
    put(turn(hull, 0.1, 0.18, 0.09), 0, 0.5, 0);
    return [hull, turn(box(1.5, 0.07, 0.62, '#d9dddd', 1, 0.16, 1.05), 0.12, 0.7, 0.1), turn(box(0.75, 0.95, 0.07, '#d4543f', -1.5, 0.5, -0.15), 0, 0.2, 0.35), turn(box(0.34, 0.36, 0.3, '#4f6f8c', 0.55, 0.05, 1.35), 0.4, 0.6, 0), box(0.4, 0.26, 0.26, '#7c5a45', -0.75, 0, 1.15)];
  },
  debris: () => [turn(box(0.62, 0.04, 0.36, '#dfe2e1', 0, 0.05), 0.15, 0.4, 0.1), turn(box(0.3, 0.04, 0.42, '#c9ced0', 0.42, 0.03, 0.26), 0, 1, 0.16), box(0.3, 0.2, 0.2, '#7c5a45', -0.38, 0, 0.24), turn(box(0.36, 0.05, 0.06, '#d4543f', -0.1, 0.02, 0.42), 0, 0.5, 0)],
  well: () => [cyl(0.44, 0.48, 0.44, STONE, 0, 0, 0, 14), cyl(0.35, 0.35, 0.02, '#4f9bb0', 0, 0.43, 0, 18, { rough: 0.15 }), box(0.07, 0.95, 0.07, DARK, -0.4, 0.3), box(0.07, 0.95, 0.07, DARK, 0.4, 0.3), turn(box(1.1, 0.05, 0.42, '#b5593f', 0, 1.24, 0.17), 0.6), turn(box(1.1, 0.05, 0.42, '#a44f38', 0, 1.24, -0.17), -0.6), turn(cyl(0.03, 0.03, 0.8, WOOD, 0, 0.65, 0, 8), 0, 0, Math.PI / 2)],
  fence: () => [...[-0.55, 0, 0.55].map((x) => box(0.08, 0.55, 0.08, WOOD, x)), box(1.2, 0.07, 0.04, WOOD, 0, 0.2), box(1.2, 0.07, 0.04, WOOD, 0, 0.4)],
  boat: () => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#c4583f')); h.scale.set(0.72, 0.75, 1.7); h.position.y = 0.4; const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 26), mat('#f1e8d8')); rim.scale.set(0.72, 1.7, 1); rim.rotation.x = Math.PI / 2; rim.position.y = 0.4; return [h, rim, box(0.6, 0.04, 0.17, WOOD, 0, 0.3, 0.2), box(0.6, 0.04, 0.17, WOOD, 0, 0.3, -0.3), turn(cyl(0.02, 0.02, 1.4, WOOD, 0.1, -0.25, 0, 6), 1.45, 0.3, 0)]; },
  pier: () => [...Array.from({ length: 11 }, (_, i) => box(0.85, 0.05, 0.2, i % 3 ? WOOD : '#a87a50', 0, 0.06, -1.15 + i * 0.23)), ...[-1.1, 0, 1.1].flatMap((z) => [cyl(0.05, 0.05, 1, DARK, -0.4, -0.7, z, 8), cyl(0.05, 0.05, 1, DARK, 0.4, -0.7, z, 8)])],
  tent: () => { const s = new THREE.Shape([new THREE.Vector2(-0.78, 0), new THREE.Vector2(0.78, 0), new THREE.Vector2(0, 0.98)]), g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false }), d = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.24, 0), new THREE.Vector2(0.24, 0), new THREE.Vector2(0, 0.72)])); return [put(new THREE.Mesh(g, mat('#df9b45')), 0, 0, -0.75), put(new THREE.Mesh(d, mat('#6a4126')), 0, 0.01, 0.76)]; },
  machine: () => [box(1.1, 0.8, 0.62, '#5e7f86', 0, 0.06, 0, { rough: 0.5 }), box(1.16, 0.08, 0.68, '#3d5359'), cyl(0.14, 0.14, 0.45, STEEL, -0.3, 0.86, 0, 16, { metal: 0.4, rough: 0.4 }), box(0.34, 0.22, 0.03, '#8ff0b4', 0.26, 0.46, 0.31, { glow: 0.9 }), ...[0, 1, 2].map((i) => cyl(0.03, 0.03, 0.03, ['#e0563f', '#e8b545', '#7bbf6a'][i]!, -0.35 + i * 0.11, 0.86, 0.22)), box(0.36, 0.3, 0.02, '#3d5359', -0.3, 0.32, 0.315)],
  computer: () => [box(1, 0.05, 0.54, WOOD, 0, 0.46), ...legs(0.88, 0.42, 0.46, STEEL), box(0.56, 0.34, 0.04, '#a8d4f2', 0, 0.6, -0.1, { glow: 0.8 }), box(0.6, 0.38, 0.03, '#33393f', 0, 0.58, -0.125), box(0.07, 0.1, 0.05, STEEL, 0, 0.5, -0.12), box(0.4, 0.02, 0.13, '#e9e7e1', 0, 0.51, 0.13)],
  door: () => [box(0.98, 1.5, 0.12, '#59646d', 0, 0, 0, { metal: 0.3, rough: 0.5 }), box(0.8, 1.36, 0.17, '#7e8b95', 0, 0.02, 0, { metal: 0.35, rough: 0.45 }), box(0.62, 0.07, 0.24, '#3c444b', 0, 0.7), ...[0.25, 1.12].map((y) => box(0.8, 0.05, 0.19, '#69757f', 0, y)), box(0.24, 0.13, 0.19, '#2b3138', 0, 1.2)],
  window: () => [box(0.94, 0.72, 0.2, '#f1ece2', 0, 0.58), box(0.8, 0.58, 0.22, '#cfe9f2', 0, 0.65, 0, { glow: 0.5 }), box(0.05, 0.58, 0.24, '#f1ece2', 0, 0.65), box(0.8, 0.05, 0.24, '#f1ece2', 0, 0.92)],
  altar: () => [box(1.15, 0.58, 0.5, '#cfc9bd'), box(1.25, 0.07, 0.6, '#fbf8f2', 0, 0.58), box(0.3, 0.005, 0.62, '#b5493c', 0, 0.655), ...[-0.42, 0.42].flatMap((x) => [cyl(0.03, 0.03, 0.2, '#f4ead2', x, 0.65), cyl(0, 0.022, 0.07, '#ffc861', x, 0.86, 0, 6, { glow: 2.4 })]), box(0.05, 0.46, 0.05, '#c79a3c', 0, 0.65, -0.12), box(0.26, 0.05, 0.05, '#c79a3c', 0, 0.94, -0.12)],
  bar: () => [box(1.8, 0.66, 0.4, DARK), box(1.92, 0.07, 0.52, WOOD, 0, 0.66), ...['#5f9a5b', '#c98a3f', '#7fb2c6', '#b5493c', '#5f9a5b'].flatMap((c, i) => [cyl(0.045, 0.045, 0.17, c, -0.65 + i * 0.16, 0.73, -0.05), cyl(0.018, 0.03, 0.08, c, -0.65 + i * 0.16, 0.9, -0.05)]), ...[0.35, 0.55].map((x) => cyl(0.045, 0.035, 0.1, '#e6f1f3', x, 0.73, 0.08))],
  car: () => [box(0.92, 0.34, 1.95, '#d4543f', 0, 0.16, 0, { rough: 0.35 }), box(0.8, 0.3, 0.98, '#dcebef', 0, 0.48, 0.05, { rough: 0.2 }), box(0.82, 0.06, 0.9, '#d4543f', 0, 0.76, 0.05, { rough: 0.35 }), ...[[-0.44, -0.62], [0.44, -0.62], [-0.44, 0.62], [0.44, 0.62]].map(([x, z]) => turn(cyl(0.19, 0.19, 0.13, '#2b2f34', x, 0.12, z), 0, 0, Math.PI / 2)), ...[-0.3, 0.3].map((x) => box(0.17, 0.09, 0.03, '#ffe9ad', x, 0.3, 0.98, { glow: 1 }))],
  plant: () => [cyl(0.17, 0.12, 0.26, '#c26d4b'), ...Array.from({ length: 9 }, (_, i) => frond(0.4 + (i % 3) * 0.07, 0.08, 0.36 + (i % 2) * 0.14, 0.12, LEAF[i % 3]!, i * 0.7, 0.24))],
  rug: () => [box(2, 0.015, 1.35, '#b5593f'), box(1.78, 0.02, 1.13, '#e4c9a0'), box(1.5, 0.025, 0.85, '#b5593f')],
  fireplace: () => [box(1.3, 0.95, 0.42, STONE), box(1.42, 0.08, 0.5, WOOD, 0, 0.95), box(0.66, 0.55, 0.05, '#28242a', 0, 0.05, 0.2), box(0.55, 0.5, 0.32, STONE, 0, 1.03, -0.03), cyl(0, 0.13, 0.34, '#ff8a3c', 0, 0.08, 0.25, 7, { glow: 2.6 }), cyl(0, 0.07, 0.2, '#ffd27a', 0.07, 0.08, 0.28, 6, { glow: 3 })],
  pool: () => [box(2.7, 0.1, 1.75, '#f1ece2'), box(2.35, 0.06, 1.4, '#5cc0cf', 0, 0.055, 0, { rough: 0.12 })],
  statue: () => [box(0.62, 0.4, 0.62, STONE), box(0.5, 0.1, 0.5, '#b7b3ab', 0, 0.4), cyl(0.13, 0.2, 0.62, '#c9c5bc', 0, 0.5), lump(0.13, '#c9c5bc', 0, 1.24, 0), turn(cyl(0.04, 0.05, 0.42, '#c9c5bc', 0.24, 0.98, 0, 8), 0, 0, -0.8)],
  grave: () => { const s = new THREE.Shape(); s.moveTo(-0.19, 0); s.lineTo(-0.19, 0.4); s.absarc(0, 0.4, 0.19, Math.PI, 0, true); s.lineTo(0.19, 0); return [turn(put(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), mat(STONE)), 0, 0, -0.32), -0.06), lump(0.36, '#7b6048', 0, -0.02, 0.18, 1, 0.3)]; },
  stairs: () => Array.from({ length: 6 }, (_, i) => box(0.95, 0.18 * (i + 1), 0.22, i % 2 ? WOOD : '#a87a50', 0, 0, 0.55 - i * 0.22)),
  block: () => [box(1, 1, 1, '#c8cdd0')],
};
/** How much floor a thing needs, width by depth. */
export const FOOT: Record<string, [number, number]> = {
  bed: [0.9, 1.5], table: [1.3, 0.85], chair: [0.42, 0.42], bench: [1.35, 0.4], shelf: [1.2, 0.4], wardrobe: [1, 0.5], crate: [0.6, 0.55], barrel: [0.56, 0.56], lamp: [0.42, 0.42], stove: [0.85, 0.6], sink: [0.7, 0.5], toilet: [0.45, 0.6], bathtub: [1.6, 0.8], sofa: [1.6, 0.75],
  campfire: [0.95, 0.95], tree: [0.9, 0.9], palm: [0.6, 0.6], bush: [0.8, 0.6], reeds: [0.5, 0.5], rock: [0.8, 0.6], cave: [3, 1.7], wreck: [3.5, 2.6], debris: [0.9, 0.7], well: [1.1, 1], fence: [1.25, 0.2], boat: [0.85, 1.8], pier: [0.95, 2.6], tent: [1.6, 1.6], machine: [1.2, 0.75],
  computer: [1.1, 0.65], altar: [1.3, 0.65], bar: [2, 0.6], car: [1, 2], plant: [0.55, 0.55], rug: [2, 1.35], fireplace: [1.45, 0.55], pool: [2.7, 1.75], statue: [0.7, 0.7], grave: [0.5, 0.9], stairs: [1, 1.4],
};

export function prop(name: string): THREE.Group { const g = new THREE.Group(); g.add(...(make[name] ?? make.crate!)()); return g; }

const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
/** Turn hundreds of small solids into a handful of meshes: one for everything dull, one for every material that shines. */
export function bake(source: THREE.Object3D): THREE.Group {
  source.updateMatrixWorld(true);
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>(), out = new THREE.Group();
  source.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial, special = !!m.userData.glow || m.metalness > 0 || m.roughness < 0.8;
    const src = o.geometry as THREE.BufferGeometry, g = src.index ? src.toNonIndexed() : src.clone(); g.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!special) { const n = g.getAttribute('position').count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.color.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const key = special ? m : solid; parts.set(key, [...(parts.get(key) ?? []), g]); src.dispose();
  });
  for (const [m, list] of parts) { const g = mergeGeometries(list); for (const x of list) x.dispose(); if (!g) continue; const mesh = new THREE.Mesh(g, m); mesh.castShadow = !m.userData.glow; mesh.receiveShadow = true; out.add(mesh); }
  return out;
}

const KIND: Record<string, () => THREE.Object3D[]> = {
  food: () => [cyl(0.075, 0.075, 0.14, '#d1874a'), cyl(0.077, 0.077, 0.07, '#f2e3c4', 0, 0.035)], drink: () => [cyl(0.055, 0.055, 0.17, '#5fb4d8', 0, 0, 0, 10), cyl(0.025, 0.04, 0.06, '#e9f3f6', 0, 0.17, 0, 8)], medicine: () => [box(0.18, 0.11, 0.13, '#fbf8f2'), box(0.08, 0.005, 0.03, '#d4543f', 0, 0.11), box(0.03, 0.005, 0.08, '#d4543f', 0, 0.11)],
  weapon: () => [box(0.26, 0.025, 0.045, '#cdd5da', 0.06, 0.02), box(0.12, 0.04, 0.05, '#3a2f2a', -0.13, 0.015)], tool: () => [box(0.27, 0.035, 0.04, WOOD, 0, 0.015), box(0.07, 0.07, 0.14, '#7e8b95', 0.13)], other: () => [box(0.15, 0.12, 0.14, '#9b7fb8')],
};
export const piece = (kind: string) => { const g = new THREE.Group(); g.add(...(KIND[kind] ?? KIND.other!)()); return g; };
