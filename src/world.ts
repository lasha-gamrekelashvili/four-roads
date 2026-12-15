import { valleyDeposit, valleyHill, valleyWater } from './valley.ts';

// Only the title screen and a running kingdom have distinct views.
export const campaign = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).has('kingdom');
export const realmName = 'Valoria';
export const scenerySeed = 0xc22ee33b;

export function noise(i: number, j: number, salt = 0) {
  let n = scenerySeed ^ Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(salt, 1136930381);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function distance(x: number, z: number) {
  return Math.max(Math.abs(x), Math.abs(z));
}
export type XY = readonly [number, number];
export const directions: XY[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
// Public positions are world units. The valley layout uses tile coordinates.
export function wet(x: number, z: number) {
  return campaign && valleyWater(x / 3, z / 3);
}
export function hill(x: number, z: number) {
  return valleyHill(x / 3, z / 3);
}
export function deposit(x: number, z: number) {
  return valleyDeposit(x / 3, z / 3);
}
export function ratings(x: number, z: number) {
  let wood = 0,
    stone = 0,
    food = 0;
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const px = x + i * 3,
        pz = z + j * 3;
      if (Math.min(Math.abs(i), Math.abs(j)) < 1 || Math.max(Math.abs(i), Math.abs(j)) <= 1) continue;
      const d = deposit(px, pz);
      if (d === 'wood') wood++;
      else if (d === 'stone') stone++;
      else if (d === 'food') food++;
    }
  const rate = (a: number) => Math.min(5, 1 + Math.floor(a));
  return [
    rate(wood / 9),
    rate(stone / 3),
    rate(food / 14),
  ];
}
