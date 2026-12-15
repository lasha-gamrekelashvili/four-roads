import {REGIONAL_ENEMIES, type RegionalId} from './invasions.ts';
import {campaign} from './world.ts';
// Every number you would want to tweak while play-testing lives in this file.

export type TowerId = 'arrow' | 'cannon' | 'frost' | 'tesla' | 'mine' | 'beacon' | 'archers' | 'spikes' | 'masons';
export type EnemyId = 'grunt' | 'runner' | 'swarm' | 'brute' | 'boss' | RegionalId;

export const START_GOLD = 230;
export const KEEP_HP = 20;
export const SELL_REFUND = 0.7;
export const LAST_WAVE = campaign ? 100 : 10;

/** How many of the four roads are open on wave 1, 2, 3... */
export const OPEN_LANES = [1, 1, 2, 2, 2, 3, 3, 4, 4, 4];

export interface TowerDef {
  name: string;
  blurb: string;
  cost: number;
  range: number;
  /** Shots per second. 0 for buildings that do not attack. */
  rate: number;
  dmg: number;
  splash: number;
  shotSpeed: number;
  color: number;
  /** 'wall' pieces only fit wall sections. 'ground' buildings need a stone pad. */
  place: 'any' | 'ground' | 'wall';
}

export const TOWERS: Record<TowerId, TowerDef> = {
  arrow: {
    name: 'Arrow tower', blurb: 'Fast single shots, long range',
    cost: 50, range: 12, rate: 1.5, dmg: 10, splash: 0, shotSpeed: 44, color: 0xe8c26a, place: 'any',
  },
  cannon: {
    name: 'Cannon', blurb: 'Slow shells that hit a group',
    cost: 80, range: 10.5, rate: 0.6, dmg: 24, splash: 2.8, shotSpeed: 20, color: 0xaab4c4, place: 'any',
  },
  frost: {
    name: 'Frost spire', blurb: 'Slows enemies by 40%',
    cost: 70, range: 10, rate: 1.1, dmg: 6, splash: 2, shotSpeed: 28, color: 0x7fd6ee, place: 'any',
  },
  tesla: {
    name: 'Tesla coil', blurb: 'Lightning that hits 3 enemies',
    cost: 110, range: 9.5, rate: 0.9, dmg: 19, splash: 0, shotSpeed: 0, color: 0xa893ff, place: 'any',
  },
  mine: {
    name: 'Gold mine', blurb: 'Pays gold after every wave',
    cost: 80, range: 0, rate: 0, dmg: 0, splash: 0, shotSpeed: 0, color: 0xf2c230, place: 'ground',
  },
  beacon: {
    name: 'War beacon', blurb: 'Nearby towers deal more damage',
    cost: 80, range: 11, rate: 0, dmg: 0, splash: 0, shotSpeed: 0, color: 0x56c596, place: 'any',
  },
  archers: {
    name: 'Archers', blurb: 'Cheap, but weak on armour',
    cost: 35, range: 9, rate: 2.2, dmg: 5, splash: 0, shotSpeed: 40, color: 0x6fa8dc, place: 'wall',
  },
  spikes: {
    name: 'Wall spikes', blurb: 'Hurts enemies at this gate',
    cost: 45, range: 0, rate: 2, dmg: 3, splash: 0, shotSpeed: 0, color: 0xd98a6a, place: 'wall',
  },
  masons: {
    name: 'Repair crew', blurb: 'Mends this gate during the fight',
    cost: 60, range: 0, rate: 0, dmg: 0, splash: 0, shotSpeed: 0, color: 0xd8cdb4, place: 'wall',
  },
};

export const TOWER_ORDER: TowerId[] = ['arrow', 'cannon', 'frost', 'tesla', 'archers', 'spikes', 'masons', 'beacon', 'mine'];
export const START_TOWERS: TowerId[] = ['arrow', 'cannon', 'archers', 'spikes'];

/** Towers on the wall see further than towers on the ground. */
export const WALL_RANGE = 0.25;
/** Gate health a repair crew mends each second, by level. */
export const MASON_HEAL = [3, 6, 11];

// ---------------------------------------------------------------- gates

export const GATE_NAMES = ['Wooden gate', 'Banded gate', 'Iron gate'];
export const GATE_HP = [200, 420, 840];
/** Price to reach level 2 and level 3. */
export const GATE_COST = [60, 130];
/** Gold per point of gate health repaired. */
export const REPAIR_COST = 0.18;

export type FittingId = 'oil' | 'ward' | 'portcullis';
export interface FittingDef { name: string; blurb: string; cost: number; color: number }
export const FITTINGS: Record<FittingId, FittingDef> = {
  oil: { name: 'Boiling oil', blurb: 'Pours on attackers every 5 seconds', cost: 70, color: 0xffa24d },
  ward: { name: 'Frost ward', blurb: 'Chills attackers, so they hit slower', cost: 60, color: 0x7fd6ee },
  portcullis: { name: 'Portcullis', blurb: 'Drops when the gate breaks, once a wave', cost: 80, color: 0xaab4c4 },
};
export const FITTING_ORDER: FittingId[] = ['oil', 'ward', 'portcullis'];
export const OIL_EVERY = 5;
export const OIL_DMG = 26;
/** Share of the gate's health that the portcullis has. */
export const PORTCULLIS_HP = 0.5;

export const MAX_LEVEL = 3;
export const LEVEL_DMG = [1, 1.9, 3.5];
export const LEVEL_RANGE = [1, 1.08, 1.16];
/** Upgrade price as a multiple of the building's base cost: to level 2, to level 3. */
export const LEVEL_COST = [0.9, 1.7];
export const MINE_GOLD = [22, 40, 66];
export const BEACON_BONUS = [0.25, 0.4, 0.6];
/** Each mine you already own makes the next one this much dearer. */
export const MINE_COST_GROWTH = 0.5;

export const CHILL_SLOW = 0.4;
export const CHILL_TIME = 2.2;
export const TESLA_TARGETS = 3;
export const TESLA_JUMP = 5;
export const TESLA_FALLOFF = 0.8;

export interface EnemyDef {
  trait?: string;
  name: string;
  hp: number;
  speed: number;
  /** Flat damage taken off every hit. */
  armor: number;
  gold: number;
  /** Keep health lost when it gets through. */
  leak: number;
  /** Damage per second to a gate. */
  bash: number;
  size: number;
  color: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  ...REGIONAL_ENEMIES,
  grunt: { name: 'Grunt', hp: 34, speed: 3.4, armor: 0, gold: 5, leak: 1, bash: 3, size: 1, color: 0xd1493c },
  runner: { name: 'Runner', hp: 22, speed: 6.4, armor: 0, gold: 5, leak: 1, bash: 2, size: 0.8, color: 0xf08a3c },
  swarm: { name: 'Swarmling', hp: 11, speed: 4.2, armor: 0, gold: 2, leak: 1, bash: 1.2, size: 0.6, color: 0xe0569a },
  brute: { name: 'Brute', hp: 150, speed: 2.2, armor: 4, gold: 14, leak: 3, bash: 10, size: 1.5, color: 0x8e2c4e },
  boss: { name: 'Warlord', hp: 900, speed: 1.8, armor: 6, gold: 80, leak: 10, bash: 26, size: 2.6, color: 0x5a1c5c },
};

export const ENEMY_ORDER: EnemyId[] = campaign ? Object.keys(REGIONAL_ENEMIES) as RegionalId[] : ['grunt', 'runner', 'swarm', 'brute', 'boss'];

/** Enemy health multiplier for a wave (1-based). */
export const hpScale = (wave: number) => 1 + 0.3 * (wave - 1) + 0.035 * (wave - 1) ** 2;

export const waveClearGold = (wave: number) => 40 + wave * 8;

/** [enemy, total count, seconds between spawns, start delay]. Counts are split over the open roads. */
export type Group = [EnemyId, number, number, number];

export const WAVES: Group[][] = [
  [['grunt', 8, 1.5, 0]],
  [['grunt', 9, 1.2, 0], ['runner', 5, 0.9, 8]],
  [['grunt', 14, 1.2, 0], ['swarm', 16, 0.35, 7]],
  [['brute', 2, 5, 3], ['grunt', 12, 1.1, 0], ['runner', 6, 0.8, 12]],
  [['boss', 1, 1, 4], ['grunt', 16, 1, 0], ['swarm', 16, 0.35, 12]],
  [['runner', 21, 0.6, 0], ['brute', 6, 3, 4], ['grunt', 15, 1, 8]],
  [['swarm', 48, 0.3, 0], ['brute', 6, 2.6, 5], ['grunt', 18, 0.9, 6]],
  [['grunt', 28, 0.8, 0], ['runner', 20, 0.6, 8], ['brute', 8, 2.5, 4]],
  [['brute', 16, 2, 0], ['swarm', 56, 0.28, 6], ['runner', 20, 0.5, 14]],
  [['boss', 2, 10, 3], ['grunt', 32, 0.7, 0], ['brute', 12, 2, 8], ['runner', 24, 0.5, 16], ['swarm', 40, 0.3, 22]],
];
