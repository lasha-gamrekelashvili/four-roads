import { climate } from './climate.ts';
import { width } from './grade.ts';
import { LANES, TILE, distToRoad, mulberry32, springX } from './map.ts';
import { valleyLand, valleyCols, valleyRows } from './valley.ts';
import { scenerySeed } from './world.ts';

type P = [number, number, number];
type RimPoint = { x: number; z: number; side: number; width: number };

// Trace exposed tile edges clockwise. Keep this inner seam exact, then
// smooth the outer bands independently to round off the headlands.
function contour() {
  type Edge = { x: number; z: number; next: number };
  const edge = new Map<number, Edge>();
  const key = (x: number, z: number) => x + z * 64;
  for (let i = -(valleyCols-1)/2; i < valleyCols/2; i++) {
    for (let j = -(valleyRows-1)/2; j < valleyRows/2; j++) {
      if (!valleyLand(i,j)) continue;
      for (const [dx,dz] of [[0,-1],[1,0],[0,1],[-1,0]]) {
        if (valleyLand(i+dx,j+dz)) continue;
        const u = i + (dx+dz)/2, v = j + (dz-dx)/2;
        edge.set(key(u,v), {x: u*TILE, z: v*TILE, next: key(u-dz,v+dx)});
      }
    }
  }
  const loop: Edge[] = [];
  let point = edge.values().next().value!;
  for (let i = 0; i < edge.size; i++) {
    loop.push(point);
    point = edge.get(point.next)!;
  }
  return loop;
}

let cached: P[][] | undefined;
export function coastalRings() {
  if (cached) return cached;
  const rings: P[][] = [], rand = mulberry32(scenerySeed);
  const loop = contour();
  for (let n = 0; n < loop.length; n++) {
    const {x,z} = loop[n];
    const outlet = Math.abs(x) === width/2 && Math.abs(z) <= 1.51;
    const near = Math.min(...LANES.map(({pts}) => Math.hypot(x-pts[0][0], z-pts[0][1])));
    const at = (d: number) => loop[(n + d + loop.length) % loop.length];
    const point = (r: number, y: number): P => {
      if (outlet) return [x + Math.sign(x) * r, y, z];
      return [u + r * nx, y, v + r * nz];
    };
    let u = 0, v = 0;
    for (let d = -3; d <= 3; d++) {
      u += at(d).x * (4-Math.abs(d)) / 16;
      v += at(d).z * (4-Math.abs(d)) / 16;
    }
    const dx = at(3).x - at(-3).x, dz = at(3).z - at(-3).z;
    const nx = .72 * dz / Math.hypot(dx,dz) + .28 * x / Math.hypot(x,z);
    const nz = -.72 * dx / Math.hypot(dx,dz) + .28 * z / Math.hypot(x,z);
    const r = outlet ? 3.55 : 4.05 + 1.15*Math.sin(x*.19 + z*.27) + .52*Math.cos(x*.13-z*.18) + rand()*.57 + 4*Math.max(0,1-near/9);
    const beach = outlet ? 3.65 : r + 2.3 + 1.8*(1 + Math.cos(x*.27 - z*.13));
    rings.push([
      [x, outlet ? -1.25 : 0, z], point(r, outlet ? -1.25 : 0),
      point(r+.09, outlet ? -1.4 : -.31), point(r-.24, -1.7-rand()),
      point(r+.15, -2.94), point(r+.63, -5.18), point(beach-.58, -5.32),
      point(beach, -5.305), point(beach+.38, -5.35),
    ]);
  }
  cached = rings;
  return rings;
}

// Measure both sides of the grassy ledge, including the segments around a
// bend. Keep roots on level ground and beyond the last construction plot.
function clearance(rings: P[][], band: number, x: number, z: number) {
  let best = Infinity;
  for (let i=0; i<rings.length; i++) {
    const [a,,b] = rings[i][band], [c,,d] = rings[(i+1)%rings.length][band];
    const dx=c-a, dz=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz || 1)));
    best=Math.min(best,(x-a-dx*t)**2 + (z-b-dz*t)**2);
  }
  return Math.sqrt(best);
}

let anchors: RimPoint[] | undefined;
export function rimPoints(): RimPoint[] {
  if (anchors) return anchors;
  const rings = coastalRings(), points: RimPoint[] = [];
  for (let i=0; i<rings.length; i++) {
    const [a,b] = rings[i], [c,d] = rings[(i+1)%rings.length];
    const x=(a[0]+b[0]+c[0]+d[0])/4, z=(a[2]+b[2]+c[2]+d[2])/4;
    if (distToRoad(x,z)<8 || (Math.abs(x)>springX-6 && Math.abs(z)<6)) continue;
    if (valleyLand(Math.round(x/TILE),Math.round(z/TILE))) continue;
    const width=Math.min(clearance(rings,0,x,z),clearance(rings,1,x,z))-.08;
    if (width<.75 || points.some(p=>(p.x-x)**2+(p.z-z)**2 < 2.12**2)) continue;
    points.push({x,z,width,side:climate(x,z).side});
  }
  return anchors=points;
}
