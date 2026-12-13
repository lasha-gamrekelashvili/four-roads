import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const page = { search: '' };
Object.defineProperty(globalThis, 'location', { value: page });
// A live game imports one map for its lifetime. Load fresh instances for
// three sites bordering the same stream at different elevations.
if (process.argv[2] === 'river') {
  const [x, z, level] = process.argv.slice(3).map(Number);
  page.search = '?kingdom=5651087&rivers=many&x=' + x + '&z=' + z;
  const { groundY, keepY, lowland, grades } = await import('../src/grade.ts');
  const { founded, hill, wet } = await import('../src/world.ts');
  const { SITES, streamAt } = await import('../src/map.ts');
  const { Sim } = await import('../src/sim.ts');
  const sim = new Sim(5);
  assert.ok(founded);
  assert.equal(keepY, lowland + level * 2.1);
  assert.ok(grades.some((road) => road[1].bridge));
  for (const road of grades) {
    assert.equal(road[0].y, keepY);
    for (let j = 1; j < road.length; j++) assert.equal(road[j - 1].end, road[j].start);
  }
  let stream = 0;
  for (const [i, s] of SITES.entries()) {
    assert.equal(streamAt(s.x, s.z), wet(s.x, s.z));
    if (wet(s.x, s.z)) {
      stream++;
      assert.ok(groundY(s.x, s.z) < lowland);
      assert.ok(sim.realm!.reserved(i));
      assert.ok(!sim.build(i, 'arrow'));
    } else assert.equal(groundY(s.x, s.z), lowland + hill(s.x, s.z) * 2.1);
  }
  assert.ok(stream);
  const { roadPlots } = await import('../src/gate-plots.ts');
  const bridge = roadPlots.find((p) => streamAt(p.x, p.z));
  assert.ok(bridge);
  assert.equal(sim.realm!.gate(sim, bridge.lane, bridge.offset), '');
  assert.equal(sim.gates[bridge.lane].d, bridge.d);
  process.exit(0);
}
for (const pos of [
  [-21, 12, 0],
  [-15, -9, 1],
  [21, -3, 2],
])
  execFileSync(process.execPath, [fileURLToPath(import.meta.url), 'river', ...pos.map(String)], { stdio: 'inherit' });
console.log('Lowland, hillside and summit keeps preserve the river and have continuous roads.');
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
const { gatePlotAt, lanePlots, roadPlots } = await import('../src/gate-plots.ts');
const placement = new Sim(seedNumber);
const kingdom = placement.realm!;
kingdom.stock = [0, 0, 0];
assert.ok(kingdom.gate(placement, 0, 6));
assert.ok(!kingdom.gates[0]);
kingdom.stock = [150, 80, 50];
assert.ok(kingdom.moveGate(placement, 0, 9));
assert.ok(kingdom.gate(placement, 0, 3));
assert.ok(kingdom.gate(placement, 0, LANES[0].len - 1.5));
assert.ok(kingdom.gate(placement, 0, 13));
let bends = 0;
for (const [i, plots] of lanePlots.entries()) {
  const gate = placement.gates[i];
  assert.equal(kingdom.gate(placement, i, 6), '');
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
    assert.equal(kingdom.buildings.length, placement.gates.filter((g) => kingdom.gates[g.lane] && !g.compact).length * 2);
    if (!gate.compact) assert.ok(plot.wings.every((site) => kingdom.at(site)?.kind === 7));
  }
  assert.equal(gate.level, 2);
  assert.equal(gate.damage, 7);
  assert.equal(gate.fitting, 'ward');
  assert.equal(gate.d, 4.5);
}
assert.ok(bends > 0);
assert.deepEqual(kingdom.stock, [62, 40, 50]);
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
assert.equal(crowded.realm!.gate(crowded, spot.lane, spot.offset), '');
assert.ok(crowded.gates[spot.lane].compact);
assert.ok(crowded.towerAt(spot.wings[0]));
assert.equal(crowded.realm!.buildings.length, 0);
console.log(
  roadPlots.length +
    ' road positions, including ' +
    bends +
    ' bends, pass gate placement, relocation, save and combat checks.',
);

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
// Distant landmarks cannot be bought remotely. A chain of real homes
// reaches them and claims each reward once, without a scouting fee.
assert.ok(!r.explore(g, r.finds[0]));
const frontier = new Sim(seedNumber);
const land = frontier.realm!;
land.stock = [10000, 10000, 50];
const target = land.finds[0];
const remote = SITES.findIndex((s, i) => !land.reserved(i) && land.reach(i) > 5);
assert.match(land.build(frontier, 3, [remote]), /within 5 tiles/);
assert.equal(land.buildings.length, 0);
let steps = 0;
while (!land.scouted.includes(target)) {
  const plot = land.nextPlot(frontier, target);
  assert.ok(plot >= 0 && ++steps <= 12);
  assert.equal(land.build(frontier, 3, [plot]), '');
}
assert.equal(land.stock[2], 50);
assert.ok(!land.explore(frontier, target));
assert.equal(frontier.mods.dmgAll, 1.1);
const { streetPlan } = await import('../src/streets.ts');
const plan = streetPlan(frontier);
assert.equal(plan.paths.size, steps + land.scouted.length);
assert.ok(plan.stretches.length > 0);
const fresh = SITES.findIndex((s, i) => !land.reserved(i) && land.reach(i) <= 5 && land.yieldBonus(i, 0) === 1);
assert.ok(fresh >= 0);
const path = plan.preview(fresh);
assert.ok(path.length > 1);
assert.ok(!plan.paths.has(fresh));
const before = land.income()[0];
assert.equal(land.build(frontier, 0, [fresh]), '');
assert.deepEqual(streetPlan(frontier).paths.get(fresh), path);
assert.equal(land.income()[0] - before, 16);
const timber = land.stock[0];
land.harvest(frontier);
assert.equal(land.stock[0] - timber, before + 16);
const { plotDistance } = await import('../src/realm.ts');
const neighbour = SITES.findIndex(
  (s, i) => !land.reserved(i) && plotDistance(i, fresh) === 1 && land.yieldBonus(i, 0) === 0.5,
);
assert.ok(neighbour >= 0);
assert.equal(land.build(frontier, 0, [neighbour]), '');
assert.equal(land.output(land.at(neighbour)!), 12);
assert.equal(land.output(land.at(fresh)!), 16);
const reloaded = new Sim(seedNumber);
reloaded.restore(JSON.parse(JSON.stringify(frontier.checkpoint())));
assert.deepEqual(reloaded.realm!.scouted, land.scouted);
assert.deepEqual(reloaded.realm!.income(), land.income());
assert.ok(!reloaded.realm!.explore(reloaded, target));
console.log('Village reach, street preview, frontier harvests and landmark restoration pass after a reload.');
const { groundY, keepY, lowland, roadY } = await import('../src/grade.ts');
const { hill } = await import('../src/world.ts');
assert.equal(keepY, lowland + hill(30, -12) * 2.1);
for (const s of SITES) assert.equal(groundY(s.x, s.z), lowland + hill(s.x, s.z) * 2.1);
for (const lane of LANES)
  for (let d = 0.05; d < lane.len; d += 0.1) {
    const a = poseAt(lane, d - 0.05, { x: 0, z: 0, heading: 0 });
    const b = poseAt(lane, d + 0.05, { x: 0, z: 0, heading: 0 });
    assert.ok(Math.abs(roadY(a.x, a.z) - roadY(b.x, b.z)) < 0.4);
  }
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
