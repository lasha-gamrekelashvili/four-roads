import { LANES, OUTER, TILE, poseAt, siteAt } from './map.ts';
import { groundY, roadY } from './grade.ts';
import { campaign } from './world.ts';

export const gateCost = [22, 10] as const;

// A lane belongs to its portal even where it turns across another side of
// the island. Offset is measured along the route from the keep, d from spawn.
export interface GatePlot {
  index: number;
  lane: number;
  offset: number;
  d: number;
  x: number;
  z: number;
  turn: number;
  steep: boolean;
  wings: number[];
}

export const roadPlots: GatePlot[] = [];
const byTile = new Map<number, GatePlot>();
const tileKey = (x: number, z: number) => Math.round(x / TILE) + 64 * Math.round(z / TILE);
export const gatePlotAt = (x: number, z: number) => byTile.get(tileKey(x, z));

export const lanePlots = LANES.map((road, lane) => {
  const plots = new Map<number, GatePlot>();
  if (!campaign) return plots;
  // Leave the keep footprint and the portal mouth clear.
  for (let offset = 2 * TILE; road.len - offset >= 1.5 * TILE; offset += TILE) {
    const center = road.len - offset;
    const bend = road.cum.includes(center);
    // At a bend, put the arch on the incoming part of the tile so the
    // path turns behind the door. Buildings and units use this same pose.
    const d = center - (bend ? 0.9 : 0);
    const { x, z, heading } = poseAt(road, d, { x: 0, z: 0, heading: 0 });
    const dx = -Math.round(Math.sin(heading)),
      dz = -Math.round(Math.cos(heading));
    const turn = Math.atan2(dx, dz);
    const wings: number[] = [];
    let steep = false;
    if (!bend) {
      for (const side of [-TILE, TILE]) {
        const u = x + dz * side,
          v = z - dx * side;
        const site = siteAt(u, v);
        if (site !== null) wings.push(site);
        if (groundY(u, v) > roadY(x, z) + 1.25) steep = true;
      }
    }
    const plot = { index: roadPlots.length, lane, offset, d, x, z, turn, steep, wings: wings.length === 2 ? wings : [] };
    plots.set(offset, plot);
    byTile.set(tileKey(x, z), plot);
    roadPlots.push(plot);
  }
  return plots;
});

// Each side includes its two corners. Overlapping walls are only paid for once.
export const outerSides = campaign ? lanePlots.map((plots, lane) => {
  const plot = plots.get(OUTER)!;
  const sites: number[] = [];
  for (let u = -OUTER; u <= OUTER; u += TILE) {
    if (Math.abs(u) <= TILE) continue;
    const index = lane % 2 ? siteAt(plot.x, u) : siteAt(u, plot.z);
    if (index == null) throw Error('Outer wall crosses a road or water.');
    sites.push(index);
  }
  return { plot, sites };
}) : [];
