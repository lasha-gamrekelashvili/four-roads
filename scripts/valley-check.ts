import assert from 'node:assert/strict';

// A short opening check. No saved game or full campaign is needed.
Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { regions } = await import('../src/invasions.ts');
const { SITES, RING, OUTER, TILE, PORTAL_CLEARANCE, siteAt, LANES, distToRoad } = await import('../src/map.ts');
const { gatePlotAt } = await import('../src/gate-plots.ts');
const { deposit } = await import('../src/world.ts');
const { groundY, roadY, keepY } = await import('../src/grade.ts');
// The tower buffer follows the portal, even on a newly built wall.
const entrances = new Sim(1);
for (const { pts: [[x, z]] } of LANES) {
  const radius = PORTAL_CLEARANCE * TILE;
  const inside = SITES.findIndex(s => Math.hypot(s.x - x, s.z - z) < radius);
  const outside = SITES.findIndex(s => {
    const d = Math.hypot(s.x - x, s.z - z);
    return d >= radius && d < radius + TILE && distToRoad(s.x, s.z) === TILE;
  });
  assert.ok(inside >= 0 && outside >= 0);
  const gold = entrances.gold;
  assert.equal(entrances.build(inside, 'arrow'), null);
  assert.equal(entrances.realm!.placement(entrances, 0, [inside]), '');
  assert.equal(entrances.realm!.build(entrances, 4, [inside]), '');
  assert.equal(entrances.build(inside, 'archers'), null);
  assert.equal(entrances.gold, gold);
  assert.ok(entrances.build(outside, 'arrow'));
}
const sim = new Sim(1), r = sim.realm!;
assert.equal(r.population, 6);
assert.equal(r.tier, 1);
const openings = new Set<number>(), drafts = new Set<string>();
for (let seed = 1; seed <= 16; seed++) {
  const run = new Sim(seed);
  assert.deepEqual(run.realm, r);
  assert.equal(run.gold, sim.gold);
  const lane = run.laneOrder[0];
  assert.deepEqual(run.plan.lanes, [lane]);
  assert.deepEqual(run.plan.opening, [lane]);
  assert.ok(run.plan.spawns.length > 0);
  assert.ok(run.plan.spawns.every(s => s.lane === lane && s.type === regions[lane].basic));
  openings.add(lane);
  run.plan.spawns.length = 0;
  run.startWave();
  run.step(1 / 60);
  drafts.add(run.draft.map(c => c.id).sort().join());
}
assert.equal(openings.size, 4);
assert.ok(drafts.size > 1);
assert.equal(sim.gold, 250);
assert.deepEqual(r.stock, [150, 80, 60]);
assert.deepEqual(r.gates, [true, true, true, true]);
assert.equal(SITES.filter(s => s.kind === 'corner').length, 4);
assert.equal(SITES.filter(s => s.kind === 'wall').length, 24);
for (const g of sim.gates) {
  assert.equal(g.d, LANES[g.lane].len - RING);
  assert.equal(sim.gateHp(g), sim.gateMax(sim.gates[0]));
  assert.ok(sim.gateHp(g) > 0);
  const plot = gatePlotAt(g.x, g.z)!;
  assert.equal(plot.lane, g.lane);
  assert.equal(plot.wings.length, 2);
  assert.equal(roadY(g.x, g.z), keepY);
  for (const i of plot.wings) assert.equal(r.at(i)?.kind, 7);
}
for (const {x, z, kind} of SITES) {
  if (kind !== 'ground') assert.equal(groundY(x, z), keepY);
  if (distToRoad(x, z) === TILE) assert.equal(deposit(x, z), 'food');
}
const first = sim.plan.lanes[0];
const walls = SITES.flatMap((s, i) => s.kind === 'wall' && s.side === first ? [i] : []);
assert.equal(walls.length, 6);
const lawn = siteAt(6, 6)!;
assert.equal(sim.range('arrow', 1, walls[0]), 1.25 * sim.range('arrow', 1, lawn));
assert.ok(sim.fits('archers', walls[0]) && !sim.fits('archers', lawn));
assert.ok(sim.build(walls[0], 'arrow'));
assert.equal(r.remove(sim, walls[1]), '');
assert.equal(r.build(sim, 3, [lawn]), '');
const saved = JSON.parse(JSON.stringify(sim.checkpoint()));
const resumed = new Sim(2);
resumed.restore(saved);
assert.deepEqual(JSON.parse(JSON.stringify(resumed.checkpoint())), saved);
assert.equal(SITES[walls[1]].kind, 'ground');
assert.equal(resumed.towerAt(walls[0])?.type, 'arrow');
assert.equal(resumed.realm!.at(lawn)?.kind, 3);
assert.equal(resumed.realm!.moveGate(resumed, first, RING + TILE), '');
assert.equal(resumed.realm!.moveGate(resumed, first, RING), '');

// Check both towers can acquire a target already standing outside the gate.
const defense = new Sim(1);
const gate = defense.gates[defense.plan.lanes[0]];
const corners = SITES.flatMap((s, i) =>
  s.kind === 'corner' && Math.hypot(s.x - gate.x, s.z - gate.z) === RING ? [i] : []);
assert.equal(corners.length, 2);
defense.startWave();
for (let i = 0; i < 60 * 60 && !defense.enemies.some(e => e.bash); i++) defense.step(1 / 60);
const foe = defense.enemies.find(e => e.bash)!;
assert.ok(foe);
for (const spot of corners) {
  const s = SITES[spot];
  const reach = defense.stats('arrow', 1, spot).range;
  assert.equal(reach, 6 * TILE);
  assert.ok(Math.hypot(foe.x - s.x, foe.z - s.z) <= reach);
  assert.ok(defense.build(spot, 'arrow'));
}
for (let i = 0; i < 24; i++) defense.step(1 / 60);
assert.ok(defense.towers.every(t => t.shots > 0));
console.log('Fortified Valley opening, corner coverage, gate moves, building and restore passed.');

// Build in arbitrary order. Shared corners and existing walls cost nothing twice.
const ring = new Sim(3), town = ring.realm!;
const active = ring.plan.lanes[0];
const firstPlan = town.outerPlan(ring, active);
const occupied = firstPlan.missing[2];
assert.ok(ring.build(occupied, 'arrow'));
assert.deepEqual(town.outerPlan(ring,active).blocked, [occupied]);
const before = [...town.stock];
assert.ok(town.buildOuter(ring,active));
assert.deepEqual(town.stock,before);
ring.sell(ring.towerAt(occupied)!);
town.stock = [1_000,1_000,60];
const innerMax = ring.gateMax(ring.gates[active]);
for (const lane of [3,1,0,2]) {
  const {plot} = town.outerPlan(ring,lane);
  assert.equal(roadY(plot.x,plot.z),keepY);
  assert.equal(town.buildOuter(ring,lane),'');
  assert.ok(town.outerPlan(ring,lane).complete);
  assert.ok(town.buildOuter(ring,lane));
  assert.ok(town.moveGate(ring,lane,OUTER));
  assert.equal(ring.outerGate(lane)!.d, LANES[lane].len - OUTER);
}
assert.equal(ring.gateMax(ring.gates[active]),innerMax);
assert.equal(town.buildings.filter(b=>b.kind===4).length,28+52);
assert.deepEqual(town.stock,[652,856,60]);
assert.equal(new Set(town.buildings.map(b=>b.site)).size, town.buildings.length);
const again = new Sim(4);
again.restore(JSON.parse(JSON.stringify(ring.checkpoint())));
assert.equal(again.gates.length,8);
assert.equal(SITES.filter(s=>s.kind==='corner').length,8);
const outer = again.outerGate(active)!, inner = again.gates[active];
again.startWave();
for (let i=0;i<60*60 && !outer.damage;i++) again.step(1/60);
assert.ok(outer.damage>0);
assert.equal(inner.damage,0);
outer.damage=again.gateMax(outer)-.01;
for (let i=0;i<60*10 && !inner.damage;i++) again.step(1/60);
assert.ok(outer.broken && inner.damage>0);
assert.ok(again.enemies.some(e=>e.targetGate===inner));
console.log('Outer wall, shared corners, obstruction, save and sequential gate breaches passed.');
