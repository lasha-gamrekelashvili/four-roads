import type { EnemyId } from './config.ts';
import type { Enemy, Gate, Tower } from './sim.ts';
import { LANES, TILE } from './map.ts';

export interface TraitContext {
  enemies: Enemy[];
  summon: (e: Enemy, type: EnemyId, offset: number) => void;
}

export interface EnemyTraits {
  shield: number;
  burrow: number;
  haste: number;
  /** Windup fraction (0 to 1) and seconds of visible feedback after release. */
  charge: number;
  pulse: number;
  /** Each type has one ability clock, plus a counter for limited casts. */
  clock: number;
  casts: number;
  healLock: number;
  gate?: Gate;
  aim?: Tower;
}

export const pulseTime = .55;
export const shieldFall = .29;
const giftShield = .15;

// Units without their own shell can still receive one from the Frost King.
export function shieldCapacity({ type, maxHp }: Pick<Enemy, 'type' | 'maxHp'>) {
  return Math.round(maxHp * (type === 'walker' ? .20 : type === 'golem' ? .25 : type === 'shieldbearer' ? .5 : giftShield));
}

export function createTraits(type: EnemyId, maxHp: number): EnemyTraits {
  return {
    shield: type === 'walker' || type === 'golem' || type === 'shieldbearer' ? shieldCapacity({ type, maxHp }) : 0,
    burrow: 0, haste: 0, charge: 0,
    pulse: 0, clock: 0, casts: 0, healLock: 0,
  };
}

// Damage left over after shattering the shell carries through to health.
export function handleHit(e: Enemy, amount: number) {
  const t = e.traits;
  if (amount <= 0) return 0;
  if (e.type === 'golem') t.clock = t.charge = 0;
  if (t.shield <= 0) return amount;
  const absorbed = Math.min(t.shield, amount);
  t.shield -= absorbed;
  if (!t.shield) {
    t.pulse = pulseTime;
    if (e.type === 'shieldbearer') t.clock = shieldFall;
  }
  return amount - absorbed;
}

function nearby(source: Enemy, other: Enemy, radius: number) {
  return source !== other && !other.dead && source.lane === other.lane &&
    (source.x - other.x) ** 2 + (source.z - other.z) ** 2 <= radius * radius;
}

// The clock runs only while a cast is eligible. A threshold crossed by one
// large hit still gives each pending cast its own visible windup.
function cast(t: EnemyTraits, dt: number, interval: number, windup = 1) {
  t.clock += dt;
  t.charge = Math.max(0, 1 - (interval - t.clock) / windup);
  if (t.clock + 1e-8 < interval) return false;
  t.clock = t.charge = 0;
  t.casts++;
  t.pulse = pulseTime;
  return true;
}

function pair(e: Enemy, ctx: TraitContext, type: EnemyId) {
  // Start behind the parent so a gate can never be skipped by a split.
  ctx.summon(e, type, -.25);
  ctx.summon(e, type, -1.65);
}

function rally(e: Enemy, ctx: TraitContext, radius: number, seconds: number) {
  for (const other of ctx.enemies) {
    if (nearby(e, other, radius)) other.traits.haste = Math.max(other.traits.haste, seconds);
  }
}

export function onDeath(e: Enemy, ctx: TraitContext) {
  if (e.type === 'seedpod') pair(e, ctx, 'sprout');
  if (e.type === 'emberling') rally(e, ctx, 2 * TILE, 2);
}

export function updateTraits(e: Enemy, dt: number, ctx: TraitContext): number {
  const t = e.traits;
  if (e.dead || e.freeze > 0 || dt <= 0) return 1;
  t.pulse = Math.max(0, t.pulse - dt);
  t.haste = Math.max(0, t.haste - dt);
  t.healLock = Math.max(0, t.healLock - dt);
  let pace = 1;
  switch (e.type) {
    case 'shieldbearer':
      t.clock = Math.max(0,t.clock - dt);
      break;
    case 'wolf':
      // Sample the pack five times per second.
      t.clock -= dt;
      if (t.clock <= 0) {
        t.clock = .2;
        if (ctx.enemies.some(o => o.type === 'wolf' && nearby(e, o, 1.75*TILE)))
          t.haste = Math.max(t.haste, .25);
      }
      break;
    case 'golem':
      if (!t.shield && !t.casts && cast(t, dt, 4)) t.shield = shieldCapacity(e);
      break;
    case 'frostKing':
      if (cast(t, dt, 7)) {
        for (const ally of ctx.enemies) {
          if (!nearby(e, ally, 3*TILE)) continue;
          ally.traits.shield = Math.max(ally.traits.shield, Math.round(giftShield * ally.maxHp));
          if (ally.type === 'golem') ally.traits.charge = 0;
        }
      }
      break;
    case 'ram':
      if (!e.bash || t.gate?.broken) t.charge = 0;
      break;
    case 'magma':
      pace += .45 * (1 - e.hp / e.maxHp);
      break;
    case 'ashKing':
      if (t.casts < 3 && e.hp <= e.maxHp * (3 - t.casts) / 4 && cast(t, dt, .85, .85))
        pair(e, ctx, 'emberling');
      break;
    case 'sandrunner': {
      const bends = LANES[e.lane].cum;
      // cum includes both the portal and the keep. Only count real bends.
      if (t.casts + 1 < bends.length - 1) {
        const left = bends[t.casts + 1] - e.d;
        t.charge = Math.max(0, 1 - left/TILE);
        if (left <= 0) {
          t.casts++;
          t.charge = 0;
          t.haste = 1.15;
          t.pulse = pulseTime;
        }
      }
      break;
    }
    case 'beetle':
      t.burrow = Math.max(0, t.burrow - dt);
      if (e.bash) t.charge = t.clock = t.burrow = 0;
      else if (cast(t, dt, 6, .75)) t.burrow = 1;
      break;
    case 'rider':
      if (!t.casts && (e.hp < e.maxHp || e.d >= LANES[e.lane].len * .55 || e.bash)
          && cast(t, dt, .8, .8)) pair(e, ctx, 'mirage');
      break;
    case 'mirage':
      t.clock += dt;
      if (e.bash) t.clock = Math.max(t.clock, 11);
      if (t.clock >= 12) e.dead = true;
      break;
    case 'pharaoh':
      if (cast(t, dt, 8)) {
        if (t.casts <= 5) pair(e, ctx, 'mirage');
        rally(e, ctx, 4*TILE, 3);
        t.haste = 3;
      }
      break;
    case 'shaman':
      if (cast(t, dt, 6)) {
        for (const ally of ctx.enemies) {
          if (!nearby(e, ally, 2.5*TILE) || ally.traits.healLock > 0 || ally.hp >= ally.maxHp) continue;
          // Cap the absolute amount so a group of Shamans can't keep a
          // much larger boss alive indefinitely.
          const heal = Math.min(.08 * ally.maxHp, .2 * e.maxHp);
          ally.hp = Math.min(ally.maxHp, ally.hp + heal);
          ally.traits.healLock = 3;
          ally.traits.pulse = pulseTime;
        }
      }
      break;
    case 'treant':
      e.hp = Math.min(e.maxHp, e.hp + .002 * e.maxHp * dt);
      if (t.casts < 5 && cast(t, dt, 9)) pair(e, ctx, 'sprout');
      break;
  }
  // No stacking speed multipliers on enemies that already have a rush.
  if (t.haste > 0) pace = Math.max(pace, e.type === 'sandrunner' ? 1.6 : 1.25);
  return pace;
}

// Pass the same effective (slowed) seconds used for gate damage. The blow
// delivers four seconds' damage once per gate, independently of frame rate.
export function gatePower(e: Enemy, dt: number): number {
  if (e.type !== 'ram') return 1;
  const t = e.traits;
  if (t.gate !== e.targetGate) {
    t.gate = e.targetGate;
    t.clock = t.casts = t.charge = 0;
  }
  if (t.casts) return 1;
  if (dt <= 0) return 0;
  if (!cast(t, dt, 2.5, 2.5)) return 0;
  return 4 / dt;
}
