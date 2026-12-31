/** A small person: arms and legs that move, hair and trousers of their own, the shirt in their colour. */
import * as THREE from 'three';
import type { Person } from '../../../server/src/world.ts';
import { clothColor } from '../colors.ts';

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, f: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) cache.set(key, (g = f())); return g; };
const capsule = (r: number, l: number) => geo(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 5, 14));
const ball = (r: number) => geo(`b${r}`, () => new THREE.SphereGeometry(r, 20, 16));
const SKIN = ['#eec6a5', '#c98f68', '#8d5d42', '#f5d6bd', '#a9744f'], HAIR = ['#3a2a22', '#7a4f2e', '#1f1c1f', '#c1904a', '#a14a2a'], TROUSERS = ['#3d4a5c', '#5c4a3d', '#33403a', '#6b5f55', '#2f3340'];
const DEAD = '#8d9094';

export class Figure {
  readonly group = new THREE.Group(); readonly body = new THREE.Group();
  readonly ring: THREE.Mesh; private arms: THREE.Group[] = []; private legs: THREE.Group[] = []; private head = new THREE.Group(); private shirt: THREE.MeshStandardMaterial; private color: string;
  goal = new THREE.Vector3(); path: THREE.Vector3[] = []; slot = -1;
  placeId: string; alive = true; sleeping = false; face: number; talkUntil = 0; private phase: number;

  constructor(p: Person) {
    const own = [...p.id + p.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), m = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
    const skin = m(SKIN[own % 5]!), hair = m(p.age > 58 ? '#d5d6d6' : HAIR[(own >>> 4) % 5]!), cloth = m(TROUSERS[(own >>> 7) % 5]!), eye = m('#26201f'); this.color = clothColor(p.color); this.shirt = m(this.color);
    this.placeId = p.placeId; this.face = Math.sin(p.color * 7) * 1.3; this.phase = p.color * 1.7;
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const torso = add(this.body, capsule(0.135, 0.2), this.shirt, 0, 0.52); torso.scale.set(1.08, 1, 0.82);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.07, 0.36, 0); add(leg, capsule(0.058, 0.2), cloth, 0, -0.17); add(leg, ball(0.062), eye, 0, -0.305, 0.03).scale.set(1, 0.7, 1.5); this.legs.push(leg);
      const arm = new THREE.Group(); arm.position.set(s * 0.165, 0.65, 0); arm.rotation.z = s * 0.16; add(arm, capsule(0.043, 0.17), this.shirt, 0, -0.1); add(arm, ball(0.045), skin, 0, -0.25); this.arms.push(arm);
      this.body.add(leg, arm); add(this.head, ball(0.016), eye, s * 0.05, 0.02, 0.128);
    }
    add(this.head, ball(0.14), skin); this.head.position.y = 0.88;
    const style = p.age > 62 && own % 3 === 0 ? 4 : (own >>> 10) % 4, cap = geo('cap', () => new THREE.SphereGeometry(0.153, 20, 12, 0, Math.PI * 2, 0, 1.55));
    if (style < 4) add(this.head, cap, hair, 0, 0.012, -0.014).rotation.x = -0.32;
    if (style === 1) add(this.head, capsule(0.09, 0.12), hair, 0, -0.07, -0.085).scale.set(1.3, 1, 0.6);
    if (style === 2) add(this.head, ball(0.065), hair, 0, 0.13, -0.1);
    if (style === 3) for (let i = 0; i < 7; i++) add(this.head, ball(0.062), hair, Math.cos(i * 0.9) * 0.11, 0.09 + (i % 2) * 0.03, Math.sin(i * 0.9) * 0.1 - 0.02);
    if (style === 4) add(this.head, ball(0.08), hair, 0, -0.075, 0.07).scale.set(1.1, 0.9, 0.8);
    this.body.add(this.head); this.body.scale.setScalar(1.22);
    this.ring = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.33, 0.4, 44)), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.visible = false;
    this.group.add(this.body, this.ring);
  }
  setAlive(on: boolean) { this.alive = on; this.shirt.color.set(on ? this.color : DEAD); }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); }

  /** Moves one frame on. Returns whether anything but breathing happened. */
  step(dt: number, height: (x: number, z: number) => number, still: boolean): boolean {
    const g = this.group.position, to = this.path[0], b = this.body; let moving = false;
    if (to) {
      const dx = to.x - g.x, dz = to.z - g.z, len = Math.hypot(dx, dz), step = (still ? 1e3 : this.path.length > 1 || len > 3 ? 4.4 : 2) * dt;
      if (len <= step) { g.x = to.x; g.z = to.z; this.path.shift(); } else { g.x += (dx / len) * step; g.z += (dz / len) * step; this.face = Math.atan2(dx, dz); moving = true; }
    }
    g.y = height(g.x, g.z);
    const lie = (!this.alive || this.sleeping) && !moving ? 1 : 0, talking = this.talkUntil > performance.now() && !lie, k = (x: number) => Math.min(1, dt * x);
    this.phase += dt * (moving ? 10 : 1.7);
    const turn = ((this.face - b.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI, tilt = -lie * Math.PI * 0.5 - b.rotation.x;
    b.rotation.y += turn * k(9); b.rotation.x += tilt * k(6);
    const swing = moving && !still ? Math.sin(this.phase) * 0.65 : 0, breath = still ? 0 : Math.sin(this.phase);
    this.legs.forEach((l, i) => { l.rotation.x += ((i ? 1 : -1) * swing - l.rotation.x) * k(18); });
    this.arms.forEach((a, i) => { const wave = talking && !still ? -0.9 + Math.sin(performance.now() / 170 + i * 2) * 0.4 : breath * 0.03; a.rotation.x += ((i ? -1 : 1) * swing * 0.9 + (talking && i ? wave : 0) - a.rotation.x) * k(12); });
    this.head.rotation.x = talking && !still ? Math.sin(performance.now() / 210) * 0.07 : 0; this.head.position.y = 0.88 + (lie ? 0 : breath * 0.004);
    b.position.y += ((lie ? 0.17 : moving && !still ? Math.abs(Math.sin(this.phase)) * 0.045 : 0) - b.position.y) * k(16);
    return moving || talking || Math.abs(turn) > 0.02 || Math.abs(tilt) > 0.02;
  }
}
