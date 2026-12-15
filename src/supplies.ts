import { climate } from './climate.ts';
import { SITES } from './map.ts';
import { campaign, deposit } from './world.ts';

export type SupplyId = number;
export const SUPPLY_COST = 2;
export const supplyPlans = [
  {region: 0, place: 'Snowfields', wood: 0, stone: 1},
  {region: 1, place: 'Volcano',    wood: 2, stone: 3},
  {region: 2, place: 'Desert',     wood: 4, stone: 5},
  {region: 3, place: 'Forest',     wood: 6, stone: 7},
] as const;
const enchantments = [
  { name: 'Frostpine', effect: 'Slow', color: 0x72deff, detail: 'Slow enemies for 2 seconds. Chilled targets take 20% extra damage from this unit.' },
  { name: 'Ice crystal', effect: 'Freeze', color: 0xbedfff, detail: 'Freeze on contact for 0.8 seconds, once every 4 seconds per enemy. Bosses resist.' },
  { name: 'Ashwood', effect: 'Burn', color: 0xff783d, detail: 'Burn for 25% of the hit each second for 3 seconds.' },
  { name: 'Basalt', effect: 'Crush', color: 0xc6a4ff, detail: 'Ignore armour and deal 30% extra damage to armoured enemies and bosses.' },
  { name: 'Palmwood', effect: 'Arc', color: 0xffdd60, detail: 'Arc to one nearby enemy for 40% damage.' },
  { name: 'Sun quartz', effect: 'Finish', color: 0xffb32b, detail: 'Double damage against enemies below 35% health.' },
  { name: 'Heartwood', effect: 'Mend', color: 0x9bef62, detail: 'Restore 10% of damage dealt as health for this unit.' },
  { name: 'Jade', effect: 'Expose', color: 0x24ebae, detail: 'Mark enemies for 3 seconds. All attacks against them deal 20% more damage.' },
] as const;
export const supplies = enchantments.map((item, id) => ({
  ...item, region: Math.floor(id / 2), kind: (id % 2) as 0 | 1,
}));

// Only the actual trees and rock outcrops with a regional model count.
// The source stays fixed even when the workshop stands across the boundary.
const deposits = campaign ? SITES.map(({x, z}) => {
  const resource = deposit(x, z);
  if (resource !== 'wood' && resource !== 'stone') return null;
  const {side, amount} = climate(x, z);
  const plan = supplyPlans[side];
  if (resource === 'wood') return amount > .38 ? plan.wood : null;
  return amount > .48 ? plan.stone : null;
}) : [];

export function supplyAt(site: number): SupplyId | null {
  return deposits[site] ?? null;
}

// Echo the wood and stone silhouettes in the purse, with each region's palette.
const colors = [
  ['#425978', '#799ebe', '#d5fbff'], ['#415e9c', '#56b5df', '#cbf4ff'],
  ['#57322a', '#9e4831', '#ffad60'], ['#423948', '#725363', '#ff8a59'],
  ['#92451d', '#c48437', '#ffe4a3'], ['#ad5916', '#f1a12a', '#fff3ad'],
  ['#643a26', '#965a2c', '#b5df74'], ['#156053', '#29947a', '#98e5ad'],
];
export function supplyIcon(id: SupplyId) {
  const [base, mid, light] = colors[id];
  const shape = supplies[id].kind === 0
    ? `<path fill="${base}" d="m3 12 10-10q8-1 9 9L11 21Z"/><path fill="${mid}" d="m3 12 10-10 5 1L7 15Z"/><circle fill="${light}" stroke="${base}" cx="7" cy="16" r="5"/><circle fill="${mid}" cx="7" cy="16" r="2.4"/>`
    : `<path fill="${base}" d="M1 15 7 5l9-2 7 12-6 5H6Z"/><path fill="${light}" d="m1 15 6-10 9-2-5 10Z"/><path fill="${mid}" d="m11 13 5-10 7 12Z"/>`;
  return `<svg class="supply-icon" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">${shape}</svg>`;
}
