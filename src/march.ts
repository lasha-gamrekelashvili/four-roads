import { ENEMIES } from './config.ts';
import { LANES, poseAt, type Pose } from './map.ts';
import type { Enemy } from './sim.ts';

// Follow the road's local right vector. Turn the whole rank around an arc,
// so the outside file sweeps round while the inside file takes a short step.
const radius = 1.45;
const bends = LANES.map(l => l.cum.slice(1, -1).map((d, i) => {
  const [x, z] = l.pts[i + 1], [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 2];
  const dx = Math.sign(x - ax), dz = Math.sign(z - az);
  const nx = Math.sign(bx - x), nz = Math.sign(bz - z);
  return { d, x, z, dx, dz, nx, nz };
}));
const center: Pose = { x: 0, z: 0, heading: 0 };
export function marchPose(e: Enemy) {
  const p = poseAt(LANES[e.lane], e.d, center);
  let dx = Math.sin(p.heading), dz = Math.cos(p.heading);
  for (const b of bends[e.lane]) {
    const gap = e.d - b.d;
    if (gap < -radius) break;
    if (gap > radius) continue;
    const angle = (1 + gap / radius) * Math.PI / 4;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    p.x = b.x + radius * (b.dx * (sin - 1) + b.nx * (1 - cos));
    p.z = b.z + radius * (b.dz * (sin - 1) + b.nz * (1 - cos));
    dx = b.dx * cos + b.nx * sin;
    dz = b.dz * cos + b.nz * sin;
    p.heading = Math.atan2(dx, dz);
    break;
  }
  e.x = p.x + dz * e.side;
  e.z = p.z - dx * e.side;
  e.heading = p.heading;
}

const tracks = [0, -.98, .98, -1.32, 1.32];
const speed = (e: Enemy) => e.engaged || e.bash || e.freeze > 0 ? 0 : ENEMIES[e.type].speed * e.pace;
const clearance = (a: Enemy, b: Enemy) => Math.min(1.36, .53 * (ENEMIES[a.type].size + ENEMIES[b.type].size));

// Resolve lateral traffic independently of forward progress. A slow unit never
// slows a faster unit down, even if every file is occupied.
export function steerColumns(enemies: Enemy[], dt: number) {
  if (!enemies.length) return;
  const roads: Enemy[][] = [[], [], [], []];
  for (const e of enemies) {
    if (e.dead || e.traits.burrow) continue;
    roads[e.lane].push(e);
  }
  const traffic: Enemy[] = [];
  for (const line of roads) {
    line.sort((a, b) => b.d - a.d || a.id - b.id);
    for (let i = 0; i < line.length; i++) {
      const e = line[i], v = speed(e);
      if (!v) continue;
      traffic.length = 0;
      let passing = false;
      let front = i;
      while (front && line[front - 1].d - e.d < 1.35 + .66 * v) front--;
      for (let k = front; k < line.length; k++) {
        const other = line[k], gap = other.d - e.d;
        if (gap < -1.55) break;
        if (e === other) continue;
        const closing = v - speed(other);
        if (closing > .05 && gap < 1.15 + .66 * closing) {
          traffic.push(other);
          passing = true;
        } else if (Math.abs(gap) < .92 && Math.abs(closing) <= .05) traffic.push(other);
      }
      const last = e.track;
      e.track = e.file;
      if (!passing) continue;
      let best = Infinity;
      for (const x of [...tracks, e.file]) {
        // Prefer the current path until clear to avoid flickering between gaps.
        let score = .36 * Math.abs(x - e.file) + .6 * Math.abs(x - last) + .2 * Math.abs(x - e.side);
        if (Math.abs(x) > 1) score += .22;
        for (const other of traffic) {
          const side = .35 * other.side + .65 * other.track;
          const overlap = Math.max(0, clearance(e, other) - Math.abs(side - x));
          score += overlap * overlap * 24;
        }
        if (score < best) { best = score; e.track = x; }
      }
    }
    // Let a runner take the shoulder. Apply yielding after all units pick
    // their track so the gap stays open until the runner's heels are clear.
    for (const e of line) {
      if (Math.abs(e.track) < 1.2) continue;
      const sign = Math.sign(e.track), v = speed(e);
      for (const other of line) {
        const gap = other.d - e.d, slower = speed(other);
        if (!slower || v - slower <= .05 || gap < -1.55 || gap > 1.15 + .66 * (v - slower)) continue;
        if (other.rank !== undefined) {
          other.track = .84 * other.rank - sign * .42;
        } else if (other.track * sign > 1.32 - clearance(e, other)) {
          other.track = (1.32 - clearance(e, other)) * sign;
        }
      }
    }
    for (const e of line) {
      const v = speed(e);
      if (!v) { e.lean = 0; continue; }
      const delta = e.track - e.side;
      const step = Math.min(Math.abs(delta) * (1 - Math.exp(-9 * dt)), (1.6 + .52 * v) * dt) * Math.sign(delta);
      e.side += step;
      e.lean += (Math.atan2(step, v * dt) * .55 - e.lean) * Math.min(1, dt * 11);
    }
  }
}
