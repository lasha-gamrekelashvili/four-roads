import assert from 'node:assert/strict';
import type { Sim as Game } from '../src/sim.ts';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { siteAt } = await import('../src/map.ts');
const { gatePlotAt } = await import('../src/gate-plots.ts');
const dt = 1 / 60;
function until(g: Game, done: () => boolean) {
  for (let i=0; i<600 && !done(); i++) g.step(dt);
  assert.ok(done());
}
function encounter() {
  const g = new Sim(1);
  g.plan.spawns = [{ type:'catapult', lane:0, t:0 }];
  return g;
}

{
  const g = new Sim(1);
  g.plan.spawns = [{ type:'shieldbearer', lane:2, t:0 }];
  g.startWave();
  g.step(dt);
  const e = g.enemies[0];
  assert.equal(e.traits.shield, Math.round(e.maxHp / 2));
  e.burn = dt;
  e.burnDps = (e.traits.shield + 2) / dt;
  g.step(dt);
  assert.equal(e.traits.shield, 0);
  assert.equal(e.hp, e.maxHp - 2);
  assert.ok(e.traits.clock > 0);
  until(g, () => !e.traits.clock);
  assert.equal(e.traits.shield, 0);
}

for (const level of [1,2]) {
  const g = encounter(), tower = g.build(siteAt(18,-54)!, 'arrow')!;
  if (level === 2) assert.ok(g.upgrade(tower));
  g.startWave();
  g.step(dt);
  const e = g.enemies[0];
  until(g, () => e.traits.charge > .2);
  assert.equal(e.traits.aim, tower);
  const stop = e.d, charge = e.traits.charge;
  e.freeze = 1;
  for (let i=0; i<55; i++) g.step(dt);
  assert.equal(e.traits.charge, charge);
  until(g, () => !!g.siege.shots.length);
  assert.equal(e.d, stop);
  assert.equal(tower.damage, 0);
  until(g, () => tower.damage > 0);
  assert.equal(tower.damage, 50);
  until(g, () => e.d > stop);
  assert.equal(e.traits.casts, 2);
  until(g, () => !g.siege.shots.length);
  assert.equal(g.towerHp(tower), level === 1 ? 0 : 40);
  for (let i=0; i<100; i++) g.step(dt);
  assert.equal(tower.shots > 0, level === 2);
  e.dead = true;
  g.step(dt);
  assert.equal(g.phase, 'draft');
  assert.equal(tower.damage, 0);
}

// A tower rebuilt under a flying rock must not inherit its target's damage.
{
  const g = encounter(), site = siteAt(18,-54)!;
  const tower = g.build(site, 'arrow')!;
  g.startWave();
  until(g, () => !!g.siege.shots.length);
  g.sell(tower);
  const replacement = g.build(site, 'arrow')!;
  until(g, () => !g.siege.shots.length);
  assert.equal(replacement.damage, 0);
}

// The road squad catches the cart before its first shot.
{
  const g = encounter();
  assert.ok(g.deploy(gatePlotAt(21,-60)!.index, 'guard'));
  assert.ok(g.build(siteAt(24,-45)!, 'arrow'));
  g.startWave();
  g.step(dt);
  const e = g.enemies[0];
  until(g, () => !!e.engaged);
  for (let i=0; i<150; i++) g.step(dt);
  assert.ok(e.engaged);
  assert.equal(e.traits.charge, 0);
  assert.equal(e.traits.casts, 0);
}
console.log('Shield break, catapult aim, flight, tower damage, recovery and squad interception passed.');
