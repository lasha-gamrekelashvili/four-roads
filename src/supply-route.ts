import { OUTER, SITES, TILE, siteAt } from './map.ts';
import { LOGGING_RADIUS } from './realm.ts';
import type { Sim } from './sim.ts';
import { supplies, supplyAt, supplyPlans } from './supplies.ts';
import { deposit, distance } from './world.ts';

// Find a workshop plot without covering the outer ring or a regional deposit.
export function supplySite(g: Sim, id: number): number | null {
  const r = g.realm, supply = supplies[id];
  if (!r || !supply) return null;
  const pair = supplyPlans[supply.region];
  const partner = supply.kind === 0 ? pair.stone : pair.wood;
  const blocked = new Set([...g.towers.map(t => t.spot), ...r.buildings.map(b => b.site)]);
  for (const b of r.buildings) if (b.logging) blocked.add(b.logging.tree);
  for (const stump of r.stumps) blocked.add(stump.site);

  // Prefer clear ground near both materials, with spare trees as the grove is cut.
  let best: number | null = null, value = -Infinity;
  for (let site = 0; site < SITES.length; site++) {
    const {x,z} = SITES[site];
    if (distance(x,z) === OUTER || blocked.has(site) || supplyAt(site) !== null) continue;
    if (r.supplyPreview(g, site, supply.kind) !== id) continue;
    let n = 0, paired = false;
    for (let i = -LOGGING_RADIUS; i <= LOGGING_RADIUS; i++)
      for (let j = -LOGGING_RADIUS; j <= LOGGING_RADIUS; j++) {
        const other = siteAt(x + TILE*i, z + TILE*j);
        if (other === null || blocked.has(other)) continue;
        const source = supplyAt(other);
        if (source === id) n++;
        if (source === partner) paired = true;
      }
    const score = (paired ? 10 : 0) + Math.min(n, 6) + (deposit(x,z) === 'food' ? 3 : 0)
      + r.delivery(site).percent / 100;
    if (score > value) { best = site; value = score; }
  }
  return best;
}
