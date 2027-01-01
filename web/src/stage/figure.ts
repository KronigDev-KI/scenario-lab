/** A small person: arms and legs that move, hair and trousers of their own, the shirt in their colour. */
import * as THREE from 'three';
import type { Stage as Decay } from '../../../server/src/body.ts';
import type { Person } from '../../../server/src/world.ts';
import { clothColor } from '../colors.ts';

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, f: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) cache.set(key, (g = f())); return g; };
const capsule = (r: number, l: number) => geo(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 5, 14));
const ball = (r: number) => geo(`b${r}`, () => new THREE.SphereGeometry(r, 20, 16));
const SKIN = ['#eec6a5', '#c98f68', '#8d5d42', '#f5d6bd', '#a9744f'], HAIR = ['#3a2a22', '#7a4f2e', '#1f1c1f', '#c1904a', '#a14a2a'], TROUSERS = ['#3d4a5c', '#5c4a3d', '#33403a', '#6b5f55', '#2f3340'];
const DEAD = '#8d9094';
/** How skin and clothes look at each stage. Plain colours, nothing more. */
const PALE: Partial<Record<Decay, [skin: string, cloth: string]>> = { fresh: ['#cfc3b8', DEAD], stiff: ['#bdb9b2', DEAD], limp: ['#aaa99c', '#84877f'], bloated: ['#8c9078', '#757868'], rotting: ['#6f6a55', '#5f5b4d'], dried: ['#8a6b4b', '#7d6a55'] };
const BONE = '#e9e2cf', CLOTH = '#cbbfa8', EARTH = '#8a6a4c', ROPE = '#c9a466';
export type Look = { stage: Decay | null; lies: 'open' | 'covered' | 'hidden' | 'buried' | 'water'; skull: boolean; bound: boolean };

/** How tall somebody is next to a grown person. */
const TALL: [age: number, size: number][] = [[0, 0.44], [1, 0.5], [3, 0.6], [6, 0.7], [10, 0.81], [14, 0.93], [17, 1]];
const tall = (age: number) => { const i = TALL.findIndex(([a]) => a >= age); if (i < 0) return 1; if (!i) return TALL[0]![1]; const [a, x] = TALL[i - 1]!, [b, y] = TALL[i]!; return x + (y - x) * (age - a) / (b - a); };
/** What of a person is built once. When it changes, they get a new figure. */
export const shapeOf = (p: Person) => `${p.gender ?? ''}${p.age > 62 ? 2 : p.age > 58 ? 1 : 0}`;

export class Figure {
  readonly shape: string; private belly: THREE.Mesh; /** Too small to stand. */ private baby = false;
  readonly group = new THREE.Group(); readonly body = new THREE.Group();
  readonly ring: THREE.Mesh; private arms: THREE.Group[] = []; private legs: THREE.Group[] = []; private head = new THREE.Group(); private shirt: THREE.MeshStandardMaterial; private color: string; private skin: THREE.MeshStandardMaterial; private tone: string;
  private look = ''; private remains: THREE.Group | null = null;
  /** Whoever carries this person or body. */
  carrier: Figure | null = null; carried = false; laid = false;
  goal = new THREE.Vector3(); path: THREE.Vector3[] = []; slot = -1;
  placeId: string; alive = true; sleeping = false; face: number; talkUntil = 0; private phase: number;

  constructor(p: Person) {
    const own = [...p.id + p.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), m = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
    const skin = m(SKIN[own % 5]!), hair = m(p.age > 58 ? '#d5d6d6' : HAIR[(own >>> 4) % 5]!), cloth = m(TROUSERS[(own >>> 7) % 5]!), eye = m('#26201f'); this.skin = skin; this.tone = SKIN[own % 5]!; this.color = clothColor(p.color); this.shirt = m(this.color);
    this.placeId = p.placeId; this.face = Math.sin(p.color * 7) * 1.3; this.phase = p.color * 1.7;
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    this.shape = shapeOf(p);
    const torso = add(this.body, capsule(0.135, 0.2), this.shirt, 0, 0.52); torso.scale.set(1.08, 1, 0.82);
    this.belly = add(this.body, ball(0.13), this.shirt, 0, 0.46, 0.05); this.belly.visible = false;
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.07, 0.36, 0); add(leg, capsule(0.058, 0.2), cloth, 0, -0.17); add(leg, ball(0.062), eye, 0, -0.305, 0.03).scale.set(1, 0.7, 1.5); this.legs.push(leg);
      const arm = new THREE.Group(); arm.position.set(s * 0.165, 0.65, 0); arm.rotation.z = s * 0.16; add(arm, capsule(0.043, 0.17), this.shirt, 0, -0.1); add(arm, ball(0.045), skin, 0, -0.25); this.arms.push(arm);
      this.body.add(leg, arm); add(this.head, ball(0.016), eye, s * 0.05, 0.02, 0.128);
    }
    add(this.head, ball(0.14), skin); this.head.position.y = 0.88;
    const style = p.age > 62 && own % 3 === 0 && p.gender !== 'woman' ? 4 : p.gender === 'woman' ? 1 + (own >>> 10) % 3 : p.gender === 'man' ? ((own >>> 10) % 4 ? 0 : 3) : (own >>> 10) % 4, cap = geo('cap', () => new THREE.SphereGeometry(0.153, 20, 12, 0, Math.PI * 2, 0, 1.55));
    if (style < 4) add(this.head, cap, hair, 0, 0.012, -0.014).rotation.x = -0.32;
    if (style === 1) add(this.head, capsule(0.09, 0.12), hair, 0, -0.07, -0.085).scale.set(1.3, 1, 0.6);
    if (style === 2) add(this.head, ball(0.065), hair, 0, 0.13, -0.1);
    if (style === 3) for (let i = 0; i < 7; i++) add(this.head, ball(0.062), hair, Math.cos(i * 0.9) * 0.11, 0.09 + (i % 2) * 0.03, Math.sin(i * 0.9) * 0.1 - 0.02);
    if (style === 4) add(this.head, ball(0.08), hair, 0, -0.075, 0.07).scale.set(1.1, 0.9, 0.8);
    this.body.add(this.head); this.body.scale.setScalar(1.22);
    this.ring = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.33, 0.4, 44)), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.visible = false;
    this.group.add(this.body, this.ring);
  }
  /** Children grow, with a head that is large at first, and from the fifth month on a pregnancy shows. */
  grow(age: number, month: number) {
    this.group.scale.setScalar(tall(age)); this.head.scale.setScalar(1 + 0.42 * Math.max(0, 1 - age / 14)); this.baby = age < 1;
    this.belly.visible = month >= 5; if (this.belly.visible) this.belly.scale.setScalar(0.8 + (month - 5) * 0.12);
  }
  /** How much smaller than a grown person. */
  get size() { return this.group.scale.y; }
  /** Shows what has become of somebody: pale, decayed, bones, covered, buried. Everybody lies the same way, so the rest is laid out once. */
  show(l: Look) {
    const key = JSON.stringify(l); if (key === this.look) return; this.look = key;
    this.alive = l.stage === null;
    this.group.traverse((o) => { if (o instanceof THREE.Mesh && o !== this.ring) { const m = o.material as THREE.MeshStandardMaterial; m.transparent = false; m.opacity = 1; } });
    const [skin, cloth] = (l.stage && PALE[l.stage]) || [this.tone, l.stage ? DEAD : this.color]; this.skin.color.set(skin); this.shirt.color.set(cloth);
    if (this.remains) { this.group.remove(this.remains); this.remains.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); this.remains = null; }
    const bones = l.stage === 'bones', gone = l.stage === 'gone', under = l.lies === 'covered' || l.lies === 'buried';
    this.body.visible = !bones && !gone && !under;
    if (!l.bound && l.lies === 'open' && !bones) return;
    const g = this.remains = new THREE.Group(), faint = l.lies === 'hidden' || l.lies === 'water';
    const add = (geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], turn: [number, number, number] = [0, 0, 0]) => { const o = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.9 })); o.position.set(x, y, z); o.scale.set(...s); o.rotation.set(...turn); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const flat: [number, number, number] = [Math.PI / 2, 0, 0], across: [number, number, number] = [0, 0, Math.PI / 2];
    if (l.bound) { for (const y of [0.56, 0.68, 0.8]) add(geo('rope', () => new THREE.TorusGeometry(0.215, 0.018, 8, 26)), ROPE, 0, y, 0, [1.05, 0.85, 1], flat); } else if (l.lies === 'buried') { add(ball(1), EARTH, 0, 0, -0.6, [0.4, 0.15, 0.8]); add(ball(0.09), '#a9a59c', 0, 0.06, -1.42, [1.2, 0.9, 0.8]); } else if (gone) { this.group.add(g); return; } else {
      if (l.lies === 'covered') { add(capsule(0.2, bones ? 0.7 : 0.86), CLOTH, 0, 0.09, -0.62, [1.35, 1, bones ? 0.5 : 0.95], flat); if (!bones) add(ball(0.17), CLOTH, 0, 0.12, -1.12, [1, 0.85, 1]); }
      if (bones && l.lies !== 'covered') {
        if (l.skull) add(ball(0.12), BONE, 0, 0.11, -1.12, [0.9, 0.95, 1.05]);
        add(capsule(0.024, 0.36), BONE, 0, 0.05, -0.76, [1, 1, 1], flat); for (let i = 0; i < 4; i++) add(capsule(0.016, 0.22 - i * 0.03), BONE, 0, 0.075, -0.94 + i * 0.075, [1, 1, 1], across);
        add(capsule(0.03, 0.12), BONE, 0, 0.05, -0.55, [1, 1, 1], across); for (const s of [-1, 1]) { add(capsule(0.024, 0.4), BONE, s * 0.08, 0.04, -0.27, [1, 1, 1], flat); add(capsule(0.018, 0.32), BONE, s * 0.2, 0.035, -0.72, [1, 1, 1], [Math.PI / 2, 0, s * 0.12]); }
      }
    }
    if (faint) this.group.traverse((o) => { if (o instanceof THREE.Mesh && o !== this.ring) { const m = o.material as THREE.MeshStandardMaterial; m.transparent = true; m.opacity = 0.45; } });
    this.group.add(g);
  }
  /** Whether nothing of them is left to look at. */
  get gone() { return this.look.includes('"gone"'); }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); }

  /** Moves one frame on. Returns whether anything but breathing happened. */
  step(dt: number, height: (x: number, z: number) => number, still: boolean): boolean {
    const g = this.group.position, to = this.carrier ? undefined : this.path[0], b = this.body; let moving = false;
    if (to) {
      const dx = to.x - g.x, dz = to.z - g.z, len = Math.hypot(dx, dz), step = (still ? 1e3 : this.path.length > 1 || len > 3 ? 4.4 : 2) * dt;
      if (len <= step) { g.x = to.x; g.z = to.z; this.path.shift(); } else { g.x += (dx / len) * step; g.z += (dz / len) * step; this.face = Math.atan2(dx, dz); moving = true; }
    }
    g.y = height(g.x, g.z);
    // Held crosswise in front, at the height of the arms.
    if (this.carrier) { const c = this.carrier.group.position, f = this.carrier.face; g.set(c.x + Math.sin(f) * 0.32, c.y + 0.5, c.z + Math.cos(f) * 0.32 + 0.62); moving = this.carrier.path.length > 0; }
    const lie = (!this.alive || this.sleeping || this.carrier || this.baby) && !(moving && !this.carrier) ? 1 : 0, talking = this.talkUntil > performance.now() && !lie, k = (x: number) => Math.min(1, dt * x);
    this.phase += dt * (moving ? 10 : 1.7);
    const turn = ((this.face - b.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI, tilt = -lie * Math.PI * 0.5 - b.rotation.x;
    b.rotation.y += turn * k(9); b.rotation.x += tilt * k(6);
    const swing = moving && !still && !lie ? Math.sin(this.phase) * 0.65 : 0, breath = still ? 0 : Math.sin(this.phase);
    this.legs.forEach((l, i) => { l.rotation.x += ((i ? 1 : -1) * swing - l.rotation.x) * k(18); });
    this.arms.forEach((a, i) => { const wave = talking && !still ? -0.9 + Math.sin(performance.now() / 170 + i * 2) * 0.4 : breath * 0.03; a.rotation.x += ((i ? -1 : 1) * swing * 0.9 + (talking && i ? wave : 0) - a.rotation.x) * k(12); });
    this.head.rotation.x = talking && !still ? Math.sin(performance.now() / 210) * 0.07 : 0; this.head.position.y = 0.88 + (lie ? 0 : breath * 0.004);
    b.position.y += ((lie ? 0.17 : moving && !still ? Math.abs(Math.sin(this.phase)) * 0.045 : 0) - b.position.y) * k(16);
    return moving || talking || Math.abs(turn) > 0.02 || Math.abs(tilt) > 0.02;
  }
}
