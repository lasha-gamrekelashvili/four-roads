import { winter } from './season.ts';
// Building blocks for everything that is drawn in code: coloured pieces joined into one shape,
// and the stones, battlements, windows and roofs that the castle and the towers share.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mapSurface, paint, type Surface } from './materials.ts';
import { asset } from './assets.ts';
import { mulberry32 } from './map.ts';

type Geo = THREE.BufferGeometry;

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

export function part(g: Geo, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A model file that stands still, if there is one with this name. */
export function fromFile(name: string): THREE.Group | null {
  const a = asset(name);
  return a ? new THREE.Group().add(a.model) : null;
}

export const cyl = (top: number, bottom: number, h: number, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cone = (r: number, h: number, sides = 6) => new THREE.ConeGeometry(r, h, sides);
export const ball = (r: number) => new THREE.IcosahedronGeometry(r);

export const merged = (parts: Geo[]) => mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));

/** Collects pieces, each with its own colour, to be drawn together as one shape. */
export class Kit {
  private parts: Geo[] = [];

  add(color: number, ...pieces: Geo[]): void {
    this.surface(undefined, color, ...pieces);
  }

  // Reserve a second negative UV for light emitted by the stone inlays.
  glow(color: number, piece: Geo): void {
    this.add(color, piece);
    const uv = this.parts[this.parts.length - 1].getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, -2);
  }

  surface(surface: Surface | undefined, color: number, ...pieces: Geo[]): void {
    const c = new THREE.Color(color);
    for (const p of pieces) {
      const g = p.index ? p.toNonIndexed() : p;
      mapSurface(g, p, surface);
      const rgb = new Float32Array(g.getAttribute('position').count * 3);
      for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      this.parts.push(g);
    }
  }

  joined(): Geo {
    return mergeGeometries(this.parts);
  }
}

const shapes = new Map<string, Geo>();
/** Builds a shape the first time it is needed. Every copy after that shares it. */
export function shape(key: string, build: (k: Kit) => void): THREE.Mesh {
  let g = shapes.get(key);
  if (!g) {
    const k = new Kit();
    build(k);
    g = k.joined();
    shapes.set(key, g);
  }
  return part(g, paint);
}

export const STONE = 0xb4b6ad;
export const STONE_LIT = 0xffedc9;
export const STONE_DARK = 0x344256;
export const IRON = 0x253449;
export const WOOD = 0x664034;
export const WOOD_LIT = 0xaf7450;
export const WOOD_DARK = 0x362537;
export const GOLD = 0xffbf54;
const ROOF = 0x07525a;
const ROOF_LIT = 0x097e79;
const ROOF_DARK = 0x071a29;
const SHADES = [0xd2c7d0,0xb2adbd,0xede6df];
const ROW = 0.36;

interface Face {
  w: number;
  h: number;
  /** Bottom of the stones, and how far the wall is from the middle. */
  y: number;
  z: number;
  turn?: number;
  x?: number;
  /** Share of the stones that show. The rest of the wall stays plain. */
  share?: number;
  seed?: number;
  /** Where no stones should go, such as behind a door. */
  clear?: (x: number, y: number) => boolean;
}

/** Stones that stand out a little from a flat wall, in staggered rows. */
export function stones(k: Kit, f: Face): void {
  const rand = mulberry32(f.seed ?? 1);
  const rows = Math.round(f.h / ROW);
  const tall = f.h / rows;
  for (let r = 0; r < rows; r++) {
    const y = f.y + (r + 0.5) * tall;
    for (let x = -f.w / 2 - (r % 2) * 0.31; x < f.w / 2; x += 0.62) {
      const a = Math.max(x, -f.w / 2), b = Math.min(x + 0.62, f.w / 2), mid = (a + b) / 2;
      const show = rand() < (f.share ?? 0.35), shade = SHADES[Math.floor(rand() * SHADES.length)];
      if (!show || b - a < 0.28 || f.clear?.(mid, y)) continue;
      k.add(shade, box(b - a - 0.07, tall - 0.07, 0.12).translate(mid, y, f.z).rotateY(f.turn ?? 0).translate(f.x ?? 0, 0, 0));
    }
  }
}

interface Drum {
  sides: number;
  /** Radius at the bottom and at the top of the stones. */
  low: number;
  high: number;
  y: number;
  h: number;
  x?: number;
  z?: number;
  share?: number;
  seed?: number;
  clear?: (side: number, y: number) => boolean;
}

/** The same for a round wall. */
export function drumStones(k: Kit, d: Drum): void {
  const rand = mulberry32(d.seed ?? 1);
  const rows = Math.max(1, Math.round(d.h / ROW));
  const tall = d.h / rows;
  for (let r = 0; r < rows; r++) {
    const y = d.y + (r + 0.5) * tall;
    const out = (d.low + ((d.high - d.low) * (r + 0.5)) / rows) * Math.cos(Math.PI / d.sides);
    const side = 2 * out * Math.tan(Math.PI / d.sides);
    const n = Math.max(1, Math.round(side / 0.6));
    for (let s = 0; s < d.sides; s++) {
      for (let j = 0; j < n; j++) {
        const show = rand() < (d.share ?? 0.35), shade = SHADES[Math.floor(rand() * SHADES.length)];
        if (!show || d.clear?.(s, y)) continue;
        k.add(shade, box(side / n - 0.08, tall - 0.07, 0.12).translate(((j + 0.5) / n - 0.5) * side, y, out)
          .rotateY(((s + 0.5) / d.sides) * Math.PI * 2).translate(d.x ?? 0, 0, d.z ?? 0));
      }
    }
  }
}

/** One block of a battlement with a lighter cap. `y` is where it stands. */
export function merlon(k: Kit, x: number, y: number, z: number, w = 0.55, d = 0.32, h = 0.4, turn = 0): void {
  k.add(0x89979b, box(w, h, d).rotateY(turn).translate(x, y + h / 2, z));
  if (winter) k.add(0xe3f5ff, box(w + 0.11, 0.1, d + 0.11).rotateY(turn).translate(x, y + h + 0.13, z));
  k.add(STONE_LIT, box(w + 0.08, 0.09, d + 0.08).rotateY(turn).translate(x, y + h + 0.045, z));
}

/** Battlements in a circle. */
export function crown(k: Kit, n: number, r: number, y: number, w = 0.55, d = 0.32, h = 0.4, x = 0, z = 0): void {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    merlon(k, x + Math.sin(a) * r, y, z + Math.cos(a) * r, w, d, h, a);
  }
}

/** A window in a wall that is `out` from the middle. A slit is dark and narrow, for shooting through. */
export function pane(k: Kit, y: number, out: number, turn = 0, slit = false, x = 0, z = 0): void {
  const w = slit ? 0.13 : 0.26, h = slit ? 0.56 : 0.44;
  const put = (g: Geo) => g.translate(0, y, out).rotateY(turn).translate(x, 0, z);
  k.add(STONE_LIT, put(box(w + 0.18, h + 0.16, 0.14)));
  k.add(0x29293d, put(box(w, h, 0.2)));
  if (!slit) {
    k.add(0xff9a31, put(box(w - 0.05, h - 0.05, 0.22)));
    k.add(0x754627, put(box(0.027, h, 0.235)), put(box(w, 0.027, 0.235).translate(0, 0.07, 0)));
    k.add(STONE_LIT, put(box(w + 0.27, 0.08, 0.31).translate(0, -h / 2 - 0.03, 0)));
  }
}

/** A pointed roof in two steps with a gold tip. `y` is its bottom edge. */
export function roof(k: Kit, x: number, y: number, z: number, r: number, h: number, sides: number): void {
  // Square roofs line up with square walls.
  const turn = sides === 4 ? Math.PI / 4 : 0;
  const put = (g: Geo, up: number) => g.rotateY(turn).translate(x, y + up, z);
  k.add(ROOF_DARK, put(cyl(r, r * 0.94, 0.12, sides), 0.06));
  k.add(GOLD, put(cyl(r * 0.98, r, 0.055, sides), 0.14));
  // Overlapping courses keep the roof readable at the overhead camera angle.
  const shades = [ROOF, ROOF_LIT, 0x149b8f, 0x62c7b7];
  for (let j = 0; j < 4; j++) {
    const base = r * (1 - j * 0.23);
    const y0 = 0.16 + j * h * 0.25;
    k.add(ROOF_DARK, put(cyl(base, base * 0.98, 0.055, sides), y0));
    k.surface('tile', shades[j], put(cyl(j === 3 ? 0.035 : base - r * 0.29, base, h * 0.25, sides), y0 + h * 0.125));
  }
  for (let i = 0; i < sides; i++) {
    const angle = turn + i * 2 * Math.PI / sides;
    k.add(GOLD, ball(0.075).translate(Math.sin(angle) * r, y + 0.15, Math.cos(angle) * r).translate(x, 0, z));
  }
  if (winter) {
    // Irregular snow line over the ridge and scalloped drifts on the eaves.
    const cap = cyl(0.058, r * 0.325, 0.262 * h, sides);
    const p = cap.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const dip = 0.035 * Math.cos(p.getX(i) * 6 + p.getZ(i) * 3);
      if (p.getY(i) < 0) p.setY(i, p.getY(i) + dip);
    }
    k.add(0xe4f6ff, put(cap, h * 0.9 + 0.16));
    for (let i = 0; i < sides; i++) {
      const a = turn + (i + 0.5) * Math.PI * 2 / sides;
      const at = (g: Geo, up: number) => g.translate(0, up, r * Math.cos(Math.PI / sides)).rotateY(a).translate(x, y, z);
      k.add(0xcfe9ff, at(ball(1).scale(r * Math.sin(Math.PI / sides) * 1.1, 0.1, 0.13), 0.22));
      if (i % 2 === 0 || sides === 4) {
        k.add(0x9edfff, at(cone(0.064, 0.4, 5).rotateX(Math.PI).translate(0.15, 0, 0.05), 0));
      }
    }
  }
  k.add(GOLD, put(ball(0.1), h + 0.16), put(cone(0.068, 0.56, 4), h + 0.48));
}
