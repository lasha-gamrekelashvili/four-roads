import { ENEMIES, LEVEL_DMG } from './config.ts';
import type { GatePlot } from './gate-plots.ts';
import { LANES, PORTAL_CLEARANCE, TILE } from './map.ts';
import type { Enemy, Gate } from './sim.ts';

export const SQUAD_ORDER = ['guard', 'pike', 'blade'] as const;
export const CLASH_PERIOD = .84;
export type SquadType = typeof SQUAD_ORDER[number];
export const SQUADS = {
  guard: {
    name: 'Shield guard', blurb: 'Holds up to three enemies at once.', cost: 55, color: 0x098577,
    hp: 68, dmg: 8, rate: 1.05, block: 3, range: 1.26,
  },
  pike: {
    name: 'Pikemen', blurb: 'Long reach. +50% against heavy enemies.', cost: 65, color: 0x2e6fb4,
    hp: 44, dmg: 14, rate: .9, block: 2, range: 2.1,
  },
  blade: {
    name: 'Blades', blurb: 'Sweeps through up to three nearby foes.', cost: 70, color: 0xcf5246,
    hp: 48, dmg: 7, rate: 1.4, block: 2, range: 1.36,
  },
};

const stats = SQUAD_ORDER.map(type => LEVEL_DMG.map((mult, rank) => {
  const { hp, dmg, rate, block, range } = SQUADS[type];
  return {
    hp: Math.round(hp * [1, 1.75, 3][rank]),
    dmg: Math.round(dmg * mult),
    rate, block, range,
  };
}));
export function squadStats(type: SquadType, level: number) {
  return stats[SQUAD_ORDER.indexOf(type)][level - 1];
}

export interface Squad {
  id: number;
  type: SquadType;
  plot: number;
  lane: number;
  d: number;
  x: number;
  z: number;
  turn: number;
  level: number;
  hp: number;
  spent: number;
  dealt: number;
  material?: number;
  // Only IDs are kept across steps, never references to a defeated enemy.
  contacts: number[];
  cd: number;
  counter: number;
  strikeAge: number;
  clashAge: number;
  targetSide: number;
  ready: number;
}

export function infantrySiteError(plot: GatePlot, squads: Squad[], gates: Gate[]): string {
  const [x, z] = LANES[plot.lane].pts[0];
  if (Math.hypot(x - plot.x, z - plot.z) < PORTAL_CLEARANCE * TILE)
    return `Place squads at least ${PORTAL_CLEARANCE} tiles from portals.`;
  if (gates.some(g => g.lane === plot.lane && g.d === plot.d)) return 'Choose a road tile without a gate.';
  if (squads.some(s => s.plot === plot.index)) return 'A squad is already here.';
  return '';
}

export function squadPosition(plot: GatePlot) {
  const { index, lane, d, x, z, turn } = plot;
  return { plot: index, lane, d, x, z, turn };
}

export function muster(id: number, plot: GatePlot, type: SquadType): Squad {
  return {
    id, type, ...squadPosition(plot), level: 1, hp: SQUADS[type].hp,
    spent: SQUADS[type].cost, dealt: 0, contacts: [], cd: .24, counter: .46,
    strikeAge: 1, clashAge: 1, targetSide: 0, ready: 0,
  };
}

export function resetSquad(s: Squad) {
  s.hp = squadStats(s.type, s.level).hp;
  s.contacts.length = 0;
  s.cd = .24;
  s.counter = .46;
  s.strikeAge = s.clashAge = 1;
  s.targetSide = s.ready = 0;
}

export function soldiersLeft(s: Squad) {
  return Math.ceil(3 * Math.max(0, s.hp) / squadStats(s.type, s.level).hp);
}

export function squadDamage(s: Squad) {
  const count = soldiersLeft(s);
  return count ? squadStats(s.type, s.level).dmg * (.4 + .2 * count) : 0;
}

// Contact is resolved before movement. Only enemies actually facing a defender
// stop. Surplus attackers, burrowers and mirages continue along the road.
export function runInfantry(
  squads: Squad[], enemies: Enemy[], wave: number, dt: number,
  hit: (s: Squad, e: Enemy, dmg: number) => void,
) {
  if (!squads.length) return;
  for (const e of enemies) e.engaged = false;
  const held: Enemy[] = [], arrivals: Enemy[] = [];
  for (const s of squads) {
    s.strikeAge = Math.min(1, s.strikeAge + dt);
    s.clashAge = Math.min(1, s.clashAge + dt);
    if (s.hp <= 0) continue;
    const { rate, range, block } = squadStats(s.type, s.level);
    const dx = Math.sin(s.turn), dz = Math.cos(s.turn);
    let oncoming = 0;
    held.length = arrivals.length = 0;
    for (const e of enemies) {
      if (e.lane !== s.lane || e.dead || e.engaged || e.bash || e.traits.burrow || e.type === 'mirage') continue;
      const gap = s.d - e.d;
      if (gap < 0 || gap > range + 4) continue;
      const distance = (e.x - s.x) * dx + (e.z - s.z) * dz;
      const contact = range + (ENEMIES[e.type].size - 1) * .46;
      oncoming = Math.max(oncoming, 1 - Math.max(0, gap - contact) / 3);
      // Account for the natural scatter of the crowd on the road. Keep each
      // pairing stable until the foe falls or escapes underground.
      if (s.contacts.includes(e.id)) held.push(e);
      else if (distance <= contact && distance > .3 && gap <= contact + 1 &&
        Math.cos(e.heading - s.turn) < -.9) arrivals.push(e);
    }
    const space = block - held.length;
    for (let i = 0; i < space && i < arrivals.length; i++) held.push(arrivals[i]);
    const extra = arrivals[space];
    s.ready = held.length ? 1 : oncoming;
    const leader = s.contacts[0];
    s.contacts.length = 0;
    if (!held.length) {
      s.cd = Math.max(.24, s.cd - dt);
      s.counter = .46;
      continue;
    }
    const target = held.find(e => e.id === leader) ?? held[0];
    s.contacts.push(target.id);
    s.targetSide = (target.x - s.x) * dz - (target.z - s.z) * dx;
    let pressure = 0;
    for (const e of held) {
      e.engaged = true;
      if (e !== target) s.contacts.push(e.id);
      if (e.freeze > 0) continue;
      // Fan a crowd across the width of the same tile. Keep the road distance
      // fixed and preserve the left-to-right order so the models don't cross.
      if (held.length > 1) {
        const side = (e.x - s.x) * dz - (e.z - s.z) * dx;
        let rank = 0;
        for (const other of held) {
          const next = (other.x - s.x) * dz - (other.z - s.z) * dx;
          if (next < side || (next === side && other.id < e.id)) rank++;
        }
        const slot = (rank - (held.length - 1) / 2) * (held.length === 2 ? 1.28 : .9);
        const shift = (slot - side) * Math.min(1, dt * 9);
        // The two lines face each other, so their right vectors are opposite.
        e.side -= shift;
        e.track = e.side;
      }
      const power = ENEMIES[e.type].bash * (e.type === 'pikeman' ? 1.5 : 1);
      pressure += Math.max(1, power) * e.pace;
    }
    s.cd -= dt;
    if (s.cd <= 0) {
      s.cd += 1 / rate;
      s.strikeAge = 0;
      const damage = squadDamage(s);
      if (s.type === 'blade') {
        for (const e of held) if (!e.dead) hit(s, e, damage);
        if (extra && !extra.dead) hit(s, extra, damage);
      } else {
        hit(s, target, damage * (s.type === 'pike' && ENEMIES[target.type].size >= 1.2 ? 1.5 : 1));
      }
    }

    // A quicker or chilled pack changes the return pressure just as at gates.
    // Keep the damage continuous so rapid waves cannot skip a counterattack.
    if (pressure > 0) {
      s.counter -= dt;
      if (s.counter <= 0) {
        s.counter += CLASH_PERIOD;
        s.clashAge = 0;
      }
      s.hp = Math.max(0, s.hp - pressure * (1 + .035 * wave) * dt);
      if (!s.hp) {
        for (const e of held) e.engaged = false;
        s.contacts.length = 0;
        s.ready = 0;
      }
    }
  }
}
