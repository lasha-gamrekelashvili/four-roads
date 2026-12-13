// Deterministic survey data. All public positions are in world units.
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const campaign = params.has('kingdom');
export const seed = (params.get('kingdom') || 'Valoria').slice(0, 28);
export const realmName = (params.get('name')?.trim() || 'Valoria').slice(0, 24);
export const size = params.get('size');
export const cols = size === 'small' ? 45 : size === 'large' ? 57 : 49;
export const rows = size === 'small' ? 31 : size === 'large' ? 39 : 35;
export const terrain = params.get('terrain');
export const expedition = params.get('party');
export const difficulty = params.get('difficulty') === 'hard' ? 1.32 : params.get('difficulty') === 'easy' ? 0.78 : 1;
export const forests = params.get('forest') === 'dense' ? 0.18 : params.get('forest') === 'light' ? -0.15 : 0;
export const resources = params.get('resources') === 'rich' ? 1.4 : params.get('resources') === 'scarce' ? 0.75 : 1;
export const rivers = params.get('rivers') === 'dry' ? 0 : params.get('rivers') === 'many' ? 2 : 1;
const X = (cols - 1) / 2,
  Z = (rows - 1) / 2;
export const seedNumber = Array.from(seed).reduce((v, c) => Math.imul(v ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
export function noise(i: number, j: number, salt = 0) {
  let n = seedNumber ^ Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(salt, 1136930381);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const eastLimit = (X - 11) * 3,
  southLimit = (Z - 10) * 3;
export function validSite(x: number, z: number) {
  return x % 3 === 0 && z % 3 === 0 && Math.abs(x) <= eastLimit && Math.abs(z) <= southLimit && !wet(x, z);
}
export const kx = campaign ? Number(params.get('x')) : 0,
  kz = campaign ? Number(params.get('z')) : 0;
export const survey = campaign && (!params.has('x') || !params.has('z') || !validSite(kx, kz));
export const founded = campaign && !survey;
export function distance(x: number, z: number) {
  return Math.max(Math.abs(x - (founded ? kx : 0)), Math.abs(z - (founded ? kz : 0)));
}
export type XY = readonly [number, number];
export const directions: XY[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
// Streams meander through the interior. The short coastal waterfalls remain at the headlands.
export function wet(x: number, z: number) {
  if (!campaign || Math.abs(z) >= (Z - 1) * 3 || Math.abs(x) >= (X - 6) * 3) return false;
  for (let r = 0; r < rivers; r++) {
    const j = z / 3,
      phase = noise(1, r, 4) * 6.28;
    const channel = (j: number) =>
      (r === 0 ? -1 : 1) * (6 + Math.round(3 * Math.sin(phase + j * 0.23) + 1.6 * Math.sin(phase + j * 0.41)));
    const cx = channel(j),
      prev = channel(j - 1);
    if ((x / 3 - cx) * (x / 3 - prev) <= 0 || (Math.abs(x / 3 - cx) === 1 && noise(cx, j, 23) > 0.65)) return true;
  }
  return false;
}
export function hill(x: number, z: number) {
  const i = x / 3,
    j = z / 3;
  if (Math.abs(i) > X - 6 || Math.abs(j) >= Z - 1 || wet(x, z)) return 0;
  const f =
    Math.sin(i * 0.43 + noise(3, 2) * 6) +
    Math.cos(j * 0.51 + noise(9, 7) * 6) +
    0.72 * Math.sin(0.29 * i + 0.41 * j + noise(4, 9) * 6) +
    noise(i, j) * 0.63;
  const a = f + (terrain === 'ridge' ? 0.65 : terrain === 'plain' ? -0.65 : 0);
  return a > 2.42 ? 2 : a > 1.25 ? 1 : 0;
}
export function deposit(x: number, z: number) {
  const i = x / 3,
    j = z / 3;
  const h = hill(x, z),
    r = noise(i, j, 5);
  if (wet(x, z)) return 'water';
  if (r < 0.067 + h * 0.13) return 'stone';
  const grove = (Math.sin(i * 0.66 + noise(4, 1) * 6) + Math.sin(j * 0.71 + noise(4, 2) * 6)) * 0.13;
  if (r + grove < 0.44 + forests + h * 0.07) return 'wood';
  return 'food';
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
    rate((Math.abs(x) / eastLimit + Math.abs(z) / southLimit) * 2.6),
  ];
}
const portalX = (s: number) => {
  const x = Math.round((noise(s, 0, 17) * 2 - 1) * (X - 8)) * 3;
  return Math.abs(x - (s === 1 ? -23 : 23)) < 10 ? -x : x;
};
export const mouths: XY[] = [
  [portalX(1), -(Z + 0.5) * 3],
  [(X + 0.5) * 3, noise(4, 1) > 0.5 ? 12 : -12],
  [portalX(2), (Z + 0.5) * 3],
  [-(X + 0.5) * 3, noise(6, 3) > 0.5 ? 12 : -12],
];
// Pick the least expensive dogleg through the landscape. Separate approach corridors
// guarantee that the four roads cannot intersect outside the keep or trap a gate.
export function routes(cx: number, cz: number): XY[][] {
  return mouths.map(([a, b], side) => {
    const vertical = side % 2 === 0,
      sign = side === 0 || side === 3 ? -1 : 1;
    const [start, end, along, target] = vertical ? [b, cz, a, cx] : [a, cx, b, cz];
    const point = (u: number, v: number): XY => (vertical ? [v, u] : [u, v]);
    let best = Infinity,
      result: XY[] = [];
    const first = vertical ? Z - 2 : X - 6;
    for (let n = first; n >= (sign * end) / 3 + (vertical ? 8 : 5); n--) {
      const turn = n * 3 * sign;
      // Horizontal roads must round the headland before turning inland.
      if (!vertical && n !== X - 6 && Math.abs(along - target) > 15) continue;
      const path = [point(start, along), point(turn, along), point(turn, target), point(end, target)];
      let score = noise(n, side, 39) * 5;
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1],
          [u, v] = path[i],
          len = Math.hypot(x - u, z - v);
        for (let t = i === 1 ? 1.5 : 0; t < len; t += 3) {
          const px = x + Math.sign(u - x) * t,
            pz = z + Math.sign(v - z) * t;
          score += hill(px, pz) * 1.4 + (wet(px, pz) ? 2 : 0.2);
        }
      }
      if (score < best) {
        best = score;
        result = along === target ? [point(start, along), point(end, target)] : path;
      }
    }
    return result;
  });
}
