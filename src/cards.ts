// The upgrade cards offered after each wave. To add one: add a field to Mods if the
// effect is new, use it in sim.ts, then add an entry to CARDS.

import type { TowerId } from './config.ts';

export interface Mods {
  dmgAll: number;
  costMul: number;
  dmg: Record<TowerId, number>;
  rate: Record<TowerId, number>;
  range: Record<TowerId, number>;
  ricochet: number;
  volley: number;
  execute: boolean;
  blast: number;
  cluster: number;
  burn: boolean;
  shatter: number;
  freeze: number;
  brittle: number;
  chains: number;
  chainGain: boolean;
  conduct: boolean;
  mineMul: number;
  beaconRate: number;
  bounty: number;
  interest: number;
  loneWolf: number;
  mastery: number;
  lastStand: number;
  gateHp: number;
  wallRange: number;
  kegs: boolean;
  nightShift: number;
  killZone: number;
  specialty: Partial<Record<TowerId, Specialty>>;
}

const each = (): Record<TowerId, number> => ({
  arrow: 1, cannon: 1, frost: 1, tesla: 1, mine: 1, beacon: 1, archers: 1, spikes: 1, masons: 1,
});

export const newMods = (): Mods => ({
  dmgAll: 1, costMul: 1, dmg: each(), rate: each(), range: each(),
  ricochet: 0, volley: 0, execute: false,
  blast: 1, cluster: 0, burn: false,
  shatter: 0, freeze: 0, brittle: 0,
  chains: 0, chainGain: false, conduct: false,
  mineMul: 1, beaconRate: 0,
  bounty: 1, interest: 0, loneWolf: 0, mastery: 0, lastStand: 0,
  gateHp: 1, wallRange: 0, kegs: false, nightShift: 0, killZone: 0, specialty: {},
});

/** What a card may touch besides the mods. */
export interface CardTarget {
  mods: Mods;
  hp: number;
  maxHp: number;
  gold: number;
}

export interface Card {
  id: string;
  name: string;
  text: string;
  /** Which building it is about. Cards for buildings you have not found are never offered. */
  tower?: TowerId;
  /** Marks cards about gates and walls. */
  wall?: boolean;
  /** Teaches you a new building and gives you the first one free. */
  unlock?: boolean;
  specialty?: Specialty;
  max: number;
  apply: (g: CardTarget) => void;
}

const unlock = (tower: TowerId, name: string, text: string): Card => ({
  id: `new-${tower}`, name, text, tower, unlock: true, max: 1, apply: () => {},
});

export const CARDS: Card[] = [
  unlock('frost', 'Frost spire', 'Chills groups of enemies, slowing them 40%. Your first one is free.'),
  unlock('tesla', 'Tesla coil', 'Lightning jumps between 3 enemies. Your first one is free.'),
  unlock('mine', 'Gold mine', 'Pays 22 gold after every wave. Your first one is free.'),
  unlock('beacon', 'War beacon', 'Towers in its range deal 25% more damage. Your first one is free.'),

  unlock('masons', 'Repair crew', 'A wall piece that mends the gate beside it, even during a fight. Your first one is free.'),

  { id: 'ironwood', name: 'Ironbound gates', wall: true, max: 2, text: 'All gates have 50% more health.', apply: g => { g.mods.gateHp += 0.5; } },
  { id: 'high', name: 'High ground', wall: true, max: 2, text: 'Towers on the wall reach 20% further.', apply: g => { g.mods.wallRange += 0.2; } },
  { id: 'killzone', name: 'Kill zone', wall: true, max: 2, text: 'Enemies attacking a gate take 25% more damage from everything.', apply: g => { g.mods.killZone += 0.25; } },
  { id: 'kegs', name: 'Powder kegs', wall: true, max: 1, text: 'When a gate breaks it explodes, badly hurting everyone outside it.', apply: g => { g.mods.kegs = true; } },
  { id: 'night', name: 'Night shift', wall: true, max: 2, text: 'After each wave, every gate regains 40% of its health, even a broken one.', apply: g => { g.mods.nightShift += 0.4; } },
  { id: 'garrison', name: 'Garrison', tower: 'archers', max: 2, text: 'Archers shoot 40% faster.', apply: g => { g.mods.rate.archers += 0.4; } },
  { id: 'barbs', name: 'Barbed spikes', tower: 'spikes', max: 2, text: 'Wall spikes deal 60% more damage.', apply: g => { g.mods.dmg.spikes += 0.6; } },

  { id: 'ricochet', name: 'Ricochet', tower: 'arrow', max: 3, text: 'Arrows bounce to 1 more enemy.', apply: g => { g.mods.ricochet += 1; } },
  { id: 'volley', name: 'Volley', tower: 'arrow', max: 2, text: 'Every 4th shot looses 3 extra arrows.', apply: g => { g.mods.volley += 3; } },
  { id: 'longbow', name: 'Longbows', tower: 'arrow', max: 2, text: 'Arrow towers reach 25% further.', apply: g => { g.mods.range.arrow += 0.25; } },
  { id: 'execute', name: 'Finishing shot', tower: 'arrow', max: 1, text: 'Arrows deal triple damage to enemies below 35% health.', apply: g => { g.mods.execute = true; } },

  { id: 'cluster', name: 'Cluster shells', tower: 'cannon', max: 2, text: 'Explosions scatter 3 small bombs for 40% damage each.', apply: g => { g.mods.cluster += 3; } },
  { id: 'powder', name: 'Black powder', tower: 'cannon', max: 2, text: 'Explosions are 35% wider.', apply: g => { g.mods.blast += 0.35; } },
  { id: 'burn', name: 'Pitch and fire', tower: 'cannon', max: 1, text: 'Shells set enemies alight for 3 seconds. Fire ignores armour.', apply: g => { g.mods.burn = true; } },
  { id: 'siege', name: 'Siege barrels', tower: 'cannon', max: 1, text: 'Cannons hit twice as hard but fire 30% slower.', apply: g => { g.mods.dmg.cannon *= 2; g.mods.rate.cannon *= 0.7; } },

  { id: 'shatter', name: 'Shatter', tower: 'frost', max: 2, text: 'Chilled enemies burst when they die, hitting others for 25% of their full health.', apply: g => { g.mods.shatter += 0.25; } },
  { id: 'freeze', name: 'Deep freeze', tower: 'frost', max: 2, text: 'Frost has a 15% chance to freeze enemies solid for 1 second.', apply: g => { g.mods.freeze += 0.15; } },
  { id: 'brittle', name: 'Brittle', tower: 'frost', max: 2, text: 'Chilled enemies take 30% more damage from everything.', apply: g => { g.mods.brittle += 0.3; } },

  { id: 'overload', name: 'Overload', tower: 'tesla', max: 2, text: 'Lightning jumps to 2 more enemies.', apply: g => { g.mods.chains += 2; } },
  { id: 'surge', name: 'Rising current', tower: 'tesla', max: 1, text: 'Lightning gains 15% damage with each jump instead of fading.', apply: g => { g.mods.chainGain = true; } },
  { id: 'conduct', name: 'Wet ground', tower: 'tesla', max: 1, text: 'Lightning deals double damage to chilled enemies.', apply: g => { g.mods.conduct = true; } },

  { id: 'veins', name: 'Deeper veins', tower: 'mine', max: 2, text: 'Gold mines pay 60% more.', apply: g => { g.mods.mineMul += 0.6; } },
  { id: 'drums', name: 'War drums', tower: 'beacon', max: 2, text: 'Beacons also make towers attack 20% faster.', apply: g => { g.mods.beaconRate += 0.2; } },

  { id: 'glass', name: 'Glass ramparts', max: 2, text: 'All towers deal 35% more damage. The keep loses 5 maximum health.', apply: g => { g.mods.dmgAll += 0.35; g.maxHp = Math.max(1, g.maxHp - 5); g.hp = Math.min(g.hp, g.maxHp); } },
  { id: 'price', name: 'Price of power', max: 1, text: 'All towers deal 50% more damage, but building and upgrading costs 25% more.', apply: g => { g.mods.dmgAll += 0.5; g.mods.costMul *= 1.25; } },
  { id: 'lone', name: 'Lone watch', max: 2, text: 'Towers with no neighbour within 9 paces deal 60% more damage.', apply: g => { g.mods.loneWolf += 0.6; } },
  { id: 'mastery', name: 'Master builders', max: 2, text: 'Level 3 towers attack 30% faster.', apply: g => { g.mods.mastery += 0.3; } },
  { id: 'laststand', name: 'Last stand', max: 1, text: 'While the keep is at half health or less, all towers attack 45% faster.', apply: g => { g.mods.lastStand = 0.45; } },
  { id: 'bounty', name: 'Bounty board', max: 2, text: 'Enemies drop 25% more gold.', apply: g => { g.mods.bounty += 0.25; } },
  { id: 'interest', name: 'Moneylender', max: 1, text: 'After each wave, earn 15% of the gold you are holding, up to 60.', apply: g => { g.mods.interest += 0.15; } },
  { id: 'mason', name: 'Stonemasons', max: 3, text: 'The keep gains 4 maximum health and repairs 8.', apply: g => { g.maxHp += 4; g.hp = Math.min(g.maxHp, g.hp + 8); } },
  { id: 'cheap', name: 'Good foundations', max: 1, text: 'Building and upgrading costs 15% less.', apply: g => { g.mods.costMul *= 0.85; } },
];

CARDS.push(
 {id:'realm-charter',name:'Royal charter',max:100,text:'Gain 180 gold for the next wave.',apply:g=>{g.gold+=180}},
 {id:'realm-skill',name:'Veteran crews',max:100,text:'All towers gain 8% damage.',apply:g=>{g.mods.dmgAll+=.08}},
 {id:'realm-fort',name:'City guard',max:100,text:'Repair the keep for 6 and increase maximum health by 2.',apply:g=>{g.maxHp+=2;g.hp=Math.min(g.maxHp,g.hp+6)}},
);
// Each combat family gets one dedicated draft, separate from the random pool.
const branches = [
  ['arrow', 'rapid', 'Rapid fire', 'Shoot 55% faster.'],
  ['arrow', 'power', 'Power shot', 'Deal 90% more damage per shot, but fire 20% slower.'],
  ['arrow', 'bounce', 'Trick shot', 'Each arrow bounces to two more enemies.'],
  ['cannon', 'siege', 'Siege shells', 'Deal double damage to bosses and armoured enemies.'],
  ['cannon', 'blast', 'Wide blast', 'Increase the blast radius by 50%.'],
  ['cannon', 'reload', 'Quick fuse', 'Fire 45% faster.'],
  ['frost', 'drift', 'Snowdrift', 'Chill lasts twice as long.'],
  ['frost', 'blizzard', 'Blizzard', 'Increase the chill radius by 60%.'],
  ['frost', 'icicle', 'Ice lances', 'Deal triple damage to enemies already chilled.'],
  ['tesla', 'storm', 'Chain storm', 'Strike up to three more enemies per bolt.'],
  ['tesla', 'surge', 'Power surge', 'The first target takes double damage.'],
  ['tesla', 'arc', 'Long arc', 'Increase tower range and jump distance by 35%.'],
  ['archers', 'crossfire', 'Crossfire', 'Hit a second enemy with each shot.'],
  ['archers', 'longbow', 'Eagle eye', 'Gain 35% range and 20% damage.'],
  ['archers', 'guard', 'Gate guard', 'Deal double damage to enemies attacking a gate.'],
  ['spikes', 'barbs', 'Steel barbs', 'Deal 50% more damage.'],
  ['spikes', 'snare', 'Bramble snare', 'Chill attackers at this gate for 1 second on every hit.'],
  ['spikes', 'finish', 'Closing jaws', 'Deal triple damage to attackers below half health.'],
] as const;

export type Specialty = typeof branches[number][1];
export const SPECIALTIES: Card[] = branches.map(([tower, specialty, name, text]) => ({
  id: `spec-${specialty}`, tower, specialty, name, text, max: 1,
  apply: g => { g.mods.specialty[tower] = specialty; },
}));
export const CARD_BY_ID = new Map([...CARDS, ...SPECIALTIES].map(c => [c.id, c]));
