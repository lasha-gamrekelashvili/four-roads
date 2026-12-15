import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { supplySite } = await import('../src/supply-route.ts');
const { SITES, OUTER } = await import('../src/map.ts');
const { CUT_WAVES, REGROW_WAVES, plotDistance } = await import('../src/realm.ts');
const { TOWER_ORDER } = await import('../src/config.ts');
const { supplies, supplyAt, supplyPlans } = await import('../src/supplies.ts');
const { deposit } = await import('../src/world.ts');

const empty = Array(8).fill(0);
assert.equal(new Set(supplies.map(s => s.effect)).size, 8);
assert.equal(supplies.length, 8);

// Find and build both workshops directly from a fresh start, in either order.
for (const {wood, stone} of supplyPlans) for (const ids of [[wood, stone], [stone, wood]]) {
  const g = new Sim(1), r = g.realm!;
  for (const id of ids) {
    const site = supplySite(g, id);
    assert.ok(site !== null);
    const {x, z} = SITES[site];
    assert.notEqual(Math.max(Math.abs(x), Math.abs(z)), OUTER);
    assert.equal(supplyAt(site), null);
    const kind = supplies[id].kind;
    assert.equal(r.supplyPreview(g, site, kind), id);
    assert.equal(r.build(g, kind, [site]), '');
  }
  r.harvest(g);
  r.harvest(g);
  assert.equal(r.supplies[wood], 2);
  assert.equal(r.supplies[stone], 2);
}

const deposits = SITES.map((_, i) => supplyAt(i));
for (const [id, {kind, region, name}] of supplies.entries()) {
  assert.equal(supplyPlans[region][kind === 0 ? 'wood' : 'stone'], id);
  const g = new Sim(1), r = g.realm!;
  const sources = deposits.flatMap((s, i) => s !== null && supplies[s].kind === kind ? [i] : []);
  // Test exhaustion or obstruction without a second source taking over.
  const site = SITES.findIndex((_, i) => {
    if (deposits[i] !== null) return false;
    const near = sources.filter(j => plotDistance(i, j) <= 2);
    return near.length === 1 && deposits[near[0]] === id && plotDistance(i, near[0]) === 2
      && (kind === 0 || g.fits('arrow', near[0]));
  });
  assert.ok(site >= 0, name);
  const source = sources.find(j => plotDistance(site, j) === 2)!;
  assert.equal(deposit(SITES[source].x, SITES[source].z), kind === 0 ? 'wood' : 'stone');
  assert.equal(r.supplyPreview(g, site, kind), id);
  assert.equal(r.supplyPreview(g, site, 2), null);
  assert.equal(r.build(g, kind, [site]), '');
  const b = r.at(site)!;
  assert.equal(r.supplyFor(g, b), id);
  assert.ok(r.delivery(site).percent < 100);
  assert.equal(r.supplyIncome(g)[id], 1);
  b.workers = 0;
  r.harvest(g);
  assert.deepEqual(r.supplies, empty);
  b.level = 3;
  b.workers = 2;
  const expected = empty.map((_, i) => i === id ? 2 : 0);
  assert.deepEqual(r.supplyIncome(g), expected);
  const base = r.income();
  r.harvest(g);
  assert.deepEqual(r.lastHarvest, base);
  assert.deepEqual(r.supplies, expected);
  const saved = new Sim(1);
  saved.restore(JSON.parse(JSON.stringify(g.checkpoint())));
  assert.deepEqual(saved.realm!.supplies, expected);
  assert.deepEqual(saved.realm!.supplyIncome(saved), expected);

  if (kind === 0) {
    assert.equal(b.logging!.tree, source);
    for (let i = 1; i < CUT_WAVES; i++) r.harvest(g);
    assert.equal(r.supplies[id], 2 * CUT_WAVES);
    assert.equal(b.lastCut, source);
  } else {
    assert.ok(g.build(source, 'arrow'));
  }
  assert.equal(r.supplyFor(g, b), null);
  assert.deepEqual(r.supplyIncome(g), empty);
}

// A workshop built on top of a regional tree can plant ordinary timber
// in its own yard. Even after maturity the old deposit must stay covered.
const yard = new Sim(1), r = yard.realm!;
const lone = deposits.findIndex((id, i) => id !== null && supplies[id].kind === 0 && !r.pineHint(yard, i).count);
assert.ok(lone >= 0);
assert.equal(r.build(yard, 0, [lone]), '');
for (let i = 0; i <= REGROW_WAVES; i++) r.harvest(yard);
assert.equal(r.at(lone)!.lastCut, lone);
assert.deepEqual(r.supplies, empty);

for (const type of TOWER_ORDER) for (const id of supplies.keys()) {
  const g = new Sim(1), r = g.realm!;
  g.unlocked.add(type);
  g.gold = 2000;
  const site = SITES.findIndex((_, i) => g.fits(type, i));
  const opening = r.stock.slice();
  const [wood, stone] = g.basicCost(type, 1);
  assert.ok(wood > 0 && stone > 0);
  r.stock[1] = stone - 1;
  assert.equal(g.build(site, type), null);
  assert.equal(g.gold, 2000);
  r.stock[1] = opening[1];
  const tower = g.build(site, type)!;
  assert.deepEqual(r.stock, [opening[0] - wood, opening[1] - stone, opening[2]]);
  const [moreWood, moreStone] = g.basicCost(type, 2);
  assert.ok(moreWood > 0 && moreStone > 0);
  const stock = r.stock.slice();
  r.stock[0] = moreWood - 1;
  assert.equal(g.upgrade(tower), false);
  assert.equal(r.stock[1], stock[1]);
  r.stock[0] = stock[0];
  assert.ok(g.upgrade(tower));
  assert.deepEqual(r.stock, [stock[0] - moreWood, stock[1] - moreStone, stock[2]]);
  assert.equal(tower.level, 2);
  const cost = g.upgradeCost(tower)!;
  r.supplies.fill(2);
  assert.equal(g.upgrade(tower), false);
  for (const missing of ['material', 'gold']) {
    g.gold = missing === 'gold' ? cost - 1 : cost;
    r.supplies[id] = missing === 'material' ? 1 : 2;
    const before: number[] = [g.gold, tower.spent, tower.level, ...r.supplies];
    assert.equal(g.upgrade(tower, id), false);
    assert.deepEqual([g.gold, tower.spent, tower.level, ...r.supplies], before);
  }
  g.gold = cost;
  const spent = tower.spent;
  assert.ok(g.upgrade(tower, id));
  assert.equal(tower.material, id);
  assert.equal(tower.level, 3);
  assert.equal(g.gold, 0);
  assert.equal(tower.spent, spent + cost);
  assert.deepEqual(r.supplies, empty.map((_, i) => i !== id ? 2 : 0));
}
console.log('All eight regional supplies, sources, staffing, harvests, saves and tower costs passed.');
