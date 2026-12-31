/** The ground of a world: one piece of land cut out like a model, with hills, shores and growth that fit what is there. */
import * as THREE from 'three';
import { gates, settingOf, type Setting, touching } from '../../../server/src/map.ts';
import type { Place, World } from '../../../server/src/world.ts';
import { chance } from './arrange.ts';
import { bake, box, prop } from './props.ts';

export const SEA = -0.26;
const GROUND: Record<string, string> = { concrete: '#a9adac', wood: '#a98a63', tiles: '#c3cccd', metal: '#8f9ba4', carpet: '#8f7a86', grass: '#8cb563', sand: '#f2dfb4', earth: '#a27f5b', water: '#dcc795', snow: '#f3f7fa', stone: '#a8a59e' };
const AROUND: Record<Setting, { color: string; high: string; hill: number; trail: string; soil: string }> = {
  sea: { color: '#f2dfb4', high: '#94b765', hill: 0, trail: '#d8b87e', soil: '#c9a870' }, snow: { color: '#eef4f8', high: '#ffffff', hill: 0.7, trail: '#c7d3dd', soil: '#8b8078' }, meadow: { color: '#93bd68', high: '#a7c973', hill: 0.45, trail: '#c9a974', soil: '#8a6a4c' }, forest: { color: '#6f9a58', high: '#84aa62', hill: 0.5, trail: '#a98a63', soil: '#745a42' },
  desert: { color: '#e8c78c', high: '#f3d9a4', hill: 0.6, trail: '#cfa86c', soil: '#c08f5c' }, city: { color: '#b9bfc0', high: '#c6cbcb', hill: 0, trail: '#e2ded2', soil: '#858b8e' }, cellar: { color: '#8b715a', high: '#9a7f66', hill: 0, trail: '#a3896f', soil: '#6b523d' }, rock: { color: '#837d7a', high: '#9b948e', hill: 0, trail: '#a39a8e', soil: '#6a625f' }, space: { color: '#8f9ba4', high: '#8f9ba4', hill: 0, trail: '#8f9ba4', soil: '#59646d' },
};
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, z: number) => { const i = Math.floor(x), k = Math.floor(z), f = x - i, g = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * (1 - v) + (hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u) * v; };
const wave = (x: number, z: number) => noise(x, z) * 0.65 + noise(x * 2.3 + 9, z * 2.3 + 4) * 0.35;

export class Land {
  readonly group = new THREE.Group(); readonly setting: Setting; readonly half: [number, number]; readonly outdoors: boolean;
  private places: (Place & { cx: number; cz: number })[]; private trails: [number, number, number, number][] = []; private ponds: { x: number; z: number; rx: number; rz: number }[] = [];
  private sea: THREE.ShaderMaterial | null = null; private flakes: THREE.Points | null = null; private margin: number;
  /** Everything lies below ground, so the earth stands up around the rooms. */
  private dug: boolean;

  /** `x0`, `z0` is the middle of the map, which lies at the origin of the scene. */
  constructor(w: World, x0: number, z0: number) {
    this.setting = settingOf(w); this.outdoors = w.places.some((p) => !p.indoor);
    this.places = w.places.map((p) => ({ ...p, cx: p.x + p.w / 2 - x0, cz: p.y + p.h / 2 - z0 }));
    const dug = this.dug = (this.setting === 'rock' || this.setting === 'cellar') && !this.outdoors;
    this.margin = dug ? 1.5 : this.outdoors || this.setting === 'sea' ? (this.setting === 'sea' ? 2.9 : 3.4) : 3;
    const xs = this.places.map((p) => Math.abs(p.cx) + p.w / 2), zs = this.places.map((p) => Math.abs(p.cz) + p.h / 2);
    this.half = [Math.max(...xs) + this.margin, Math.max(...zs) + this.margin];
    for (const p of this.places) if (p.ground === 'water' && !p.indoor) { // The water lies on the side that looks away from everything else.
      const mx = this.places.reduce((a, o) => a + o.cx, 0) / this.places.length, mz = this.places.reduce((a, o) => a + o.cz, 0) / this.places.length, dx = p.cx - mx, dz = p.cz - mz, wide = Math.abs(dx) > Math.abs(dz), s = Math.sign(wide ? dx : dz) || -1, open = this.setting === 'sea' ? 1.5 : 1;
      this.ponds.push(wide ? { x: p.cx + s * p.w * 0.17 * open ** 2, z: p.cz, rx: p.w * 0.36 * open, rz: p.h * 0.5 * open } : { x: p.cx, z: p.cz + s * p.h * 0.17 * open ** 2, rx: p.w * 0.5 * open, rz: p.h * 0.36 * open });
    }
    const done = new Set<string>();
    for (const a of w.places) for (const id of a.exits) { const b = w.places.find((o) => o.id === id), k = [a.id, id].sort().join(); if (!b || done.has(k) || (a.indoor && b.indoor && touching(a, b))) continue; done.add(k); const [[ax, az], [bx, bz]] = gates(a, b), into = (p: Place, x: number, z: number) => { const cx = p.x + p.w / 2, cz = p.y + p.h / 2, l = Math.hypot(cx - x, cz - z) || 1, r = p.indoor ? 0 : Math.min(1.6, l * 0.5); return [x + ((cx - x) / l) * r - x0, z + ((cz - z) / l) * r - z0] as const; }; this.trails.push([...into(a, ax, az), ...into(b, bx, bz)]); }
    if (this.setting !== 'space') this.build(w); else this.stars();
  }

  private far(p: { cx: number; cz: number; w: number; h: number }, x: number, z: number) { return Math.hypot(Math.max(0, Math.abs(x - p.cx) - p.w / 2), Math.max(0, Math.abs(z - p.cz) - p.h / 2)); }
  private onTrail(x: number, z: number) { let d = 9; for (const [ax, az, bx, bz] of this.trails) { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t) + (noise(x * 2, z * 2) - 0.5) * 0.22); } return d; }

  /** Height of the ground, in scene coordinates. Places are level, so people stand firmly. */
  height = (x: number, z: number): number => {
    if (this.setting === 'space') return 0;
    let d = Infinity, near = this.places[0]!;
    for (const p of this.places) { const f = this.far(p, x, z); if (f < d) { d = f; near = p; } }
    let h = 0; const hill = AROUND[this.setting].hill;
    if (this.setting === 'sea') h = -1.15 * step(0.7, 2.9, d + (wave(x * 0.45, z * 0.45) - 0.5) * 1.6);
    else if (this.dug) { const dx = x - Math.max(near.cx - near.w / 2, Math.min(near.cx + near.w / 2, x)), dz = z - Math.max(near.cz - near.h / 2, Math.min(near.cz + near.h / 2, z)), l = Math.hypot(dx, dz) || 1; h = d > 0.12 ? Math.max(0, (-dx - dz) / l) * (1.35 + wave(x * 1.4, z * 1.4) * 0.5) - 0.06 : 0; }
    else h = hill * step(0.4, 3.2, d) * (wave(x * 0.32 + 3, z * 0.32) * 2.2 - 0.25) * (0.55 + 0.45 * step(-3, 3, -x - z));
    if (near.ground === 'stone' && !near.indoor) h += step(0, 1.6, d) * (1 - step(1.6, 3, d)) * 0.25;
    for (const o of this.ponds) { const e = Math.hypot((x - o.x) / o.rx, (z - o.z) / o.rz) + (wave(x * 0.9, z * 0.9) - 0.5) * 0.28; h = Math.min(h, h + (-0.85 - h) * step(1.02, 0.55, e)); }
    return h;
  };
  wet = (x: number, z: number) => this.setting !== 'space' && this.height(x, z) < SEA + 0.04;

  private tint(x: number, z: number, h: number, c: THREE.Color, t: THREE.Color) {
    const a = AROUND[this.setting]; let sum = 0, d = Infinity, r = 0, g = 0, b = 0, roof = 9;
    for (const p of this.places) {
      const f = this.far(p, x, z); if (p.indoor) { roof = Math.min(roof, f); continue; } d = Math.min(d, f);
      const k = Math.exp(-Math.max(0, f + (noise(x * 1.7, z * 1.7) - 0.5) * 1.3) * 3.2); t.set(GROUND[p.ground === 'water' && this.setting !== 'sea' ? (this.setting === 'snow' ? 'snow' : this.setting === 'desert' ? 'sand' : 'grass') : p.ground] ?? GROUND.grass!); sum += k; r += t.r * k; g += t.g * k; b += t.b * k;
    }
    const n = wave(x * 0.55 + 20, z * 0.55); t.set(a.color); c.set(a.high); t.lerp(c, step(0.45, 0.72, n));
    const rest = this.setting === 'sea' ? 0.25 + 0.2 * step(1, 3, d) : 0.22; c.setRGB((r + t.r * rest) / (sum + rest), (g + t.g * rest) / (sum + rest), (b + t.b * rest) / (sum + rest));
    const way = this.onTrail(x, z); if (way < 0.6) c.lerp(t.set(a.trail), (1 - step(0.2, 0.55, way)) * 0.85);
    if (h < -0.1) c.lerp(t.set(this.setting === 'snow' ? '#b9cbd6' : '#e6cf9d'), step(-0.1, -0.24, h) * 0.8);
    if (h < SEA) c.lerp(t.set('#5f9c94'), step(SEA, -1, h) * 0.75);
    if (roof > 0 && roof < 0.7) c.multiplyScalar(0.72 + 0.4 * roof);
    c.multiplyScalar(0.94 + noise(x * 5, z * 5) * 0.12);
  }

  /** Points outside the rounded edge move onto it, so the land ends in a clean cut. */
  private clip(x: number, z: number): [number, number] { const [hx, hz] = this.half, r = Math.min(3.4, hx, hz), qx = Math.abs(x) - (hx - r), qz = Math.abs(z) - (hz - r); if (qx <= 0 || qz <= 0) return [x, z]; const l = Math.hypot(qx, qz); return l <= r ? [x, z] : [Math.sign(x) * (hx - r + (qx / l) * r), Math.sign(z) * (hz - r + (qz / l) * r)]; }
  private rim(n = 260): [number, number][] { const [hx, hz] = this.half, out: [number, number][] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.min(hx / Math.abs(c || 1e-9), hz / Math.abs(s || 1e-9)); out.push(this.clip(c * k, s * k)); } return out; }
  private sheet(res: number, y: (x: number, z: number) => number) {
    const [hx, hz] = this.half, nx = Math.ceil((hx * 2) / res), nz = Math.ceil((hz * 2) / res), pos = new Float32Array((nx + 1) * (nz + 1) * 3), index: number[] = [];
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) { const [x, z] = this.clip((i / nx) * hx * 2 - hx, (k / nz) * hz * 2 - hz); pos.set([x, y(x, z), z], (k * (nx + 1) + i) * 3); if (i < nx && k < nz) { const a = k * (nx + 1) + i, b = a + nx + 1; index.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); return g;
  }

  private build(w: World) {
    const a = AROUND[this.setting], [hx, hz] = this.half, res = Math.max(0.2, Math.sqrt((hx * hz * 4) / 52000)), c = new THREE.Color(), t = new THREE.Color();
    // Floors lie on top of the land, so the land stays a little lower inside houses.
    const under = (x: number, z: number) => (this.places.some((p) => p.indoor && this.far(p, x, z) === 0) ? -0.08 : this.height(x, z));
    const g = this.sheet(res, under), p = g.getAttribute('position'), colors = new Float32Array(p.count * 3); g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) { this.tint(p.getX(i), p.getZ(i), p.getY(i), c, t); c.toArray(colors, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })); land.receiveShadow = true; land.castShadow = true; this.group.add(land);
    // The cut edge shows the layers below.
    const rim = this.rim(), deep = -1.7, pos: number[] = [], col: number[] = [], soil = new THREE.Color(a.soil), dark = soil.clone().multiplyScalar(0.62);
    rim.forEach(([x, z], i) => { const [x2, z2] = rim[(i + 1) % rim.length]!, y = under(x, z), y2 = under(x2, z2); this.tint(x, z, y, c, t); const top = c.clone().multiplyScalar(0.86), bands: [number, THREE.Color, number, THREE.Color][] = [[0, top, 0.16, top], [0.16, soil, 0.75, soil], [0.75, dark, 3, dark]]; for (const [d0, c0, d1, c1] of bands) { const q = [[x, Math.max(deep, y - d0), z, c0], [x2, Math.max(deep, y2 - d0), z2, c0], [x2, Math.max(deep, y2 - d1 - noise(x2, z2) * 0.1), z2, c1], [x, Math.max(deep, y - d1 - noise(x, z) * 0.1), z, c1]] as [number, number, number, THREE.Color][]; for (const j of [0, 1, 2, 0, 2, 3]) { const v = q[j]!; pos.push(v[0], v[1], v[2]); col.push(v[3].r, v[3].g, v[3].b); } } });
    const cut = new THREE.BufferGeometry(); cut.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cut.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); cut.computeVertexNormals();
    this.group.add(new THREE.Mesh(cut, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
    if (this.setting === 'sea' || this.ponds.length) this.water(rim);
    this.grow(w);
    if (this.setting === 'snow') this.snow();
  }

  private water(rim: [number, number][]) {
    const g = this.sheet(0.3, () => SEA), p = g.getAttribute('position'), depth = new Float32Array(p.count); for (let i = 0; i < p.count; i++) depth[i] = SEA - this.height(p.getX(i), p.getZ(i));
    g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    const ice = this.setting === 'snow', u = { time: { value: 0 }, light: { value: new THREE.Color('#fff') }, shallow: { value: new THREE.Color(ice ? '#c4dde8' : '#a6efe2') }, deep: { value: new THREE.Color(ice ? '#8fb9cd' : '#55bfd6') }, still: { value: ice ? 1 : 0 } };
    this.sea = new THREE.ShaderMaterial({ transparent: true, uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'attribute float depth; varying float d; varying vec2 q; varying vec3 v; uniform float time; uniform float still; void main(){ d=depth; q=position.xz; vec3 p=position; p.y+=(1.-still)*.018*sin(p.x*1.3+time*1.1)*cos(p.z*1.1-time*.8); vec4 m=modelViewMatrix*vec4(p,1.); v=-m.xyz; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying float d; varying vec2 q; varying vec3 v; uniform float time, still; uniform vec3 light, shallow, deep;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ if(d<-.03) discard; float flow=n(q*1.4+vec2(time*.16,time*.1))*.6+n(q*3.1-vec2(time*.2,-time*.14))*.4;
          vec3 c=mix(shallow,deep,smoothstep(.02,.8,d+(flow-.5)*.12)); float a=mix(.5,.93,smoothstep(0.,.5,d));
          float edge=(1.-still)*(smoothstep(.1,.02,d+(flow-.5)*.09)+smoothstep(.028,.0,abs(d-.2-.05*sin(time*.7+q.x*.4)-(flow-.5)*.16))*.55);
          float fine=n(q*vec2(5.,11.)+vec2(time*.5,time*.22)); float glint=(1.-still)*smoothstep(.8,.92,fine)*smoothstep(.45,.75,flow)*.4; c=mix(c,vec3(1.),clamp(edge,0.,.9)+glint); a=max(a,clamp(edge,0.,.9)); gl_FragColor=vec4(c*light,mix(a,.96,still)); #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace('; #include', ';\n#include') });
    const sheet = new THREE.Mesh(g, this.sea); sheet.renderOrder = 1; this.group.add(sheet);
    // Where the sea reaches the cut, its side is glass.
    const pos: number[] = [], d: number[] = []; rim.forEach(([x, z], i) => { const [x2, z2] = rim[(i + 1) % rim.length]!, y = this.height(x, z), y2 = this.height(x2, z2); if (y > SEA && y2 > SEA) return; const q = [[x, SEA, z], [x2, SEA, z2], [x2, Math.min(SEA, y2), z2], [x, Math.min(SEA, y), z]]; for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...q[j]!); d.push(0.55); } });
    if (pos.length) { const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); side.setAttribute('depth', new THREE.Float32BufferAttribute(d, 1)); const m = new THREE.Mesh(side, this.sea); m.renderOrder = 2; this.group.add(m); }
  }

  /** Trees, stones and grass around the places. What is tall stays at the back, where it hides nobody. */
  private grow(w: World) {
    const rnd = chance(w.premise), [hx, hz] = this.half, all = new THREE.Group(), taken: [number, number, number][] = [], kinds: Record<Setting, [string[], string[], number]> = { sea: [['palm', 'palm', 'bush'], ['rock', 'bush'], 26], snow: [['snowpine'], ['rock', 'snowpine'], 34], meadow: [['tree', 'tree', 'bush'], ['bush', 'rock'], 24], forest: [['pine', 'pine', 'tree'], ['bush', 'pine', 'rock'], 60], desert: [['cactus', 'rock'], ['rock', 'cactus'], 16], city: [['block'], [], 14], cellar: [[], [], 0], rock: [['rock'], ['rock'], 10], space: [[], [], 0] };
    const [tall, low, amount] = kinds[this.setting];
    for (let i = 0; i < amount * 14 && taken.length < amount; i++) {
      const x = (rnd() * 2 - 1) * (hx - 0.7), z = (rnd() * 2 - 1) * (hz - 0.7), [cx, cz] = this.clip(x, z); if (cx !== x || cz !== z) continue;
      const near = Math.min(...this.places.map((p) => this.far(p, x, z))), h = this.height(x, z), front = this.places.some((p) => x > p.cx - p.w / 2 - 0.4 && z > p.cz - p.h / 2 - 0.4 && x - p.cx < p.w / 2 + 2.6 && z - p.cz < p.h / 2 + 2.6);
      const list = front ? low : tall; if (!list.length) continue; const name = list[Math.floor(rnd() * list.length)]!, big = name === 'block' ? 1.3 : 0.5;
      if (near < (this.setting === 'sea' ? 0.25 : 0.65) + (name === 'block' ? 1 : 0) || h < SEA + 0.12 || this.onTrail(x, z) < 0.75 || taken.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + big)) continue;
      const o = prop(name), s = name === 'block' ? 1 : 0.8 + rnd() * 0.55; o.position.set(x, h - 0.04, z); o.rotation.y = name === 'block' ? 0 : rnd() * 6.3; o.scale.set(s, s, s); if (name === 'block') o.scale.set(1.6 + rnd(), 1.4 + rnd() * 2.6, 1.6 + rnd()); if (front && name === 'snowpine') o.scale.setScalar(0.5); taken.push([x, z, big]); all.add(o);
    }
    if (all.children.length) this.group.add(bake(all));
    const green = this.setting === 'meadow' || this.setting === 'forest', blade = new THREE.ConeGeometry(0.018, 0.17, 3), dots = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ roughness: 1 }), 1500), m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(); let n = 0;
    blade.translate(0, 0.07, 0);
    for (let i = 0; i < 6000 && n < 1500; i++) {
      const x = (rnd() * 2 - 1) * (hx - 0.3), z = (rnd() * 2 - 1) * (hz - 0.3), [cx, cz] = this.clip(x, z); if (cx !== x || cz !== z) continue;
      const here = this.places.find((p) => this.far(p, x, z) < 0.15), h = this.height(x, z); if (here ? here.indoor || !['grass', 'earth'].includes(here.ground) : !green) continue;
      if (h < SEA + 0.1 || this.onTrail(x, z) < 0.5 || noise(x * 0.9, z * 0.9) < 0.42) continue;
      m.compose(v.set(x, h, z), q.setFromEuler(e.set((rnd() - 0.5) * 0.6, rnd() * 6, (rnd() - 0.5) * 0.6)), s.setScalar(0.7 + rnd() * 0.9)); dots.setMatrixAt(n, m); dots.setColorAt(n, c.set(rnd() < 0.05 ? ['#fff4d6', '#f2b84b', '#e8879b'][n % 3]! : ['#7fae58', '#9cc26b', '#6f9d4e'][n % 3]!)); n++;
    }
    dots.count = n; dots.receiveShadow = true; if (n) this.group.add(dots); else dots.dispose();
  }

  private snow() { const n = 420, [hx, hz] = this.half, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([(hash(i, 1) * 2 - 1) * hx, hash(i, 2) * 7, (hash(i, 3) * 2 - 1) * hz], i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.07, transparent: true, opacity: 0.85, depthWrite: false })); this.group.add(this.flakes); }

  /** A station has no ground: decks on struts, and stars all around. */
  private stars() {
    const n = 900, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const a = hash(i, 5) * 6.283, y = hash(i, 6) * 2 - 1, r = Math.sqrt(1 - y * y); pos.set([Math.cos(a) * r * 130, y * 130, Math.sin(a) * r * 130], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.8 })));
    const hull = new THREE.Group();
    for (const p of this.places) hull.add(box(p.w + 0.5, 0.5, p.h + 0.5, '#c9d0d6', p.cx, -0.56, p.cz), box(p.w - 0.6, 0.35, p.h - 0.6, '#7e8b95', p.cx, -0.9, p.cz), box(p.w + 0.54, 0.07, p.h + 0.54, '#e8a23c', p.cx, -0.38, p.cz));
    for (const [ax, az, bx, bz] of this.trails) { const l = Math.hypot(bx - ax, bz - az), o = box(1, 0.3, l + 0.4, '#a9b3bb', 0, -0.36, 0); o.position.x = (ax + bx) / 2; o.position.z = (az + bz) / 2; o.rotation.y = Math.atan2(bx - ax, bz - az); hull.add(o); }
    const [hx] = this.half; for (const s of [-1, 1]) { const x = s * (hx + 0.6); hull.add(box(4.4, 0.05, 1.9, '#2f5d8c', x, -0.5, 0), ...[-1.4, 0, 1.4].map((d) => box(0.05, 0.07, 1.9, '#c9d0d6', x + d, -0.51, 0)), box(this.margin + 1, 0.16, 0.16, '#a9b3bb', s * (hx - this.margin), -0.56, 0)); }
    this.group.add(bake(hull));
  }

  /** Moves water and snow. Returns whether there is any. */
  step(dt: number, light: THREE.Color): boolean {
    if (this.sea) { this.sea.uniforms.time!.value += dt; (this.sea.uniforms.light!.value as THREE.Color).copy(light); }
    if (this.flakes) { const p = this.flakes.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * (0.45 + (i % 5) * 0.09); if (y < 0) y += 7; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(y * 2 + i) * dt * 0.12); } p.needsUpdate = true; }
    return !!this.sea || !!this.flakes;
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); }); this.sea?.dispose(); }
}
