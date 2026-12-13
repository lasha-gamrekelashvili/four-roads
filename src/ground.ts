// The painted ground: grass, dirt roads, and the dark edge of the world.
// Both textures are drawn in code when the game starts, so there are no image files.

import * as THREE from 'three';
import { LANES, MAP_H, MAP_W, RING, ROAD_W, mulberry32 } from './map.ts';
import type { Lane } from './map.ts';

/** World units that one copy of each texture covers. Odd sizes, so the repeats never line up. */
const GRASS_SPAN = 13;
const DIRT_SPAN = 9.5;
/** How far from the edge of a road the road map still holds a distance, in world units. */
const REACH = 1.5;
const MARGIN = 45;

type Rand = () => number;

/** Draws a square texture that repeats without seams: anything crossing an edge is drawn on both sides. */
function painted(size: number, base: string, draw: (stamp: (r: number, fn: (c: CanvasRenderingContext2D) => void) => void, rand: Rand) => void, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  const rand = mulberry32(seed);
  draw((r, fn) => {
    const x = rand() * size, y = rand() * size;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -r || x + ox > size + r || y + oy < -r || y + oy > size + r) continue;
        c.save();
        c.translate(x + ox, y + oy);
        fn(c);
        c.restore();
      }
    }
  }, rand);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const pickOne = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)];

function blotches(stamp: (r: number, fn: (c: CanvasRenderingContext2D) => void) => void, rand: Rand, n: number, min: number, max: number, alpha: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const r = min + rand() * (max - min), squash = 0.6 + rand() * 0.4, turn = rand() * Math.PI, color = pickOne(rand, colors);
    stamp(r, c => {
      c.rotate(turn);
      c.scale(1, squash);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, color);
      g.addColorStop(1, `${color}00`);
      c.globalAlpha = alpha;
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
    });
  }
}

const grass = () => painted(1024, '#6f8a45', (stamp, rand) => {
  blotches(stamp, rand, 150, 50, 170, 0.5, ['#7f9a4c', '#617c3f', '#86a052', '#5c7640']);
  // Little fans of blades, all growing roughly the same way, like brush strokes.
  for (let i = 0; i < 1500; i++) {
    const tall = 9 + rand() * 15, blades = 2 + Math.floor(rand() * 4), color = pickOne(rand, ['#8fab58', '#9ab562', '#587238', '#648043', '#536c36']);
    const lean = Array.from({ length: blades }, (_, b) => (b - (blades - 1) / 2) * 5 + (rand() - 0.5) * 5);
    stamp(30, c => {
      c.globalAlpha = 0.5;
      c.fillStyle = color;
      for (const l of lean) {
        c.beginPath();
        c.moveTo(l * 0.4 - 2, 0);
        c.quadraticCurveTo(l * 0.5, -tall * 0.6, l, -tall);
        c.quadraticCurveTo(l * 0.5 + 2, -tall * 0.5, l * 0.4 + 2, 0);
        c.fill();
      }
    });
  }
}, 11);

const dirt = () => painted(1024, '#a88a62', (stamp, rand) => {
  blotches(stamp, rand, 130, 40, 150, 0.5, ['#b89a70', '#967850', '#c2a57b', '#8f7350']);
  for (let i = 0; i < 420; i++) {
    const r = 3 + rand() ** 3 * 17, squash = 0.65 + rand() * 0.3, turn = rand() * Math.PI, color = pickOne(rand, ['#b7aa95', '#a39783', '#c4b69d', '#8f8472']);
    stamp(r + 4, c => {
      c.rotate(turn);
      c.scale(1, squash);
      const dot = (x: number, y: number, size: number, fill: string, alpha: number) => {
        c.globalAlpha = alpha;
        c.fillStyle = fill;
        c.beginPath();
        c.arc(x, y, size, 0, Math.PI * 2);
        c.fill();
      };
      dot(1.5, 2.5, r, '#5f4a31', 0.45);
      dot(0, 0, r, color, 0.9);
      dot(-r * 0.2, -r * 0.25, r * 0.6, '#d8ccb4', 0.4);
    });
  }
}, 23);

function distTo(l: Lane, x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < l.pts.length; i++) {
    const [ax, az] = l.pts[i - 1];
    const [bx, bz] = l.pts[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** One colour channel per road. 0.5 is exactly the road's edge, higher is further onto it. */
function roadMap(): THREE.DataTexture {
  const w = MAP_W * 4, h = MAP_H * 4;
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w - 0.5) * MAP_W, z = ((j + 0.5) / h - 0.5) * MAP_H;
      LANES.forEach((l, n) => {
        data[(j * w + i) * 4 + n] = 255 * Math.min(1, Math.max(0, 0.5 + (ROAD_W / 2 - distTo(l, x, z)) / (REACH * 2)));
      });
    }
  }
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Ground {
  readonly mesh: THREE.Mesh;
  /** How open each road looks, from 0 (overgrown) to 1 (trodden). */
  private open = new THREE.Vector4();

  constructor() {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, {
        uGrass: { value: grass() }, uDirt: { value: dirt() }, uRoads: { value: roadMap() }, uOpen: { value: this.open },
        uMap: { value: new THREE.Vector2(MAP_W, MAP_H) },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vAt;
          uniform sampler2D uGrass, uDirt, uRoads;
          uniform vec4 uOpen;
          uniform vec2 uMap;`)
        .replace('#include <map_fragment>', `
          vec3 turf = texture2D(uGrass, vAt / ${GRASS_SPAN.toFixed(1)}).rgb;
          // A second, much larger copy breaks up the repeats.
          float broad = texture2D(uGrass, vAt.yx / 61.0 + 0.37).g;
          float rough = texture2D(uDirt, vAt / 5.3).r;
          turf *= 0.62 + broad * 1.75;
          vec3 soil = texture2D(uDirt, vAt / ${DIRT_SPAN.toFixed(1)}).rgb;

          vec4 roads = texture2D(uRoads, vAt / uMap + 0.5) + (rough - 0.28) * 0.3;
          vec4 on = smoothstep(0.47, 0.53, roads);
          float road = max(max(on.x, on.y), max(on.z, on.w));
          vec4 used = on * uOpen;
          float open = max(max(used.x, used.y), max(used.z, used.w));
          // Nobody walks a closed road, so grass creeps back over it.
          vec3 closed = mix(soil * 0.66, turf * 0.85, 0.2 + 0.45 * smoothstep(0.2, 0.42, rough));
          vec3 path = mix(closed, soil * 1.12, open);
          float nearest = max(max(roads.x, roads.y), max(roads.z, roads.w));
          // The yard inside the wall is worn down to bare earth in patches.
          float yard = 1.0 - smoothstep(${(RING - 2.6).toFixed(1)}, ${(RING - 0.8).toFixed(1)}, max(abs(vAt.x), abs(vAt.y)));
          float worn = texture2D(uDirt, vAt / 37.0 + 0.2).r * 0.6 + rough * 0.4;
          turf = mix(turf, soil * 0.92, yard * 0.75 * smoothstep(0.24, 0.36, worn));
          // A darker rim where the grass meets the road.
          turf *= 1.0 - 0.3 * smoothstep(0.36, 0.5, nearest);
          path *= 0.82 + 0.18 * smoothstep(0.5, 0.64, nearest);
          vec3 land = mix(turf, path, road);

          vec2 past = max(abs(vAt) - uMap * 0.5, 0.0);
          float dark = smoothstep(0.0, 13.0, length(past));
          diffuseColor.rgb = mix(land, vec3(0.018, 0.026, 0.024), dark);`);
    };
    const geo = new THREE.PlaneGeometry(MAP_W + MARGIN * 2, MAP_H + MARGIN * 2).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.receiveShadow = true;
  }

  /** Eases each road towards open or overgrown. */
  update(openLanes: number[]): void {
    const o = this.open.toArray();
    this.open.fromArray(o.map((v, i) => v + ((openLanes.includes(i) ? 1 : 0) - v) * 0.06));
  }
}

/** A clump of grass blades, for planting on top of the painted grass. */
export function tuftGeometry(): THREE.BufferGeometry {
  const rand = mulberry32(5);
  const pos: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.6, out = 0.1 + rand() * 0.12, h = 0.28 + rand() * 0.28;
    const x = Math.sin(a) * out, z = Math.cos(a) * out;
    const sx = Math.cos(a) * 0.055, sz = -Math.sin(a) * 0.055;
    const left = [x - sx, 0, z - sz], right = [x + sx, 0, z + sz], tip = [x * 2.6, h, z * 2.6];
    // Both sides of the blade, so neither is drawn as an unlit back.
    pos.push(...left, ...right, ...tip, ...right, ...left, ...tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Lit from above, like the ground they stand on.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

