export {};
// Repeatable campaign smoke test using normal health, costs, and rewards.
// No manual abilities. This simple player favours clusters by gates.
const seed = process.argv[2] || 'Coast';
const difficulty = process.argv[3] || 'standard';
Object.defineProperty(globalThis, 'location', {
  value: { search: '?x=0&z=0&rivers=dry&kingdom=' + encodeURIComponent(seed) + '&difficulty=' + difficulty },
});
const { Sim } = await import('../src/sim.ts');
const { SITES, distToRoad, siteAt } = await import('../src/map.ts');
const { seedNumber } = await import('../src/world.ts');
const g = new Sim(seedNumber);
const r = g.realm!;
for (const [n, x] of [6, 9, 12].entries()) {
  const site = siteAt(x, 6)!;
  r.build(g, n, [site]);
}
const near = SITES.map((s, i) => ({ s, i, d: distToRoad(s.x, s.z) }))
  .filter((t) => t.d <= 9)
  .sort((a, b) => Math.hypot(a.s.x, a.s.z) + a.d - Math.hypot(b.s.x, b.s.z) - b.d);
for (let n = 1; n <= 100; n++) {
  if (g.phase === 'draft') {
    const priority = ['bounty', 'cheap', 'glass', 'mastery', 'price', 'volley', 'ricochet', 'blast', 'realm-skill'];
    const choice = priority.map((id) => g.draft.findIndex((c) => c.id === id)).find((i) => i >= 0);
    g.pick(choice ?? 0);
  }
  if (r.event >= 0) r.choose(g, false);
  for (let i = 0; i < 4; i++) if (!r.gates[i]) r.gate(g, i, 12);
  r.upgrade(g);
  if (r.trip === -1) r.dispatch(g, 2);
  g.repairAll();
  if (n >= 4) for (const i of g.plan.lanes) if (g.gold > 250) g.upgradeGate(g.gates[i]);
  for (let count = 0; count < 15; count++) {
    const type = g.towers.length % 3 ? 'arrow' : 'cannon';
    const spot = near.find(({ i }) => !g.towerAt(i) && g.fits(type, i));
    const existing = g.towers.find((t) => t.level < 3);
    if (existing && g.towers.length >= 10) {
      if (!g.upgrade(existing)) break;
    } else if (!spot || !g.build(spot.i, type)) break;
  }
  g.startWave();
  const hp = g.hp;
  let closest = 999;
  for (let step = 0; step < 3000 && String(g.phase) === 'wave'; step++) {
    g.step(1 / 15);
    g.events.length = 0;
    for (const enemy of g.enemies) if (enemy.type === 'boss') closest = Math.min(closest, g.remaining(enemy));
  }
  if (n % 10 === 0 || g.hp < hp || n < 4)
    console.log(
      seed,
      n,
      'hp',
      g.hp,
      'tier',
      r.tier,
      'towers',
      g.towers.length,
      'gold',
      g.gold,
      'phase',
      g.phase,
      'boss distance',
      closest === 999 ? '-' : closest.toFixed(0),
      'arrow DPS',
      Math.round(g.stats('arrow', 3, g.towers[0].spot).dmg * g.stats('arrow', 3, g.towers[0].spot).rate),
    );
  if (g.phase === 'lost' || g.phase === 'won') break;
}
