import { SITES, centerX, centerZ, siteAt, TILE, distToRoad, streamAt } from './map.ts';
import { deposit, expedition, ratings, resources, noise, distance, directions } from './world.ts';
import type { Sim } from './sim.ts';
import { gateCost, gatePlotAt, lanePlots, type GatePlot } from './gate-plots.ts';
import type { Group } from './config.ts';
export const stages = ['Settlement', 'Stronghold', 'Citadel', 'Royal court', 'Capital', 'Imperial city', 'Eternal kingdom'];
export const milestones = [1, 6, 16, 31, 46, 66, 86];
export const goods = ['Timber', 'Stone', 'Food'];
export const crafts = ['Woodcutters', 'Quarry', 'Farm', 'Cottage', 'Wall', 'Watch post', 'Frost rune'];
export const costs = [
  [25, 0],
  [20, 5],
  [15, 5],
  [25, 12],
  [5, 2],
  [24, 30],
  [12, 8],
];
export const research = ['Sawmills', 'Masonry', 'Orchards', 'Runecraft', 'Navigation', 'Guilds'];
export const benefits = [
  'Double timber from camps',
  'Gates gain 50% health',
  'Double farm harvests',
  'Unlock a second frost spell per wave',
  'Voyages take one fewer wave',
  'Earn 5 gold per villager each wave',
];
export const ports = [
  { name: 'Oakwood', cost: 50, pay: 0, reward: '120 gold', time: 2 },
  { name: 'Stonehaven', cost: 90, pay: 3, reward: '80 stone', time: 3 },
  { name: 'Sapphire Isles', cost: 60, pay: 2, reward: '10% tower power', time: 4 },
  { name: 'Northport', cost: 60, pay: 1, reward: '2 settlers with beds', time: 3 },
  { name: 'Sunken temple', cost: 200, pay: 3, reward: '25 keep health and 5% range', time: 6 },
];
export const champions = [
  'Ash King',
  'Frost Shepherd',
  'Tidecaller',
  'Grove Giant',
  'Golden Drake',
  'Thunder Herald',
  'Moon Warden',
  'Rift Walker',
  'Fallen King',
  'Emperor of the Four Roads',
];
export const traits = [
  'Armoured escort',
  'Resists freezing',
  'Summons runners',
  'Regenerates health',
  'Swift advance',
  'Surges every six seconds',
  'Two champions',
  'Summons swarms',
  'Double gate pressure',
  'All four roads',
];
export function invasion(w: number): Group[] {
  const chapter = Math.floor((w - 1) / 10),
    pattern = w % 5;
  const groups: Group[] = [
    ['grunt', 20 + chapter * 2, 0.76, 0],
    ['runner', pattern === 2 ? 36 : 10 + chapter, 0.58, 6],
    ['brute', pattern === 4 ? 12 + chapter : 4 + chapter, 2, 3],
  ];
  if (pattern === 3 || pattern === 1 || !pattern) groups.push(['swarm', 35 + chapter * 4, 0.26, 9]);
  if (w % 10 === 0) groups.push(['boss', w === 100 ? 4 : w === 70 ? 2 : 1, 3, 4]);
  if (w % 10 === 5) groups.push(['brute', 10 + chapter, 1.15, 6], ['runner', 26 + chapter * 2, 0.29, 12]);
  if (w === 10 || w === 20) groups.push(['brute', 4, 2, 4]);
  if (w === 30 || w === 80) groups.push([w === 30 ? 'runner' : 'swarm', 32, 0.36, 16]);
  return groups;
}
export interface Structure {
  site: number;
  kind: number;
  workers: number;
  level: number;
}
export const discoveries = ['Ancient shrine', 'Granite ruins', 'Orchard', 'Abandoned mill', 'Lost village', 'Star chamber'];
export const treasures = ['+10% power', '+120 stone', '+120 food', '+150 timber', '+2 settlers & beds', '+8% range'];
export const choices = [
  ['A travelling mason', 'Reinforce every gate', 'Collect 85 stone'],
  ['Harvest festival', 'Invite two settlers', 'Store 120 food'],
  ['A crystal seam', 'Study the crystals for 8% more power', 'Sell for 240 gold'],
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
// Links are counted in plots (including diagonal neighbours), in the same
// square grid as placement. Roads and defensive structures do not settle land.
export const REACH = 5;
export const CLAIM = 2;
export const plotDistance = (a: number, b: number) => {
  const p = SITES[a],
    q = SITES[b];
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z)) / TILE;
};
export const fromTown = (i: number) => distance(SITES[i].x, SITES[i].z) / TILE;

export class Realm {
  stock = [150, 80, 60];
  tier = 1;
  population = 6;
  extraBeds = 0;
  buildings: Structure[] = [];
  gates = [false, false, false, false];
  tech: number[] = [];
  study = -1;
  studyLeft = 0;
  trip = -1;
  tripLeft = 0;
  event = -1;
  finds: number[] = [];
  scouted: number[] = [];
  charges = 1;
  story = 'Choose a building or place towers on open land.';
  revision = 0;
  readonly local = ratings(centerX, centerZ);
  constructor() {
    if (expedition === 'settlers') {
      this.population += 3;
      this.extraBeds += 3;
      this.stock[2] += 50;
    }
    if (expedition === 'builders') {
      this.stock[0] += 100;
      this.stock[1] += 60;
    }
    if (expedition === 'royal') this.tier = 2;
    if (expedition === 'scholars') {
      this.tech.push(3);
      this.charges = 2;
    }
    const plots = SITES.map((s, i) => ({ i, s })).filter(({ s }) => distance(s.x, s.z) > 24);
    for (let n = 0; n < discoveries.length; n++) {
      const valid = plots.filter(({ s }) => this.finds.every((i) => Math.hypot(s.x - SITES[i].x, s.z - SITES[i].z) > 18));
      if (valid.length) this.finds.push(valid[Math.floor(noise(n, 1, 72) * valid.length)].i);
    }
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
    return !!this.at(i) || this.finds.includes(i) || streamAt(SITES[i].x, SITES[i].z);
  }
  reach(i: number) {
    let d = fromTown(i);
    for (const b of this.buildings) if (b.kind < 4) d = Math.min(d, plotDistance(i, b.site));
    for (const site of this.scouted) d = Math.min(d, plotDistance(i, site));
    return d;
  }
  // Name the next landmark as the player approaches it, then restore it
  // by actually founding a household or workshop in its neighbourhood.
  discoveryAt(i: number) {
    return this.finds.findIndex((site) => !this.scouted.includes(site) && plotDistance(i, site) <= CLAIM);
  }
  nextPlot(g: Sim, target: number) {
    let best = -1,
      score = Infinity;
    for (let i = 0; i < SITES.length; i++) {
      const d = plotDistance(i, target);
      if (d > score || this.reserved(i) || g.towerAt(i)) continue;
      const reach = this.reach(i);
      if (reach > REACH) continue;
      const value =
        Math.max(CLAIM, d) + reach * 0.08 + Math.hypot(SITES[i].x - SITES[target].x, SITES[i].z - SITES[target].z) * 0.002;
      if (value < score) {
        score = value;
        best = i;
      }
    }
    return best;
  }
  yieldBonus(i: number, kind: number) {
    if (kind > 2) return 0;
    const local = nearResource(i, kind) !== null;
    // A second district pays for reaching a fresh resource, not for
    // putting a row of the same workshop beside one patch.
    if (!local) return 0;
    if (fromTown(i) <= REACH) return 0.5;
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
  output(b: Structure) {
    if (b.kind > 2) return 0;
    const bonus = 1 + this.yieldBonus(b.site, b.kind);
    const tech = (b.kind === 0 || b.kind === 2) && this.tech.includes(b.kind) ? 2 : 1;
    return Math.round([8, 5, 7][b.kind] * b.workers * b.level * resources * bonus * tech);
  }
  income() {
    const yields = [0, 1, 2].map((i) => Math.round((3 + this.local[i]) * resources));
    for (const b of this.buildings) if (b.kind < 3) yields[b.kind] += this.output(b);
    return yields;
  }
  placement(sim: Sim, kind: number, sites: number[]) {
    if (!sites.length || sites.some((i) => !SITES[i] || this.reserved(i) || sim.towerAt(i))) return 'Choose clear ground.';
    if (kind < 4 && sites.some((i) => this.reach(i) > REACH))
      return 'Build within 5 tiles of your keep, village or restored landmark.';
    if (kind === 6 && sites.some((i) => distToRoad(SITES[i].x, SITES[i].z) > 3)) return 'Place a rune beside a road.';
    const [wood, stone] = costs[kind];
    return this.stock[0] < wood * sites.length || this.stock[1] < stone * sites.length ? 'Not enough timber or stone.' : '';
  }
  remove(g: Sim, site: number) {
    const b = this.at(site);
    if (g.phase !== 'build' || !b || b.kind === 7 || g.towerAt(site)) return 'Choose a workshop, rune or empty wall.';
    if (b.kind === 3 && this.beds - 4 * b.level < this.population) return 'Build more housing first.';
    const s = SITES[site];
    s.kind = 'ground';
    s.side = -1;
    s.out = Math.atan2(s.x - centerX, s.z - centerZ);
    this.buildings.splice(this.buildings.indexOf(b), 1);
    costs[b.kind].forEach((n, i) => (this.stock[i] += Math.floor(n / 2)));
    this.refreshWalls();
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
    if (kind < 4)
      for (const site of unique) {
        const n = this.discoveryAt(site);
        if (n >= 0) this.explore(sim, this.finds[n]);
      }
    this.refreshWalls();
    this.revision++;
    return '';
  }
  refreshWalls() {
    for (const b of this.buildings) {
      if (b.kind !== 4) continue;
      const s = SITES[b.site];
      const neighbors = directions.map(([x, z]) =>
        this.buildings.some((t) => t.kind === 4 && SITES[t.site].x === s.x + x * TILE && SITES[t.site].z === s.z + z * TILE),
      );
      const vertical = neighbors[0] || neighbors[2],
        horizontal = neighbors[1] || neighbors[3];
      const side = Math.abs(s.x - centerX) > Math.abs(s.z - centerZ) ? (s.x > centerX ? 1 : 3) : s.z > centerZ ? 2 : 0;
      s.kind = vertical && horizontal ? 'corner' : 'wall';
      s.side = side;
      s.out = vertical ? Math.PI / 2 : horizontal ? 0 : ((side % 2) * Math.PI) / 2;
    }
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
    if (this.gates[lane] !== moving) return moving ? 'Build this gate first.' : 'Only one gate per road.';
    const g = sim.gates[lane];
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
  duration(i: number) {
    return Math.max(
      1,
      ports[i].time - Number(this.tech.includes(4)) - Number(expedition === 'merchants') - Number(this.local[3] >= 4),
    );
  }
  dispatch(g: Sim, i: number) {
    const t = ports[i];
    if (this.trip !== -1 || !t || (t.pay === 3 ? g.gold : this.stock[t.pay]) < t.cost) return false;
    if (t.pay === 3) g.gold -= t.cost;
    else this.stock[t.pay] -= t.cost;
    this.trip = i;
    this.tripLeft = this.duration(i);
    return true;
  }
  recruit(n: number) {
    this.extraBeds += n;
    this.population += n;
  }
  explore(g: Sim, i: number) {
    if (
      g.phase !== 'build' ||
      !this.finds.includes(i) ||
      this.scouted.includes(i) ||
      !this.buildings.some((b) => b.kind < 4 && plotDistance(i, b.site) <= CLAIM)
    )
      return false;
    this.scouted.push(i);
    const n = this.finds.indexOf(i);
    if (n === 0) g.mods.dmgAll += 0.1;
    if (n === 1) this.stock[1] += 120;
    if (n === 2) this.stock[2] += 120;
    if (n === 3) this.stock[0] += 150;
    if (n === 4) this.recruit(2);
    if (n === 5) for (const id of Object.keys(g.mods.range) as (keyof typeof g.mods.range)[]) g.mods.range[id] += 0.08;
    this.revision++;
    return true;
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
    const yields = this.income();
    yields.forEach((n, i) => (this.stock[i] += n));
    const news = ['Harvest +' + yields.join(' / ')];
    if (this.tech.includes(5)) g.gold += this.population * 5;
    if (this.study >= 0 && --this.studyLeft === 0) {
      this.tech.push(this.study);
      news.push(research[this.study] + ' complete');
      if (this.study === 1) g.mods.gateHp += 0.5;
      this.study = -1;
    }
    if (this.trip >= 0 && --this.tripLeft === 0) {
      const i = this.trip;
      if (i === 0) g.gold += 120;
      if (i === 1) this.stock[1] += 80;
      if (i === 2) g.mods.dmgAll += 0.1;
      if (i === 3) this.recruit(2);
      if (i === 4) {
        g.hp += 25;
        g.maxHp += 25;
        for (const id of Object.keys(g.mods.range) as (keyof typeof g.mods.range)[]) g.mods.range[id] += 0.05;
      }
      this.trip = -1;
      news.push(ports[i].name + ' returned with ' + ports[i].reward);
    }
    if (g.wave % 5 === 3 && this.event < 0) this.event = Math.floor(g.wave / 5) % 3;
    this.charges = this.tech.includes(3) ? 2 : 1;
    this.story = news.join(' · ');
    this.revision++;
  }
}
