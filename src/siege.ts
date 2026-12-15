import { TILE } from './map.ts';
import type { Enemy, Tower } from './sim.ts';
import { pulseTime } from './traits.ts';

export interface SiegeShot {
  id: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  t: number;
  duration: number;
  target: Tower;
}

// A single engine can disable one starter tower. No scaling with wave HP.
const damage = 50;
const range = 4.5 * TILE;
const windup = 1.65;

export class Siege {
  shots: SiegeShot[] = [];
  private nextId = 1;

  reset() {
    this.shots.length = 0;
  }

  // True while the crew is stationary. Keep the same target through a
  // windup, and let an infantry interception interrupt it before release.
  aim(e: Enemy, dt: number, towers: Tower[], operational: (tower: Tower) => boolean) {
    const t = e.traits;
    if (e.engaged || e.bash || (t.aim && (!towers.includes(t.aim) || !operational(t.aim)))) {
      t.aim = undefined;
      t.clock = t.charge = 0;
    }
    if (e.engaged || e.bash || e.d < 1.5 * TILE) return false;
    if (t.casts >= 2) {
      if (t.pulse > 0) return true;
      t.aim = undefined;
      return false;
    }
    if (dt <= 0) return !!t.aim;
    if (!t.aim) {
      let nearest = range;
      for (const tower of towers) {
        const d = Math.hypot(tower.x - e.x, tower.z - e.z);
        if (d > nearest || !operational(tower)) continue;
        t.aim = tower;
        nearest = d;
      }
    }
    const target = t.aim;
    if (!target) return false;
    t.clock += dt;
    t.charge = Math.max(0, t.clock / windup);
    if (t.charge < 1) return true;

    const x1 = target.x, z1 = target.z;
    const angle = Math.atan2(x1 - e.x, z1 - e.z);
    const x0 = e.x + Math.sin(angle) * .64;
    const z0 = e.z + Math.cos(angle) * .64;
    const duration = .55 + Math.hypot(x1 - x0, z1 - z0) * .046;
    this.shots.push({ id: this.nextId++, x0, z0, x1, z1, target, t: 0, duration });
    t.casts++;
    t.pulse = pulseTime;
    t.clock = -.95;
    t.charge = 0;
    return true;
  }

  step(dt: number, towers: Tower[], hit: (target: Tower, damage: number) => void) {
    // A flying stone survives its crew. Selling the tower before impact
    // leaves an empty tile, never transfers damage to its replacement.
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i];
      shot.t += dt;
      if (shot.t < shot.duration) continue;
      if (towers.includes(shot.target)) hit(shot.target, damage);
      this.shots.splice(i, 1);
    }
  }
}
