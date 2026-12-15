import assert from 'node:assert/strict';
import type { SquadType } from '../src/infantry.ts';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { SQUAD_ORDER, squadStats, soldiersLeft } = await import('../src/infantry.ts');
const { ENEMIES } = await import('../src/config.ts');
const { supplies, SUPPLY_COST } = await import('../src/supplies.ts');
const { OUTER, PORTAL_CLEARANCE, RING, TILE } = await import('../src/map.ts');
const { lanePlots, roadPlots } = await import('../src/gate-plots.ts');

// Both directions of the gate/squad conflict must be checked before payment.
for (const [lane, plots] of lanePlots.entries()) {
  const g = new Sim(1), realm = g.realm!;
  const outer = plots.get(OUTER)!;
  const entrance = roadPlots.find(p => p.lane === lane && p.d < PORTAL_CLEARANCE * TILE)!;
  assert.equal(g.deploy(entrance.index, 'guard'), null);
  assert.equal(g.deploy(plots.get(RING)!.index, 'pike'), null);
  assert.equal(g.deploy(-1, 'blade'), null);
  const squad = g.deploy(outer.index, 'guard')!;
  assert.ok(squad);
  const before = [g.gold, ...realm.stock];
  assert.equal(g.deploy(outer.index, 'blade'), null);
  assert.match(realm.moveGate(g, lane, OUTER), /squad/i);
  assert.match(realm.buildOuter(g, lane), /squad/i);
  assert.deepEqual([g.gold, ...realm.stock], before);
  g.sell(squad);
  assert.equal(g.squadAt(outer.index), undefined);
  assert.equal(realm.buildOuter(g, lane), '');
  assert.equal(g.deploy(outer.index, 'guard'), null);
}

const plot = roadPlots.find(p => p.lane === 0 && p.d === (PORTAL_CLEARANCE + .5) * TILE)!;
function trained(type: SquadType, id: number) {
  const g = new Sim(1), r = g.realm!;
  g.gold = 1000;
  const [wood, stone] = g.basicCost(type, 1);
  r.stock = [wood - 1, stone, 0];
  assert.equal(g.deploy(plot.index, type), null);
  assert.equal(g.gold, 1000);
  r.stock[0]++;
  const s = g.deploy(plot.index, type)!;
  assert.deepEqual(r.stock, [0, 0, 0]);
  const [w, k] = g.basicCost(type, 2);
  r.stock = [w, k - 1, 0];
  assert.equal(g.upgrade(s), false);
  r.stock[1]++;
  assert.ok(g.upgrade(s));
  assert.deepEqual(r.stock, [0, 0, 0]);
  r.supplies[id] = SUPPLY_COST;
  const gold = g.gold;
  assert.equal(g.upgrade(s), false);
  assert.equal(g.upgrade(s, (id + 1) % supplies.length), false);
  assert.equal(g.gold, gold);
  assert.ok(g.upgrade(s, id));
  assert.equal(s.level, 3);
  assert.equal(s.material, id);
  assert.equal(s.hp, squadStats(type, 3).hp);
  assert.equal(r.supplies[id], 0);
  assert.equal(g.upgrade(s, id), false);
  const copy = new Sim(2);
  copy.restore(JSON.parse(JSON.stringify(g.checkpoint())));
  assert.deepEqual(copy.squadAt(plot.index), s);
  return copy;
}

// A single controlled encounter is enough to inspect the first strike.
type Game = InstanceType<typeof Sim>;
function encounter(g: Game, n: number) {
  g.plan.spawns = Array.from({ length: n }, () => ({ lane: plot.lane, type: 'brute', t: 0 }));
  g.startWave();
  g.step(1 / 60);
  for (const e of g.enemies) e.side = e.file = e.track = 0;
  const s = g.squads[0];
  assert.equal(g.deploy(plot.index + 1, 'guard'), null);
  assert.equal(g.upgrade(s), false);
  g.sell(s);
  assert.equal(g.squadAt(plot.index), s);
  for (let i = 0; i < 420 && !s.contacts.length; i++) g.step(1 / 60);
  assert.ok(s.contacts.length);
  const enemy = g.enemies[0], stopped = enemy.d;
  const effect = s.material === undefined ? null : supplies[s.material].effect;
  if (effect === 'Finish') enemy.hp = .3 * enemy.maxHp;
  let before = s.hp;
  for (let i = 0; i < 24 && !s.dealt; i++) {
    before = s.hp;
    g.step(1 / 60);
  }
  if (effect === 'Mend') assert.ok(s.hp > before);
  assert.equal(enemy.d, stopped);
  assert.ok(s.dealt > 0);
  return enemy;
}

for (const type of SQUAD_ORDER) {
  const g = new Sim(1), s = g.deploy(plot.index, type)!;
  const first = encounter(g, 4);
  assert.equal(g.enemies.filter(e => e.engaged).length, squadStats(type, 1).block);
  assert.equal(g.enemies.filter(e => e.hp < e.maxHp).length, type === 'blade' ? 3 : 1);
  if (type === 'pike') assert.ok(s.dealt > squadStats(type, 1).dmg);
  const held = first.d;
  for (let i = 0; i < 240; i++) g.step(1 / 60);
  assert.equal(soldiersLeft(s), 0);
  assert.ok(!first.engaged && first.d > held);
  for (const e of g.enemies) { e.burn = 1; e.burnDps = 100000; }
  g.step(1 / 60);
  assert.equal(soldiersLeft(s), 3);
  assert.equal(s.contacts.length, 0);
  assert.ok(s.dealt > 0);

  for (const [id, { effect }] of supplies.entries()) {
    const game = trained(type, id);
    const enemy = encounter(game, 2);
    if (effect === 'Slow') assert.ok(enemy.chill > 0);
    if (effect === 'Freeze') assert.ok(enemy.freeze > 0);
    if (effect === 'Burn') {
      const squad = game.squads[0], before = squad.dealt, time = enemy.burn;
      assert.ok(time > 0);
      game.step(1 / 60);
      assert.ok(squad.dealt > before, 'damage counter includes the burn');
      assert.ok(enemy.burn < time, 'a fire tick must not refresh its own duration');
    }
    if (effect === 'Arc') assert.ok(game.events.some(e => e.t === 'zap'));
    if (effect === 'Expose') assert.ok(enemy.exposed! > 0);
    const damage = squadStats(type, 3).dmg * (type === 'pike' ? 1.5 : 1);
    if (effect === 'Crush') assert.ok(Math.abs(enemy.maxHp - enemy.hp - 1.3 * damage) < 1e-6);
    if (effect === 'Finish') assert.ok(Math.abs(.3 * enemy.maxHp - enemy.hp - 2 * damage + ENEMIES.brute.armor) < 1e-6);
  }
}
console.log('Four entrances, three squads, eight material choices, melee contact, recovery and saves passed.');
