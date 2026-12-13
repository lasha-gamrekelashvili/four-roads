import { escapeText } from './voyage.ts';
import type { Sim } from './sim.ts';
import { LANES } from './map.ts';
import {
  benefits,
  choices,
  costs,
  crafts,
  discoveries,
  goods,
  milestones,
  ports,
  research,
  stages,
  treasures,
} from './realm.ts';
import { mark, amount, waves, badges, coin } from './marks.ts';
import { portrait } from './portraits.ts';

export function button(action: string, text: string, n = 0, disabled = false, label = '') {
  const aria = label || (text === '×' ? 'Close' : '');
  return `<button data-do="${action}" data-n="${n}" ${disabled ? 'disabled' : ''} ${
    aria ? 'aria-label="' + aria + '" title="' + aria + '"' : ''
  }>${text}</button>`;
}
const row = (art: string, title: string, desc: string, actions = '') =>
  `<div class="ledger">${art}<div><strong>${title}</strong><small>${desc}</small></div>${actions}</div>`;
const note = (text: string) => '<div class="ledger-note">' + text + '</div>';
const meter = (left: number, total: number) =>
  `<progress max="${total}" value="${total - left}" aria-label="Waves completed"></progress>`;
const craft = (i: number, l = 1) => portrait('craft', l, i);
const spot = (site: number, what: string) => button('locate', mark('pin'), site, false, 'Find ' + what + ' on the map');

function harbor(g: Sim) {
  const r = g.realm!,
    busy = r.trip >= 0;
  const offer = busy ? ports[r.trip] : null;
  const banner = `<div class="voyage-card">${portrait('ship')}<div>
    <strong>${offer ? 'Bound for ' + offer.name : 'Merchant ship ready'}</strong>
    <small>${
      offer ? offer.reward + ' in ' + waves(r.tripLeft) : 'Pay on departure. Clear waves to bring your reward home.'
    }</small>
    ${offer ? meter(r.tripLeft, Math.max(r.duration(r.trip), r.tripLeft)) : ''}</div>
    ${button('port', mark('pin') + 'Dock', 0, false, 'View dock on the map')}</div>`;
  const offers = ports
    .map((p, i) => {
      const balance = p.pay === 3 ? g.gold : r.stock[p.pay];
      const short = balance < p.cost;
      const on = r.trip === i;
      const text = on
        ? 'At sea'
        : !busy && short
        ? 'Need ' + (p.cost - balance) + ' ' + (goods[p.pay]?.toLowerCase() || 'gold')
        : '';
      const icon = [coin, badges[1], mark('upgrade'), badges[3], mark('town')][i];
      const route = `<span class="exchange">${amount(p.pay, p.cost, !busy && short)}${mark(
        'right',
      )}<span class="reward">${icon}${p.reward}</span></span>`;
      return `<div class="route ${on ? 'at-sea' : ''}"><div><strong>${p.name}<small>${mark('clock')}${waves(
        r.duration(i),
      )}</small></strong>
      ${route}${text ? '<small class="' + (on ? '' : 'deficit') + '">' + text + '</small>' : ''}</div>
      ${button(
        'sail',
        on ? mark('ship') : 'Send',
        i,
        g.phase !== 'build' || busy || short,
        'Send ship to ' + p.name,
      )}</div>`;
    })
    .join('');
  return banner + offers + note('One ship, one route at a time. Study Navigation to shorten every trip.');
}

export function councilPage(g: Sim, tab: number, distance: number) {
  const r = g.realm!,
    ok = g.phase === 'build';
  const canPay = (bill: number[]) => bill.every((n, i) => r.stock[i] >= n);
  const bill = (values: number[], income = false) =>
    '<span class="bill">' + values.map((n, i) => (n ? amount(i, n, !income && r.stock[i] < n) : '')).join('') + '</span>';
  const settlers = () =>
    row(
      portrait('worker'),
      'Settlers · ' + r.available + ' idle',
      r.population + ' of ' + r.beds + ' beds' + (r.population >= r.beds ? ' · Build a cottage' : bill([0, 0, 30])),
      button('hire', 'Hire', 0, !ok || r.stock[2] < 30 || r.population >= r.beds),
    );
  let html = ok ? '' : note(mark('clock') + ' Planning reopens after this wave.');
  if (tab === 0) {
    if (r.event >= 0) {
      const [title, a, b] = choices[r.event];
      html +=
        '<div class="event"><strong>' +
        title +
        '</strong>' +
        button('event', a, 0, !ok) +
        button('event', b, 1, !ok) +
        '</div>';
    }
    const cost = r.levelCost();
    if (r.tier < 7)
      html += row(
        portrait('keep', r.tier + 1),
        stages[r.tier] + ' · Wave ' + milestones[r.tier],
        '+8 keep health, stronger gates and towers' + bill(cost),
        button('level', 'Upgrade', 0, !ok || g.wave < milestones[r.tier] || !canPay(cost)),
      );
    html += row(coin, 'Income per wave', bill(r.income(), true), button('guide', 'Earnings'));
    html += settlers();
    html += row(
      portrait('ship'),
      'Harbor',
      r.trip < 0 ? 'Trade resources for gold or upgrades.' : ports[r.trip].name + ' · ' + waves(r.tripLeft) + ' left',
      button('tab', 'Trade', 4),
    );
    html += row(portrait('keep', r.tier), 'Castle view', 'Return to the keep and reset the view.', button('home', 'Center'));
    const news = r.story
      .split(' · ')
      .filter((part) => !part.startsWith('Harvest +'))
      .join(' · ');
    if (news) html += note(escapeText(news));
  } else if (tab === 1) {
    html += note(
      portrait('arrow') + '<span><b>For towers</b>, select grass or a wall on the map. Spend gold to build.</span>',
    );
    html += row(
      portrait('gate'),
      'Gatehouse',
      'Choose a distance, then a road. Coral marks incoming enemies. Keep both sides clear.' + bill([22, 10]),
    );
    html +=
      '<div class="pair">' +
      [9, 12].map((d) => button('distance', d / 3 + ' tiles' + (distance === d ? ' ✓' : ''), d, !ok)).join('') +
      '</div>';
    html +=
      '<div class="gaterow">' +
      LANES.map((l, i) => {
        const built = r.gates[i],
          blocked = r.gateSlots(i, distance).some((s) => s == null || r.reserved(s) || g.towerAt(s));
        const sub = built ? 'View' : blocked ? 'Blocked' : 'Build';
        return button(
          'gate',
          (g.plan.lanes.includes(i) ? '<i class="active-road" title="Incoming road"></i>' : '') +
            l.name +
            '<small>' +
            sub +
            '</small>',
          i,
          !built && (!ok || blocked || !canPay([22, 10])),
        );
      }).join('') +
      '</div>';
    const detail = [
      'Harvest timber near trees',
      'Gather stone near rocks',
      'Grow food near fields',
      'House four settlers',
      '+7% gate health per section. Select two ends.',
      '+22% tower speed within 10 paces',
      'Freeze one group beside a road. Single use.',
    ];
    html += crafts
      .map((n, i) =>
        row(
          craft(i, i === 4 ? r.tier : 1),
          n,
          detail[i] + bill(costs[i]),
          button('place', 'Place', i, !ok || !canPay(costs[i]), 'Place ' + n),
        ),
      )
      .join('');
    html += row(
      mark('remove'),
      'Dismantle',
      'Recover half the base materials. Gates stay in place.',
      button('place', 'Remove', crafts.length, !ok),
    );
  } else if (tab === 2) {
    html +=
      settlers() +
      note(
        '<span>Use − or + to move workers. Nearby resources boost output by 50%. Each upgrade costs' +
          bill([35, 20]) +
          '</span>',
      );
    r.buildings.forEach((b, i) => {
      if (b.kind > 3) return;
      const label = crafts[b.kind];
      const workers = b.kind < 3;
      const info = workers
        ? b.workers + '/4 workers · +' + r.output(b) + ' ' + goods[b.kind].toLowerCase() + '/wave'
        : 'Beds +' + 4 * b.level;
      const actions =
        (workers
          ? button('minus', '−', i, !ok || !b.workers, 'Remove worker from ' + label) +
            button('plus', '+', i, !ok || !r.available || b.workers >= 4, 'Assign worker to ' + label)
          : '') +
        button('improve', b.level >= 3 ? 'Max' : 'Upgrade', i, !ok || b.level >= 3 || !canPay([35, 20])) +
        spot(b.site, label);
      html += row(craft(b.kind, b.level), label + ' · Lv ' + b.level, info, '<span class="crew">' + actions + '</span>');
    });
    if (r.buildings.some((b) => b.kind < 3)) {
      html += row(mark('people'), 'Next harvest', bill(r.income(), true), button('tab', 'Build more', 1));
    } else
      html += row(
        craft(0),
        'No workshops yet',
        'Build a farm, quarry or woodcutters to employ settlers.',
        button('tab', 'Build', 1),
      );
  } else if (tab === 3) {
    html += note(mark('study') + '<span>One study at a time · 3 waves each' + bill([0, 40, 25]) + '</span>');
    const icons = [craft(0), portrait('gate', 2), craft(2), craft(6), portrait('ship'), portrait('worker')];
    html += research
      .map((n, i) => {
        const done = r.tech.includes(i),
          active = i === r.study;
        return row(
          icons[i],
          n,
          benefits[i] + (active ? meter(r.studyLeft, 3) : ''),
          button(
            'study',
            done ? 'Learned' : active ? waves(r.studyLeft) : 'Study',
            i,
            !ok || done || r.study >= 0 || !canPay([0, 40, 25]),
            'Study ' + n,
          ),
        );
      })
      .join('');
  } else if (tab === 4) html += harbor(g);
  else {
    html += note(
      mark('explore') +
        '<span>Purple diamonds on the minimap mark landmarks. Scout once for a reward.' +
        bill([0, 0, 25]) +
        '</span>',
    );
    html += r.finds
      .map((site, i) => {
        const done = r.scouted.includes(site);
        return row(
          done ? mark('check') : mark('explore'),
          discoveries[i],
          done ? treasures[i] : 'Unexplored',
          spot(site, discoveries[i]) +
            button('scout', done ? 'Found' : 'Scout', site, !ok || done || r.stock[2] < 25, 'Scout ' + discoveries[i]),
        );
      })
      .join('');
  }
  return html;
}
