export {};
// Repeatable campaign smoke test using normal health, costs, and rewards.
// No manual abilities. This simple player favours clusters by gates.
const seed = Number(process.argv[2]) || 1;
Object.defineProperty(globalThis, 'location', { value: { search: '?kingdom' } });
const { Sim } = await import('../src/sim.ts');
const { isBoss } = await import('../src/invasions.ts');
const { SITES, distToRoad, siteAt } = await import('../src/map.ts');
const g = new Sim(seed);
const r = g.realm!;
for (const [n, x] of [6, 9, 12].entries()) {
  const site = siteAt(x, 6)!;
  r.build(g, n, [site]);
}
const near = SITES.map((s, i) => ({ s, i, d: distToRoad(s.x, s.z) }))
  .filter((t) => t.d <= 9)
  .sort((a, b) => Math.hypot(a.s.x, a.s.z) + a.d - Math.hypot(b.s.x, b.s.z) - b.d);
const through = Math.min(100, Number(process.argv[3]) || 100);
for (let n = 1; n <= through; n++) {
  if (g.phase === 'draft') {
    const priority = ['bounty', 'cheap', 'glass', 'mastery', 'price', 'volley', 'ricochet', 'blast', 'realm-skill'];
    const choice = priority.map((id) => g.draft.findIndex((c) => c.id === id)).find((i) => i >= 0);
    g.pick(choice ?? 0);
  }
  if (r.event >= 0) r.choose(g, false);
  r.upgrade(g);
  g.repairAll();
  if (n >= 4) for (const i of g.plan.lanes) if (g.gold > 250) g.upgradeGate(g.gates[i]);
  for (let count = 0; count < 15; count++) {
    const type = g.towers.length % 3 ? 'arrow' : 'cannon';
    const spot = near.find(({ i }) => !g.towerAt(i) && g.fits(type, i));
    const material = r.supplies.findIndex(n => n >= 2);
    const existing = g.towers.find((t) => t.level < 3 && g.hasMaterials(t.type, t.level + 1, material));
    if (existing && g.towers.length >= 10) {
      if (!g.upgrade(existing, material)) break;
    } else if (!spot || !g.build(spot.i, type)) break;
  }
  g.startWave();
  const hp = g.hp;
  let closest = 999;
  for (let step = 0; step < 3000 && String(g.phase) === 'wave'; step++) {
    g.step(1 / 15);
    g.events.length = 0;
    for (const enemy of g.enemies) if (isBoss(enemy.type)) closest = Math.min(closest, g.remaining(enemy));
  }
  if (n % 10 === 0 || n === through || g.hp < hp || n < 4)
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
