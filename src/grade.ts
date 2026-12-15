import { campaign, distance, hill } from './world.ts';
import * as THREE from 'three';
import { TILE, MAP_W, MAP_H, centerX, centerZ, poseAt, springX, streamAt, LANES, distToRoad } from './map.ts';
export const width = MAP_W;
export const height = MAP_H;
export const lowland = -4.5;
export const seaLevel = lowland - 5.33;
export const half = TILE / 2;
export const mid = -2.4;
export const sizeX = (width / TILE - 1) / 2,
  sizeZ = (height / TILE - 1) / 2;
const heights = new Map<number, number>();
const key = (i: number, j: number) => i + 64 * j;
const peak = (d: number) => (d >= 30 ? lowland : d >= 18 ? mid : 0);

for (let j = -sizeZ; j <= sizeZ; j++)
  for (let i = -sizeX; i <= sizeX; i++) {
    const x = i * TILE,
      z = j * TILE,
      a = Math.abs(x),
      b = Math.abs(z),
      d = Math.max(a, b);
    if (campaign) {
      const y = streamAt(x, z)
        ? lowland - 1.35
        : a >= springX - TILE && b === 0
        ? lowland - 1.25
        : lowland + hill(x, z) * 2.1;
      heights.set(key(i, j), y);
      continue;
    }
    let y = peak(d);
    if (d >= 15 && distToRoad(x, z) >= TILE) {
      const sway = 2.7 * Math.sin(x * 0.29 + z * 0.23) + 1.9 * Math.cos(z * 0.42 - x * 0.17);
      const edge = Math.max(a, b) + Math.max(0, Math.min(a, b) - 9) * 0.32 + sway;
      y = peak(edge);
      // Preserve the grass shoulder of the wall and the flat coastal fringe.
      if (d === 15 && Math.min(a, b) < 9) y = 0;
      if (b >= 33 || a >= 48) y = lowland;
      if (a >= 39 && b < 30 && Math.hypot(a - 48, b - 20) < 9) y = mid;
      if (b >= 33 && b <= 39 && a > 32 && Math.hypot(a - 42, b - 33) < 6 + sway) y = mid;
      if (a >= springX - TILE && b === 0) y = lowland - 1.25;
    }
    heights.set(key(i, j), y);
  }
export function groundY(x: number, z: number) {
  const i = Math.round(x / TILE),
    j = Math.round(z / TILE);
  if (Math.abs(i) > sizeX || Math.abs(j) > sizeZ) return lowland;
  return heights.get(key(i, j)) ?? lowland;
}

export const keepY = groundY(centerX, centerZ);
// Older kingdoms could build over streams near the keep. Give those
// structures a pier without affecting the riverbed or any neighbouring tile.
export const footingY = (x: number, z: number) => (streamAt(x, z) ? lowland : groundY(x, z));
type Grade = { x: number; z: number; dx: number; dz: number; y: number; start: number; end: number; bridge: boolean };
export const profile = new Map<number, Grade>();
export const tileKey = (x: number, z: number) => key(Math.round(x / TILE), Math.round(z / TILE));

// Sample a lane outwards from the keep. The middle and both ends of each
// tile are shared by the rendered road, the steps and the walking animation.
// Only the road itself is graded. Bends and timber decks have flat landings.
export const grades = LANES.map((lane) => {
  const tiles: Grade[] = [];
  if (!campaign) return tiles;
  for (let d = 0; d < lane.len; d += TILE) {
    const pose = poseAt(lane, lane.len - d, { x: 0, z: 0, heading: 0 });
    const x = Math.round(pose.x),
      z = Math.round(pose.z);
    const bridge = streamAt(x, z);
    const y = bridge ? lowland : groundY(x, z);
    tiles.push({ x, z, dx: 0, dz: 0, y, start: y, end: y, bridge });
  }
  // Smooth isolated peaks in the roadbed without moving the keep or rivers.
  const raw = tiles.map((t) => t.y);
  for (let i = 1; i < tiles.length - 1; i++) {
    const a = tiles[i - 1],
      t = tiles[i],
      b = tiles[i + 1];
    if (t.bridge) continue;
    t.y = t.start = t.end = i === 1 ? keepY : (raw[i - 1] + raw[i] * 2 + raw[i + 1]) / 4;
    if (a.x === b.x || a.z === b.z) {
      t.dx = (b.x - t.x) / TILE;
      t.dz = (b.z - t.z) / TILE;
    }
  }
  // Consecutive bends and bridges have no straight tile to take up a
  // difference in level. Treat the entire landing as one shared surface.
  for (let i = 0; i < tiles.length; ) {
    if (tiles[i].dx || tiles[i].dz) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < tiles.length && !tiles[end].dx && !tiles[end].dz) end++;
    const group = tiles.slice(i, end);
    const y =
      i === 0 ? keepY : group.some((t) => t.bridge) ? lowland : group.reduce((sum, t) => sum + t.y, 0) / group.length;
    for (const t of group) t.y = t.start = t.end = y;
    i = end;
  }
  for (let i = 1; i < tiles.length; i++) {
    const a = tiles[i - 1],
      b = tiles[i],
      flatA = !a.dx && !a.dz,
      flatB = !b.dx && !b.dz;
    if (flatA && flatB) continue;
    a.end = b.start = flatA ? a.y : flatB ? b.y : (a.y + b.y) / 2;
  }
  for (const t of tiles) profile.set(tileKey(t.x, t.z), t);
  return tiles;
});
function gradeAt(t: Grade, x: number, z: number) {
  const u = ((x - t.x) * t.dx + (z - t.z) * t.dz) / half;
  return t.y + (u < 0 ? t.start - t.y : t.end - t.y) * Math.min(1, Math.abs(u));
}

// Keep the paving pattern continuous across a road and its side paths.
export function roadUV(uv: number[], x: number, z: number) {
  uv.push((x + 2.77 + z * 0.08) / 6, (z + 3.18 - x * 0.06) / 6);
}

export function laneSurface(index: number, picking = false) {
  const positions: number[] = [],
    uv: number[] = [];
  // Use the full tile at turns, matching the straight paving and gate footprint.
  for (const t of grades[index]) {
    if ((!picking && t.bridge) || (index && t.x === centerX && t.z === centerZ)) continue;
    const dx = t.dx || (!t.dz ? 1 : 0),
      dz = t.dz;
    for (let j = 0; j < 8; j++) {
      for (const [i, k] of [
        [-1, 0],
        [-1, 1],
        [1, 0],
        [-1, 1],
        [1, 1],
        [1, 0],
      ]) {
        const u = (j + k) * 0.375 - half,
          v = i * half;
        const x = t.x + dx * u + dz * v,
          z = t.z + dz * u - dx * v;
        positions.push(x, gradeAt(t, x, z), z);
        roadUV(uv, x, z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
export function roadY(x: number, z: number) {
  if (campaign) {
    const t = profile.get(tileKey(x, z));
    return t ? gradeAt(t, x, z) : groundY(x, z);
  }
  const d = distance(x, z);
  return mid * THREE.MathUtils.clamp((d - 16.5) / 3, 0, 1) + (lowland - mid) * THREE.MathUtils.clamp((d - 28.5) / 3, 0, 1);
}
export function surfaceY(x: number, z: number) {
  return distToRoad(x, z) < half ? roadY(x, z) : groundY(x, z);
}
