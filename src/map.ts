import {campaign, survey, founded, kx,kz, cols,rows, routes, directions,distance, wet} from './world.ts';
// The map is a grid of square tiles. Four roads run along it into the chosen keep.
// Classic uses the original roads and a fixed central ring of walls.
// Units are world units. x runs west to east, z runs north to south.

/** Size of one tile. Roads and the wall are exactly one tile wide. */
export const TILE = 3;
/** Map size in tiles. Odd numbers, so the keep sits on the middle tile. */
const COLS = campaign?cols:49;
const ROWS = campaign?rows:29;
export const MAP_W = COLS * TILE;
export const MAP_H = ROWS * TILE;
// The springs, their rocky banks and the four coastal ridges are scenery.
export const springX = MAP_W / 2 - 10.5;
export const streamBridgeX = springX + 5;
export const ROAD_W = TILE;
export const KEEP_RADIUS = 3;
/** Height of the walkway on the wall. Towers on the wall stand on this. */
export const WALL_H = 2;
/** Distance from the keep to the middle of the inner wall. */
export const RING = 4 * TILE;

export type Pt = readonly [number, number];

export interface Lane {
  name: string;
  pts: Pt[];
  /** Distance from the entrance to each point. */
  cum: number[];
  len: number;
}

function lane(name: string, pts: Pt[]): Lane {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { name, pts, cum, len: cum[cum.length - 1] };
}

// Road corners must sit on tile centres, which are multiples of TILE.
const west: Pt[] = [[-MAP_W / 2, -12], [-36, -12], [-36, 9], [-21, 9], [-21, 0], [0, 0]];
const north: Pt[] = [[27, -MAP_H / 2], [27, -36], [12, -36], [12, -27], [-12, -27], [-12, -21], [0, -21], [0, 0]];
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, z]) => [-x, -z] as const);

export const centerX=founded?kx:0, centerZ=founded?kz:0;
export const LANES: Lane[] = campaign ? routes(centerX,centerZ).map((pts,i)=>lane(['North','East','South','West'][i],pts)) : [
  lane('North', north),
  lane('East', mirror(west)),
  lane('South', mirror(north)),
  lane('West', west),
];

/** Where each road passes through the inner wall, in the same order as LANES. */
export const GATES: Pt[] = directions.map(([dx,dz])=>[centerX+dx*RING,centerZ+dz*RING]);
export function streamAt(x:number,z:number){
 return wet(x,z) && (survey || distance(x,z)>22);
}
// Road vertices lie exactly on tile boundaries. Either adjacent stream tile
// can own a bridge there. Sample both sides across the road's width.
export function bridgeVertex(x:number,z:number){
 for(const dx of [-.01,.01])for(const dz of [-.01,.01])
  if(spanAt(Math.round((x+dx)/TILE)*TILE,Math.round((z+dz)/TILE)*TILE))return true;
 return false;
}
export function spanAt(x:number,z:number){
 return campaign?streamAt(x,z)&&distToRoad(x,z)<TILE/2:
 (Math.abs(x)===36&&Math.abs(z)<=3)||(Math.abs(z)===27&&Math.abs(x)<=3);
}

/** A tile you can build on: open ground, a piece of the wall, or a corner of the wall. */
export interface Site {
  x: number;
  z: number;
  kind: 'ground' | 'corner' | 'wall';
  /** For wall tiles: the road whose gate is on this side. Otherwise -1. */
  side: number;
  /** Direction that points away from the keep. */
  out: number;
}

/** Shortest distance from a point to any road centre line. */
export function distToRoad(x: number, z: number): number {
  let best = Infinity;
  for (const l of LANES) {
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1];
      const [bx, bz] = l.pts[i];
      const dx = bx - ax, dz = bz - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  }
  return best;
}

function siteFor(x: number, z: number): Site | null {
  const ax = Math.abs(x), az = Math.abs(z);
  if (!campaign && Math.max(ax, az) === RING) {
    if (ax === az) return { x, z, kind: 'corner', side: -1, out: Math.atan2(x, z) };
    const side = az === RING ? (z < 0 ? 0 : 2) : x > 0 ? 1 : 3;
    // A gatehouse takes up three tiles.
    if (Math.min(ax, az) <= TILE) return null;
    return { x, z, kind: 'wall', side, out: Math.atan2(GATES[side][0], GATES[side][1]) };
  }
  if (!survey && distance(x,z) <= TILE) return null; // the keep
  if (!survey && distToRoad(x, z) < TILE) return null;
  if (streamAt(x,z)) return null;
  if (ax >= springX - TILE && az <= TILE) return null;
  if (ax >= springX - TILE && az >= 18 && az <= 30) return null;
  if (LANES.some(({pts}) => Math.hypot(x - pts[0][0], z - pts[0][1]) < 5)) return null;
  return { x, z, kind: 'ground', side: -1, out: Math.atan2(x-centerX, z-centerZ) };
}

/** Every tile you can build on. */
export const SITES: Site[] = [];
const byTile = new Map<string, number>();
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const x = (c - (COLS - 1) / 2) * TILE, z = (r - (ROWS - 1) / 2) * TILE;
    const s = siteFor(x, z);
    if (!s) continue;
    byTile.set(`${x},${z}`, SITES.length);
    SITES.push(s);
  }
}

/** The buildable tile under a point, or null on roads, the keep and off the map. */
export function siteAt(x: number, z: number): number | null {
  // Adding 0 turns -0 into 0, so the key always matches.
  return byTile.get(`${Math.round(x / TILE) * TILE + 0},${Math.round(z / TILE) * TILE + 0}`) ?? null;
}

export interface Pose { x: number; z: number; heading: number }

/** Position on a road after walking `d` units from its entrance. */
export function poseAt(l: Lane, d: number, out: Pose): Pose {
  let i = 1;
  while (i < l.cum.length - 1 && d > l.cum[i]) i++;
  const [ax, az] = l.pts[i - 1];
  const [bx, bz] = l.pts[i];
  const seg = l.cum[i] - l.cum[i - 1];
  const t = Math.min(1, Math.max(0, (d - l.cum[i - 1]) / seg));
  out.x = ax + (bx - ax) * t;
  out.z = az + (bz - az) * t;
  out.heading = Math.atan2(bx - ax, bz - az);
  return out;
}

export function mulberry32(seed: number) {
  const random = () => {
    const a = random.state = (random.state + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  random.state=seed>>>0;
  return random;
}
