import type { Sim } from './sim.ts';
import { LANES } from './map.ts';
import { supplies, supplyIcon, supplyPlans, SUPPLY_COST } from './supplies.ts';
import { choices, costs, crafts, craftName, CUT_WAVES, goods, milestones, stages, STOCKHOUSE, waveCount } from './realm.ts';
import { mark, amount, badges } from './marks.ts';
import { portrait } from './portraits.ts';

export function button(action: string, text: string, n = 0, disabled = false, label = '') {
  const aria = label || (text === '×' ? 'Close' : '');
  return `<button data-do="${action}" data-n="${n}" ${disabled ? 'disabled' : ''} ${
    aria ? 'aria-label="' + aria + '" title="' + aria + '"' : ''
  }>${text}</button>`;
}
const row = (art: string, title: string, desc: string, actions: string, site?: number) =>
  `<div class="ledger"${site == null ? '' : ' data-site="' + site + '"'}>${art}<strong>${title}</strong><small>${desc}</small><div class="work-actions">${actions}</div></div>`;
const note = (text: string) => '<div class="ledger-note">' + text + '</div>';
const craft = (i: number, l = 1) => portrait('craft', l, i);

function towerMaterials(g: Sim) {
  const r = g.realm!, income = r.supplyIncome(g);
  const material = (id: number) => {
    const name = supplies[id].name, held = r.supplies[id], next = income[id];
    return button('find-supply',
      supplyIcon(id) + '<span>' + name + '</span>' + mark('pin') +
      '<small>' + held + ' held · <b>+' + next + ' next</b></small>',
      id, false, 'Find ' + name + ' · ' + held + ' held · +' + next + ' next wave');
  };
  let complete = 0;
  const rows = supplyPlans.map(({ region, place, wood, stone }) => {
    complete += Number(r.supplies[wood] >= SUPPLY_COST) + Number(r.supplies[stone] >= SUPPLY_COST);
    return `<section class="material-pair">
      <div><span>${LANES[region].name} · ${place}</span>
        <b>${supplies[wood].effect} · ${supplies[stone].effect}</b></div>
      ${material(wood)}${material(stone)}
    </section>`;
  });
  return `<details class="tower-materials">
    <summary>
      <span class="samples" aria-hidden="true">${supplyIcon(6)}${supplyIcon(1)}</span>
      <strong>Level 3 materials</strong><span>${complete}/${supplies.length} ready ${mark('right')}</span>
    </summary>
    <small>Spend gold and ${SUPPLY_COST} of any one material for a level 3 tower or squad. Your choice adds a permanent effect.</small>
    <small>Choose a material to find a site. Each worker gathers 1 per wave along with timber or stone.</small>
    ${rows.join('')}
  </details>`;
}

export function councilPage(g: Sim, tab: number) {
  const r = g.realm!;
  const ok = g.phase === 'build';
  const canPay = (cost: readonly number[]) => cost.every((n, i) => r.stock[i] >= n);
  const bill = (values: readonly number[]) =>
    '<span class="bill">' + values.map((n, i) => n ? amount(i, n, r.stock[i] < n) : '').join('') + '</span>';
  const full = r.population >= r.beds;
  const settlers = () => {
    const price = full ? '' : badges[2] + '30';
    const action = button('hire', 'Hire' + price, 0, !ok || r.stock[2] < 30 || full,
      full ? 'Build a cottage to house more settlers' : 'Hire a settler for 30 food');
    return `<section class="menu-row residents">
      ${portrait('worker')}
      <div><strong>${r.population} settlers · ${r.available} idle</strong>
        <small>${r.population}/${r.beds} beds${full ? ' · Build a cottage' : ''}</small>
      </div>
      ${action}
    </section>`;
  };
  const harvest = () => `<section class="menu-row harvest">
    <div><strong>Next harvest</strong>${button('guide', 'Income ' + mark('right'))}</div>
    <div>${r.income().map((n, i) => `<span>${badges[i]}<b>+${n}</b><small>${goods[i]}</small></span>`).join('')}</div>
  </section>`;
  let html = ok ? '' : note(mark('clock') + ' Planning reopens after this wave.');
  if (tab === 0) {
    if (r.event >= 0) {
      const [title, a, b] = choices[r.event];
      html += `<section class="menu-row event"><strong>${title}</strong>
        ${button('event', a, 0, !ok)}${button('event', b, 1, !ok)}</section>`;
    }
    const cost = r.levelCost();
    const next = milestones[r.tier];
    const waiting = g.wave < next;
    const disabled = !ok || waiting || !canPay(cost);
    const upgrade = next ? button('level', (waiting ? mark('lock') : mark('upgrade')) + '<small>Upgrade</small>', 0, disabled) : '';
    html += `<section class="menu-row town-tier">
      ${portrait('keep', next ? r.tier + 1 : r.tier)}
      <div>
        <strong>${stages[next ? r.tier : r.tier - 1]}${waiting ? ` <span>· Wave ${next}</span>` : ''}</strong>
        <small>${next ? '+8 keep health and stronger gates and towers.' : 'Your keep is fully upgraded.'}</small>
      </div>
      ${upgrade}
      ${next ? bill(cost) : ''}
    </section>`;
    html += settlers() + harvest() + towerMaterials(g);
  } else if (tab === 1) {
    const road = (i: number) => (g.plan.lanes.includes(i) ? mark('flag') : '') + LANES[i].name;
    const inner = LANES.map((l, i) => button('gate', road(i), i, false, 'View ' + l.name + ' inner gate'));
    const outer = LANES.map((l, i) => {
      const { complete } = r.outerPlan(g, i);
      const action = complete ? 'View' : g.outerGate(i) ? 'Fill gaps' : 'Preview';
      return button('outer', road(i) + '<small>' + action + '</small>', i, !ok && !complete,
        action + ' ' + l.name + ' outer wall');
    });
    const tips = [
      'Timber each wave · ' + waveCount(CUT_WAVES) + ' per tree',
      'Gather stone near rocks',
      'Grow food near fields',
      'Room for four more settlers',
      '+7% gate health per section',
      'Full harvest within 5 tiles',
    ];
    const plans = crafts.map((name, i) => {
      return `<button class="menu-row" data-do="place" data-n="${i}" ${!ok || !canPay(costs[i]) ? 'disabled' : ''}>
        ${craft(i, i === 4 ? r.tier : 1)}
        <span class="plan-info"><strong>${name}</strong><small>${tips[i]}</small>${bill(costs[i])}</span>
        <span class="menu-action">Build</span>
      </button>`;
    });
    html += `<section class="build-book">
      <div class="fort-side">${portrait('gate')}
        <strong>Inner gates</strong><small>Upgrade or move a gate.</small>
        <div role="group" aria-label="Inner gates">${inner.join('')}</div>
      </div>
      <div class="fort-side">${portrait('gate', 2)}
        <strong>Outer wall</strong><small>Each side adds a second gate.</small>
        <div role="group" aria-label="Outer wall">${outer.join('')}</div>
      </div>
      <div class="plans-title"><strong>Buildings</strong>
        ${button('place', mark('remove') + ' Dismantle <small>50% refund</small>', crafts.length, !ok, 'Dismantle · Recover half the base cost')}
      </div>
      <div class="building-plans">${plans.join('')}</div>
    </section>`;
  } else {
    html += settlers();
    const workplaces = r.buildings.some((b) => b.kind < 3);
    html += '<section class="people-sites" aria-label="Village buildings">';
    if (!workplaces) html += row(
      craft(0), 'No workshops yet', 'Build a farm, quarry or woodcutters’ hut to put settlers to work.', button('tab', 'Build', 1),
    );
    if (r.buildings.some((b) => b.kind < 4)) {
      html += '<div class="work-cost">Upgrade cost ' + bill([35, 20]) + '</div>';
    }
    // Group the displayed rows only. Worker and upgrade actions use the original building index.
    const groups = crafts.map(() => new Array<string>());
    r.buildings.forEach((b, i) => {
      if (b.kind > 3 && b.kind !== STOCKHOUSE) return;
      const label = craftName(b.kind, b.level);
      const tools = button('locate', mark('pin'), b.site, false, 'Find ' + label + ' on the map') +
        button('dismantle', mark('remove'), b.site, !ok, 'Dismantle ' + label);
      if (b.kind === STOCKHOUSE) {
        groups[b.kind].push(row(craft(b.kind), label, 'Serving ' + r.servedBy(b.site), tools, b.site));
        return;
      }
      const upgrade = button('improve', b.level >= 3 ? 'Max' : mark('upgrade') + ' Upgrade', i,
        !ok || b.level >= 3 || !canPay([35, 20]), b.level >= 3 ? 'Fully upgraded' :
          'Upgrade to ' + craftName(b.kind, b.level + 1) + ' · Lv ' + (b.level + 1));
      let staff = '';
      let info = '+' + 4 * b.level + ' beds';
      if (b.kind < 3) {
        const { destination, percent } = r.delivery(b.site);
        const to = destination === null ? 'Keep' : 'Stockhouse';
        const job = b.logging;
        info = to + ' · ' + percent + '% yield';
        if (job?.plantedAge !== undefined) {
          info += '<br>Trees ready in ' + waveCount(r.treeWait(b.site, job.plantedAge));
        } else if (b.workers) {
          if (job) info += ' · Cutting ' + (job.elapsed + 1) + '/' + CUT_WAVES;
          const id = r.supplyFor(g, b);
          info += '<br>' + amount(b.kind, r.output(b));
          if (id !== null) info += ' <span class="amount">' + supplyIcon(id) + '+' + b.workers + ' ' + supplies[id].name + '</span>';
          info += ' per wave';
        } else {
          const id = b.kind === 2 ? null : job ? r.supplyFor(g, b) : r.supplyPreview(g, b.site, b.kind);
          info += id === null ? '<br>No workers assigned' : '<br>Assign a worker for +1 ' + supplies[id].name + ' per wave';
        }
        staff = `<div class="work-staff" role="group" aria-label="${label} workers">
          ${button('minus', '−', i, !ok || !b.workers, 'Remove worker from ' + label)}
          <span title="Workers assigned">${b.workers}/4</span>
          ${button('plus', '+', i, !ok || !r.available || b.workers >= 4, 'Assign worker to ' + label)}
        </div>`;
      }
      groups[b.kind].push(row(craft(b.kind, b.level), label + ' <span>Lv ' + b.level + '</span>', info, upgrade + staff + tools, b.site));
    });
    groups.forEach((rows, kind) => {
      if (rows.length) html += `<div class="work-group" role="group" aria-label="${crafts[kind]}">${rows.join('')}</div>`;
    });
    html += '</section>';
    if (workplaces) html += harvest();
  }
  return html;
}
