import type { EnemyDef } from './config.ts';

// Every road has a common unit, a second pack and a specialist. Keepers
// can defend the opening with the same starter towers in any road order.
export const REGIONAL_ENEMIES = {
  walker: {
    name: 'Frost Walker', hp: 27, speed: 3, armor: 0, gold: 5, leak: 1, bash: 3, size: 1, color: 0x529bda,
    trait: 'Starts with a breakable ice shield.',
  },
  wolf: {
    name: 'Snow Wolf', hp: 21, speed: 5, armor: 0, gold: 4, leak: 1, bash: 2, size: .84, color: 0xb6e2ff,
    trait: 'Runs faster near other wolves.',
  },
  golem: {
    name: 'Ice Golem', hp: 110, speed: 2.15, armor: 3, gold: 16, leak: 3, bash: 9, size: 1.55, color: 0x5ebede,
    trait: 'Regrows its shield once after 4 seconds without damage.',
  },
  frostKing: {
    name: 'Frost King', hp: 830, speed: 1.8, armor: 5, gold: 80, leak: 10, bash: 24, size: 2.55, color: 0x458ed6,
    trait: 'Periodically shields nearby allies.',
  },
  emberling: {
    name: 'Emberling', hp: 29, speed: 3.6, armor: 0, gold: 5, leak: 1, bash: 3, size: .88, color: 0xff7336,
    trait: 'Briefly speeds up nearby allies on defeat.',
  },
  magma: {
    name: 'Magma Brute', hp: 67, speed: 2.95, armor: 1, gold: 9, leak: 2, bash: 5, size: 1.24, color: 0xd04c2c,
    trait: 'Moves faster as it loses health.',
  },
  ram: {
    name: 'Cinder Ram', hp: 113, speed: 2.45, armor: 3, gold: 15, leak: 3, bash: 8, size: 1.45, color: 0x964236,
    trait: 'Winds up a heavy first hit at the gate.',
  },
  ashKing: {
    name: 'Ash King', hp: 770, speed: 2.05, armor: 5, gold: 80, leak: 10, bash: 25, size: 2.55, color: 0xdc4427,
    trait: 'Calls Emberlings as its health falls.',
  },
  beetle: {
    name: 'Sand Beetle', hp: 29, speed: 3.6, armor: 0, gold: 5, leak: 1, bash: 3, size: .96, color: 0xce7736,
    trait: 'Briefly burrows underground, resurfacing before gates.',
  },
  sandrunner: {
    name: 'Sandrunner', hp: 20, speed: 5.35, armor: 0, gold: 4, leak: 1, bash: 2, size: .84, color: 0xe9a737,
    trait: 'Sprints after each bend in the road.',
  },
  rider: {
    name: 'Mirage Rider', hp: 77, speed: 3.9, armor: 1, gold: 12, leak: 2, bash: 6, size: 1.27, color: 0x9753af,
    trait: 'Creates two decoys to distract towers.',
  },
  pharaoh: {
    name: 'Golden Pharaoh', hp: 760, speed: 2.05, armor: 5, gold: 80, leak: 10, bash: 23, size: 2.45, color: 0xe9b63d,
    trait: 'Summons mirages and leads charges.',
  },
  mirage: {
    name: 'Mirage', hp: 8, speed: 4.15, armor: 0, gold: 0, leak: 0, bash: 0, size: 1.15, color: 0x98cae9,
    trait: 'A harmless decoy that draws tower fire.',
  },
  sprout: {
    name: 'Sprout', hp: 13, speed: 4.1, armor: 0, gold: 2, leak: 1, bash: 1.2, size: .64, color: 0x80b93e,
    trait: 'Small and fragile, but travels in crowds.',
  },
  seedpod: {
    name: 'Seedpod', hp: 29, speed: 3.55, armor: 0, gold: 8, leak: 2, bash: 3, size: 1.04, color: 0xb88141,
    trait: 'Splits into two Sprouts on defeat.',
  },
  shaman: {
    name: 'Moss Shaman', hp: 63, speed: 3.25, armor: 1, gold: 11, leak: 2, bash: 4, size: 1.19, color: 0x3a9972,
    trait: 'Periodically heals nearby allies.',
  },
  treant: {
    name: 'Ancient Treant', hp: 730, speed: 1.95, armor: 4, gold: 80, leak: 10, bash: 23, size: 2.65, color: 0x47874c,
    trait: 'Regenerates health and summons Sprouts.',
  },
  shieldbearer: {
    name: 'Shieldbearer', hp: 46, speed: 2.8, armor: 1, gold: 10, leak: 2, bash: 5, size: 1.04, color: 0xb73143,
    trait: 'Carries a shield worth half its health. The shield breaks under sustained fire.',
  },
  pikeman: {
    name: 'Pikeman', hp: 37, speed: 3.35, armor: 0, gold: 7, leak: 1, bash: 4, size: .96, color: 0xd04438,
    trait: 'Deals 50% more damage to infantry.',
  },
  catapult: {
    name: 'Catapult', hp: 104, speed: 2.55, armor: 2, gold: 19, leak: 3, bash: 5, size: 1.24, color: 0xd74928,
    trait: 'Lobs two stones at towers. Infantry can interrupt its aim.',
  },
} as const satisfies Record<string, EnemyDef & { trait: string }>;

export type RegionalId = keyof typeof REGIONAL_ENEMIES;

export const regions = [
  { name: 'Frozen Legion', basic: 'walker', fast: 'wolf', heavy: 'golem', boss: 'frostKing' },
  { name: 'Ash Legion', basic: 'emberling', fast: 'magma', heavy: 'ram', boss: 'ashKing' },
  { name: 'Dune Raiders', basic: 'beetle', fast: 'sandrunner', heavy: 'rider', boss: 'pharaoh' },
  { name: 'Wildwood', basic: 'sprout', fast: 'seedpod', heavy: 'shaman', boss: 'treant' },
] as const satisfies readonly { name: string; basic: RegionalId; fast: RegionalId; heavy: RegionalId; boss: RegionalId }[];

export function isBoss(type: string) {
  return type === 'boss' || regions.some(r => r.boss === type);
}

export function regionalScale(wave: number, boss: boolean) {
  // Continue the early curve at its wave-ten slope, then gradually catch
  // up to the later tower upgrades. Budget extra packs separately below.
  const early = Math.min(wave,10)-1, late = Math.max(0,wave-10);
  const base = .82 * (1 + .3*early + .035*early*early);
  const growth = late * (.77 + .115*late + 1.13*late/(late+8));
  const pressure = Math.max(0,wave-12)/88;
  return (base + growth) * (1 + pressure*(boss ? 2.4 : .68));
}

// Ease bounties down over the four openings instead of cutting the
// reward for every enemy in half the wave after the first champion.
export function regionalBounty(wave: number) {
  return 1 - .51 * Math.min(1,Math.max(0,wave-5)/15);
}

const openingBudgets = [40,70,98,126,166,196,228,265,305,290];

// A troop's base bounty also prices it into the wave. A Seedpod's price
// includes its offspring and a Rider's price includes its decoys.
function troopBudget(wave: number) {
  if (wave <= 10) return openingBudgets[wave-1];
  const base = 294 + 3.25*(wave-10);
  // A surge midway through each chapter, with a breather after it.
  return Math.round(base * [1,.91,1,.96,1.06,1.19,.88,.99,1.08,.96][wave%10]);
}

export function regionalWave(wave: number, order: readonly number[]) {
  const opened = order.slice(0, Math.min(4, Math.ceil(wave/5)));
  const opening = wave <= 16 && wave%5 === 1 ? opened.slice(-1) : [];
  const chapter = Math.floor((wave-1)/10), champion = wave%10 === 0;
  const eligible = Math.max(1, opened.length-opening.length);
  const main = champion ? chapter%opened.length : (wave + chapter)%eligible;
  const primary = opened[main];
  const quiet = wave > 20 && (wave%5 === 2 || wave%5 === 4)
    ? opened[(main + 1 + chapter%3)%4] : -1;
  const lanes = opened.filter(lane => lane !== quiet);
  const spawns: { type: RegionalId; lane: number; t: number; rank?: -1 | 0 | 1 }[] = [];
  const budget = troopBudget(wave);
  const weights = lanes.map((lane,i) => {
    if (lane === primary) return 4;
    if (opening.includes(lane)) return 1.2;
    return 1.8 + ((i+wave)%3)*.28;
  });
  const total = weights.reduce((sum,n) => sum+n,0);
  for (const [index,lane] of lanes.entries()) {
    const { basic, fast, heavy, boss } = regions[lane];
    const age = wave - order.indexOf(lane)*5;
    const share = Math.round(budget*weights[index]/total);
    const leader = champion && (lane === primary || wave === 100 ||
      (wave >= 70 && lane === opened[(main+2)%4]));
    if (leader) spawns.push({type:boss,lane,t:3});

    // A new road starts with a single readable pack. Introduce its second
    // troop next, and its specialist only after three waves of practice.
    const pattern = (wave+index)%4;
    const elites = age < 4 ? 0 : Math.floor(share * (pattern === 0 ? .34 : .2) / REGIONAL_ENEMIES[heavy].gold);
    const rush = age < 2 ? 0 : Math.floor(share * (pattern === 2 ? .43 : .24) / REGIONAL_ENEMIES[fast].gold);
    // Pay for escorts from the existing troop budget. Keep the first two
    // waves on each road regional, and leave at least one local in the pack.
    let rest = share - elites*REGIONAL_ENEMIES[heavy].gold - rush*REGIONAL_ENEMIES[fast].gold;
    const siege = wave >= 8 && lane === primary && (wave%5 === 3 || (wave >= 31 && wave%5 === 1));
    const engines = siege ? Math.min(wave >= 43 ? 2 : 1, Math.floor((rest - REGIONAL_ENEMIES[basic].gold)/REGIONAL_ENEMIES.catapult.gold)) : 0;
    rest -= engines * REGIONAL_ENEMIES.catapult.gold;
    const escort = age > 3 && (age+index)%2 === 0 ? 'pikeman' : 'shieldbearer';
    const soldiers = age < 3 ? 0 : Math.floor(rest * .34 / REGIONAL_ENEMIES[escort].gold);
    rest -= soldiers * REGIONAL_ENEMIES[escort].gold;
    const crowd = Math.max(1, Math.round(rest/REGIONAL_ENEMIES[basic].gold));

    // Send units in short groups. The shorter north approach is offset
    // by the slower walkers. Wolves arrive close enough to form a pack.
    const duration = Math.min(23,10.5+wave*.71);
    const delay = lane === primary ? 0 : 1.5 + index;
    function pack(type: RegionalId, count: number, start: number, span: number, group: number) {
      const groups = Math.ceil(count/group);
      const gap = Math.min(.44,span/Math.max(1,count)*.78);
      for (let i=0; i<count; i++) {
        const t = delay + start + Math.floor(i/group)*span/groups + (i%group)*gap;
        spawns.push({type,lane,t});
      }
    }
    // A full row leads the column out of the portal. Leave room behind
    // it for the first local pack. Remaining soldiers march individually.
    const rows = (wave + index)%3 === 2 ? 0 : Math.floor(soldiers/3);
    const lead = rows ? .9 : 0;
    pack(basic,crowd,lead,duration-lead,basic==='sprout' ? 3 : 1);
    pack(fast,rush,pattern===2 ? 1 : 5,duration*.72,fast==='wolf' ? 4 : 2);
    pack(heavy,elites,pattern===0 ? lead : 2,duration*.8,1);
    pack('catapult',engines,3.6,duration*.83,1);
    const singles = soldiers - 3*rows;
    const interval = duration*.81 / Math.max(1, rows + singles);
    for (let i=0; i<rows; i++) {
      const t = delay + i*interval;
      for (const rank of [-1,0,1] as const) spawns.push({type:escort,lane,t,rank});
    }
    pack(escort,singles,rows ? rows*interval : 1.7,singles*interval,1);
  }
  spawns.sort((a,b) => a.t-b.t);
  return {lanes,opening,primary,spawns};
}
