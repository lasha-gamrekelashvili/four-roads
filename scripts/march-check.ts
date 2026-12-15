import assert from 'node:assert/strict';
import type { Enemy } from '../src/sim.ts';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { LANES, TILE, distToRoad } = await import('../src/map.ts');
const { ENEMIES } = await import('../src/config.ts');
const { lanePlots } = await import('../src/gate-plots.ts');
const ranks = [-1, 0, 1] as const;
const dt = 1 / 60;
const apart = (a: Enemy, b: Enemy) => Math.hypot(a.x - b.x, a.z - b.z);
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-5, x + ' vs ' + y);

for (const [lane, road] of LANES.entries()) {
  // A single rank turns together through every bend on its way to the wall.
  const g = new Sim(1);
  g.plan.spawns = ranks.map(rank => ({ type: 'pikeman', lane, rank, t: 0 }));
  g.startWave();
  g.step(dt);
  const [l, m, r] = g.enemies;
  for (let i = 0; i < 3600 && !m.bash; i++) {
    const x = l.x, z = l.z;
    g.step(dt);
    near(l.d, r.d);
    near(m.d, l.d);
    near(apart(l, m), .98);
    near(apart(m, r), .98);
    assert.ok(Math.hypot(l.x - x, l.z - z) < .16, 'teleport at a corner');
    if (i % 3 === 0) for (const e of g.enemies)
      assert.ok(distToRoad(e.x, e.z) <= TILE / 2, 'left the road');
  }
  assert.ok(m.bash && l.bash && r.bash);
  assert.ok(m.d > road.cum.at(-2)!);

  // The same runner takes exactly as long on an empty road as it does
  // going around a single unit, a complete line or a frozen unit.
  for (const traffic of ['empty', 'single', 'three', 'frozen']) {
    const h = new Sim(1);
    const files = traffic === 'empty' ? [] : traffic === 'three' ? ranks : [0 as const];
    h.plan.spawns = [
      ...files.map(rank => ({ type: 'shieldbearer' as const, lane, rank, t: 0 })),
      { type: 'sandrunner', lane, rank: 0, t: 1 },
    ];
    h.startWave();
    let closest = Infinity, running = 0;
    for (let i = 0; i < 216; i++) {
      h.step(dt);
      const runner = h.enemies.at(-1);
      if (runner?.type !== 'sandrunner') continue;
      if (traffic === 'frozen') h.enemies[0].freeze = 1;
      near(runner.d, ++running * ENEMIES.sandrunner.speed * dt);
      for (const e of h.enemies) {
        assert.ok(Math.abs(e.side) <= 1.33);
        if (e !== runner) closest = Math.min(closest, apart(runner, e));
      }
    }
    assert.ok(running > 150 && closest > .8, traffic + ' closest: ' + closest);
    for (const e of h.enemies) assert.ok(Math.abs(e.side - e.file) < .01, 'did not return to file');
  }

  // A squad on or immediately after a bend can intercept the full line.
  const turn = road.cum[1];
  for (const d of [turn - .9, turn + TILE]) {
    const plot = [...lanePlots[lane].values()].find(p => Math.abs(p.d - d) < .001)!;
    const h = new Sim(1);
    const guard = h.deploy(plot.index, 'guard')!;
    h.plan.spawns = ranks.map(rank => ({ type: 'shieldbearer', lane, rank, t: 0 }));
    h.startWave();
    for (let i = 0; i < 960 && guard.contacts.length < 3; i++) h.step(dt);
    assert.equal(guard.contacts.length, 3, road.name + ' bend ' + d);
  }
}
console.log('All four roads: three abreast, bends, passing, reforming and shield contact passed.');
