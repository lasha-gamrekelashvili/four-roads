import assert from 'node:assert/strict';
import type { EnemyId, TowerId } from '../src/config.ts';
import type { Priority, Sim as Game } from '../src/sim.ts';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { SITES, siteAt } = await import('../src/map.ts');
const { roadPlots } = await import('../src/gate-plots.ts');
const { SPECIALTIES } = await import('../src/cards.ts');

function resume(g: Game) {
  const copy = new Sim(42);
  copy.restore(JSON.parse(JSON.stringify(g.checkpoint())));
  return copy;
}

function build(g: Game, type: TowerId) {
  g.unlocked.add(type);
  const i = SITES.findIndex((spot, i) => spot.kind === 'wall' && g.fits(type, i) && !g.towerAt(i));
  const tower = g.build(i, type);
  assert.ok(tower);
  return tower;
}

for (const priority of ['first', 'fastest', 'strongest', 'support'] as Priority[]) {
  const g = new Sim(1);
  const t = build(g, 'arrow');
  assert.equal(t.priority, 'first');
  t.priority = priority;
  const foes: EnemyId[] = ['walker', 'wolf', 'golem', 'shaman'];
  g.plan.spawns = foes.map(type => ({type, lane: 0, t: 0}));
  g.startWave();
  g.step(1/60);
  for (const [i, e] of g.enemies.entries()) e.d = g.gates[0].d - 4 - i;
  t.x = g.gates[0].x;
  t.z = g.gates[0].z;
  t.cd = 0;
  g.step(1/60);
  const expected = {first:'walker', fastest:'wolf', strongest:'golem', support:'shaman'};
  assert.equal(g.shots[0].target.type, expected[priority]);
}

for (const card of SPECIALTIES) {
  const g = new Sim(1);
  g.gold = 2000;
  g.realm!.supplies.fill(2);
  const type = card.tower!;
  const t = build(g, type);
  t.priority = 'strongest';
  assert.ok(g.upgrade(t) && g.upgrade(t, 0));
  const low = g.stats(type, 2, t.spot);
  const base = g.stats(type, 3, t.spot);
  g.plan.spawns = [];
  g.startWave();
  g.step(1/60);
  const draft = resume(g);
  assert.equal(draft.phase, 'draft');
  assert.equal(draft.draft.length, 3);
  assert.ok(draft.draft.every(c => c.specialty && c.tower === type));
  draft.pick(draft.draft.indexOf(card));
  const chosen = resume(draft);
  assert.equal(chosen.phase, 'build');
  assert.equal(chosen.towers[0].priority, 'strongest');
  assert.equal(chosen.specialty(type, 3), card.specialty);
  assert.deepEqual(chosen.stats(type, 2, t.spot), low);
  const after = chosen.stats(type, 3, t.spot);
  if (card.specialty === 'rapid') assert.ok(after.rate > base.rate);
  if (card.specialty === 'power') assert.ok(after.dmg > base.dmg && after.rate < base.rate);
  if (card.specialty === 'blast') assert.ok(after.splash > base.splash);
  if (card.specialty === 'arc') assert.ok(after.range > base.range);
  chosen.plan.spawns = [];
  chosen.startWave();
  chosen.step(1/60);
  assert.ok(chosen.draft.every(c => !c.specialty));
}
{
  const g = new Sim(2), r = g.realm!;
  g.gold = 2000;
  r.supplies.fill(2);
  const cannon = build(g, 'cannon'), wall = cannon.spot;
  const archers = build(g, 'archers');
  assert.ok(g.upgrade(cannon) && g.upgrade(cannon, 2));
  cannon.priority = 'support';
  cannon.dealt = 175;
  const squad = g.deploy(roadPlots.find(p => !g.squadError(p.index))!.index, 'pike')!;
  assert.ok(g.upgrade(squad) && g.upgrade(squad, 4));
  const road = roadPlots.find(p => p.lane !== squad.lane && !g.squadError(p.index))!;
  const oldRoad = squad.plot;
  const ground = siteAt(6, 6)!, corner = siteAt(15, 15)!;
  r.stumps.push({ site: ground, age: 3 });
  const funds = () => [g.gold, ...r.stock, ...r.supplies, g.sellValue(cannon), g.sellValue(squad)];
  const before = funds();
  assert.ok(g.moveDefense(cannon, archers.spot));
  assert.ok(g.moveDefense(cannon, SITES.findIndex(s => s.nearPortal)));
  assert.ok(g.moveDefense(archers, ground));
  assert.ok(g.moveDefense(squad, roadPlots.find(p => p.d === g.gates[p.lane].d)!.index));
  assert.equal(g.towerAt(wall), cannon);
  assert.equal(g.moveDefense(cannon, ground), '');
  assert.equal(g.towerAt(wall), undefined);
  assert.equal(g.moveDefense(archers, wall), '');
  assert.equal(g.moveDefense(cannon, corner), '');
  assert.equal(g.towerAt(ground), undefined);
  assert.equal(r.stumps[0].age, 3);
  assert.ok(g.range('cannon', 3, corner) > g.range('cannon', 3, ground));
  assert.equal(g.moveDefense(squad, road.index), '');
  assert.equal(g.squadAt(oldRoad), undefined);
  assert.deepEqual([squad.lane, squad.d, squad.x, squad.z, squad.turn], [road.lane, road.d, road.x, road.z, road.turn]);
  assert.deepEqual(funds(), before);
  const copy = resume(g);
  const moved = copy.towerAt(corner)!;
  assert.deepEqual([moved.id, moved.x, moved.z, moved.priority, moved.dealt, moved.level, moved.material],
    [cannon.id, 15, 15, 'support', 175, 3, 2]);
  assert.deepEqual(copy.squadAt(road.index), squad);
  g.startWave();
  assert.ok(g.moveDefense(cannon, ground));
  assert.ok(g.moveDefense(squad, oldRoad));
  assert.equal(g.towerAt(corner), cannon);
  assert.equal(g.squadAt(road.index), squad);
}
console.log('Targeting, specialty drafts, free defense moves, level limits and saves passed.');
