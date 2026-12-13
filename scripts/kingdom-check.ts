import assert from 'node:assert/strict';
const page = { search: '' };
Object.defineProperty(globalThis, 'location', { value: page });
let checked = 0;
for (const size of ['small', 'medium', 'large'])
  for (const rivers of ['one', 'many', 'dry']) {
    page.search = '?kingdom=coast-' + size + rivers + '&size=' + size + '&rivers=' + rivers;
    const world: typeof import('../src/world.ts') = await import('../src/world.ts' + page.search);
    const { eastLimit, southLimit, routes, validSite, directions } = world;
    for (let x = -eastLimit; x <= eastLimit; x += 3)
      for (let z = -southLimit; z <= southLimit; z += 3) {
        if (!validSite(x, z)) continue;
        const occupied = new Set<string>();
        const paths = routes(x, z);
        assert.equal(paths.length, 4);
        for (const [side, p] of paths.entries()) {
          assert.ok(p.length >= 2, page.search + ' ' + [x, z, side]);
          assert.deepEqual(p.at(-1), [x, z]);
          const [a, b] = p.at(-2)!,
            [dx, dz] = directions[side];
          assert.ok((a - x) * dx + (b - z) * dz >= 15);
          for (let j = 1; j < p.length; j++) {
            const [ax, az] = p[j - 1],
              [bx, bz] = p[j];
            assert.ok((ax === bx) !== (az === bz));
            for (let d = 0; d < Math.abs(ax - bx) + Math.abs(az - bz); d += 1.5) {
              const id = [ax + d * Math.sign(bx - ax), az + d * Math.sign(bz - az)].join();
              assert.ok(!occupied.has(id), page.search + ' ' + [x, z, side] + ' overlap ' + id);
              occupied.add(id);
            }
          }
        }
        checked++;
      }
  }
console.log(checked + ' settlement sites have four distinct routes and space for gates.');
page.search = '?kingdom=Northwind&x=30&z=-12&size=small&party=builders&rivers=dry';
const { Sim } = await import('../src/sim.ts');
const { SITES, LANES, poseAt, siteAt } = await import('../src/map.ts');
const { seedNumber } = await import('../src/world.ts');
const { milestones } = await import('../src/realm.ts');
let g = new Sim(seedNumber);
const at = (x: number, z: number) => siteAt(x, z)!;
const r = g.realm!;
assert.equal(r.finds.length, 6);
for (let i = 0; i < 4; i++) {
  const offset = i % 2 ? 9 : 12;
  assert.equal(r.gate(g, i, offset), '');
  const p = poseAt(LANES[i], g.gates[i].d, { x: 0, z: 0, heading: 0 });
  assert.equal(Math.hypot(p.x - 30, p.z + 12), offset);
  assert.equal(g.gates[i].x, p.x);
  assert.equal(g.gates[i].z, p.z);
  assert.ok(!g.build(r.gateSlots(i, offset)[0], 'arrow'));
}
for (let kind = 0; kind < 3; kind++) {
  const site = at(24, -6 - 3 * (kind === 0 ? 0 : kind + 2));
  assert.equal(r.build(g, kind, [site]), '');
  assert.ok(!g.build(site, 'arrow'));
}
assert.equal(r.available, 3);
const wall = at(36, -6);
assert.equal(r.build(g, 4, [wall, at(36, -3), at(39, -6)]), '');
assert.equal(SITES[wall].kind, 'corner');
assert.ok(g.build(wall, 'arrow'));
assert.ok(r.explore(g, r.finds[0]));
assert.ok(!r.explore(g, r.finds[0]));
const rune = SITES.findIndex(
  (s, i) =>
    !r.reserved(i) &&
    !g.towerAt(i) &&
    Math.hypot(s.x - g.gates[g.plan.lanes[0]].x, s.z - g.gates[g.plan.lanes[0]].z) < 4.3 &&
    Math.hypot(s.x - g.gates[g.plan.lanes[0]].x, s.z - g.gates[g.plan.lanes[0]].z) > 4,
);
assert.ok(rune >= 0);
assert.equal(r.build(g, 6, [rune]), '');
assert.equal(r.remove(g, wall), 'Choose a workshop, rune or empty wall.');
const testSite = at(24, -9);
assert.equal(r.build(g, 3, [testSite]), '');
const beds = r.beds;
assert.equal(r.remove(g, testSite), '');
assert.equal(r.beds, beds - 4);
assert.ok(r.dispatch(g, 1));
assert.ok(!r.dispatch(g, 1));

function roundTrip() {
  const snap = JSON.stringify(g.checkpoint());
  const resumed = new Sim(seedNumber);
  resumed.restore(JSON.parse(snap));
  assert.equal(JSON.stringify(resumed.checkpoint()), snap);
  g = resumed;
}
roundTrip();
// Allow leaks here to test the entire campaign lifecycle independently of balance.
g.hp = g.maxHp = 1_000_000;
for (let wave = 1; wave <= 100; wave++) {
  assert.equal(g.wave, wave);
  assert.equal(g.phase, 'build');
  assert.ok(g.plan.spawns.length);
  if (wave % 10 === 0) assert.ok(g.plan.spawns.some((s) => s.type === 'boss'));
  if (wave === 100) assert.equal(new Set(g.plan.spawns.filter((s) => s.type === 'boss').map((s) => s.lane)).size, 4);
  if (wave === 2) assert.equal(g.realm!.at(rune), undefined);
  if (wave === 4) assert.equal(g.realm!.trip, -1);
  if (wave === 5) {
    g.realm!.study = 3;
    g.realm!.studyLeft = 3;
  }
  if (wave === 8) {
    assert.ok(g.realm!.tech.includes(3));
    assert.equal(g.realm!.charges, 2);
  }
  if (milestones.slice(1).includes(wave)) assert.ok(g.realm!.upgrade(g));
  g.startWave();
  for (let step = 0; step < 1200 && String(g.phase) === 'wave'; step++) {
    g.step(1 / 8);
    g.events.length = 0;
  }
  if (wave === 100) break;
  assert.equal(String(g.phase), 'draft');
  assert.ok(g.draft.length);
  roundTrip();
  g.pick(0);
}
assert.equal(g.phase, 'won');
assert.equal(g.realm!.tier, 7);
console.log(
  'Passed economy, gates, construction, bosses, 99 draft reloads and 100 waves with an inflated keep health pool.',
);
