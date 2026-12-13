// Plays many runs without graphics and prints how often each kind of player wins.
// Run with: npm run balance

import { FITTING_ORDER, TOWERS } from '../src/config.ts';
import type { TowerId } from '../src/config.ts';
import { LANES, RING, SITES, TILE, distToRoad, poseAt } from '../src/map.ts';
import { Sim } from '../src/sim.ts';

const RUNS = Number(process.argv[2] ?? 200);
const DT = 1 / 30;

// A road off the grid would leave half-covered tiles, so check the map first.
for (const l of LANES) {
  for (const [x, z] of l.pts.slice(1)) {
    if (x % TILE !== 0 || z % TILE !== 0) throw new Error(`${l.name} road has a corner off the grid at ${x}, ${z}`);
  }
}
for (const s of SITES) if (distToRoad(s.x, s.z) < TILE) throw new Error(`Tile ${s.x}, ${s.z} is on a road`);
const count = (kind: string) => SITES.filter(s => s.kind === kind).length;
console.log(`tiles     ${count('ground')} ground, ${count('wall')} wall, ${count('corner')} corner`);

/** Extra weight for the stretch in front of a gate, where enemies are held up. */
const GATE_WEIGHT = 7;

/** Road length a tower on this spot can reach, over the given roads. */
function coverage(spot: number, range: number, lanes: number[]): number {
  let n = 0;
  for (const l of lanes) n += laneCoverage(spot, range, l);
  return n;
}

const seen = new Map<string, number>();
function laneCoverage(spot: number, range: number, l: number): number {
  const key = `${spot}:${range.toFixed(2)}:${l}`;
  const known = seen.get(key);
  if (known !== undefined) return known;
  const { x, z } = SITES[spot];
  const p = { x: 0, z: 0, heading: 0 };
  let n = 0;
  for (let d = 0; d < LANES[l].len; d += 1) {
    poseAt(LANES[l], d, p);
    const held = LANES[l].len - RING - d;
    if (Math.hypot(p.x - x, p.z - z) <= range) n += held > 0 && held < 4 ? GATE_WEIGHT : 1;
  }
  seen.set(key, n);
  return n;
}

/** Tiles close enough to a road that a person would think of building there. */
const NEAR = SITES.map((_, i) => i).filter(i => distToRoad(SITES[i].x, SITES[i].z) <= 9);

type Bot = (g: Sim, r: () => number) => void;

const idle: Bot = () => {};

const careless: Bot = (g, r) => {
  for (let i = 0; i < 12; i++) {
    const types = [...g.unlocked];
    if (r() < 0.6) g.build(NEAR[Math.floor(r() * NEAR.length)], types[Math.floor(r() * types.length)]);
    else if (r() < 0.2) g.upgradeGate(g.gates[Math.floor(r() * 4)]);
    else if (g.towers.length) g.upgrade(g.towers[Math.floor(r() * g.towers.length)]);
  }
  if (r() < 0.5) g.repairAll();
};

interface Style {
  /** Never builds outside the wall, and favours wall pieces. */
  fortress?: boolean;
  /** How many of the same wall piece it puts beside one gate. */
  perSide?: number;
  mines?: number;
}

/** Buys the best value it can find. */
const planner = ({ fortress = false, perSide = 1, mines = 2 }: Style): Bot => (g, r) => {
  for (const l of g.plan.lanes) if (g.repairCost(g.gates[l]) < g.gold * 0.6) g.repair(g.gates[l]);
  for (let guard = 0; guard < 40; guard++) {
    let best: { v: number; cost: number; go: () => void } | null = null;
    const consider = (v: number, cost: number, go: () => void) => {
      if (v > 0 && (!best || v > best.v)) best = { v, cost, go };
    };
    for (const type of g.unlocked) {
      const cost = g.buildCost(type);
      const owned = g.towers.filter(t => t.type === type).length;
      for (const s of NEAR) {
        if (g.towerAt(s) || !g.fits(type, s)) continue;
        const { side, x, z } = SITES[s];
        if (fortress && Math.max(Math.abs(x), Math.abs(z)) > RING) continue;
        if (type === 'spikes' || type === 'masons') {
          if (g.plan.lanes.includes(side) && g.towers.filter(t => t.type === type && SITES[t.spot].side === side).length < perSide) {
            consider((fortress ? 3 : 1) * perSide * (type === 'spikes' ? 9 : 5) * Math.sqrt(g.wave) * (OPEN[g.plan.lanes.length] ?? 1), cost, () => g.build(s, type));
          }
          continue;
        }
        if (type === 'mine') { if (owned < mines && g.wave <= 5) consider((mines > 2 ? 40 : 0.4) - coverage(s, 10, [0, 1, 2, 3]) / 1000, cost, () => g.build(s, type)); continue; }
        if (type === 'beacon') {
          const near = g.towers.filter(t => Math.hypot(t.x - SITES[s].x, t.z - SITES[s].z) < 11 && t.type !== 'mine').length;
          if (owned < 2 && near >= 3) consider(0.1 * near, cost, () => g.build(s, type));
          continue;
        }
        consider(value(g, type, 1, s) / Math.max(cost, 20), cost, () => g.build(s, type));
      }
    }
    for (const t of g.towers) {
      const cost = g.upgradeCost(t);
      if (cost === null || TOWERS[t.type].rate === 0) continue;
      consider((value(g, t.type, t.level + 1, t.spot) - value(g, t.type, t.level, t.spot)) / cost, cost, () => g.upgrade(t));
    }
    for (const l of g.plan.lanes) {
      const gate = g.gates[l];
      const cost = g.gateUpgradeCost(gate);
      if (cost !== null) consider((g.wave * 2.4) / gate.level, cost, () => g.upgradeGate(gate));
      if (!gate.fitting) consider(g.wave * 2, g.fittingCost('oil'), () => g.fitGate(gate, FITTING_ORDER[Math.floor(r() * 3)]));
    }
    if (!best) return;
    const b = best as { v: number; cost: number; go: () => void };
    if (b.cost > g.gold) return;
    // People do not always find the best move.
    if (r() < 0.2) continue;
    b.go();
  }
};

/** Wall pieces guard one gate each, so they matter less once more roads are open. */
const OPEN: Record<number, number> = { 1: 1, 2: 0.8, 3: 0.6, 4: 0.5 };

function value(g: Sim, type: TowerId, level: number, spot: number): number {
  const s = g.stats(type, level, spot);
  const group = type === 'cannon' ? 2.2 : type === 'tesla' ? 2.2 : type === 'frost' ? 2.6 : 1;
  const next = g.laneOrder.slice(0, Math.min(4, g.plan.lanes.length + 1));
  const same = g.towers.filter(t => t.type === type).length;
  return s.dmg * s.rate * group * (coverage(spot, s.range, g.plan.lanes) + 0.4 * coverage(spot, s.range, next)) / (1 + 0.08 * same);
}

function run(seed: number, bot: Bot) {
  const g = new Sim(seed);
  let a = seed * 7919 + 13;
  const r = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  let t = 0, think = 0;
  const hpAfter: number[] = [];
  let broken = 0, held = 0;
  while (g.phase !== 'won' && g.phase !== 'lost' && t < 3600) {
    if (g.phase === 'draft') {
      hpAfter.push(g.hp);
      const unlock = g.draft.findIndex(c => c.unlock);
      g.pick(unlock >= 0 && r() < 0.5 ? unlock : Math.floor(r() * g.draft.length));
      think = 0;
    }
    if (g.phase === 'build') {
      for (let i = 0; i < 6; i++) bot(g, r);
      g.startWave();
      think = 4;
    }
    if (think <= 0) { bot(g, r); think = 4; }
    g.step(DT);
    for (const e of g.events) if (e.t === 'gate' && e.what === 'broken') broken++;
    if (g.enemies.some(e => e.bash)) held += DT;
    g.events.length = 0;
    t += DT;
    think -= DT;
  }
  return { won: g.phase === 'won', wave: g.wave, t, hp: g.hp, towers: g.towers.length, gold: g.gold, hpAfter, broken, held, kinds: g.towers.map(t => t.type) };
}

// The last two try to break the game by building as much of one thing as they can.
const bots: Record<string, Bot> = {
  idle, careless, sensible: planner({}), fortress: planner({ fortress: true }),
  stacker: planner({ fortress: true, perSide: 4 }), miner: planner({ mines: 8 }),
};
for (const [name, bot] of Object.entries(bots)) {
  const n = name === 'idle' ? 10 : RUNS;
  const res = Array.from({ length: n }, (_, i) => run(i + 1, bot));
  const avg = (f: (x: (typeof res)[number]) => number) => res.reduce((s, x) => s + f(x), 0) / n;
  const lostAt = new Map<number, number>();
  for (const x of res) if (!x.won) lostAt.set(x.wave, (lostAt.get(x.wave) ?? 0) + 1);
  console.log(
    `${name.padEnd(9)} wins ${Math.round(avg(x => (x.won ? 1 : 0)) * 100)}%  ` +
    `length ${(avg(x => x.t) / 60).toFixed(1)} min  towers ${avg(x => x.towers).toFixed(1)}  keep ${avg(x => x.hp).toFixed(1)}  ` +
    `gates broken ${avg(x => x.broken).toFixed(1)}  fighting at gates ${avg(x => x.held / x.t * 100).toFixed(0)}%  ` +
    `lost on wave ${[...lostAt].sort((p, q) => p[0] - q[0]).map(([w, c]) => `${w}:${c}`).join(' ') || '-'}`,
  );
  if (name !== 'idle' && name !== 'careless') {
    const kinds = new Map<string, number>();
    for (const k of res.flatMap(x => x.kinds)) kinds.set(k, (kinds.get(k) ?? 0) + 1 / n);
    console.log(`          builds ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c.toFixed(1)}`).join('  ')}`);
  }
}
