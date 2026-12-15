import { OUTER, RING, SITES, centerX, centerZ, siteAt, TILE, streamAt } from './map.ts';
import { deposit, ratings, distance, directions, hill } from './world.ts';
import { supplies, supplyAt, type SupplyId } from './supplies.ts';
import type { Sim } from './sim.ts';
import { gateCost, gatePlotAt, lanePlots, outerSides, type GatePlot } from './gate-plots.ts';
export const stages = ['Settlement', 'Stronghold', 'Citadel', 'Royal court', 'Capital', 'Imperial city', 'Eternal kingdom'];
export const milestones = [1, 6, 16, 31, 46, 66, 86];
export const goods = ['Timber', 'Stone', 'Food'];
export const crafts = ['Woodcutters', 'Quarry', 'Farm', 'Cottage', 'Wall', 'Stockhouse'];
export const STOCKHOUSE = 5;
export const CUT_WAVES = 3;
export const REGROW_WAVES = 12;
export const LOGGING_RADIUS = 2;
const craftTiers = [
  ['Woodcutters', 'Timber yard', 'Sawmill'],
  ['Quarry', 'Stoneworks', 'Deep quarry'],
  ['Farm', 'Windmill', 'Mill farm'],
];
export const craftName = (kind: number, level: number) => craftTiers[kind]?.[level - 1] ?? crafts[kind];
export const villageKinds = [0, 1, 2, 3, STOCKHOUSE];
export const waveCount = (n: number) => n === 1 ? '1 wave' : n + ' waves';
export const costs = [
  [25, 0],
  [20, 5],
  [15, 5],
  [25, 12],
  [5, 2],
  [40, 20],
];
export const dismantleRefund = (kind: number) => costs[kind].map(n => Math.floor(n / 2));
export interface Structure {
  site: number;
  kind: number;
  workers: number;
  level: number;
  /** This section belongs to a built stretch of the outer wall. */
  outer?: boolean;
  /** All woodcutters at this yard share a single tree. */
  logging?: { tree: number; elapsed: number; plantedAge?: number };
  /** Where this wave's logs were cut, even if the crew has since switched trees. */
  lastCut?: number;
}
export const choices = [
  ['A travelling mason', '+15% gate health', 'Collect 85 stone'],
  ['Harvest festival', 'Invite two settlers', 'Store 120 food'],
  ['A crystal seam', 'Boost tower power by 8%', 'Sell for 240 gold'],
];

export function nearResource(i: number, kind: number) {
  const { x, z } = SITES[i];
  const type = ['wood', 'stone', 'food'][kind];
  for (let d = 1; d <= (kind === 1 ? 2 : 1); d++)
    for (let a = -d; a <= d; a++)
      for (let b = -d; b <= d; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== d) continue;
        const j = siteAt(x + 3 * a, z + 3 * b);
        if (j !== null && distance(SITES[j].x, SITES[j].z) > 6 && deposit(SITES[j].x, SITES[j].z) === type) return j;
      }
  return null;
}
// Delivery distance affects output only. Diagonal neighbours count as one tile.
export const FULL_YIELD_RADIUS = 5;
export const LOSS_PER_TILE = 5;
export const MIN_YIELD = 50;
const deliveryPercent = (tiles: number) => Math.max(MIN_YIELD, 100 - Math.max(0, tiles - FULL_YIELD_RADIUS) * LOSS_PER_TILE);
export const plotDistance = (a: number, b: number) => {
  const p = SITES[a],
    q = SITES[b];
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z)) / TILE;
};
export const fromTown = (i: number) => distance(SITES[i].x, SITES[i].z) / TILE;

// Deposits and slopes are fixed. Cache only their search order, never the
// occupancy of a tile, so previews react immediately to building and felling.
type Source = { site: number; supply: SupplyId | null; score: number };
const sourceCache = new Map<number, { trees: Source[]; stone: Source[] }>();
function sources(site: number) {
  const cached = sourceCache.get(site);
  if (cached) return cached;
  const { x, z } = SITES[site];
  const trees: Source[] = [], stone: Source[] = [];
  for (let i = -LOGGING_RADIUS; i <= LOGGING_RADIUS; i++) for (let j = -LOGGING_RADIUS; j <= LOGGING_RADIUS; j++) {
    const u = x + i * TILE, v = z + j * TILE;
    const candidate = siteAt(u, v);
    if (candidate === null || candidate === site) continue;
    const supply = supplyAt(candidate);
    if (supply !== null && supplies[supply].kind === 1) {
      stone.push({ site: candidate, supply, score: i * i + j * j });
    } else if (distance(u, v) > 6 && deposit(u, v) === 'wood') {
      const score = Math.hypot(i, j) + .6 * Math.abs(hill(x, z) - hill(u, v));
      trees.push({ site: candidate, supply, score });
    }
  }
  trees.sort((a, b) => Number(a.supply === null) - Number(b.supply === null) || a.score - b.score);
  stone.sort((a, b) => a.score - b.score);
  const result = { trees, stone };
  sourceCache.set(site, result);
  return result;
}

export class Realm {
  stock = [150, 80, 60];
  supplies = Array<number>(supplies.length).fill(0);
  tier = 1;
  population = 6;
  extraBeds = 0;
  buildings: Structure[] = [];
  stumps: { site: number; age: number }[] = [];
  gates = [true, true, true, true];
  event = -1;
  charges = 1;
  lastHarvest: number[] = [];
  revision = 0;
  readonly local = ratings(centerX, centerZ);
  constructor() {
    // Use normal structures so towers, dismantling and moving a gate work
    // exactly as they do on a wall built by the player.
    for (const plots of lanePlots) {
      for (const site of plots.get(RING)!.wings)
        this.buildings.push({ site, kind: 7, workers: 0, level: 1 });
    }
    SITES.forEach(({ x, z }, site) => {
      if (distance(x, z) === RING && !this.reserved(site))
        this.buildings.push({ site, kind: 4, workers: 0, level: 1 });
    });
    this.refreshWalls();
  }
  get beds() {
    return 8 + this.extraBeds + this.buildings.reduce((s, b) => s + (b.kind === 3 ? 4 * b.level : 0), 0);
  }
  get available() {
    return this.population - this.buildings.reduce((s, b) => s + b.workers, 0);
  }
  at(i: number) {
    return this.buildings.find((b) => b.site === i);
  }
  reserved(i: number) {
    return !!this.at(i) || streamAt(SITES[i].x, SITES[i].z);
  }
  yieldBonus(i: number, kind: number) {
    if (kind > 2) return 0;
    const local = nearResource(i, kind) !== null;
    // A second district pays for reaching a fresh resource, not for
    // putting a row of the same workshop beside one patch.
    if (!local) return 0;
    if (fromTown(i) <= FULL_YIELD_RADIUS) return 0.5;
    for (const b of this.buildings) {
      if (b.site === i) break;
      if (b.kind === kind && plotDistance(i, b.site) <= 2) return 0.5;
    }
    return 1;
  }
  pay(wood: number, stone: number, food = 0) {
    if (this.stock[0] < wood || this.stock[1] < stone || this.stock[2] < food) return false;
    this.stock[0] -= wood;
    this.stock[1] -= stone;
    this.stock[2] -= food;
    return true;
  }
  baseOutput(b: Structure) {
    if (b.kind > 2) return 0;
    const bonus = 1 + this.yieldBonus(b.site, b.kind);
    return Math.round([8, 5, 7][b.kind] * b.workers * b.level * bonus);
  }
  // Apply the distance loss once per workshop, after bonuses and staffing.
  output(b: Structure) {
    if (b.logging?.plantedAge !== undefined) return 0;
    const base = this.baseOutput(b);
    return base ? Math.max(1, Math.round(base * this.delivery(b.site).percent / 100)) : 0;
  }
  delivery(site: number) {
    let tiles = fromTown(site);
    let destination: number | null = null;
    for (const b of this.buildings) {
      if (b.kind !== STOCKHOUSE) continue;
      const d = plotDistance(site, b.site);
      if (d < tiles) {
        tiles = d;
        destination = b.site;
      }
    }
    return { destination, percent: deliveryPercent(tiles) };
  }
  stockhouseBenefit(site: number) {
    const workshops = this.buildings.filter(b => b.kind < 3);
    if (!workshops.length) return 'Full yield within ' + FULL_YIELD_RADIUS + ' tiles';
    const count = workshops.filter(b => {
      const percent = deliveryPercent(plotDistance(b.site, site));
      return percent > this.delivery(b.site).percent;
    }).length;
    return count ? 'Higher yield for ' + count + (count === 1 ? ' workshop' : ' workshops') : 'No yield gain here';
  }
  servedBy(site: number) {
    const count = this.buildings.filter(b => b.kind < 3 && this.delivery(b.site).destination === site).length;
    return count + (count === 1 ? ' workshop' : ' workshops');
  }
  private occupiedPlots(sim: Sim) {
    return new Set([...this.buildings.map(b => b.site), ...sim.towers.map(t => t.spot)]);
  }
  private takenTrees(occupied: Set<number>) {
    const taken = new Set([...occupied, ...this.stumps.map(s => s.site)]);
    for (const {logging} of this.buildings) {
      if (logging) taken.add(logging.tree);
    }
    return taken;
  }
  pineHint(sim: Sim, site: number) {
    const taken = this.reservedTrees(sim, site);
    const count = sources(site).trees.filter(tree => !taken.has(tree.site)).length;
    const label = count ? count + (count === 1 ? ' tree' : ' trees') : 'No free trees · Wait ' + waveCount(this.treeWait(site, 0));
    return { count, label };
  }
  treeWait(site: number, plantedAge: number) {
    let oldest = plantedAge;
    for (const stump of this.stumps) {
      if (stump.site !== site && plotDistance(site, stump.site) <= LOGGING_RADIUS) oldest = Math.max(oldest, stump.age);
    }
    return REGROW_WAVES - oldest;
  }
  // Crews keep their target. When a grove is depleted, a yard sapling takes
  // the usual time to grow, but a nearby pine can mature sooner.
  assignTrees(sim: Sim) {
    this.reservedTrees(sim);
  }
  // A new yard can displace an existing crew by covering its pine. Reserve
  // that crew's next tree first, using the same order in previews and builds.
  private reservedTrees(sim: Sim, preview?: number) {
    const occupied = this.occupiedPlots(sim);
    if (preview !== undefined) occupied.add(preview);
    // A movable tower can cover a stump, but must not reset its regrowth timer.
    else this.stumps = this.stumps.filter(s => !this.at(s.site));
    const taken = this.takenTrees(occupied);
    for (const b of this.buildings) {
      if (b.kind !== 0) continue;
      const job = b.logging;
      if (job && job.plantedAge === undefined && (!occupied.has(job.tree) || job.tree === b.site)) continue;
      if (!b.workers && !job) continue;
      const tree = sources(b.site).trees.find(t => !taken.has(t.site))?.site;
      if (tree !== undefined) taken.add(tree);
      if (preview !== undefined) continue;
      if (tree === undefined && job?.plantedAge !== undefined) continue;
      b.logging = { tree: tree ?? b.site, elapsed: job?.elapsed ?? 0 };
      if (tree === undefined) b.logging.plantedAge = 0;
    }
    return taken;
  }
  private quarrySupply(g: Sim, site: number) {
    return sources(site).stone.find(s => !this.at(s.site) && !g.towerAt(s.site))?.supply ?? null;
  }
  supplyPreview(g: Sim, site: number, kind: number): SupplyId | null {
    if (kind === 1) return this.quarrySupply(g, site);
    if (kind !== 0) return null;
    const trees = sources(site).trees;
    if (trees[0]?.supply == null) return null;
    const taken = this.reservedTrees(g, site);
    return trees.find(t => !taken.has(t.site))?.supply ?? null;
  }
  supplyFor(g: Sim, b: Structure): SupplyId | null {
    if (b.kind === 1) return this.quarrySupply(g, b.site);
    const job = b.logging;
    if (b.kind !== 0 || !job || job.tree === b.site || job.plantedAge !== undefined) return null;
    return supplyAt(job.tree);
  }
  supplyIncome(g: Sim) {
    const yields = Array<number>(supplies.length).fill(0);
    for (const b of this.buildings) {
      if (!b.workers || b.kind > 1) continue;
      const id = this.supplyFor(g, b);
      if (id !== null) yields[id] += b.workers;
    }
    return yields;
  }
  income() {
    const yields = this.local.map((n) => 3 + n);
    for (const b of this.buildings) {
      if (b.kind >= 3 || !b.workers) continue;
      yields[b.kind] += this.output(b);
    }
    return yields;
  }
  placement(sim: Sim, kind: number, sites: number[]) {
    if (!costs[kind]) return 'Choose a building.';
    if (!sites.length || sites.some((i) => !SITES[i] || this.reserved(i) || sim.towerAt(i))) return 'Choose clear ground.';
    const [wood, stone] = costs[kind];
    return this.stock[0] < wood * sites.length || this.stock[1] < stone * sites.length ? 'Not enough timber or stone.' : '';
  }
  remove(g: Sim, site: number) {
    const b = this.at(site);
    if (g.phase !== 'build' || !b || b.kind === 7 || g.towerAt(site)) return 'Choose a village building or empty wall.';
    if (b.kind === 3 && this.beds - 4 * b.level < this.population) return 'Build more housing first.';
    const s = SITES[site];
    s.kind = 'ground';
    s.side = -1;
    s.out = Math.atan2(s.x - centerX, s.z - centerZ);
    this.buildings.splice(this.buildings.indexOf(b), 1);
    dismantleRefund(b.kind).forEach((n, i) => (this.stock[i] += n));
    this.refreshWalls();
    this.assignTrees(g);
    this.revision++;
    return '';
  }
  build(sim: Sim, kind: number, sites: number[]) {
    if (sim.phase !== 'build') return 'Build between waves.';
    const unique = [...new Set(sites)];
    const invalid = this.placement(sim, kind, unique);
    if (invalid) return invalid;
    const [wood, stone] = costs[kind];
    if (!this.pay(wood * unique.length, stone * unique.length)) return 'Not enough timber or stone.';
    for (const site of unique)
      this.buildings.push({ kind, site, workers: kind < 3 && this.available > 0 ? 1 : 0, level: 1 });
    this.refreshWalls();
    this.assignTrees(sim);
    this.revision++;
    return '';
  }
  refreshWalls() {
    // A restored run may have dismantled some of its original ramparts.
    for (const s of SITES) {
      if (s.kind === 'ground') continue;
      s.kind = 'ground';
      s.side = -1;
      s.out = Math.atan2(s.x - centerX, s.z - centerZ);
    }
    for (const b of this.buildings) {
      if (b.kind !== 4) continue;
      const s = SITES[b.site];
      const neighbors = directions.map(([x, z]) =>
        this.buildings.some((t) => t.kind === 4 && SITES[t.site].x === s.x + x * TILE && SITES[t.site].z === s.z + z * TILE),
      );
      const rim = b.outer;
      const vertical = rim ? Math.abs(s.x) === OUTER : neighbors[0] || neighbors[2],
        horizontal = rim ? Math.abs(s.z) === OUTER : neighbors[1] || neighbors[3];
      // Share the four corner bonuses evenly across the starting gates.
      const dx = s.x - centerX, dz = s.z - centerZ;
      const lateral = Math.abs(dx) > Math.abs(dz) || (Math.abs(dx) === Math.abs(dz) && dx * dz < 0);
      const side = lateral ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
      s.kind = vertical && horizontal ? 'corner' : 'wall';
      s.side = side;
      s.out = vertical ? Math.PI / 2 : horizontal ? 0 : ((side % 2) * Math.PI) / 2;
    }
  }
  outerPlan(sim: Sim, lane: number) {
    const { plot, sites } = outerSides[lane];
    const gate = sim.outerGate(lane);
    const missing = sites.filter(i => this.at(i)?.kind !== 4);
    const blocked = [...missing, ...(gate ? [] : plot.wings)].filter(i => this.reserved(i) || sim.towerAt(i));
    const cost = costs[4].map((n, i) => missing.length * n + (gate ? 0 : gateCost[i]));
    const complete = !!gate && !missing.length;
    const error = sim.phase !== 'build' ? 'Build between waves.'
      : complete ? 'This wall is complete.'
      : !gate && sim.squadAt(plot.index) ? 'Dismiss the squad on the gate tile first.'
      : sim.gates[lane].d < plot.d + 2 * TILE ? 'Move the inner gate closer to the keep.'
      : blocked.length ? 'Clear ' + blocked.length + (blocked.length === 1 ? ' marked plot.' : ' marked plots.')
      : cost.some((n, i) => this.stock[i] < n) ? 'Not enough timber or stone.' : '';
    return { plot, missing, blocked, cost, complete, error };
  }
  buildOuter(sim: Sim, lane: number) {
    const { plot, missing, cost, error } = this.outerPlan(sim, lane);
    if (error) return error;
    if (!this.pay(cost[0], cost[1])) return 'Not enough timber or stone.';
    if (!sim.outerGate(lane)) {
      sim.gates.push({
        lane, outer: true, x: plot.x, z: plot.z, d: plot.d, level: 1, damage: 0, broken: false,
        fitting: null, dropped: false, oil: 0, shake: 0,
      });
      for (const site of plot.wings) this.buildings.push({ site, kind: 7, workers: 0, level: 1 });
    }
    for (const site of missing) this.buildings.push({ site, kind: 4, workers: 0, level: 1 });
    for (const site of outerSides[lane].sites) this.at(site)!.outer = true;
    this.refreshWalls();
    this.assignTrees(sim);
    this.revision++;
    return '';
  }
  gateSlots(lane: number, offset: number) {
    return lanePlots[lane]?.get(offset)?.wings ?? [];
  }
  // A narrow arch needs only the road tile. Full gatehouses also reserve
  // both shoulders, except when either one is steep, occupied or missing.
  gateWings(sim: Sim, plot: GatePlot) {
    const gate = sim.gates[plot.lane];
    const previous = this.gates[plot.lane] && !gate.compact ? gatePlotAt(gate.x, gate.z)?.wings : undefined;
    return plot.steep || plot.wings.some((i) => !previous?.includes(i) && (this.reserved(i) || sim.towerAt(i)))
      ? []
      : plot.wings;
  }
  gate(sim: Sim, lane: number, offset: number) {
    return this.placeGate(sim, lane, offset, false);
  }
  moveGate(sim: Sim, lane: number, offset: number) {
    return this.placeGate(sim, lane, offset, true);
  }
  private placeGate(sim: Sim, lane: number, offset: number, moving: boolean) {
    if (sim.phase !== 'build') return 'Place gates between waves.';
    const plot = lanePlots[lane]?.get(offset);
    if (!plot) return 'Choose a road tile clear of the keep and portal.';
    if (sim.squadAt(plot.index)) return 'A squad holds this tile. Choose another.';
    if (this.gates[lane] !== moving) return moving ? 'Build this gate first.' : 'Only one gate per road.';
    const g = sim.gates[lane];
    if (sim.outerGate(lane) && offset > OUTER - 2 * TILE) return 'Keep two tiles between the gates.';
    if (moving && g.d === plot.d) return 'Choose a different tile on this road.';
    const sites = this.gateWings(sim, plot);
    if (moving) {
      const old = !g.compact ? gatePlotAt(g.x, g.z)?.wings : undefined;
      if (old) this.buildings = this.buildings.filter((b) => b.kind !== 7 || !old.includes(b.site));
    } else {
      if (!this.pay(...gateCost)) return 'A gate costs 22 timber and 10 stone.';
      g.broken = false;
      g.damage = 0;
    }
    g.d = plot.d;
    g.x = plot.x;
    g.z = plot.z;
    g.compact = !sites.length;
    this.gates[lane] = true;
    for (const site of sites) this.buildings.push({ site, kind: 7, workers: 0, level: 1 });
    this.assignTrees(sim);
    this.revision++;
    return '';
  }
  levelCost() {
    return [this.tier * 55 + 25, this.tier * 35 + 15, this.tier * 18];
  }
  upgrade(g: Sim) {
    const [a, b, c] = this.levelCost();
    if (g.wave < milestones[this.tier] || this.tier >= 7 || !this.pay(a, b, c)) return false;
    this.tier++;
    g.hp += 8;
    g.maxHp += 8;
    this.revision++;
    return true;
  }
  recruit(n: number) {
    this.extraBeds += n;
    this.population += n;
  }
  choose(g: Sim, second: boolean) {
    if (this.event === 0) {
      if (second) this.stock[1] += 85;
      else g.mods.gateHp += 0.15;
    }
    if (this.event === 1) {
      if (second) this.stock[2] += 120;
      else this.recruit(2);
    }
    if (this.event === 2) {
      if (second) g.gold += 240;
      else g.mods.dmgAll += 0.08;
    }
    this.event = -1;
  }
  harvest(g: Sim) {
    this.assignTrees(g);
    const yields = this.income();
    // Count the active tree before the final cut switches the crew's job.
    this.supplyIncome(g).forEach((n, i) => (this.supplies[i] += n));
    this.stumps = this.stumps.filter(s => ++s.age < REGROW_WAVES);
    for (const b of this.buildings) {
      if (b.kind !== 0) continue;
      delete b.lastCut;
      const job = b.logging;
      if (!job) continue;
      if (job.plantedAge !== undefined) {
        if (++job.plantedAge >= REGROW_WAVES) delete job.plantedAge;
        continue;
      }
      if (!b.workers) continue;
      b.lastCut = job.tree;
      if (++job.elapsed >= CUT_WAVES) {
        if (job.tree !== b.site) this.stumps.push({ site: job.tree, age: 0 });
        delete b.logging;
      }
    }
    this.assignTrees(g);
    yields.forEach((n, i) => (this.stock[i] += n));
    if (g.wave % 5 === 3 && this.event < 0) this.event = Math.floor(g.wave / 5) % 3;
    this.charges = 1;
    this.lastHarvest = yields;
    this.revision++;
  }
}
