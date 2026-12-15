import assert from 'node:assert/strict';
import type { EnemyId } from '../src/config.ts';
import type { Enemy, Sim as Game } from '../src/sim.ts';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { KEEP_RADIUS, LANES } = await import('../src/map.ts');

// Small encounters use the regular spawn, damage, movement and wave-end paths.
const dt = 1 / 60;
function encounter(lane: number, ...types: EnemyId[]) {
  const sim = new Sim(1);
  sim.plan.spawns = types.map(type => ({ type, lane, t: 0 }));
  sim.startWave();
  sim.step(dt);
  return sim;
}
function advance(sim: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(dt);
}
function burn(e: Enemy, damage = e.maxHp * 2) {
  e.burn = dt;
  e.burnDps = damage / dt;
}

{
  const sim = encounter(0, 'walker', 'golem', 'wolf', 'wolf');
  const [walker, golem, wolf, mate] = sim.enemies;
  assert.ok(wolf.pace > 1 && mate.pace > 1);
  const shield = golem.traits.shield;
  assert.ok(shield > 0 && walker.traits.shield > 0);
  burn(walker, walker.traits.shield + 2);
  burn(golem, shield + 1);
  burn(mate);
  advance(sim, 3);
  assert.equal(wolf.pace, 1);
  assert.equal(walker.hp, walker.maxHp - 2);
  assert.equal(walker.traits.shield, 0);
  burn(golem, 1); // Restart the quiet period.
  advance(sim, 3);
  assert.equal(golem.traits.shield, 0);
  advance(sim, 1);
  assert.equal(golem.traits.shield, shield);
  burn(golem, shield + 1);
  advance(sim, 5);
  assert.equal(golem.traits.shield, 0);
}

{
  const sim = encounter(0, 'frostKing', 'walker');
  const [, walker] = sim.enemies;
  burn(walker, walker.traits.shield + 1);
  walker.freeze = 2; // Keep it in range of the slower boss.
  advance(sim, 6);
  assert.equal(walker.traits.shield, 0);
  advance(sim, 1);
  assert.ok(walker.traits.shield > 0);
}

{
  const sim = encounter(1, 'ram');
  const [ram] = sim.enemies, gate = sim.gates[1];
  ram.d = gate.d - 1;
  advance(sim, 2);
  assert.ok(ram.bash && ram.traits.charge > 0);
  assert.equal(gate.damage, 0);
  advance(sim, .5);
  const strike = gate.damage;
  assert.ok(strike > 0);
  advance(sim, 1);
  assert.ok(Math.abs(gate.damage - strike * 1.25) < 1e-6);
}

{
  const sim = encounter(1, 'ashKing', 'magma');
  const [king, brute] = sim.enemies;
  king.hp = king.maxHp / 5;
  advance(sim, 4);
  const adds = sim.enemies.filter(e => e.type === 'emberling');
  assert.equal(adds.length, 6);
  assert.ok(adds.every(e => e.summoned));
  burn(adds[0]);
  advance(sim, .1);
  assert.ok(brute.pace > 1);
  advance(sim, 2);
  assert.equal(brute.pace, 1);
  burn(brute, brute.maxHp / 2);
  sim.step(dt);
  assert.ok(brute.pace > 1);
}

{
  const sim = encounter(2, 'beetle', 'sandrunner');
  const [beetle, runner] = sim.enemies;
  runner.d = LANES[2].cum[1];
  sim.step(dt);
  assert.ok(runner.pace > 1);
  advance(sim, 6);
  assert.ok(beetle.traits.burrow > 0);
  burn(beetle);
  sim.step(dt);
  assert.equal(beetle.hp, beetle.maxHp);
  beetle.d = sim.gates[2].d - 1;
  sim.step(dt);
  assert.ok(beetle.bash && !beetle.traits.burrow);
  burn(beetle);
  sim.step(dt);
  assert.ok(beetle.dead);
}

{
  const sim = encounter(2, 'rider');
  const hp = sim.hp, gold = sim.gold;
  burn(sim.enemies[0], 1);
  advance(sim, 2);
  const decoys = sim.enemies.filter(e => e.type === 'mirage');
  assert.equal(decoys.length, 2);
  decoys[0].d = LANES[2].len - KEEP_RADIUS - .001;
  decoys[1].d = sim.gates[2].d - 1;
  advance(sim, 2);
  assert.equal(sim.enemies.length, 1);
  assert.equal(sim.hp, hp);
  assert.equal(sim.gates[2].damage, 0);
  assert.equal(sim.gold, gold);
  assert.equal(sim.kills, 0);
  assert.ok(!sim.events.some(e => e.t === 'leak'));
}

{
  const sim = encounter(2, 'pharaoh', 'beetle');
  const [boss, ally] = sim.enemies;
  ally.freeze = 3;
  advance(sim, 8);
  assert.ok(boss.pace > 1 && ally.pace > 1);
  assert.equal(sim.enemies.filter(e => e.summoned && e.type === 'mirage').length, 2);
}

{
  const sim = encounter(3, 'shaman', 'shaman', 'sprout', 'treant');
  const [, , sprout, treant] = sim.enemies;
  sprout.hp = sprout.maxHp / 2;
  treant.hp = treant.maxHp / 2;
  advance(sim, 5);
  assert.ok(treant.hp > treant.maxHp / 2);
  advance(sim, 1);
  // Two simultaneous healers still only restore one pulse of health.
  assert.ok(Math.abs(sprout.hp / sprout.maxHp - .58) < 1e-6);
  advance(sim, 3);
  assert.equal(sim.enemies.filter(e => e.summoned && e.type === 'sprout').length, 2);
}

{
  const sim = encounter(3, 'seedpod');
  const gold = sim.gold;
  burn(sim.enemies[0]);
  sim.step(dt);
  assert.equal(sim.phase, 'wave');
  assert.equal(sim.gold, gold + sim.bounty('seedpod'));
  assert.equal(sim.enemies.length, 2);
  assert.ok(sim.enemies.every(e => e.summoned && e.type === 'sprout'));
  burn(sim.enemies[0]);
  sim.step(dt);
  assert.equal(sim.gold, gold + sim.bounty('seedpod'));
  burn(sim.enemies[0]);
  sim.step(dt);
  assert.equal(sim.phase, 'draft');
}

console.log('Regional enemy checks passed.');
