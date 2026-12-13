import type { Sim } from './sim.ts';
import { dialog, closeButton } from './voyage.ts';
import { mark, coin, amount, waves, tabIcons } from './marks.ts';
import { portrait } from './portraits.ts';
import { LANES } from './map.ts';
import { ports } from './realm.ts';
import { ENEMIES, type EnemyId } from './config.ts';

export type Topic = 'basics' | 'income' | 'roads';
const entry = (icon: string, title: string, copy: string) =>
  `<div class="lesson">${icon}<div><b>${title}</b><p>${copy}</p></div></div>`;
const jump = (i: number, title: string) => `<button data-page="${i}">${tabIcons[i]}${title}</button>`;

function income(g: Sim) {
  const r = g.realm;
  const mines = g.towers.filter((t) => t.type === 'mine').reduce((a, t) => a + g.mineIncome(t.level), 0);
  const guilds = r?.tech.includes(5) ? r.population * 5 : 0;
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
    const oak = ports[0];
    html += entry(
      portrait('ship'),
      'Harbor · ' + oak.reward + ' from Oakwood',
      r.trip >= 0
        ? ports[r.trip].name + ' returns with ' + ports[r.trip].reward + ' in ' + waves(r.tripLeft) + '.'
        : 'Send ' +
            amount(0, oak.cost) +
            ' now. Collect after ' +
            waves(r.duration(0)) +
            '. Only one ship can sail at a time.',
    );
    html += entry(
      portrait('worker'),
      'Guilds · +' + guilds + ' per wave',
      guilds ? 'Every settler earns 5 gold each wave.' : 'Study Guilds to earn 5 gold per settler each wave.',
    );
    html += entry(
      portrait('craft'),
      'Next harvest',
      r
        .income()
        .map((n, i) => amount(i, n))
        .join(' ') + '<br>Match woodcutters to trees, quarries to rocks and farms to fields for +50%. Beyond 5 tiles from the keep, leave 2 tiles between matching workshops for double yield. Assign workers in People.',
    );
    html += '<div class="links">' + jump(4, 'Harbor') + jump(2, 'People') + jump(3, 'Study') + '</div>';
  }
  return html;
}
function basics(g: Sim) {
  const active = g.plan.lanes.map((i) => LANES[i].name).join(', ');
  return (
    entry(
      portrait('arrow'),
      'Defend the ' + active + ' road' + (g.plan.lanes.length > 1 ? 's' : ''),
      'Select grass beside a road. Choose a tower to see its reach, then press Build to pay. Select it again to upgrade or sell.',
    ) +
    entry(
      portrait('gate'),
      'Stop enemies at gates',
      (g.realm ? 'Tap a road tile to build one gate per side. You can move it for free. ' : '') +
        'Select a gate between waves for repairs, upgrades and fittings.',
    ) +
    (g.realm
      ? entry(
          portrait('keep', g.realm.tier),
          'Grow your kingdom',
          'Tap land and choose Village. Grow up to 5 tiles at a time. Tap a purple diamond on the minimap to find your next plot. Build within 2 tiles to restore a landmark.',
        )
      : '') +
    entry(
      mark('play'),
      'Start a wave',
      'Tap the wave number for enemy counts. Pause or change speed at any time.' +
        (g.realm ? ' Freeze all briefly stops enemies.' : '') +
        ' Pick one upgrade after a wave.',
    ) +
    entry(
      mark('explore'),
      'Move around',
      'Drag to rotate. <span class="mouse-guide">Right-drag to pan and scroll to zoom. </span><span class="touch-guide">Pan with two fingers and pinch to zoom. </span>Tap the compass to reset the angle or the minimap to travel.',
    ) +
    (g.realm ? '<div class="links">' + jump(1, 'Build') + jump(0, 'Town') + '</div>' : '')
  );
}
function roads(g: Sim) {
  const info = {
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
    dialog(`<header>${closeButton}<small>FOUR ROADS &nbsp; / &nbsp; FIELD GUIDE</small><h1>How to play</h1></header>
    <nav><button data-topic="basics">${mark(
      'study',
    )}Play</button><button data-topic="income">${coin}Income</button><button data-topic="roads">${mark(
      'explore',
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
