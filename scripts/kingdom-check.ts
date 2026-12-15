import assert from 'node:assert/strict';
Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { isBoss } = await import('../src/invasions.ts');
const { SITES, LANES, poseAt, siteAt } = await import('../src/map.ts');
const seedNumber = 1;
const { milestones, crafts, costs, plotDistance, fromTown, villageKinds } = await import('../src/realm.ts');
const { gatePlotAt, lanePlots, roadPlots } = await import('../src/gate-plots.ts');
const placement = new Sim(seedNumber);
const kingdom = placement.realm!;
assert.ok(kingdom.gates.every(Boolean));
const originalStock = [...kingdom.stock];
assert.ok(kingdom.moveGate(placement, 0, 3));
assert.ok(kingdom.moveGate(placement, 0, LANES[0].len - 1.5));
assert.ok(kingdom.moveGate(placement, 0, 13));
let bends = 0;
for (const [i, plots] of lanePlots.entries()) {
  const gate = placement.gates[i];
  assert.equal(kingdom.moveGate(placement, i, 6), '');
  assert.match(kingdom.gate(placement, i, 12), /one gate/);
  assert.ok(kingdom.moveGate(placement, i, 6));
  gate.damage = 7;
  gate.level = 2;
  gate.fitting = 'ward';
  for (const plot of plots.values()) {
    if (plot.offset !== 6) assert.equal(kingdom.moveGate(placement, i, plot.offset), '');
    assert.equal(gatePlotAt(gate.x, gate.z), plot);
    const pose = poseAt(LANES[i], gate.d, { x: 0, z: 0, heading: 0 });
    assert.equal(pose.x, gate.x);
    assert.equal(pose.z, gate.z);
    assert.ok(Math.cos(plot.turn - pose.heading) < -0.999);
    if (LANES[i].cum.includes(LANES[i].len - plot.offset)) {
      bends++;
      assert.ok(gate.compact);
    }
    assert.equal(kingdom.buildings.filter(b => b.kind === 7).length, placement.gates.filter((g) => kingdom.gates[g.lane] && !g.compact).length * 2);
    if (!gate.compact) assert.ok(plot.wings.every((site) => kingdom.at(site)?.kind === 7));
  }
  assert.equal(gate.level, 2);
  assert.equal(gate.damage, 7);
  assert.equal(gate.fitting, 'ward');
  assert.equal(gate.d, 4.5);
}
assert.ok(bends > 0);
assert.deepEqual(kingdom.stock, originalStock);
const reload = new Sim(seedNumber);
reload.restore(JSON.parse(JSON.stringify(placement.checkpoint())));
assert.deepEqual(reload.gates, placement.gates);
assert.deepEqual(reload.realm!.buildings, kingdom.buildings);
reload.startWave();
assert.ok(reload.realm!.moveGate(reload, 0, 9));
for (let step = 0; step < 600 && !reload.enemies.some((e) => e.bash); step++) reload.step(1 / 60);
const attacker = reload.enemies.find((e) => e.bash);
assert.ok(attacker && attacker.d < reload.gates[attacker.lane].d);
assert.ok(reload.gates[attacker.lane].damage > 7);

// Placing by an existing tower must never replace it or reserve the other shoulder.
const crowded = new Sim(seedNumber);
const spot = roadPlots.find((p) => crowded.realm!.gateWings(crowded, p).length === 2)!;
assert.ok(crowded.build(spot.wings[0], 'arrow'));
assert.equal(crowded.realm!.moveGate(crowded, spot.lane, spot.offset), '');
assert.ok(crowded.gates[spot.lane].compact);
assert.ok(crowded.towerAt(spot.wings[0]));
assert.equal(crowded.realm!.buildings.filter(b => b.kind === 7).length, 6);
console.log(
  roadPlots.length +
    ' road positions, including ' +
    bends +
    ' bends, pass gate placement, relocation, save and combat checks.',
);

let g = new Sim(seedNumber);
const at = (x: number, z: number) => siteAt(x, z)!;
const r = g.realm!;
assert.deepEqual(crafts, ['Woodcutters', 'Quarry', 'Farm', 'Cottage', 'Wall', 'Stockhouse']);
assert.equal(costs.length, crafts.length);
assert.equal(r.local.length, 3);
assert.ok(r.build(g, crafts.length, [at(6, -9)]));
for (let i = 0; i < 4; i++) {
  const offset = i % 2 ? 9 : 12;
  assert.equal(r.moveGate(g, i, offset), '');
  const p = poseAt(LANES[i], g.gates[i].d, { x: 0, z: 0, heading: 0 });
  assert.equal(Math.hypot(p.x, p.z), offset);
  assert.equal(g.gates[i].x, p.x);
  assert.equal(g.gates[i].z, p.z);
  assert.ok(!g.build(r.gateSlots(i, offset)[0], 'arrow'));
}
for (let kind = 0; kind < 3; kind++) {
  const site = at(6 + 3 * kind, 6);
  assert.equal(r.build(g, kind, [site]), '');
  assert.ok(!g.build(site, 'arrow'));
}
assert.equal(r.available, 3);
const wall = at(-9, -9);
assert.equal(r.build(g, 4, [wall, at(-9, -6), at(-6, -9)]), '');
assert.equal(SITES[wall].kind, 'corner');
assert.ok(g.build(wall, 'arrow'));
// Any village building can be the first building in a distant region.
const frontier = new Sim(seedNumber);
const land = frontier.realm!;
const remote = SITES.findIndex((s, i) => !land.reserved(i) && fromTown(i) >= 15);
assert.ok(remote >= 0);
for (const kind of villageKinds) assert.equal(land.placement(frontier, kind, [remote]), '');
assert.equal(land.build(frontier, 3, [remote]), '');
assert.equal(land.buildings.length, 37);
assert.equal(land.build(frontier, 1, [remote]), 'Choose clear ground.');
assert.equal(land.stock[2], 60);
assert.equal(frontier.mods.dmgAll, 1);
const { streetPlan } = await import('../src/streets.ts');
const plan = streetPlan(frontier);
assert.equal(plan.paths.size, 1);
assert.ok(plan.stretches.length > 0);
const fresh = SITES.findIndex((s, i) => !land.reserved(i) && plotDistance(i, remote) > 5 && land.yieldBonus(i, 0) === 1);
assert.ok(fresh >= 0);
const path = plan.preview(fresh);
assert.ok(path.length > 1);
assert.ok(!plan.paths.has(fresh));
const before = land.income()[0];
assert.equal(land.build(frontier, 0, [fresh]), '');
assert.deepEqual(streetPlan(frontier).paths.get(fresh), path);
const percent = land.delivery(fresh).percent;
assert.ok(percent < 100);
for (let i = 1; i <= 3; i++) {
  const expected = before + Math.round(16 * percent / 100);
  assert.equal(land.income()[0], expected);
  const timber = land.stock[0];
  land.harvest(frontier);
  assert.equal(land.stock[0] - timber, expected);
}
const neighbour = SITES.findIndex(
  (s, i) => !land.reserved(i) && plotDistance(i, fresh) === 1 && land.yieldBonus(i, 0) === 0.5,
);
assert.ok(neighbour >= 0);
assert.equal(land.build(frontier, 0, [neighbour]), '');
assert.equal(land.baseOutput(land.at(neighbour)!), 12);
assert.equal(land.baseOutput(land.at(fresh)!), 16);
const reloaded = new Sim(seedNumber);
reloaded.restore(JSON.parse(JSON.stringify(frontier.checkpoint())));
assert.deepEqual(reloaded.realm!.at(remote), land.at(remote));
assert.deepEqual(reloaded.realm!.income(), land.income());
console.log('Remote placement, street previews and harvests pass after a reload.');
const { groundY, keepY, lowland, roadY } = await import('../src/grade.ts');
const { hill } = await import('../src/world.ts');
assert.equal(keepY, lowland + hill(0, 0) * 2.1);
for (const s of SITES) assert.equal(groundY(s.x, s.z), lowland + hill(s.x, s.z) * 2.1);
for (const lane of LANES)
  for (let d = 0.05; d < lane.len; d += 0.1) {
    const a = poseAt(lane, d - 0.05, { x: 0, z: 0, heading: 0 });
    const b = poseAt(lane, d + 0.05, { x: 0, z: 0, heading: 0 });
    assert.ok(Math.abs(roadY(a.x, a.z) - roadY(b.x, b.z)) < 0.4);
  }
assert.equal(r.remove(g, wall), 'Choose a village building or empty wall.');
const testSite = at(6, -9);
assert.equal(r.build(g, 3, [testSite]), '');
const beds = r.beds;
assert.equal(r.remove(g, testSite), '');
assert.equal(r.beds, beds - 4);

function roundTrip() {
  const snap = JSON.stringify(g.checkpoint());
  const resumed = new Sim(seedNumber);
  resumed.restore(JSON.parse(snap));
  assert.equal(JSON.stringify(resumed.checkpoint()), snap);
  g = resumed;
}
roundTrip();
if (process.argv.includes('--opening')) process.exit(0);
// Allow leaks here to test the entire campaign lifecycle independently of balance.
g.hp = g.maxHp = 1_000_000;
for (let wave = 1; wave <= 100; wave++) {
  assert.equal(g.wave, wave);
  assert.equal(g.phase, 'build');
  assert.ok(g.plan.spawns.length);
  if (wave % 10 === 0) assert.ok(g.plan.spawns.some((s) => isBoss(s.type)));
  if (wave === 100) assert.equal(new Set(g.plan.spawns.filter((s) => isBoss(s.type)).map((s) => s.lane)).size, 4);
  assert.equal(g.realm!.charges, 1);
  g.realm!.charges = 0;
  if (wave === 4) {
    assert.equal(g.realm!.event, 0);
    const stone = g.realm!.stock[1];
    g.realm!.choose(g, true);
    assert.equal(g.realm!.stock[1], stone + 85);
    assert.equal(g.realm!.event, -1);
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
