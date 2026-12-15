// All landmarks and road bends are in tiles relative to the keep.
export const valleyCols = 63, valleyRows = 49;
export const outerRadius = 8;
// A full tile of level grass outside the starting battlements.
const castleVerge = 6;
type Point = readonly [number, number];
const roads: Point[][] = [
  [[7, -valleyRows / 2], [7, -16], [2, -16], [2, -14], [-5, -14], [-5, -10], [0, -10], [0, 0]],
  [[valleyCols / 2, 4], [21, 4], [21, -3], [19, -3], [19, -7], [12, -7], [12, 0], [0, 0]],
  [[-11, valleyRows / 2], [-11, 15], [-3, 15], [-3, 17], [5, 17], [5, 11], [0, 11], [0, 0]],
  [[-valleyCols / 2, -4], [-20, -4], [-20, 2], [-18, 2], [-18, 6], [-11, 6], [-11, 0], [0, 0]],
];
export const valleyRoads = roads.map(path => path.map(([x, z]) => [x * 3, z * 3] as const));

// A clear shoulder on either side of the roads keeps every bend playable.
const key = (x: number, z: number) => x + z * 128;
const clear = new Set<number>();
for (const path of roads) {
  for (let n = 1; n < path.length; n++) {
    const [x, z] = path[n - 1], [u, v] = path[n];
    for (let i = Math.ceil(Math.min(x, u)) - 1; i <= Math.max(x, u) + 1; i++)
      for (let j = Math.ceil(Math.min(z, v)) - 1; j <= Math.max(z, v) + 1; j++)
        clear.add(key(i, j));
  }
}

// Keep the four approaches on headlands, with deep bays on either side.
// The coastline, minimap and build mask all use this footprint.
export function valleyLand(i: number, j: number) {
  if (Math.abs(i) >= valleyCols / 2 || Math.abs(j) >= valleyRows / 2) return false;
  if (Math.hypot(i-25,j+5)<4.3 || Math.hypot(i+25,j-4)<3.6) return true;
  if (Math.hypot(i+16,j-18) < 4 || Math.hypot(i-12,j+19) < 3.8) return true;
  if (clear.has(key(i, j)) || (Math.abs(j) <= 2 && Math.abs(i) > 20)) return true;
  const x = (i + .7) / 31, z = (j - .7) / 24;
  const shore = .095 * Math.sin(i * .46 + j * .24) + .07 * Math.cos(j * .68 - i * .17);
  if (Math.abs(i - 7) <= 3 && j < -16 || Math.abs(i + 11) <= 3 && j > 15) return true;
  if ((i < -25 && j >= -7 && j <= 0) || (i > 25 && j >= 0 && j <= 7)) return true;
  return Math.abs(x) ** 2.65 + Math.abs(z) ** 2.65 < .96 + shore
    && Math.hypot((i + 3) * .72, j + 26) > 5.2
    && Math.hypot((i - 19) * .86, j - 23) > 6
    && Math.hypot(i + 32, (j - 9) * .86) > 6;
}

// A chain of glacial lakes. Sweep a brush along each stream so bends can
// follow the valleys diagonally while the bridge landings stay straight.
const water = new Set<number>();
function pool(x: number, z: number, rx: number, rz: number) {
  for (let i = Math.ceil(x-rx); i <= x+rx; i++) for (let j = Math.ceil(z-rz); j <= z+rz; j++)
    if (((i-x)/rx)**2 + ((j-z)/rz)**2 <= 1 && valleyLand(i,j)) water.add(key(i,j));
}
function brook(path: Point[]) {
  for (let k = 1; k < path.length; k++) {
    const [x,z] = path[k-1], [u,v] = path[k];
    const steps = Math.ceil(Math.hypot(u-x,v-z) * 3);
    for (let t=0; t<=steps; t++) pool(x+(u-x)*t/steps,z+(v-z)*t/steps,.85,.85);
  }
}
pool(-13.6,-3.6,4.6,3.9);
pool(-11.7,-6,2.8,2.6);
pool(-16.7,-7,2.3,2.1);
brook([[-18,-13],[-16,-10],[-17,-7],[-15,-5],[-13,1],[-14,4],[-14,7],[-16,10],[-15,13]]);
pool(-18,-12,2.1,2.3);
brook([[-18,-12],[-21,-14],[-24,-12],[-25,-9]]);
pool(-24,-10,2.3,1.9);
pool(1,-19,2.4,1.48);
pool(-15.7,13,3.4,2.25);
brook([[12,-15],[13,-12],[15,-10],[15,-5],[17,-2],[16,2],[13,6],[14,9],[11,14]]);
pool(12,-14,2.8,2.6);
pool(16,1,2.7,2.1);
pool(10.8,14.8,3.4,2.2);
pool(9.6,12.5,2,2.1);
pool(-5.6,10.7,3.3,1.7);
pool(-8,11.8,1.7,1.5);
water.delete(key(-15,-4));
export function valleyWater(i: number, j: number) {
  return water.has(key(i,j)) && !valleyRock(i,j);
}

// Centre, footprint radii in tiles, summit above the lowlands in world units.
// The high skyline is to the north. Low spurs leave the foreground open.
export const caldera = [25,-5,3,2.85,13.5] as const;
export const mesas = [[-16.6,18.4,2.6,2.5,8.2], [-5,21,2.3,1.9,5.8]] as const;
export const peaks = [
  [-11.8,-13.4,4.1,4.6,25], [-14.5,-10.8,2.3,2.5,14],
  [-8.8,-11.8,2,2.9,16], [-14,-15.4,2.5,2.1,18],
  [4.9,-10.9,3,2.2,13], [7.7,-11.4,1.9,2.8,17],
  [17.8,-12,3.6,3.2,20], [20.8,-10.2,2.2,2.4,11],
  [-5,-18.6,2.5,2.15,12], [12.9,-19.4,2.95,2.45,16],
  [-25,3.9,2.7,2.1,8.2], [-21,-15,2.85,2.45,11],
  [-20.2,9.8,2.1,2.3,11], [-19,11.2,2.1,2.6,8],
  [19.6,9.7,3.7,2.7,10], [16.8,11,1.9,1.8,6],
] as const;
const outcrops = [...peaks,caldera,...mesas];
export function valleyRock(i: number, j: number) {
  return outcrops.some(([x,z,rx,rz]) => ((i-x)/(rx+.28))**2 + ((j-z)/(rz+.28))**2 < 1);
}

export function valleyHill(i: number, j: number) {
  if (!valleyLand(i,j) || valleyWater(i,j)) return 0;
  const x = Math.abs(i), z = Math.abs(j), d = Math.max(x,z);
  // Both fortifications sit on a single high shelf. Let rocky knolls rise
  // between them, keeping the foundations and all gate approaches level.
  if (d <= outerRadius) {
    if (d > castleVerge && d < outerRadius && (Math.hypot(i+6.6,j+4.8)<1.8 || Math.hypot(i-5.2,j-6.7)<1.48)) return 3;
    return 2;
  }
  // A continuous grade per pass keeps the stair runs together, with
  // low, level bridgeheads and room for gatehouses on either bank.
  if (clear.has(key(i,j))) {
    if (j <= -9) return j >= -12 ? 2 : j >= -17 ? 1 : 0;
    if (j >= 10) {
      if (i <= -10 || i >= 5 || (j >= 15 && i >= 0)) return 0;
      return j <= 10 && x <= 1 ? 2 : 1;
    }
    if (i >= 9) return i <= 10 ? 2 : i <= 13 && j >= -3 ? 1 : 0;
    if (i <= -9) return i === -9 ? 2 : i >= -12 ? 1 : 0;
    return 2;
  }
  if (x >= 31 || z >= 24 || (x >= 26 && z <= 1) || !valleyLand(i-1,j) || !valleyLand(i+1,j)
      || !valleyLand(i,j-1) || !valleyLand(i,j+1)) return 0;

  const noise = .45 * Math.sin(i * 1.39 + j * .89) + .32 * Math.cos(j * 2.13 - i * .52);
  const ridge = (a: number, b: number, rx: number, rz: number, h: number) =>
    h * (1 - Math.hypot((i-a)/rx, (j-b)/rz)) + noise;
  const relief = Math.max(
    // Offset shelves give the expanded flanks a silhouette of their own.
    // Leave a flat strip along the coastal edge for the grass seam.
    ridge(-28,-8,3.2,3.4,2.5), ridge(-26,-10,4,2.4,2.2),
    ridge(-15,-20,4.7,3.4,2.9), ridge(1,-21,4.8,2.2,2),
    ridge(22,-14,4.5,3.6,2.6), ridge(26,-10,3.3,2.6,2.6),
    ridge(28,7,3.3,2.7,2.2), ridge(24,14,4.9,3.1,2.4),
    ridge(15,17,4,2.7,2.3), ridge(7,21,5.4,2.4,2.3),
    ridge(-1,21,3.2,2.5,1.6), ridge(-20,19,4.4,2.9,1.9),
    ridge(-22,15,4.6,2.55,2.4), ridge(-24,12,3.3,2.7,1.8),
    ridge(-5,-18,8,4.8,3), ridge(13,-19,6.4,4.6,4),
    ridge(-24,4,6,4,3), ridge(-20,-15,7,5,3), ridge(-16,18,6,4,2),
    ridge(25,-5,5.6,4.7,2.8), ridge(25,9,5,4,2.6), ridge(-5,21,5,4,2),
    ridge(-11,-12.8,8,7.8,6), ridge(-15,-10,6.1,4,4),
    ridge(5,-11,7.6,6.8,5), ridge(18,-12,8,7,5),
    ridge(-20,10,7,6,4), ridge(19,10,7.3,5.2,4),
    ridge(-8,4,5.7,6.2,3.7), ridge(8,7.8,5.5,5.6,3.7),
    ridge(1,6,8,9,3.7), ridge(-2,-6,6,9,3.8), ridge(8,-2,6,7,3.8),
    ridge(-5,14,6.8,4.7,2.6), ridge(-21,-9,5.4,4.7,3.4),
  );
  return Math.max(0, Math.min(4, Math.round(relief)));
}

// Some small woods inside the second wall and larger stands by the water.
const groves = [
  [-27,1,2.9], [-25,-12,3.1], [-21,-7,2.3], [-24,7,2.1], [-22,11,2.2],
  [-12,-19,3.4], [-3,-18,2.5], [4,-20,2.5], [11,-18,3.6], [16,-16,3.4],
  [-21,-10,3.2], [-9,-12,4.2], [-9,-17,2.7], [5,-11,2.4], [19,-13,4.1],
  [-22,2,3.6], [-7,-5,1.85], [8,5,2.2], [24,-3,3.2], [-5,7,1.75],
  [-19,9,3.3], [-12,10,2.3], [1,18,2.45], [7,12,2.6], [20,12,4.3],
  [10,-3,1.8], [-2,-8,1.6], [-15,-9,3.2], [-10,9,1.8], [13,-10,2.1],
  [-7,4,1.36], [-15,16,2.2], [9,-5,2.1], [3,-9,1.9], [-6,-16,1.9],
  [8,18,2.6], [-1,13,1.65], [24,8,2.6], [-24,-7,2.4], [-19,-2,1.6],
];

// Keep the displaced timber and stone in the nearby groves.
const vergeTrees = new Set([key(-6,-7), key(-9,-5), key(-7,-3), key(-9,4), key(-6,9), key(7,6)]);
const vergeStone = new Set([key(-9,-4), key(-7,3), key(6,7)]);

export function valleyDeposit(i: number, j: number) {
  if (!valleyLand(i,j) || valleyWater(i,j)) return 'water';
  const x = Math.abs(i), z = Math.abs(j);
  if (Math.max(x,z) < 5) {
    // Stagger the stone patches along the courtyard edges.
    if ((i === 4 && j === -4) || (i === -3 && j === 4)) return 'food';
    if ((i === 3 && j === -2) || (i === -4 && j === 2)) return 'stone';
    if (x >= 3 && z >= 3) return i * j > 0 ? 'wood' : 'stone';
    if (x === 4 && z === 2 && i * j > 0) return 'wood';
    return 'food';
  }
  if (i === -15 && j === -4) return 'wood';
  if (clear.has(key(i,j)) || Math.max(x,z) <= castleVerge) return 'food';
  if (vergeTrees.has(key(i,j))) return 'wood';
  if (vergeStone.has(key(i,j))) return 'stone';
  const fringe = .45 * Math.sin(i * 3.4 + j * 5.2);
  for (const [a,b,r] of groves)
    if (Math.hypot(i-a,j-b) < r + fringe)
      return (i * 7 + j * 3) % 6 === 0 ? 'stone' : 'wood';
  return Math.max(x,z) > 9 && valleyHill(i,j) && (i*3+j)%8 === 0 ? 'stone' : 'food';
}
