import assert from 'node:assert/strict';
import { isBoss, regionalBounty, regionalScale, regionalWave, regions } from '../src/invasions.ts';

// Check the plans directly without playing any waves.
function orders(roads: number[]): number[][] {
  if (!roads.length) return [[]];
  return roads.flatMap(i => orders(roads.filter(j => j !== i)).map(rest => [i,...rest]));
}

for (const order of orders([0,1,2,3])) {
  const unlocked = new Set<number>(), quiet = new Set<number>();
  for (let wave = 1; wave <= 100; wave++) {
    const { lanes, opening, primary, spawns } = regionalWave(wave,order);
    const index = [1,6,11,16].indexOf(wave);
    assert.deepEqual(opening, index < 0 ? [] : [order[index]]);
    for (const lane of opening) {
      unlocked.add(lane);
      assert.ok(lanes.includes(lane));
      assert.ok(spawns.every(s => s.lane !== lane || s.type === regions[lane].basic));
    }
    assert.ok(lanes.includes(primary));
    assert.deepEqual(new Set(spawns.map(s => s.lane)), new Set(lanes));
    for (const lane of lanes) assert.ok(unlocked.has(lane));
    for (const lane of unlocked) if (!lanes.includes(lane)) quiet.add(lane);

    let time = 0;
    const rows = new Map<string, number[]>();
    for (const s of spawns) {
      assert.ok(s.t >= time);
      time = s.t;
      if (s.rank !== undefined) {
        assert.ok(s.type === 'shieldbearer' || s.type === 'pikeman');
        const key = [s.lane, s.type, s.t].join('/');
        const row = rows.get(key) ?? [];
        row.push(s.rank);
        rows.set(key,row);
      }
      const r = regions[s.lane];
      if (s.type === 'catapult') {
        assert.ok(s.lane === primary && wave >= 8);
      } else if (s.type === 'shieldbearer' || s.type === 'pikeman') {
        assert.ok(wave - order.indexOf(s.lane)*5 >= 3);
      } else {
        assert.ok(s.type === r.basic || s.type === r.fast || s.type === r.heavy || s.type === r.boss);
      }
    }
    if (wave === 3) assert.ok(spawns.some(s => s.type === 'shieldbearer'));
    for (const row of rows.values()) assert.deepEqual(row, [-1,0,1]);
    if (wave === 4) {
      assert.equal(spawns.filter(s => s.type === 'pikeman' && s.rank !== undefined && s.t === 0).length, 3);
      assert.ok(spawns[3].t >= .8);
    }
    if (wave === 5) assert.equal(rows.size, 0);
    if (wave === 8) assert.equal(spawns.filter(s => s.type === 'catapult').length, 1);
    const bosses = spawns.filter(s => isBoss(s.type));
    const expected = wave%10 ? 0 : wave === 100 ? 4 : wave >= 70 ? 2 : 1;
    assert.equal(bosses.length,expected);
    assert.equal(new Set(bosses.map(s => s.lane)).size,expected);
    if (expected) {
      assert.equal(primary,order[(wave/10-1)%4]);
      assert.ok(bosses.some(s => s.lane === primary));
    }
  }
  assert.equal(quiet.size,4);
}
assert.ok(regionalScale(11,false) / regionalScale(10,false) < 1.25);
assert.ok(regionalBounty(11) / regionalBounty(10) > .9);
console.log('All 24 regional road orders, opening packs, quiet roads, champion rotations and wave 11 scaling passed.');
