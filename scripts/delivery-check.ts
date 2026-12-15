import assert from 'node:assert/strict';

// Exercise just the harvest boundaries, without playing through combat.
Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { siteAt, SITES } = await import('../src/map.ts');
const { STOCKHOUSE, REGROW_WAVES, LOGGING_RADIUS, plotDistance } = await import('../src/realm.ts');
const { streetPlan } = await import('../src/streets.ts');
const { distance, deposit } = await import('../src/world.ts');
const game = new Sim(1), r = game.realm!;
const base = r.income();
const near = siteAt(6, 3)!, middle = siteAt(18, 6)!, far = siteAt(33, 6)!;
const store = siteAt(30, 6)!;
assert.equal(r.placement(game, STOCKHOUSE, [store]), '');
assert.equal(r.pineHint(game, near).count, 3);
for (const [kind, site] of [near, middle, far].entries()) assert.equal(r.build(game, kind, [site]), '');
assert.deepEqual([near, middle, store, far, SITES.findIndex(s => distance(s.x, s.z) >= 45)].map(i => r.delivery(i).percent), [100, 95, 75, 70, 50]);
const workshops = [near, middle, far].map(site => r.at(site)!);
const amounts = workshops.map((b, i) => Math.round(r.baseOutput(b) * [1, .95, .7][i]));
assert.deepEqual(workshops.map(b => r.output(b)), amounts);
const original = streetPlan(game);
const yard = r.at(near)!;
const tree = yard.logging!.tree;
assert.notEqual(tree, near);
const pine = SITES[tree];
assert.equal(deposit(pine.x,pine.z), 'wood');
const trail = original.trails.get(near)!;
assert.deepEqual(trail[0], original.deliveries.get(near)![0]);
const tip = trail.at(-1)!;
assert.equal(Math.hypot(tip.x-pine.x,tip.z-pine.z), 1);
assert.equal(r.output(yard), amounts[0]);
for (const path of original.deliveries.values()) {
  const end = path.at(-1)!;
  assert.ok(end.road && distance(end.x, end.z) === 3);
}
for (let wave = 1; wave <= 3; wave++) {
  const expected = base.map((n, i) => n + amounts[i]);
  const before = [...r.stock];
  assert.deepEqual(r.income(), expected);
  r.harvest(game);
  assert.deepEqual(r.stock, before.map((n, i) => n + expected[i]));
  if (wave === 1) {
    const reload = new Sim(1);
    reload.restore(JSON.parse(JSON.stringify(game.checkpoint())));
    assert.equal(reload.realm!.output(reload.realm!.at(far)!), amounts[2]);
    assert.deepEqual(reload.realm!.income(), r.income());
    assert.deepEqual(reload.realm!.at(near)!.logging, { tree, elapsed: 1 });
  }
}
assert.deepEqual(r.stumps, [{site: tree, age: 0}]);
assert.notEqual(yard.logging!.tree, tree);
assert.equal(yard.lastCut, tree);
assert.deepEqual(streetPlan(game).pickups.get(near)!.at(-1), tip);
assert.equal(r.stockhouseBenefit(store), 'Higher yield for 2 workshops');
const free = r.available;
assert.equal(r.build(game, STOCKHOUSE, [store]), '');
assert.equal(r.available, free);
assert.equal(r.delivery(near).destination, null);
assert.deepEqual(r.delivery(far), { destination: store, percent: 100 });
const end = streetPlan(game).deliveries.get(far)!.at(-1)!;
assert.deepEqual([end.x, end.z], [SITES[store].x, SITES[store].z + 1]);
r.harvest(game);
assert.deepEqual(r.lastHarvest, base.map((n, i) => n + r.baseOutput(workshops[i])));
assert.equal(r.stumps[0].age, 1);
assert.equal(r.remove(game, store), '');
assert.equal(r.delivery(far).percent, 70);
assert.equal(r.output(r.at(far)!), amounts[2]);
r.harvest(game);
r.at(far)!.workers++;
r.harvest(game);
assert.equal(r.stumps.find(s => s.site === tree)?.age, 3);
assert.equal(r.lastHarvest[2], base[2] + r.output(r.at(far)!));
r.harvest(game);
assert.equal(r.lastHarvest[2], base[2] + r.output(r.at(far)!));
// Exhaust this small grove, then check that the first pine becomes usable
// exactly twelve waves after felling, without a free load from a new sapling.
assert.equal(REGROW_WAVES, 12);
assert.ok(plotDistance(near, tree) <= LOGGING_RADIUS);
for (let age = 5; age < REGROW_WAVES; age++) {
  r.harvest(game);
  assert.equal(r.stumps.find(s => s.site === tree)?.age, age);
  assert.notEqual(yard.logging!.tree, tree);
}
assert.ok(yard.logging!.plantedAge !== undefined);
assert.equal(r.pineHint(game, near).count, 0);
assert.equal(r.output(yard), 0);
assert.equal(r.lastHarvest[0], base[0]);
r.harvest(game);
assert.ok(!r.stumps.some(s => s.site === tree));
assert.equal(yard.logging!.tree, tree);
assert.equal(yard.logging!.plantedAge, undefined);
assert.equal(r.output(yard), amounts[0]);
assert.equal(r.lastHarvest[0], base[0]);
// A remote woodcutter earns timber on each cutting wave. A stockhouse
// restores the full upgraded output without resetting the cut.
const remote = new Sim(1), town = remote.realm!;
const regular = town.income()[0];
for (const tile of [near, middle]) assert.equal(town.build(remote, 3, [tile]), '');
assert.equal(town.build(remote, 0, [far]), '');
const crew = town.at(far)!;
const timber = town.baseOutput(crew);
town.harvest(remote);
assert.equal(town.lastHarvest[0], regular + Math.round(timber * .7));
crew.workers = 0;
town.harvest(remote);
assert.equal(town.lastHarvest[0], regular);
assert.equal(crew.logging!.elapsed, 1);
assert.equal(crew.lastCut, undefined);
crew.workers = 1;
crew.level++;
town.harvest(remote);
assert.equal(town.lastHarvest[0], regular + Math.round(2 * timber * .7));
assert.equal(town.build(remote, STOCKHOUSE, [store]), '');
assert.equal(crew.logging!.elapsed, 2);
town.harvest(remote);
assert.equal(town.lastHarvest[0], regular + 2 * timber);
assert.equal(crew.logging!.elapsed, 0);

// Skip combat and check the actual draft boundary. Choosing a perk sends
// the visual haul once, without paying the cleared wave a second time.
const draft = new Sim(1), village = draft.realm!;
assert.equal(village.build(draft, 0, [near]), '');
const expected = village.income()[0] + village.stock[0];
draft.plan.spawns.length = 0;
draft.startWave();
draft.step(1 / 60);
assert.equal(draft.phase, 'draft');
assert.equal(village.stock[0], expected);
assert.ok(!draft.events.some(e => e.t === 'haul'));
const resumed = new Sim(1);
resumed.restore(JSON.parse(JSON.stringify(draft.checkpoint())));
assert.equal(resumed.realm!.at(near)!.lastCut, village.at(near)!.lastCut);
resumed.pick(0);
resumed.pick(0);
assert.equal(resumed.events.filter(e => e.t === 'haul').length, 1);
assert.equal(resumed.realm!.stock[0], expected);
console.log('Per-wave yields, distance loss, stockhouse recovery, cutting, regrowth and perk-triggered hauling passed.');
