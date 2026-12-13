// What everything on the map looks like: grey-box shapes, or model files from assets.ts
// where there are any.
// Every model stands on y = 0 and faces +z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asset } from './assets.ts';
import { FITTINGS, TOWERS } from './config.ts';
import type { EnemyId, FittingId, TowerId } from './config.ts';
import { TILE, WALL_H, mulberry32 } from './map.ts';

const mats = new Map<string, THREE.MeshLambertMaterial>();
export function mat(color: number, glow = 0): THREE.MeshLambertMaterial {
  const key = `${color}:${glow}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: color, emissiveIntensity: glow });
    mats.set(key, m);
  }
  return m;
}

/** Towers grow a little with each level. */
export const towerScale = (level: number) => 1 + (level - 1) * 0.08;

const STONE = 0x8d95a1;
const DARK = 0x4a505c;
const WOOD = 0x7d5c43;

function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const cyl = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

export interface TowerModel {
  root: THREE.Group;
  /** Turns to face the current target, if the tower aims. */
  head?: THREE.Object3D;
  /** Spins or bobs slowly so the tower looks alive. */
  idle?: THREE.Object3D;
  /** Height that lightning and arrows leave from. */
  muzzle: number;
}

export function towerModel(type: TowerId, level: number): TowerModel {
  return builtFromFiles(type, level) ?? greyBox(type, level);
}

/** A tower made from model files: `name.glb` stands still and `name-top.glb` turns to aim. */
function builtFromFiles(type: TowerId, level: number): TowerModel | null {
  const base = asset(type);
  if (!base) return null;
  const root = new THREE.Group();
  root.add(base.model);
  const top = asset(`${type}-top`);
  // Until the turning part has its own file, borrow the grey-box one.
  const head = top?.model ?? greyBox(type, 1).head;
  const s = towerScale(level);
  if (head) {
    head.position.y = base.deck + (top ? 0 : 0.35);
    root.add(head);
  }
  addPips(root, level);
  root.scale.setScalar(s);
  return { root, head, muzzle: (base.deck + (top ? top.height * 0.65 : 0.5)) * s };
}

function addPips(root: THREE.Group, level: number): void {
  for (let i = 1; i < level; i++) {
    root.add(part(new THREE.OctahedronGeometry(0.24), mat(0xffd75e, 0.6), (i - level / 2) * 0.6, 0.3, 1.45));
  }
}

function greyBox(type: TowerId, level: number): TowerModel {
  const root = new THREE.Group();
  const accent = mat(TOWERS[type].color);
  const bright = mat(TOWERS[type].color, 0.55);
  let head: THREE.Object3D | undefined;
  let idle: THREE.Object3D | undefined;
  let muzzle = 2.5;

  if (type === 'arrow') {
    root.add(part(cyl(0.75, 1.05, 2.6, 6), mat(WOOD), 0, 1.3), part(cyl(1.15, 0.95, 0.4, 6), mat(STONE), 0, 2.75));
    head = new THREE.Group();
    head.position.y = 3.25;
    head.add(part(box(0.3, 0.3, 1.7), mat(WOOD)), part(box(1.9, 0.18, 0.22), accent, 0, 0.05, 0.5), part(box(0.1, 0.1, 1.5), mat(0xf4ead2), 0, 0.22, 0.4));
    muzzle = 3.4;
  } else if (type === 'cannon') {
    root.add(part(cyl(1.15, 1.35, 1.3, 8), mat(STONE), 0, 0.65), part(cyl(1.3, 1.2, 0.3, 8), mat(DARK), 0, 1.4));
    head = new THREE.Group();
    head.position.y = 1.95;
    const barrel = part(cyl(0.36, 0.48, 2, 10), mat(0x343a45), 0, 0.15, 0.7);
    barrel.rotation.x = Math.PI / 2 - 0.25;
    head.add(part(box(0.9, 0.7, 1), accent), barrel);
    muzzle = 2.3;
  } else if (type === 'frost') {
    root.add(part(cyl(0.7, 1.15, 1.1, 6), mat(STONE), 0, 0.55));
    idle = part(new THREE.OctahedronGeometry(0.85), bright, 0, 2.5);
    idle.scale.set(0.8, 1.5, 0.8);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const shard = part(new THREE.ConeGeometry(0.25, 1.1, 4), accent, Math.sin(a) * 0.85, 0.85, Math.cos(a) * 0.85);
      shard.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
      root.add(shard);
    }
    muzzle = 2.7;
  } else if (type === 'tesla') {
    root.add(part(cyl(0.9, 1.15, 0.7, 8), mat(DARK), 0, 0.35), part(cyl(0.22, 0.35, 2.6, 8), mat(0xb0794a), 0, 1.8));
    for (let i = 0; i < 3; i++) {
      const ring = part(new THREE.TorusGeometry(0.72 - i * 0.14, 0.1, 6, 14), accent, 0, 1.25 + i * 0.6);
      ring.rotation.x = Math.PI / 2;
      root.add(ring);
    }
    idle = part(new THREE.IcosahedronGeometry(0.5, 0), bright, 0, 3.4);
    muzzle = 3.4;
  } else if (type === 'mine') {
    root.add(part(box(2.1, 1.2, 1.7), mat(WOOD), 0, 0.6), part(box(0.8, 0.85, 0.1), mat(0x1e1a18), 0, 0.42, 0.86));
    const roof = part(cyl(0.05, 1.65, 0.9, 4), mat(DARK), 0, 1.65);
    roof.rotation.y = Math.PI / 4;
    root.add(roof);
    for (const [x, z, s] of [[-0.75, 1.25, 0.32], [-0.35, 1.45, 0.24], [0.85, 1.2, 0.28]]) {
      root.add(part(new THREE.DodecahedronGeometry(s), mat(TOWERS.mine.color, 0.3), x, s * 0.7, z));
    }
    muzzle = 2;
  } else if (type === 'archers') {
    // Three archers behind a low screen. They look outwards.
    root.add(part(box(2.6, 0.5, 0.2), mat(WOOD), 0, 0.25, 0.95));
    for (const x of [-0.85, 0, 0.85]) {
      root.add(part(cyl(0.2, 0.3, 0.8, 6), accent, x, 0.45), part(new THREE.IcosahedronGeometry(0.2), mat(0xe8c9a6), x, 1.02));
      const bow = part(new THREE.TorusGeometry(0.34, 0.04, 4, 8, Math.PI), mat(WOOD), x, 0.65, 0.35);
      bow.rotation.z = -Math.PI / 2;
      root.add(bow);
    }
    muzzle = 0.8;
  } else if (type === 'spikes') {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.58;
      const spike = part(new THREE.ConeGeometry(0.15, 1.7, 5), i % 2 ? accent : mat(0xc9cdd4), x, i % 2 ? -0.1 : -0.75, 1.75);
      spike.rotation.x = Math.PI / 2 - 0.25;
      root.add(spike);
    }
    root.add(part(box(2.9, 0.35, 0.5), mat(DARK), 0, 0.1, 0.95));
  } else if (type === 'masons') {
    root.add(part(box(1, 0.5, 0.7), mat(STONE), 0.75, 0.25, 0.1), part(box(0.6, 0.4, 0.5), accent, 0.7, 0.7, 0.1));
    root.add(part(cyl(0.1, 0.12, 2.4, 5), mat(WOOD), -0.6, 1.2), part(box(0.14, 0.14, 2), mat(WOOD), -0.6, 2.35, 0.5));
    root.add(part(cyl(0.03, 0.03, 0.9, 4), mat(0xe6dcc2), -0.6, 1.9, 1.35), part(box(0.45, 0.35, 0.45), accent, -0.6, 1.35, 1.35));
    root.add(part(cyl(0.2, 0.28, 0.75, 6), mat(0xc2803f), 0, 0.38, -0.5), part(new THREE.IcosahedronGeometry(0.19), mat(0xe8c9a6), 0, 0.92, -0.5));
  } else {
    root.add(part(cyl(0.95, 1.2, 0.6, 6), mat(STONE), 0, 0.3), part(cyl(0.12, 0.14, 3.4, 6), mat(WOOD), 0, 2));
    root.add(part(box(0.08, 1.2, 1.4), accent, 0, 2.95, 0.75));
    idle = part(new THREE.OctahedronGeometry(0.34), bright, 0, 3.95);
    muzzle = 4;
  }

  if (head) root.add(head);
  if (idle) root.add(idle);
  addPips(root, level);
  const s = towerScale(level);
  root.scale.setScalar(s);
  // Full-grown towers just fill a tile, so height has to do the work of looking big.
  muzzle *= 1.2;
  const body = new THREE.Group();
  body.add(...root.children);
  body.scale.y = 1.2;
  root.add(body);
  return { root, head, idle, muzzle: muzzle * s };
}

/** A model file that stands still, if there is one with this name. */
function fromFile(name: string): THREE.Group | null {
  const a = asset(name);
  return a ? new THREE.Group().add(a.model) : null;
}

const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));

/** An empty wall tile: wooden stakes with a platform waiting for something to stand on it. */
export function palisadeModel(): THREE.Group {
  const file = fromFile('wall-wood');
  if (file) return file;
  const g = new THREE.Group();
  const stakes: THREE.BufferGeometry[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * TILE;
    const h = WALL_H + 0.15 + (i % 3) * 0.12;
    stakes.push(cyl(0.24, 0.27, h, 6).translate(x, h / 2, 1.05), new THREE.ConeGeometry(0.24, 0.4, 6).translate(x, h + 0.2, 1.05));
  }
  const legs = [-1.2, 1.2].map(x => box(0.22, WALL_H - 0.2, 0.22).translate(x, (WALL_H - 0.2) / 2, -0.95));
  g.add(part(merged(stakes), mat(0x8a6a4b)), part(merged([box(TILE, 0.2, 2.2).translate(0, WALL_H - 0.1, -0.1), ...legs]), mat(0x9a7a58)));
  return g;
}

/** A wall tile that has been built on: stone all the way through. */
export function stoneWallModel(): THREE.Group {
  const file = fromFile('wall-stone');
  if (file) return file;
  const g = new THREE.Group();
  const merlons: THREE.BufferGeometry[] = [];
  for (const x of [-1.2, 1.2]) for (const z of [-1.15, 1.15]) merlons.push(box(0.55, 0.45, 0.3).translate(x, WALL_H + 0.22, z));
  g.add(part(merged([box(TILE, WALL_H, 2.6).translate(0, WALL_H / 2, 0), ...merlons]), mat(0x9299a5)));
  g.add(part(box(TILE, 0.45, 2.9), mat(0x6d7480), 0, 0.22));
  return g;
}

export function cornerModel(): THREE.Group {
  const file = fromFile('corner');
  if (file) return file;
  const g = new THREE.Group();
  const merlons: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    merlons.push(box(0.55, 0.45, 0.3).rotateY(a).translate(Math.sin(a) * 1.85, WALL_H + 0.2, Math.cos(a) * 1.85));
  }
  g.add(part(cyl(2, 2.25, WALL_H, 10), mat(0x858c98), 0, WALL_H / 2), part(merged(merlons), mat(0x9299a5)));
  return g;
}

export const PLANKS = 6;

export interface GateLook {
  level: number;
  /** How many door planks are left, 0 to PLANKS. */
  planks: number;
  broken: boolean;
  dropped: boolean;
  fitting: FittingId | null;
}

/** A gatehouse three tiles wide, across a road that runs along z. Outside is +z. */
export function gateModel(look: GateLook): THREE.Group {
  const g = new THREE.Group();
  const stone = look.level > 1;
  const post = stone ? mat(0x949ca8) : mat(0x7a5c42);
  for (const x of [-TILE, TILE]) {
    const file = fromFile('gatehouse');
    if (file) {
      // The tower stands in a piece of wall, so the wall runs right up to the doors.
      const wall = stone ? stoneWallModel() : palisadeModel();
      wall.position.x = file.position.x = x;
      g.add(wall, file);
      continue;
    }
    if (stone) g.add(part(box(2.9, 4, 2.9), post, x, 2), part(box(3.1, 0.5, 3.1), mat(0x6d7480), x, 0.25));
    else {
      const logs: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) for (const z of [-1.1, 1.1]) logs.push(cyl(0.29, 0.32, 3.4, 6).translate(x + (i - 2) * 0.58, 1.7, z));
      for (const s of [-1.16, 1.16]) for (const z of [-0.55, 0, 0.55]) logs.push(cyl(0.29, 0.32, 3.4, 6).translate(x + s, 1.7, z));
      g.add(part(merged(logs), post), part(box(2.9, 0.2, 2.7), mat(0x9a7a58), x, 3.45));
    }
    g.add(part(new THREE.ConeGeometry(2.1, 1.5, 4).rotateY(Math.PI / 4), mat(0x2f6f86), x, stone ? 4.75 : 4.25));
  }
  const rubble = boardMat('#8a5226', '#ab7038', '#5a3413');
  if (look.broken) {
    for (const [x, z, a] of [[-1, 0.5, 0.4], [0.7, -0.4, 1.3], [0.1, 1.2, 2.2], [1.2, 0.9, 0.1]]) {
      const plank = part(box(0.6, 0.14, 1.7), rubble, x, 0.12, z);
      plank.rotation.y = a;
      g.add(plank);
    }
    return g;
  }

  // A bridge over the road, made of two small pieces of wall, so the walkway runs on above the doors.
  const deck = 3.75;
  if (asset('gatehouse')) {
    for (const x of [-1.03, 1.03]) {
      const bridge = stone ? stoneWallModel() : palisadeModel();
      bridge.scale.set(0.72, 0.5, 0.55);
      bridge.position.set(x, deck - WALL_H * 0.5, 0);
      g.add(bridge);
    }
  } else g.add(part(box(4, 0.6, 1.4), post, 0, deck - 0.3));

  const iron = mat(look.level === 3 ? 0x3c434f : 0x4d535e);
  const frame = boardMat('#7d4820', '#9c6231', '#54300f');
  g.add(part(merged([-1.5, 1.5].map(x => box(0.3, 2.9, 0.8).translate(x, 1.45, 0))), frame));
  if (look.dropped) {
    const bars: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) bars.push(box(0.15, 2.9, 0.15).translate((i - 2.5) * 0.48, 1.45, 0));
    for (const y of [0.5, 1.3, 2.1]) bars.push(box(2.8, 0.15, 0.2).translate(0, y, 0));
    g.add(part(merged(bars), iron));
  } else if (look.planks > 0) {
    g.add(...doors(look.level, look.planks, iron));
  }

  if (look.fitting) {
    const color = FITTINGS[look.fitting].color;
    if (look.fitting === 'oil') {
      g.add(part(cyl(0.65, 0.45, 0.7, 8), mat(0x2b2f37), 0, deck + 0.35), part(cyl(0.55, 0.55, 0.08, 8), mat(color, 0.9), 0, deck + 0.72));
    } else if (look.fitting === 'ward') {
      for (const x of [-TILE, TILE]) g.add(part(new THREE.OctahedronGeometry(0.6), mat(color, 0.6), x, 2.5, 1.6));
    } else if (!look.dropped) {
      const teeth: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) teeth.push(new THREE.ConeGeometry(0.15, 0.6, 4).rotateX(Math.PI).translate((i - 2.5) * 0.48, 2.5, 0.85));
      g.add(part(merged([...teeth, box(2.8, 0.3, 0.2).translate(0, 2.9, 0.85)]), iron));
    }
  }
  return g;
}

/** Double doors of upright boards with iron bands. Boards fall off from the middle outwards. */
function doors(level: number, planks: number, iron: THREE.Material): THREE.Mesh[] {
  const boards: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const bands = level === 1 ? [0.45, 1.65] : [0.4, 1.1, 1.8];
  const thick = level === 1 ? 0.2 : 0.26;
  for (const slot of [0, 5, 1, 4, 2, 3].slice(0, planks)) {
    const x = (slot - 2.5) * 0.45;
    const board = box(0.43, 2.8, 0.26 + (slot % 2) * 0.06);
    // Every other board is mirrored, so they do not all have the same grain.
    if (slot % 2) {
      const uv = board.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
    }
    boards.push(board.translate(x, 1.4, 0));
    for (const y of bands) {
      metal.push(box(0.44, thick, 0.4).translate(x, y, 0));
      for (const z of [-0.2, 0.2]) metal.push(new THREE.OctahedronGeometry(0.09).translate(x, y, z));
    }
    // A ring to pull on each door.
    if (slot === 2 || slot === 3) for (const z of [-0.24, 0.24]) metal.push(new THREE.TorusGeometry(0.13, 0.035, 5, 10).translate(x, level === 1 ? 1.1 : 1.45, z));
    if (level > 2 && slot !== 2 && slot !== 3) metal.push(new THREE.ConeGeometry(0.15, 0.55, 4).rotateX(Math.PI / 2).translate(x, 1.45, 0.4));
  }
  const wood = level === 3 ? boardMat('#929cab', '#bcc5d1', '#59616e') : boardMat('#a9652c', '#c98442', '#70401a');
  return [part(merged(boards), wood), part(merged(metal), iron)];
}

const painted = new Map<string, THREE.MeshLambertMaterial>();
/** A board with painted grain and worn edges, to sit next to the textured models. */
function boardMat(base: string, light: string, dark: string): THREE.MeshLambertMaterial {
  const old = painted.get(base);
  if (old) return old;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, 64, 256);
  const rand = mulberry32(31);
  for (let i = 0; i < 30; i++) {
    const x = rand() * 64, sway = (rand() - 0.5) * 12;
    c.globalAlpha = 0.15 + rand() * 0.25;
    c.strokeStyle = rand() < 0.5 ? light : dark;
    c.lineWidth = 1 + rand() * 4;
    c.beginPath();
    c.moveTo(x, -5);
    c.bezierCurveTo(x + sway, 80, x - sway, 170, x + sway / 2, 261);
    c.stroke();
  }
  const edge = (x: number, w: number, color: string, alpha: number) => {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, 0, w, 256);
  };
  edge(0, 5, dark, 0.8);
  edge(59, 5, dark, 0.8);
  edge(5, 5, light, 0.6);
  edge(54, 5, light, 0.35);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map });
  painted.set(base, m);
  return m;
}

export function keepModel(): THREE.Group {
  const file = fromFile('keep');
  if (file) return file;
  const g = new THREE.Group();
  g.add(part(cyl(2.7, 3, 1, 8), mat(0x767e8b), 0, 0.5), part(box(3.1, 2.6, 3.1), mat(0xa4abb6), 0, 2.2));
  for (const x of [-1.7, 1.7]) {
    for (const z of [-1.7, 1.7]) {
      g.add(part(cyl(0.65, 0.75, 4, 8), mat(0x949ca8), x, 2.6, z), part(new THREE.ConeGeometry(0.9, 1.3, 8), mat(0x2f6f86), x, 5.2, z));
    }
  }
  g.add(part(cyl(0.07, 0.07, 3, 5), mat(WOOD), 0, 4.8), part(box(0.07, 0.9, 1.5), mat(0x3fb3c8, 0.3), 0, 5.8, 0.75));
  return g;
}

/** One merged shape per enemy so hundreds can be drawn together. */
export function enemyGeometry(type: EnemyId): THREE.BufferGeometry {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.translate(x, y, z);
    return flat;
  };
  let parts: THREE.BufferGeometry[];
  if (type === 'runner') {
    parts = [at(new THREE.ConeGeometry(0.42, 1.2, 6).rotateX(Math.PI / 2 - 0.35), 0, 0.65, 0), at(new THREE.IcosahedronGeometry(0.3), 0, 0.95, 0.55)];
  } else if (type === 'swarm') {
    parts = [at(new THREE.DodecahedronGeometry(0.55), 0, 0.5, 0), at(new THREE.ConeGeometry(0.2, 0.6, 4), 0, 1.05, 0)];
  } else if (type === 'brute') {
    parts = [at(box(1.05, 0.9, 0.8), 0, 0.75, 0), at(box(0.45, 0.4, 0.45), 0, 1.35, 0.2), at(box(0.3, 0.9, 0.4), -0.7, 0.65, 0.1), at(box(0.3, 0.9, 0.4), 0.7, 0.65, 0.1)];
  } else if (type === 'boss') {
    parts = [
      at(cyl(0.6, 0.8, 1, 6), 0, 0.6, 0), at(new THREE.IcosahedronGeometry(0.38), 0, 1.35, 0.1),
      at(new THREE.ConeGeometry(0.13, 0.7, 5).rotateZ(0.5), -0.38, 1.75, 0.1), at(new THREE.ConeGeometry(0.13, 0.7, 5).rotateZ(-0.5), 0.38, 1.75, 0.1),
      at(box(0.12, 1.7, 0.3), 0.85, 0.95, 0.3),
    ];
  } else {
    parts = [at(cyl(0.34, 0.45, 0.9, 6), 0, 0.5, 0), at(new THREE.IcosahedronGeometry(0.3), 0, 1.15, 0.05), at(box(0.1, 0.9, 0.12), 0.48, 0.65, 0.2)];
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}
