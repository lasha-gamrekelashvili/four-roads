import * as T from 'three';
import { SITES, TILE, centerX, centerZ, distToRoad, MAP_W, MAP_H, siteAt, streamAt } from './map.ts';
import { directions, distance } from './world.ts';
import { groundY, keepY, lowland, roadY } from './grade.ts';
import { gatePlotAt } from './gate-plots.ts';
import { villageKinds } from './realm.ts';
import type { Sim } from './sim.ts';
import { Footpaths } from './footpaths.ts';

export type Stop = { x: number; z: number; y: number; water: boolean; road: boolean };
type Link = { p: Stop; prev?: Link; cost: number };
const key = (x: number, z: number) => x + z * 256;
const tile = (x: number) => Math.round(x / TILE) * TILE;

// One lane along each edge of a plot. Streets can meet at a corner or run
// between two houses without going through the middle of either building.
const points = new Map<number, Stop>();
function point(x: number, z: number): Stop {
  const id = key(x, z);
  const cached = points.get(id);
  if (cached) return cached;
  const u = tile(x),
    v = tile(z);
  const road = distToRoad(x, z) <= 1.1;
  const water = !road && streamAt(u, v);
  const p = { x, z, water, road, y: road ? roadY(x, z) : water ? lowland : groundY(u, v) };
  points.set(id, p);
  return p;
}

export function streetPlan(sim: Sim) {
  const r = sim.realm!;
  const streets = new Map<Stop, Stop>();
  const paths = new Map<number, Stop[]>();
  // Replay village plots in build order so previews match finished streets.
  const buildings = r.buildings.filter((b) => villageKinds.includes(b.kind)).map((b) => b.site);
  const busy = new Set([...r.buildings.filter((b) => !villageKinds.includes(b.kind)).map((b) => b.site), ...sim.towers.map((t) => t.spot)]);
  const paved = new Set<number>();
  const stretches: [Stop, Stop][] = [];
  const segment = (p: Stop, q: Stop) => key(Math.min(p.x, q.x), Math.min(p.z, q.z)) * 2 + Number(p.x === q.x);
  function pave(p: Stop, q: Stop) {
    const id = segment(p, q);
    if (!paved.has(id)) {
      paved.add(id);
      stretches.push([p, q]);
    }
  }
  const door = (site: number) => point(SITES[site].x, SITES[site].z + 1);
  // First connect each yard to a street. For deliveries, follow those
  // streets all the way to a keep entrance, or cut an alley to a stockhouse.
  function routeFrom(site: number, destination?: 'keep' | Stop): Stop[] {
    const start = door(site);
    const queue: Link[] = [{ p: start, cost: 0 }];
    const seen = new Map<Stop, number>([[start, 0]]);
    while (queue.length) {
      const link = queue.pop()!,
        { p, cost } = link;
      if (cost !== seen.get(p)) continue;
      const arrived = destination === 'keep' ? p.road && distance(p.x, p.z) <= 3
        : destination ? p === destination : streets.has(p) || p.road;
      if (arrived) {
        const route: Stop[] = [];
        for (let step: Link | undefined = link; step; step = step.prev) route.push(step.p);
        return route.reverse();
      }
      for (const [dx, dz] of directions) {
        const u = p.x + dx,
          v = p.z + dz;
        if (Math.abs(u) > MAP_W / 2 - 0.5 || Math.abs(v) > MAP_H / 2 - 0.5) continue;
        const q = point(u, v);
        if (!(u % TILE) && !(v % TILE) && !(destination && q.road)) continue;
        if (distance(u, v) < 3.5 && (!q.road || distance(u, v) < 3)) continue;
        const existing = (p.road && q.road) || paved.has(segment(p, q));
        if (destination === 'keep' && !existing) continue;
        const block = busy.has(siteAt(u, v) ?? -1);
        const turn = link.prev && link.prev.p.x !== u && link.prev.p.z !== v;
        const value = cost + (destination && !existing ? 2 : 1) + Math.abs(q.y - p.y) * 3
          + (block ? 12 : 0) + (turn ? 0.35 : 0) + (q.water ? 1.8 : 0);
        if ((seen.get(q) ?? Infinity) <= value) continue;
        seen.set(q, value);
        let lo = 0,
          hi = queue.length;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (queue[m].cost > value) lo = m + 1;
          else hi = m;
        }
        queue.splice(lo, 0, { p: q, cost: value, prev: link });
      }
    }
    return [];
  }
  function connect(site: number, preview = false) {
    const route = routeFrom(site);
    if (!preview) {
      for (let i = 1; i < route.length; i++) {
        streets.set(route[i - 1], route[i]);
        pave(route[i - 1], route[i]);
      }
      paths.set(site, route);
    }
    let next = streets.get(route[route.length - 1]);
    while (next) {
      route.push(next);
      next = streets.get(next);
    }
    return route;
  }
  for (const i of buildings) connect(i);
  // Join facing yards as well, so a tight block reads as a single district.
  for (const i of buildings) {
    const { x, z } = SITES[i];
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ]) {
      if (!paths.has(siteAt(x + 3 * dx, z + 3 * dz) ?? -1)) continue;
      if (dx) for (let j = 0; j < 3; j++) pave(point(x + j, z + 1), point(x + j + 1, z + 1));
      else {
        pave(point(x, z + 1), point(x, z + 2));
        for (let j = 1; j <= 3; j++) pave(point(x + 1, z + j), point(x + 1, z + j + 1));
        for (const j of [1, 4]) pave(point(x, z + j), point(x + 1, z + j));
      }
    }
  }
  const deliveries = new Map<number, Stop[]>();
  const trails = new Map<number, Stop[]>();
  const pickups = new Map<number, Stop[]>();
  function pineTrail(site: number, treeSite: number) {
    const tree = SITES[treeSite], from = SITES[site];
    const dx = from.x - tree.x, dz = from.z - tree.z;
    // Stop on the near side of the trunk, then retrace this path with the logs.
    const end = Math.abs(dx) > Math.abs(dz) ? point(tree.x + Math.sign(dx), tree.z)
      : point(tree.x, tree.z + Math.sign(dz));
    const trail = routeFrom(site, end);
    for (let i = 1; i < trail.length; i++) {
      if (!trail[i - 1].road || !trail[i].road) pave(trail[i - 1], trail[i]);
    }
    return trail;
  }
  for (const b of r.buildings) {
    if (b.kind >= 3) continue;
    const { destination } = r.delivery(b.site);
    const route = routeFrom(b.site, destination === null ? 'keep' : door(destination));
    for (let i = 1; i < route.length; i++) {
      if (!route[i - 1].road || !route[i].road) pave(route[i - 1], route[i]);
    }
    deliveries.set(b.site, route);
    if (b.logging && b.logging.tree !== b.site) trails.set(b.site, pineTrail(b.site, b.logging.tree));
    // The third load still leaves from the felled pine. The empty-handed
    // return journey can lead to a different tree.
    if (b.lastCut !== undefined && b.lastCut !== b.site && b.lastCut !== b.logging?.tree)
      pickups.set(b.site, pineTrail(b.site, b.lastCut));
  }
  return { paths, deliveries, trails, pickups, stretches, preview: (site: number) => connect(site, true) };
}

// Unassigned settlers travel along the shoulders of the four approach roads.
export function townWalks() {
  return directions.map(([dx, dz]) =>
    Array.from({ length: 6 }, (_, j) => point(centerX + dx * (4 + j) + dz, centerZ + dz * (4 + j) - dx)),
  );
}

// Batch stairs, bridge planks and lamp posts into one draw.
// Geometry is shared for the life of the village. Only instance buffers change.
const cube = new T.BoxGeometry();
const surface = new T.MeshLambertMaterial({ flatShading: true });
export function district(sim: Sim) {
  const { paths, deliveries, trails, pickups, stretches, preview } = streetPlan(sim);
  const blocks: { x: number; y: number; z: number; w: number; h: number; d: number; tint: number }[] = [];
  function block(x: number, y: number, z: number, w: number, h: number, d: number, tint: number) {
    blocks.push({ x, y, z, w, h, d, tint });
  }
  function support(x: number, z: number, y: number, size: number) {
    const depth = y - groundY(x, z);
    if (depth > 0.08) {
      block(x, y - depth / 2 - 0.1, z, size, depth + 0.2, size, 0xa595a1);
      block(x, y - 0.17, z, size + 0.06, 0.3, size + 0.06, 0xd7ccca);
    }
  }
  // The keep sits at the exact selected elevation, with footings only where
  // its own footprint projects over a lower terrace.
  for (const dx of [-1, 0, 1])
    for (const dz of [-1, 0, 1]) {
      const x = centerX + dx * 2.1,
        z = centerZ + dz * 2.1;
      support(x, z, keepY, 2.13);
    }
  for (const gate of sim.gates) {
    if (!sim.realm!.gates[gate.lane] || gate.compact) continue;
    for (const site of gatePlotAt(gate.x, gate.z)?.wings ?? []) {
      const { x, z } = SITES[site];
      support(x, z, roadY(gate.x, gate.z), 2.98);
    }
  }
  const piers = new Set([
    ...sim.realm!.buildings.filter((b) => b.kind !== 7).map((b) => b.site),
    ...sim.towers.map((t) => t.spot),
  ]);
  for (const site of piers) {
    const { x, z } = SITES[site];
    if (streamAt(x, z)) support(x, z, lowland, 2.94);
  }
  const roadsides = new Set<number>();
  const pathsOnLand = new Footpaths(stretches);
  for (const [a, b] of stretches) {
    for (const p of [a, b]) {
      const id = siteAt(p.x, p.z);
      if (id !== null) roadsides.add(id);
    }
    const dx = b.x - a.x,
      dz = b.z - a.z,
      water = a.water || b.water;
    const step = Math.abs(a.y - b.y) > 0.12;
    if (!step && !water) continue;
    const count = step ? Math.ceil(Math.abs(a.y - b.y) / 0.32) : 3;
    for (let j = 0; j < count; j++) {
      // Fit the whole rise on the lower side of a cliff. Extending the
      // stairs past the tile border buries half the treads in rock.
      const u = (j + 0.5) / count;
      const cliff = step && Math.abs(a.y - b.y) > 1.8;
      const t = cliff ? (a.y > b.y ? 0.5 : 0) + u * 0.5 : u;
      const x = a.x + t * dx,
        z = a.z + t * dz;
      const y = a.y + (b.y - a.y) * u;
      const width = step ? 1.06 : 0.88;
      const len = (cliff ? 0.5 : 1) / count + 0.02;
      const tint = water ? (j % 2 ? 0xd9804d : 0xec9a61) : 0xffecd4;
      const h = step ? Math.abs(y - Math.min(a.y, b.y)) + 0.16 : 0.092;
      block(x, y + 0.084 - h / 2, z, dx ? len : width, h, dx ? width : len, tint);
    }
    if (water)
      for (const side of [-1, 1])
        block(a.x + dz * side * 0.41, a.y + 0.06, a.z + dx * side * 0.41, 0.1, 0.81, 0.1, 0x89544c);
    if (!step)
      for (const side of [-1, 1]) {
        const z = (a.z + b.z) / 2 + dx * side * 0.42,
          x = (a.x + b.x) / 2 + dz * side * 0.42;
        block(x, a.y + 0.055, z, dx ? 1 : 0.09, 0.08, dx ? 0.09 : 1, 0x955239);
      }
  }
  const junctions = new Set<number>();
  for (const route of paths.values()) {
    const p = route[0];
    pathsOnLand.door(p);
    const end = route[route.length - 1];
    const id = key(end.x, end.z);
    if (junctions.has(id)) continue;
    junctions.add(id);
    // Step back towards the workshop, then onto the same curb for
    // paths approaching from either side of the main road.
    const approach = route.at(-2) ?? p;
    const dx = approach.x - end.x, dz = approach.z - end.z;
    const setback = .35;
    const x = end.x + (dx ? dx * setback : .44);
    const z = end.z + (dz ? dz * setback : -.44);
    block(x, end.y + 0.53, z, 0.1, 1.06, 0.1, 0x744838);
    block(x, end.y + 1.1, z, 0.25, 0.31, 0.25, 0xffcc5e);
    block(x, end.y + 1.29, z, 0.34, 0.09, 0.34, 0x2a7279);
  }
  const mesh = new T.InstancedMesh(cube, surface, blocks.length);
  const m = new T.Matrix4(),
    c = new T.Color();
  blocks.forEach(({ x, y, z, w, h, d, tint }, i) => {
    mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
    mesh.setColorAt(i, c.setHex(tint));
  });
  mesh.receiveShadow = mesh.castShadow = true;
  return { mesh, pathsOnLand, paths, deliveries, trails, pickups, preview, roadsides };
}
