/** The world as a lit model on a table: land, rooms, supplies and people, drawn from the state alone. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { bodyOf, stageOf } from '../../../server/src/body.ts';
import { monthOf } from '../../../server/src/family.ts';
import { gates, type Side, touching } from '../../../server/src/map.ts';
import type { Person, Place, World } from '../../../server/src/world.ts';
import { arrange, type Set as Placed } from './arrange.ts';
import { Figure, shapeOf } from './figure.ts';
import { Land } from './land.ts';
import { HOURS, hourOf } from './light.ts';
import { bake, box, piece, prop, shine } from './props.ts';

/** How many quarter turns the camera has made. What is at the front right depends on it. */
export const view = { turn: 0 };
/** The side of a place that lies in a corner of the picture now: front right, front left, back left, back right. */
export const sideAt = (corner: number): Side => (['east', 'south', 'west', 'north'] as const)[(((corner - view.turn) % 4) + 4) % 4]!;

/** Floor, its pattern, and the walls that go with it. */
const FLOOR: Record<string, [string, string, string]> = {
  concrete: ['#b4b5b0', 'slab', '#cfcdc6'], wood: ['#c39a6c', 'plank', '#f0e4d0'], tiles: ['#dbe4e3', 'tile', '#e4eeea'], metal: ['#9aa7b0', 'plate', '#d5dde2'], carpet: ['#a3757c', 'weave', '#efe0d6'], stone: ['#b3aca0', 'cobble', '#d9d1c3'],
  grass: ['#8cb563', 'weave', '#e6ead8'], sand: ['#ecd19b', 'weave', '#f3e6c8'], earth: ['#a27f5b', 'weave', '#e0cfb6'], water: ['#6fb9c4', 'tile', '#e4eeea'], snow: ['#eef4f8', 'weave', '#e8eef2'],
};
const textures = new Map<string, THREE.Texture>();
function surface(ground: string): THREE.Texture {
  let t = textures.get(ground);
  if (t) return t;
  const [color, kind] = FLOOR[ground] ?? FLOOR.concrete!, c = document.createElement('canvas'), g = c.getContext('2d')!, S = 512;
  c.width = c.height = S; g.fillStyle = color; g.fillRect(0, 0, S, S);
  const shade = (k: number) => (k > 0 ? `rgba(255,255,255,${k})` : `rgba(40,25,10,${-k})`), rnd = (i: number) => { const s = Math.sin(i * 91.7) * 4375.85; return s - Math.floor(s); };
  if (kind === 'plank') for (let y = 0, r = 0; y < S; y += 64, r++) { const off = rnd(r) * S; for (let k = 0; k < 2; k++) { const x = (off + k * S / 2) % S; g.fillStyle = shade((rnd(r * 3 + k) - 0.55) * 0.2); g.fillRect(x, y, S / 2, 64); if (x > S / 2) g.fillRect(x - S, y, S / 2, 64); g.fillStyle = shade(-0.3); g.fillRect(x, y, 2.5, 64); } for (let i = 0; i < 5; i++) { g.fillStyle = shade(-0.05); g.fillRect(0, y + 8 + i * 11 + rnd(i + r) * 6, S, 1.5); } g.fillStyle = shade(-0.3); g.fillRect(0, y, S, 2.5); }
  if (kind === 'tile') for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { const s = S / 6; g.fillStyle = shade((i + k) % 2 ? -0.07 : 0.16); g.fillRect(i * s + 2, k * s + 2, s - 4, s - 4); }
  if (kind === 'plate' || kind === 'slab') { const s = kind === 'plate' ? S / 3 : S / 2; for (let i = 0; i * s < S; i++) for (let k = 0; k * s < S; k++) { g.fillStyle = shade((rnd(i * 7 + k) - 0.5) * 0.13); g.fillRect(i * s, k * s, s, s); g.strokeStyle = shade(-0.18); g.lineWidth = 3; g.strokeRect(i * s, k * s, s, s); if (kind === 'plate') { g.fillStyle = shade(-0.25); for (const [a, b] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) { g.beginPath(); g.arc(i * s + a!, k * s + b!, 3, 0, 7); g.fill(); } } } }
  if (kind === 'cobble') for (let r = 0; r < 8; r++) for (let k = 0; k < 7; k++) { const s = S / 7, x = (k + (r % 2) / 2) * s; g.fillStyle = shade((rnd(r * 11 + k) - 0.45) * 0.24); for (const q of [x, x - S]) { g.beginPath(); g.roundRect(q + 3, r * 64 + 3, s - 6, 58, 12); g.fill(); } }
  for (let i = 0; i < 1600; i++) { g.fillStyle = shade(i % 2 ? 0.05 : -0.05); const r = rnd(i) * 3 + 0.5; g.fillRect(rnd(i + 0.3) * S, rnd(i + 0.7) * S, r, r); }
  t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  textures.set(ground, t); return t;
}
let halo: THREE.Texture | null = null;
const glow = () => { if (halo) return halo; const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 128; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,140,.75)'); r.addColorStop(0.35, 'rgba(255,180,90,.22)'); r.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); halo = new THREE.CanvasTexture(c); halo.colorSpace = THREE.SRGBColorSpace; return halo; };

export type Anchor = { id: string; x: number; y: number; visible: boolean };
/** A place offers several spots for its name, all on its own floor, the best one first. */
export type PlaceAnchor = Anchor & { spots: { x: number; y: number }[] };
/** A door in the picture: the places it belongs to. One that leads out of the world belongs to a single place. */
export type Door = { places: string[]; out?: boolean };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const VIEW = new THREE.Vector3(0.46, 0.74, 0.62).normalize(), LAMPS = 8, HIGH = 1.45, LOW = 0.16;

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.5, 400);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight('#fff', 2);
  private sky = new THREE.HemisphereLight('#fff', '#8a7a68', 1);
  private set = new THREE.Group(); private goods = new THREE.Group(); private land: Land | null = null;
  private lamps: THREE.PointLight[] = []; private halos: { sprite: THREE.Sprite; fire: boolean }[] = []; private fires: number[] = [];
  private figures = new Map<string, Figure>(); private spots = new Map<string, THREE.Vector3[]>(); private beds = new Map<string, Placed[]>();
  private doors: (Door & { at: THREE.Vector3 })[] = [];
  private world: World | null = null;
  private setKey = ''; private goodsKey = '';
  private frame = 0; private last = 0; private drawn = 0; private hour = 12; private shownHour = -1; private first = true;
  private focus: THREE.Vector3 | null = null; private zoom = 0;
  private radius = 10; private touched = false; private slow = 0; private busyUntil = 0;
  private observer: ResizeObserver; private seen = true; private watch: IntersectionObserver;
  private host: HTMLElement; private onAnchors: (people: Anchor[], places: PlaceAnchor[]) => void;
  selected: string | null = null;
  /** Pixels at the lower edge that something else covers. */
  inset = 24;
  /** The same at the upper edge. */
  top = 20;
  onPick: (id: string | null) => void = () => {};
  /** Set where doors can be opened and closed. */
  onDoor: ((d: Door, at: { x: number; y: number }) => void) | null = null; doorHint = '';

  constructor(host: HTMLElement, onAnchors: (people: Anchor[], places: PlaceAnchor[]) => void, interactive = true) {
    this.host = host; this.onAnchors = onAnchors;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.06;
    host.prepend(this.renderer.domElement);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 3;
    for (let i = 0; i < LAMPS; i++) { const l = new THREE.PointLight('#ffc27a', 0, 7.5, 1.5); this.lamps.push(l); this.scene.add(l); }
    this.scene.add(this.sun, this.sun.target, this.sky, this.set, this.goods);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.2, maxPolarAngle: 1.3, enabled: interactive, zoomToCursor: true, screenSpacePanning: false });
    this.controls.addEventListener('start', () => { this.focus = null; this.touched = true; });
    this.controls.addEventListener('change', () => { this.busyUntil = performance.now() + 300; });
    let down: [number, number] = [0, 0];
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', (e) => { if (interactive && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) this.pick(e); });
    el.addEventListener('pointermove', (e) => { if (!interactive || e.buttons) return; const { person, door } = this.under(e); el.style.cursor = person || door ? 'pointer' : ''; el.title = door ? this.doorHint : ''; });
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(host);
    this.watch = new IntersectionObserver(([e]) => { this.seen = !!e?.isIntersecting; }); this.watch.observe(host);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.frame); this.observer.disconnect(); this.watch.disconnect(); this.controls.dispose();
    this.clear(this.set); this.clear(this.goods); this.land?.dispose(); for (const f of this.figures.values()) f.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
  private clear(g: THREE.Group) { g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.Sprite) o.material.dispose(); }); g.clear(); }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.busyUntil = performance.now() + 300;
    if (this.touched) { if (this.camera.view) this.camera.setViewOffset(w, h, this.camera.view.offsetX, this.camera.view.offsetY, w, h); } else this.frameAll();
  }
  /** Fit the whole model into view. */
  frameAll() {
    this.touched = false; this.focus = null;
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, top = this.top, side = Math.min(28, w * 0.03), room = { w: w - 2 * side, h: Math.max(60, h - top - this.inset) };
    const [hx, hz] = this.land?.half ?? [6, 6], corners = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.min(hx / Math.abs(c || 1e-6), hz / Math.abs(s || 1e-6), Math.hypot(hx, hz) * 0.9); return new THREE.Vector3(c * k, 0, s * k); });
    corners.push(...corners.map((c) => c.clone().setY(-1.7)), new THREE.Vector3(-hx * 0.8, 1.7, -hz * 0.8));
    this.controls.target.set(0, 0, 0); this.camera.clearViewOffset();
    const look = (d: number) => {
      this.camera.position.copy(VIEW).multiplyScalar(d); this.camera.lookAt(0, 0, 0); this.camera.updateMatrixWorld();
      const at = corners.map((c) => this.project(c, 0)), xs = at.map((a) => a.x), ys = at.map((a) => a.y);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    let near = this.radius * 1.2, d = this.radius * 16;
    for (let i = 0; i < 18; i++) { const mid = (near + d) / 2, b = look(mid); if (b.x1 - b.x0 <= room.w && b.y1 - b.y0 <= room.h) d = mid; else near = mid; }
    const b = look(d); this.camera.setViewOffset(w, h, (b.x0 + b.x1) / 2 - w / 2, (b.y0 + b.y1) / 2 - (top + room.h / 2), w, h);
    this.controls.minDistance = 5; this.controls.maxDistance = d * 1.8; this.camera.far = d * 4 + 300; this.camera.updateProjectionMatrix();
  }

  /** The figure or the door under the pointer. A figure comes first, unless the door is clearly closer. */
  private under(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, off = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    let person: string | null = null, near = 34, door: (typeof this.doors)[number] | null = null, close = 26;
    for (const [id, f] of this.figures) { const d = off(this.project(f.group.position, 0.55 * f.size)); if (d < near) { near = d; person = id; } }
    if (this.onDoor) for (const o of this.doors) { const d = Math.min(off(this.project(o.at, 0.15)), off(this.project(o.at, 0.5)), off(this.project(o.at, 0.9))); if (d < close) { close = d; door = o; } }
    if (person && door) { if (close < 14 && near > close + 10) person = null; else door = null; }
    return { person, door, x, y };
  }
  private pick(e: PointerEvent) { const { person, door, x, y } = this.under(e); if (door) this.onDoor?.({ places: door.places, ...(door.out && { out: true }) }, { x, y }); else this.onPick(person); }
  lookAt(id: string) { const f = this.figures.get(id); if (f) { this.focus = f.group.position; this.zoom = 19; } }

  private origin = new THREE.Vector3();
  private at(p: Place, x: number, z: number) { return new THREE.Vector3(p.x + x - this.origin.x, 0, p.y + z - this.origin.z); }
  private ground = (x: number, z: number) => this.land?.height(x, z) ?? 0;

  update(w: World) {
    this.world = w; this.hour = hourOf(w, w.t); this.busyUntil = performance.now() + 400;
    const key = w.places.map((p) => `${p.id}${p.x},${p.y},${p.w},${p.h}${p.ground}${p.indoor}${p.props}${p.exits}${p.locked ? 'L' : ''}`).join() + w.setting;
    if (key !== this.setKey) { this.setKey = key; this.build(w); }
    const goods = w.items.filter((i) => i.placeId && !i.hiddenBy).map((i) => `${i.id}${i.placeId}${i.qty}`).join();
    if (goods !== this.goodsKey) { this.goodsKey = goods; this.supplies(w); }
    for (const [id, f] of this.figures) if (!w.people.some((p) => p.id === id)) { this.scene.remove(f.group); f.dispose(); this.figures.delete(id); }
    for (const p of w.people) this.person(w, p);
    for (const p of w.people) { const f = this.figures.get(p.id)!, by = p.carriedBy?.[0]; f.carrier = by ? this.figures.get(by) ?? null : null; f.carried = !!f.carrier; }
    this.first = false;
  }

  private build(w: World) {
    this.clear(this.set); this.land?.dispose(); if (this.land) this.scene.remove(this.land.group);
    const x1 = Math.max(...w.places.map((p) => p.x + p.w)), z1 = Math.max(...w.places.map((p) => p.y + p.h)), x0 = Math.min(...w.places.map((p) => p.x)), z0 = Math.min(...w.places.map((p) => p.y));
    this.origin.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const land = this.land = new Land(w, this.origin.x, this.origin.z); this.scene.add(land.group);
    this.radius = Math.max(4, Math.hypot(...land.half));
    const things = new THREE.Group(), lights: { at: THREE.Vector3; fire: boolean; own: boolean }[] = [];
    this.spots.clear(); this.beds.clear();
    this.doors = w.places.flatMap((p, i) => w.places.slice(i + 1).filter((o) => (p.indoor || o.indoor) && (p.exits.includes(o.id) || o.exits.includes(p.id))).map((o) => { const [[ax, az], [bx, bz]] = gates(p, o), [x, z] = !p.indoor ? [bx, bz] : !o.indoor ? [ax, az] : [(ax + bx) / 2, (az + bz) / 2]; return { places: [p.id, o.id], at: new THREE.Vector3(x - this.origin.x, 0, z - this.origin.z) }; }));
    const wet = (x: number, z: number) => land.wet(x - this.origin.x, z - this.origin.z);
    for (const p of w.places) {
      const placed = arrange(p, w.places, p.indoor ? () => false : wet); this.beds.set(p.id, placed.filter((s) => s.name === 'bed'));
      if (p.indoor) for (const s of placed) if (s.name === 'door') this.doors.push({ places: [p.id], out: true, at: this.at(p, s.x, s.z) });
      if (p.indoor) this.house(p, w.places, placed.filter((s) => s.name === 'door' || s.name === 'window'), things);
      for (const s of placed) {
        const pos = this.at(p, s.x, s.z), kind = s.name === 'tree' ? { sea: 'palm', snow: 'snowpine', forest: 'pine' }[land.setting as string] ?? 'tree' : s.name, g = prop(kind);
        g.position.copy(pos).setY(s.name === 'boat' || s.name === 'pier' ? Math.max(-0.42, this.ground(pos.x, pos.z)) : p.indoor ? 0 : this.ground(pos.x, pos.z)); g.rotation.y = s.turn;
        if (kind === 'palm' || kind === 'tree' || kind === 'rock' || kind === 'bush') { g.rotation.y = s.x * 7 + s.z * 3; g.scale.setScalar(0.9 + ((s.x * 13 + s.z * 7) % 1) * 0.35); }
        if (s.name === 'lamp') lights.push({ at: pos.clone().setY(1.25), fire: false, own: true });
        if (s.name === 'campfire' || s.name === 'fireplace') lights.push({ at: pos.clone().add(new THREE.Vector3(0, 0, s.name === 'fireplace' ? 0.35 : 0)).setY(0.5), fire: true, own: true });
        things.add(g);
      }
      this.spots.set(p.id, this.free(p, placed, wet));
      if (p.indoor && !placed.some((s) => s.name === 'lamp' || s.name === 'fireplace')) lights.push({ at: this.at(p, p.w / 2, p.h / 2).setY(1.9), fire: false, own: false });
    }
    this.set.add(bake(things));
    this.halos = []; this.fires = []; lights.sort((a, b) => Number(b.own) - Number(a.own));
    this.lamps.forEach((l, i) => { const o = lights[i]; l.visible = !!o; if (o) { l.position.copy(o.at); l.color.set(o.fire ? '#ff9a4d' : '#ffc27a'); if (o.fire) this.fires.push(i); } });
    for (const o of lights) if (o.own) { const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sprite.position.copy(o.at); sprite.scale.setScalar(2); this.halos.push({ sprite, fire: o.fire }); this.set.add(sprite); }
    const s = this.sun.shadow.camera, r = this.radius + 1; Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 6 }); s.updateProjectionMatrix();
    for (const f of this.figures.values()) f.slot = -1;
    if (!this.touched) this.frameAll();
  }

  /** Cut open like a doll's house: high walls behind, a low sill in front, a gap wherever a way leads through. */
  private house(p: Place, all: Place[], inWall: Placed[], out: THREE.Group) {
    const tex = surface(p.ground).clone(); tex.repeat.set(p.w / 3.2, p.h / 3.2); tex.needsUpdate = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 })); floor.rotation.x = -Math.PI / 2; floor.position.copy(this.at(p, p.w / 2, p.h / 2)); floor.receiveShadow = true; this.set.add(floor);
    const color = FLOOR[p.ground]?.[2] ?? '#e6e0d4', T = 0.16;
    const sides = [{ x: 0, z: 0, len: p.w, turned: false, back: true }, { x: 0, z: 0, len: p.h, turned: true, back: true }, { x: 0, z: p.h, len: p.w, turned: false, back: false }, { x: p.w, z: 0, len: p.h, turned: true, back: false }];
    for (const s of sides) {
      const line = (s.turned ? p.x + s.x : p.y + s.z), start = s.turned ? p.y : p.x;
      // A wall that two rooms share is drawn once, by the room in front of it, and stays low enough to look over.
      const twin = all.filter((o) => o !== p && o.indoor && Math.abs((s.turned ? (s.back ? o.x + o.w : o.x) : s.back ? o.y + o.h : o.y) - line) < 0.02).map((o) => (s.turned ? [o.y, o.y + o.h] : [o.x, o.x + o.w]) as [number, number]).filter(([a, b]) => Math.min(b, start + s.len) - Math.max(a, start) > 0.05);
      const holes: [number, number][] = [], shut = new Set<number>();
      for (const o of all) if (o !== p && (o.exits.includes(p.id) || p.exits.includes(o.id))) { const [[gx, gz]] = gates(p, o); if (o.indoor && !touching(p, o) && Math.abs((s.turned ? gx : gz) - line) > 0.02) continue; if (Math.abs((s.turned ? gx : gz) - line) < 0.02) { const at = Math.max(0.6, Math.min(s.len - 0.6, (s.turned ? gz : gx) - start)); if (p.locked || (o.locked && (!o.indoor || touching(p, o)))) shut.add(holes.length); holes.push([at - 0.5, at + 0.5]); } }
      for (const d of inWall) if (d.name === 'door' && Math.abs((s.turned ? d.x : d.z) - (s.turned ? s.x : s.z)) < 0.02) holes.push([(s.turned ? d.z : d.x) - 0.48, (s.turned ? d.z : d.x) + 0.48]);
      const cuts = [0, s.len, ...holes.flat(), ...twin.flatMap(([a, b]) => [a - start, b - start])].filter((v) => v >= 0 && v <= s.len).sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const a = cuts[i]!, b = cuts[i + 1]!, m = (a + b) / 2, len = b - a; if (len < 0.02 || holes.some(([u, v]) => m > u && m < v)) continue;
        const shared = twin.some(([u, v]) => m + start > u && m + start < v); if (shared && !s.back) continue;
        const h = shared ? 0.62 : s.back ? HIGH : LOW, o = box(s.turned ? T : len + (a === 0 || b === s.len ? T : 0), h + 0.06, s.turned ? len + (a === 0 || b === s.len ? T : 0) : T, color, 0, -0.06, 0), cap = box(s.turned ? T + 0.03 : len + T, 0.035, s.turned ? len + T : T + 0.03, '#8a7565', 0, h - 0.005, 0), at = this.at(p, s.turned ? s.x : m, s.turned ? m : s.z);
        o.position.x = cap.position.x = at.x; o.position.z = cap.position.z = at.z; out.add(o, cap);
        if (!shared && s.back) { const skirt = box(s.turned ? T + 0.05 : len, 0.12, s.turned ? len : T + 0.05, '#a48b76', 0, 0, 0); skirt.position.x = at.x; skirt.position.z = at.z; out.add(skirt); }
      }
      // A locked door is closed, so the picture shows which rooms nobody gets into.
      for (const i of shut) {
        const [u, v] = holes[i]!, m = (u + v) / 2, shared = twin.some(([a, b]) => m + start > a && m + start < b); if (shared && !s.back) continue;
        const h = shared ? 0.6 : s.back ? 1.28 : 0.5, at = this.at(p, s.turned ? s.x : m, s.turned ? m : s.z), leaf = box(s.turned ? 0.09 : 0.94, h, s.turned ? 0.94 : 0.09, '#6a4327'), bolt = box(s.turned ? 0.2 : 0.17, 0.17, s.turned ? 0.17 : 0.2, '#e2b34a', 0, 0, 0, { metal: 0.5, rough: 0.35 });
        leaf.position.x = bolt.position.x = at.x; leaf.position.z = bolt.position.z = at.z; bolt.position.y += h * 0.52; if (s.turned) bolt.position.z += 0.26; else bolt.position.x += 0.26; out.add(leaf, bolt);
      }
      for (const [u, v] of holes) if (s.back && !inWall.some((d) => Math.abs((s.turned ? d.z : d.x) - (u + v) / 2) < 0.1 && Math.abs((s.turned ? d.x : d.z) - (s.turned ? s.x : s.z)) < 0.02)) { // An open doorway gets a frame.
        const shared = twin.some(([a, b]) => (u + v) / 2 + start > a && (u + v) / 2 + start < b), h = shared ? 0.62 : 1.3;
        for (const e of [u, v]) { const at = this.at(p, s.turned ? s.x : e, s.turned ? e : s.z), post = box(0.1 + (s.turned ? T : 0), h, 0.1 + (s.turned ? 0 : T), '#8a6a4c'); post.position.x = at.x; post.position.z = at.z; out.add(post); }
        if (!shared) { const at = this.at(p, s.turned ? s.x : (u + v) / 2, s.turned ? (u + v) / 2 : s.z), top = box(s.turned ? 0.1 + T : 1.1, 0.1, s.turned ? 1.1 : 0.1 + T, '#8a6a4c', 0, h); top.position.x = at.x; top.position.z = at.z; out.add(top); }
      }
    }
  }

  /** Where people can stand: spread out, off the furniture, out of the water and clear of the ways. */
  private free(p: Place, placed: Placed[], wet: (x: number, z: number) => boolean): THREE.Vector3[] {
    const out: [number, number][] = [], solid = placed.filter((s) => s.name !== 'rug');
    for (const slack of [0.32, 0.2, 0]) for (let n = 0; n < 220 && out.length < 24; n++) {
      const x = 0.6 + ((0.35 + n * 0.7549) % 1) * (p.w - 1.2), z = 0.7 + ((0.4 + n * 0.5698) % 1) * (p.h - 1.4), flat = (s: Placed) => Math.abs(Math.sin(s.turn)) > 0.7;
      if (!p.indoor && slack && wet(p.x + x, p.y + z)) continue;
      if (slack && x < 2.6 && z > p.h - 1.1) continue; // The supplies lie here.
      if (solid.some((s) => Math.abs(s.x - x) < (flat(s) ? s.d : s.w) / 2 + slack && Math.abs(s.z - z) < (flat(s) ? s.w : s.d) / 2 + slack)) continue;
      if (out.some(([a, b]) => Math.hypot(a - x, b - z) < 0.55 + slack)) continue;
      out.push([x, z]);
    }
    if (!out.length) out.push([p.w / 2, p.h / 2]);
    return out.map(([x, z]) => this.at(p, x, z));
  }

  private supplies(w: World) {
    this.clear(this.goods);
    const all = new THREE.Group();
    for (const p of w.places) {
      const list = w.items.filter((i) => i.placeId === p.id && !i.hiddenBy).flatMap((i) => Array.from({ length: Math.min(i.qty, 16) }, () => i.kind)).slice(0, 48); if (!list.length) continue;
      const per = 8, rows = Math.min(3, Math.ceil(list.length / per)), w0 = Math.min(list.length, per) * 0.25 + 0.16, d0 = rows * 0.25 + 0.14, x = 0.45, z = p.h - 0.35 - d0, base = this.at(p, x + w0 / 2, z + d0 / 2), y = p.indoor ? 0 : this.ground(base.x, base.z);
      const mat = box(w0, 0.05, d0, '#a87a50', base.x, y, base.z); all.add(mat); // Everything in stock stands on one pallet.
      list.forEach((kind, i) => { const g = piece(kind), layer = Math.floor(i / (per * 3)), k = i % (per * 3), at = this.at(p, x + 0.2 + (k % per) * 0.25, z + 0.19 + Math.floor(k / per) * 0.25); g.position.set(at.x, y + 0.05 + layer * 0.2, at.z); g.rotation.y = kind === 'weapon' || kind === 'tool' ? 0.9 : (i * 1.7) % 1; all.add(g); });
    }
    if (all.children.length) this.goods.add(bake(all));
  }

  /** Everybody keeps their spot until they leave the place. */
  private spot(w: World, p: Person, f: Figure): THREE.Vector3 {
    const place = w.places.find((x) => x.id === p.placeId)!, all = this.spots.get(place.id) ?? [], beds = this.beds.get(place.id) ?? [];
    const others = [...this.figures.values()].filter((o) => o !== f && o.placeId === place.id && o.slot >= 0).map((o) => o.slot);
    const rests = (p.sleeping || p.age < 1) && p.alive && !(p.out! > w.t) && !p.bound && !p.carriedBy;
    const want = rests ? beds.findIndex((_, i) => !others.includes(100 + i)) : -1;
    if (want >= 0 && f.slot < 100) f.slot = 100 + want;
    if (f.slot < 0 || (f.slot >= 100 && !rests)) { f.slot = all.findIndex((_, i) => !others.includes(i)); if (f.slot < 0) f.slot = p.color % all.length; }
    if (f.slot >= 100) { const b = beds[f.slot - 100]!; return this.at(place, b.x, b.z).add(new THREE.Vector3(Math.sin(b.turn) * 0.55, 0, Math.cos(b.turn) * 0.55)); }
    return all[f.slot]!.clone();
  }

  private person(w: World, p: Person) {
    let f = this.figures.get(p.id);
    const fresh = !f;
    if (f && f.shape !== shapeOf(p)) { const old = f; f = new Figure(p); f.group.position.copy(old.group.position); f.goal = old.goal; f.path = old.path; f.slot = old.slot; f.placeId = old.placeId; f.face = old.face; this.scene.remove(old.group); old.dispose(); this.scene.add(f.group); this.figures.set(p.id, f); }
    if (!f) { f = new Figure(p); this.scene.add(f.group); this.figures.set(p.id, f); }
    f.grow(p.age, p.alive ? monthOf(w, p) : 0);
    const from = f.placeId !== p.placeId ? w.places.find((x) => x.id === f!.placeId) : null;
    if (f.placeId !== p.placeId) { f.placeId = p.placeId; f.slot = -1; }
    const body = p.alive ? null : bodyOf(w, p);
    f.sleeping = p.sleeping; f.show({ stage: body ? stageOf(w, p) : null, lies: body?.lies ?? 'open', skull: !!body?.left.skull, bound: p.alive && !!p.bound });
    // Whoever was carried stays where they were put down, and the dead never walk.
    if (f.carried && !p.carriedBy?.length && !from) { f.slot = -1; f.goal = f.group.position.clone().setZ(f.group.position.z + 0.2); f.path = p.alive ? [] : [f.goal]; f.laid = !p.alive; return; }
    if (f.laid && !from && !fresh && !p.alive) return;
    f.laid = false;
    const old = f.goal.clone(), goal = this.spot(w, p, f); f.goal = goal;
    if (fresh || this.first || (!p.alive && !p.carriedBy?.length && from)) { f.group.position.copy(goal); f.path = []; } else if (from) {
      const [a, b] = gates(from, w.places.find((x) => x.id === p.placeId)!); f.path = [new THREE.Vector3(a[0] - this.origin.x, 0, a[1] - this.origin.z), new THREE.Vector3(b[0] - this.origin.x, 0, b[1] - this.origin.z), goal];
    } else if (old.distanceToSquared(goal) > 0.01) f.path = [goal];
    if (f.slot >= 100) f.face = this.beds.get(p.placeId)![f.slot - 100]!.turn;
  }

  /** Somebody looks into the room next door and comes back, as the text has just said. */
  visit(who: string, name: string) {
    const f = this.figures.get(who), w = this.world, here = w?.places.find((p) => p.id === f?.placeId), to = w?.places.find((p) => p.name === name); if (!f || !here || !to || !here.exits.includes(to.id) || f.path.length || f.slot >= 100 || f.carrier || !f.alive) return;
    const [a, b] = gates(here, to).map(([x, z]) => new THREE.Vector3(x - this.origin.x, 0, z - this.origin.z)) as [THREE.Vector3, THREE.Vector3], all = this.spots.get(to.id) ?? [], stand = all[Math.max(0, f.slot) % Math.max(1, all.length)]?.clone() ?? this.at(to, to.w / 2, to.h / 2);
    f.path = [a, b, stand, b.clone(), a.clone(), f.goal.clone()]; this.busyUntil = performance.now() + 400;
  }

  /** Two people who talk or fight step up to each other. */
  approach(a: string, b: string | null) {
    const x = this.figures.get(a), y = b ? this.figures.get(b) : null; if (x) x.talkUntil = performance.now() + 3200; this.busyUntil = performance.now() + 3600;
    if (!x || !y || x.placeId !== y.placeId || x.slot >= 100 || y.slot >= 100) return;
    const d = x.goal.clone().sub(y.goal); if (d.length() < 0.1) d.set(1, 0, 0);
    x.path = [y.goal.clone().addScaledVector(d.normalize(), 0.72)]; const face = Math.atan2(-d.x, -d.z); x.face = face; y.face = face + Math.PI;
  }

  private v = new THREE.Vector3();
  private project(p: THREE.Vector3, up: number) {
    this.v.copy(p); this.v.y += up; this.v.project(this.camera);
    return { x: ((this.v.x + 1) / 2) * this.host.clientWidth, y: ((1 - this.v.y) / 2) * this.host.clientHeight, visible: this.v.z < 1 };
  }

  private at3(f: Figure) { const a = this.project(f.group.position, (f.carrier ? 0.35 : f.sleeping || !f.alive ? 0.6 : 1.32) * f.size); return { ...a, visible: a.visible && !f.gone }; }

  private tone = new THREE.Color();
  private light(now: number) {
    const space = this.land?.setting === 'space', inside = !this.land?.outdoors, h = this.shownHour, i = Math.max(1, HOURS.findIndex((d) => d[0] >= h)), a = HOURS[i - 1]!, b = HOURS[i]!, k = (h - a[0]) / (b[0] - a[0]);
    const mix = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k), num = (x: number, y: number) => x + (y - x) * k;
    this.sun.color.copy(mix(a[1], b[1])); this.sun.intensity = num(a[2], b[2]); this.sky.color.copy(mix(a[3], b[3])); this.sky.intensity = num(a[4], b[4]) * 0.95;
    const dark = space ? 0.8 : Math.max(0, Math.min(1, 1.45 - this.sun.intensity / 2.1));
    if (space) { this.sun.color.set('#fff4e4'); this.sun.intensity = 2.1; this.sky.color.set('#8fa3d8'); this.sky.intensity = 1.1; }
    const day = h > 6 && h < 20.5 && !space, angle = day ? 0.35 + ((h - 6) / 14.5) * (Math.PI - 0.7) : 1.15, r = this.radius * 2.2 + 6;
    this.sun.position.set(-Math.cos(angle) * r * 0.85, Math.max(0.5, Math.sin(angle)) * r, r * 0.5);
    this.tone.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.2).add(new THREE.Color(this.sky.color).multiplyScalar(this.sky.intensity * 0.36));
    const flick = reduced.matches ? 1 : 0.88 + Math.sin(now / 90) * 0.06 + Math.sin(now / 37) * 0.05;
    this.lamps.forEach((l, n) => { l.intensity = (0.12 + dark) * (inside ? 9 : 11) * (this.fires.includes(n) ? flick * 1.3 : 1); });
    for (const o of this.halos) o.sprite.material.opacity = (0.18 + dark * 0.75) * (o.fire ? flick : 1);
    shine(dark);
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (!this.world || !this.seen || document.hidden) { this.last = now; return; }
    // Nothing moves much of the time, so a calm scene is drawn less often.
    const calm = now > this.busyUntil && !this.focus; if (calm && now - this.drawn < 40) return;
    const gap0 = now - this.last, dt = Math.min(0.06, gap0 / 1000 || 0.016); this.last = this.drawn = now;
    if (!calm && gap0 > 34 && gap0 < 400) { if (++this.slow === 45) this.renderer.setPixelRatio(1); if (this.slow === 140) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } } else if (this.slow && this.slow < 45) this.slow--;
    if (this.shownHour < 0) this.shownHour = this.hour;
    const gap = ((this.hour - this.shownHour + 36) % 24) - 12; // Take the short way round midnight.
    this.shownHour = (this.shownHour + gap * Math.min(1, dt * 2.5) + 24) % 24; this.light(now);
    let moving = Math.abs(gap) > 0.05;
    for (const [id, f] of this.figures) { if (f.step(dt, this.ground, reduced.matches)) moving = true; f.ring.visible = id === this.selected; if (f.slot >= 100 && !f.path.length) f.body.position.y = Math.max(f.body.position.y, 0.5 / f.size); }
    this.land?.step(reduced.matches ? 0 : dt, this.tone);
    if (moving) this.busyUntil = now + 200;
    if (this.focus) { const k = Math.min(1, dt * 4), d = this.camera.position.clone().sub(this.controls.target); this.controls.target.lerp(this.focus, k); if (d.length() > this.zoom) d.multiplyScalar(1 - k * 0.35); this.camera.position.copy(this.controls.target).add(d); }
    this.controls.update(); view.turn = Math.round(this.controls.getAzimuthalAngle() / (Math.PI / 2) - 0.5);
    this.renderer.render(this.scene, this.camera);
    this.onAnchors([...this.figures].map(([id, f]) => ({ id, ...this.at3(f) })), this.world.places.map((p) => this.sign(p)));
  };
  private sign(p: Place): PlaceAnchor {
    const at = (x: number, z: number) => this.project(this.at(p, p.w * x, p.h * z), 0), few = [0.5, 0.25, 0.75], nearest = (l: { x: number; y: number; visible: boolean }[]) => l.sort((a, b) => b.y - a.y);
    // In a corridor the name stands in the middle, in a room at the edge towards the viewer, then wherever there is space.
    const dx = 0.5 / p.w, dz = 0.5 / p.h, edges = nearest([at(0.5, 1 - dz), at(1 - dx, 0.5), at(0.5, dz), at(dx, 0.5)]), inside = few.flatMap((x) => few.map((z) => at(x, z)));
    const spots = Math.min(p.w, p.h) < 3 && Math.max(p.w, p.h) > 6 ? inside : [...edges, ...nearest(inside), ...nearest([at(dx * 2, 1 - dz), at(1 - dx * 2, 1 - dz), at(1 - dx, 1 - dz * 2), at(1 - dx, dz * 2)])];
    return { id: p.id, ...spots[0]!, spots };
  }
}
