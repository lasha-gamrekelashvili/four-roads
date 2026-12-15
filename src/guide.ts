import { CUT_WAVES, REGROW_WAVES, LOGGING_RADIUS, STOCKHOUSE, FULL_YIELD_RADIUS, LOSS_PER_TILE, MIN_YIELD } from './realm.ts';
import type { Sim } from './sim.ts';
import { dialog, closeButton } from './campaign.ts';
import { mark, coin, amount, tabIcons } from './marks.ts';
import { portrait } from './portraits.ts';
import { regions } from './invasions.ts';
import { LANES, PORTAL_CLEARANCE } from './map.ts';
import { ENEMIES, type EnemyId } from './config.ts';

export type Topic = 'basics' | 'income' | 'roads';
const entry = (icon: string, title: string, copy: string) =>
  `<div class="lesson">${icon}<div><b>${title}</b><p>${copy}</p></div></div>`;
const jump = (i: number, title: string) => `<button data-page="${i}">${tabIcons[i]}${title}</button>`;

function income(g: Sim) {
  const r = g.realm;
  const mines = g.towers.filter((t) => t.type === 'mine' && g.towerHp(t)).reduce((a, t) => a + g.mineIncome(t.level), 0);
  let html = entry(
    coin,
    g.gold + ' gold on hand · +' + g.clearBonus + ' for wave ' + g.wave,
    'Defeat enemies for extra gold. Open Roads for bounties.' +
      (g.mods.interest ? ' Moneylender adds up to 60 gold each wave.' : ''),
  );
  html += entry(
    portrait('mine'),
    'Gold mines · +' + mines + ' per wave',
    g.unlocked.has('mine')
      ? 'Place a mine on open ground. A new mine earns ' + g.mineIncome(1) + ' gold per wave.'
      : 'Pick the Gold mine when it appears in an upgrade draft.',
  );
  if (r) {
    html += entry(
      portrait('craft'),
      'Next harvest',
      r
        .income()
        .map((n, i) => amount(i, n))
        .join(' ') + '<br>Match woodcutters to trees, quarries to rocks and farms to fields for +50%. Beyond 5 tiles from the keep, leave 2 tiles between matching workshops for double yield. Assign workers in People.',
    );
    html += entry(
      portrait('cannon', 3),
      'Level 3 materials',
      'Open Kingdom → Town → Level 3 materials to find a site. Build woodcutters within 2 tiles of regional trees or a quarry within 2 tiles of regional rocks. Leave the resource tile clear. Each worker brings 1 extra material per wave, even far from town.',
    );
    html += entry(
      portrait('craft', 3, 0),
      'Felling a tree',
      `Woodcutters bring timber every wave while cutting trees within ${LOGGING_RADIUS} tiles. Felling takes ${CUT_WAVES} waves and regrowth takes ${REGROW_WAVES}. If the grove runs out, crews wait for a tree to grow. Build near fresh woods to keep timber coming.`,
    );
    html += entry(
      portrait('craft', 1, STOCKHOUSE),
      'Full yield with a stockhouse',
      `Each wave pays when you win. Pick a perk to watch crews haul the goods. Workshops within ${FULL_YIELD_RADIUS} tiles of the keep or a stockhouse deliver 100%. Each extra tile costs ${LOSS_PER_TILE} percentage points, down to ${MIN_YIELD}%.`,
    );
    html += '<div class="links">' + jump(1, 'Build') + jump(2, 'People') + '</div>';
  }
  return html;
}
function basics(g: Sim) {
  const active = g.plan.lanes.map((i) => LANES[i].name).join(', ');
  const gates = g.realm ? 'Kingdom → Build lets you add an outer wall and second gate on each road. Tap a gate letter twice to switch gates. ' : '';
  return (
    entry(
      portrait('arrow'),
      'Defend the ' + active + ' road' + (g.plan.lanes.length > 1 ? 's' : ''),
      `Build towers at least ${PORTAL_CLEARANCE} tiles from portals. Choose a bend or a wall for extra coverage. Between waves, select a tower or squad and tap Move to reposition it for free.`,
    ) +
    (g.realm ? entry(
      portrait('archers', 3),
      'Direct your fire',
      'Select a tower to change its target. Support prioritizes catapults, healers and casters. Towers disabled by catapults recover after the wave.',
    ) + entry(
      portrait('squad', 2, 0),
      'Hold the road',
      'Tap a road to deploy three soldiers. Guards hold crowds, pikemen stop heavy enemies and blades strike a group. Squads regroup for free after every wave.',
    ) + entry(
      portrait('squad', 3, 1),
      'Choose a level 3 effect',
      'Towers and squads use gold, timber and stone for levels 1 and 2. For level 3, spend gold and two of any one regional material. Pick an effect to see its details before upgrading.',
    ) : '') +
    entry(
      portrait('gate'),
      'Hold the gates',
      gates + 'Repair, upgrade or fit your gates between waves.',
    ) +
    (g.realm
      ? entry(
          portrait('keep', g.realm.tier),
          'Grow your village',
          'Choose Village on an open plot. Assign workers in People. Select a workshop to follow its deliveries on the map and minimap.',
        )
      : '') +
    entry(
      portrait(g.realm ? regions[g.plan.primary].basic : 'runner'),
      'Start a wave',
      'Tap the wave number to see who’s coming.' +
        (g.realm ? ' Freeze all buys you time once per wave.' : '') +
        ' Choose an upgrade after each wave.',
    ) +
    entry(
      portrait('craft', 1, 3),
      'Find your way',
      'Drag to rotate. <span class="mouse-guide">Right-drag to pan and scroll to zoom. </span><span class="touch-guide">Pan with two fingers and pinch to zoom. </span>The compass resets your view. Tap the minimap to travel.',
    ) +
    (g.realm ? '<div class="links">' + jump(1, 'Build') + jump(0, 'Visit town') + '</div>' : '')
  );
}
function roads(g: Sim) {
  if (g.realm) {
    const tips: Partial<Record<EnemyId, string>> = {
      catapult: 'Set a tower to Support or use infantry to interrupt the crew before it fires.',
      pikeman: 'Pikemen hit your squads harder. Cover them with a tower.',
      shieldbearer: 'Break the shield first. A squad can hold the front line while towers fire.',
      walker: 'Break the ice shield before you can damage a Walker.',
      golem: 'Keep firing to stop Ice Golems from restoring their shields.',
      wolf: 'Catch the pack in a single blast or set a tower to Fastest.',
      emberling: 'Cover the final stretch to catch allies that speed past.',
      ram: 'Focus Cinder Rams before they strike. Chill gives your gates more time.',
      magma: 'Finish off wounded Brutes before they pick up speed.',
      beetle: 'Cover your gates so Beetles resurface in range.',
      sandrunner: 'Build just beyond a bend to catch the sprint.',
      rider: 'Strongest helps towers ignore fragile decoys.',
      sprout: 'Cover crowded stretches with splash damage.',
      seedpod: 'Keep a second tower behind the first to catch the split.',
      shaman: 'Set one tower to Support to pick off healers early.',
    };
    return `<p>Wave ${g.wave} · ${LANES[g.plan.primary].name} leads the attack</p>` +
      g.plan.lanes.map(l => {
        const team = regions[l];
        const counts = g.plan.perLane.get(l)!;
        const threat = (['catapult', team.heavy, 'pikeman', 'shieldbearer', team.fast] as EnemyId[]).find(t => counts.has(t)) ?? team.basic;
        const army = [...counts].map(([type, n]) => entry(
          portrait(type), ENEMIES[type].name + ' × ' + n,
          ENEMIES[type].trait + ' ' + amount(3, g.bounty(type)) + ' each',
        )).join('');
        return `<div class="road-brief"><b>${LANES[l].name} · ${team.name}</b><p>${tips[threat]}</p>
          <button data-lane="${l}">${mark('pin')} View road</button></div>${army}`;
      }).join('') + '<p>Summoned enemies and decoys give no gold.</p>';
  }
  const info: Partial<Record<EnemyId, string>> = {
    grunt: 'Standard foot soldier',
    swarm: 'Many small enemies',
    runner: 'Fast on open roads',
    brute: 'Armoured and tough',
    boss: 'Powerful champion',
  };
  const counts = new Map<EnemyId, number>();
  for (const l of g.plan.lanes)
    for (const [type, n] of g.plan.perLane.get(l)!) counts.set(type, (counts.get(type) ?? 0) + n);
  return (
    '<p>Wave ' +
    g.wave +
    ' · ' +
    g.plan.lanes.map((l) => LANES[l].name).join(' / ') +
    '</p>' +
    [...counts]
      .map(([type, n]) => {
        return entry(
          portrait(type),
          ENEMIES[type].name + ' × ' + n,
          info[type] + ' · ' + amount(3, g.bounty(type)) + ' each',
        );
      })
      .join('') +
    '<div class="links">' +
    g.plan.lanes.map((l) => '<button data-lane="' + l + '">' + mark('pin') + LANES[l].name + '</button>').join('') +
    '</div>'
  );
}
export function openGuide(g: Sim, topic: Topic, go: (lane: number) => void) {
  const panel =
    dialog(`<header>${closeButton}<small>Field guide</small><h1>How to play</h1></header>
    <nav><button data-topic="basics">${mark(
      'book',
    )}Play</button><button data-topic="income">${coin}Income</button><button data-topic="roads">${mark(
      'compass',
    )}Roads</button></nav><section></section>`);
  panel.classList.add('field-guide');
  panel.setAttribute('aria-label', 'Field guide');
  function draw(page: Topic) {
    panel
      .querySelectorAll<HTMLElement>('[data-topic]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.topic === page)));
    panel.querySelector('section')!.innerHTML = { basics, income, roads }[page](g);
    panel.scrollTop = 0;
  }
  draw(topic);
  panel.onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    if (b.dataset.topic) draw(b.dataset.topic as Topic);
    if (b.dataset.page || b.dataset.lane) {
      panel.close();
      if (b.dataset.page) document.getElementById('tab-' + b.dataset.page)?.click();
      else go(Number(b.dataset.lane));
    }
  };
  return panel;
}
