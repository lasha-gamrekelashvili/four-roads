import { gateCost, gatePlotAt, lanePlots, roadPlots, type GatePlot } from './gate-plots.ts';
import { realmName, wet } from './world.ts';
import { dialog, menu, el, saveGame } from './campaign.ts';
import { LANES, OUTER, SITES, TILE, siteAt, centerX, centerZ } from './map.ts';
import { TOWERS } from './config.ts';
import { SQUADS, type Squad } from './infantry.ts';
import { isBoss } from './invasions.ts';
import { costs, crafts, goods, stages, STOCKHOUSE, craftName, dismantleRefund, villageKinds } from './realm.ts';
import { portrait } from './portraits.ts';
import { councilPage, button } from './ledger.ts';
import { supplies } from './supplies.ts';
import { amount, badges, mark, tabIcons } from './marks.ts';
import type { Sim, Tower } from './sim.ts';
import type { Ui } from './ui.ts';
import type { View, Pick } from './view.ts';

const price = (i: number) => costs[i][0] + ' timber' + (costs[i][1] ? ' · ' + costs[i][1] + ' stone' : '');
const refundLabel = (kind: number) => dismantleRefund(kind).map((n, i) => n ? amount(i, n) : '').join(' ');
const tabs = ['Town', 'Build', 'People'];
const defenseName = (unit: Tower | Squad) => 'spot' in unit ? TOWERS[unit.type].name : SQUADS[unit.type].name;
const destinationKind = (unit: Tower | Squad) => 'spot' in unit ? 'site' : 'road';
export class Council {
  private g: Sim;
  private view: View;
  private ui: Ui;
  private tab = 0;
  private mode = -1;
  private anchor = -1;
  private pending = -1;
  private destination = -1;
  private peek = -1;
  private pinObstacles: Element[] = [];
  private pin?: HTMLButtonElement;
  private panel = false;
  private last = '';
  private lastSave = 0;
  private phase = '';
  private outer?: ReturnType<NonNullable<Sim['realm']>['outerPlan']>;
  private gateLane = -1;
  private gateTarget?: GatePlot;
  private first = true;
  constructor(sim: Sim, view: View, ui: Ui) {
    this.g = sim;
    this.view = view;
    this.ui = ui;
    document.body.classList.add('kingdom');
    const root = document.createElement('div');
    root.id = 'realm-ui';
    root.className = 'ui';
    document.body.append(root);
    root.innerHTML = `<section id="purse" class="panel">${badges
          .map(
            (b, i) =>
              '<span role="button" tabindex="0" title="' +
              (i === 3 ? 'Manage workers' : 'See ' + goods[i].toLowerCase() + ' production') +
              '">' +
              b +
              '<b id="stock' +
              i +
              '"></b><small>' +
              [...goods, 'People'][i] +
              '</small></span>',
          )
          .join('')}<button id="city-open" data-do="open" class="main">Kingdom</button></section>
    <section id="council" class="panel" aria-label="Kingdom" hidden>
      <header>
        <svg class="realm-crest" viewBox="0 0 58 72" aria-hidden="true"><use href="#keep-crest"/></svg>
        <div><h2>${realmName}</h2><small id="rank"></small></div>
        ${button('close', '×')}
      </header>
      <nav aria-label="Kingdom">
        ${tabs.map((n, i) => `<button id="tab-${i}" data-do="tab" data-n="${i}">${tabIcons[i]}${n}</button>`).join('')}
      </nav>
      <div id="ledger"></div>
      <footer>${button('home', 'Keep', 0, false, 'Center on keep')}<small>Saved between waves</small>${button('menu', 'Save & exit')}</footer>
    </section>
    <div id="notice" class="panel" hidden></div><div id="field" class="panel" hidden></div>`;
    this.pinObstacles = Array.from(
      document.querySelectorAll('#stats, #wave, #controls, #mini, #camera-controls, #purse, #notice, #perks'),
    );
    ui.placeVillage = (site, kind) => {
      this.mode = kind;
      this.anchor = -1;
      ui.select(null);
      this.click({ kind: 'site', i: site }, 0, 0, false, true);
    };
    ui.gateAction = (i, move) => this.beginGate(i, move);
    ui.roadGate = plot => this.chooseGate(plot);
    ui.moveAction = unit => {
      this.cancel();
      ui.select(null);
      ui.hl.move = { unit, target: null, error: '' };
      this.movePrompt(unit);
    };
    this.pin = document.createElement('button');
    this.pin.className = 'place-tag';
    this.pin.hidden = true;
    root.append(this.pin);
    this.pin.onclick = () => this.show(this.tab, this.destination);
    el('city-open').setAttribute('aria-controls', 'council');
    el('purse')
      .querySelectorAll<HTMLElement>('span[role=button]')
      .forEach((item, i) => {
        item.onclick = () => (i === 3 ? this.show(2) : this.ui.showGuide('income'));
        item.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            item.click();
          }
        };
      });
    const ledger = el('ledger');
    const rowAt = (target: EventTarget | null) => target instanceof Element
      ? target.closest<HTMLElement>('[data-site]') : null;
    ledger.onpointermove = (e) => {
      if (e.pointerType !== 'touch') this.peek = Number(rowAt(e.target)?.dataset.site ?? -1);
    };
    ledger.onpointerleave = ledger.onscroll = () => { this.peek = -1; };
    ledger.addEventListener('focusin', e => { this.peek = Number(rowAt(e.target)?.dataset.site ?? -1); });
    ledger.addEventListener('focusout', () => { this.peek = -1; });
    root.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-do]');
      const row = rowAt(e.target);
      if (row && !b) {
        this.destination = Number(row.dataset.site);
        this.markBuilding(true);
        return;
      }
      if (!b || b.disabled) return;
      this.act(b.dataset.do!, Number(b.dataset.n || 0));
    };
    addEventListener('pagehide', () => saveGame(sim));
  }
  private prompt(message: string) {
    const n = el('notice');
    n.hidden = !message;
    n.innerHTML = message + (message ? button('cancel', '×') : '');
  }
  private show(tab: number, site = -1) {
    this.ui.hl.move = undefined;
    this.outer = undefined;
    this.gateTarget = undefined;
    this.gateLane = this.pending = this.peek = -1;
    this.destination = tab === 2 ? site : -1;
    this.panel = true;
    if (this.tab !== tab) el('ledger').scrollTop = 0;
    this.tab = tab;
    this.ui.select(null);
    this.mode = -1;
    this.anchor = -1;
    this.prompt('');
    el('council').hidden = false;
    el('city-open').setAttribute('aria-expanded', 'true');
    tabs.forEach((_, i) => el('tab-' + i).setAttribute('aria-pressed', String(i === tab)));
    this.draw(true);
  }
  private markBuilding(reveal: boolean) {
    const ledger = el('ledger');
    ledger.querySelector('.marked')?.classList.remove('marked');
    const row = ledger.querySelector('[data-site="' + this.destination + '"]');
    if (!row) return;
    row.classList.add('marked');
    if (!reveal) return;
    row.scrollIntoView({block: 'nearest'});
    const {left, top} = el('council').getBoundingClientRect();
    const {x,z} = SITES[this.destination];
    const p = this.view.project(x, 1.5, z);
    if (left < 230) {
      if (top > 160) {
        this.view.framePlot(x,z,innerWidth / 2,(top + 90) * .5);
      }
      return;
    }
    if (p.x < 45 || p.x > left - 55 || p.y < 110 || p.y > innerHeight - 90) {
      this.view.framePlot(x,z,left / 2,innerHeight / 2);
    }
  }
  private close() {
    this.peek = this.destination = -1;
    this.panel = false;
    el('council').hidden = true;
    el('city-open').setAttribute('aria-expanded', 'false');
  }
  cancel() {
    this.close();
    this.ui.hl.move = undefined;
    this.outer = undefined;
    this.gateTarget = undefined;
    this.gateLane = this.mode = this.anchor = this.pending = this.destination = -1;
    this.prompt('');
  }
  private movePrompt(unit: Tower | Squad) {
    const place = 'spot' in unit ? TOWERS[unit.type].place : 'road';
    const where = { road: 'an open road tile', wall: 'an empty straight wall section',
      ground: 'open ground', any: 'open ground or an empty wall' }[place];
    this.prompt(`<span>${defenseName(unit)} · Free move<br>Choose ${where}.</span>`);
  }
  private moveError(unit: Tower | Squad, p: Pick | null) {
    return this.g.moveError(unit, p?.kind === destinationKind(unit) ? p.i : -1);
  }
  private placeDefense(unit: Tower | Squad, p: Pick | null, touch: boolean) {
    const error = this.moveError(unit, p);
    if (!p || error) {
      this.pending = -1;
      this.movePrompt(unit);
      this.ui.toast(error);
    } else if (touch) {
      this.pending = p.i;
      this.prompt(`<span>${defenseName(unit)} · Level ${unit.level}<br>Move here for free?</span>` + button('confirm', 'Move'));
    } else {
      const warning = this.g.moveDefense(unit, p.i);
      if (warning) { this.ui.toast(warning); return; }
      this.cancel();
      saveGame(this.g);
      this.ui.toast(defenseName(unit) + ' moved');
    }
  }
  private draw(reveal = false) {
    const g = this.g,
      r = g.realm!,
      ok = g.phase === 'build';
    el('council').querySelector('footer small')!.textContent = ok
      ? 'Saved between waves'
      : 'Resume at the start of this wave';
    el('council').querySelector('footer [data-do=home]')!.innerHTML = portrait('keep', r.tier) + ' Keep';
    el('council').querySelector('footer [data-do=menu]')!.textContent = ok ? 'Save & exit' : 'Exit to title';
    el('rank').textContent = 'Tier ' + r.tier + ' · ' + stages[r.tier - 1];
    const ledger = el('ledger');
    const expanded = ledger.querySelector('.tower-materials[open]');
    this.peek = -1;
    ledger.innerHTML = councilPage(g, this.tab);
    if (this.tab === 2) this.markBuilding(reveal);
    const materials = ledger.querySelector<HTMLDetailsElement>('.tower-materials');
    if (materials) {
      if (expanded) materials.open = true;
      // Let Space toggle the focused summary without recentering the camera.
      materials.onkeydown = (e) => { if (e.key === ' ') e.stopPropagation(); };
      materials.ontoggle = () => {
        if (materials.open) materials.scrollIntoView({ block: 'start' });
      };
    }
  }
  private beginGate(lane: number, moving = false) {
    this.cancel();
    this.ui.select(null);
    const built = !!this.g.gates[lane];
    if (built && !moving) {
      const gate = this.g.gates[lane];
      this.view.lookAt(gate.x, gate.z);
      this.ui.select({ kind: 'gate', i: lane });
      return;
    }
    if (this.g.phase !== 'build') {
      this.ui.toast('Place gates between waves.');
      return;
    }
    this.gateLane = lane;
    const plots = [...lanePlots[lane].values()];
    const focus = built ? this.g.gates[lane] : plots[Math.floor(plots.length / 2)];
    this.view.lookAt(focus.x, focus.z);
    this.prompt((moving ? 'Move ' : '') + LANES[lane].name + ' gate · Choose a spot on the marked road.');
  }
  private previewOuter(lane: number) {
    this.cancel();
    this.ui.select(null);
    const r = this.g.realm!;
    const plan = r.outerPlan(this.g, lane);
    if (plan.complete) {
      this.beginGate(this.g.gates.indexOf(this.g.outerGate(lane)!));
      return;
    }
    this.outer = plan;
    this.view.frameWall(plan.plot);
    const bill = plan.cost.map((n, i) => amount(i, n, r.stock[i] < n)).join(' ');
    this.prompt('<span><b>' + LANES[lane].name + ' outer wall</b> · ' + bill + '<br>' +
      (plan.error || (this.g.outerGate(lane) ? 'Fill the gaps' : 'Includes a second gate')) +
      '</span>' + button('confirm-wall', 'Build', lane, !!plan.error));
  }
  private chooseGate(plot: GatePlot) {
    if (this.g.squadAt(plot.index)) {
      this.ui.toast('A squad holds this tile. Choose another.');
      return;
    }
    const r = this.g.realm!;
    const outer = this.g.outerGate(plot.lane);
    if (outer && plot.d === outer.d) {
      this.beginGate(this.g.gates.indexOf(outer));
      return;
    }
    if (outer && plot.d < outer.d + 2 * TILE) {
      this.ui.toast('Keep two tiles between the gates.');
      return;
    }
    const moving = r.gates[plot.lane];
    if (moving && this.g.gates[plot.lane].d === plot.d) {
      this.beginGate(plot.lane);
      return;
    }
    this.ui.select(null);
    this.gateLane = plot.lane;
    this.gateTarget = plot;
    const form = r.gateWings(this.g, plot).length ? 'gatehouse' : 'arch';
    const cost = moving ? 'Free · Same health & upgrades' : gateCost.map((n, i) => amount(i, n, r.stock[i] < n)).join(' ');
    const short = !moving && gateCost.some((n, i) => r.stock[i] < n);
    this.prompt(
      '<span>' +
        LANES[plot.lane].name +
        ' ' +
        form +
        ' · ' +
        plot.offset / TILE +
        ' tiles<br>' +
        cost +
        '</span>' +
        button('confirm-gate', moving ? 'Move gate' : 'Build gate', 0, short),
    );
  }
  private confirmDismantle(site: number) {
    const g = this.g, r = g.realm!, b = r.at(site);
    if (!b || !villageKinds.includes(b.kind)) return;
    const label = craftName(b.kind, b.level);
    const panel = dialog(`<form method="dialog" class="dismantle">
      <header><h2 id="dismantle-title">Dismantle ${label}?</h2></header>
      <div>${portrait('craft', b.level, b.kind)}
        <div><strong>${label} · Lv ${b.level}</strong>
          <p>Recover ${refundLabel(b.kind)}</p>
        </div>
      </div>
      <footer><button value="cancel" autofocus>Cancel</button><button value="dismantle">${mark('remove')} Dismantle</button></footer>
    </form>`);
    panel.setAttribute('aria-labelledby', 'dismantle-title');
    panel.onclose = () => {
      if (panel.returnValue !== 'dismantle' || g.phase !== 'build' || r.at(site) !== b) return;
      const warning = r.remove(g, site);
      if (warning) { this.ui.toast(warning); return; }
      if (this.destination === site) this.destination = -1;
      this.draw();
      saveGame(g);
      this.ui.toast(label + ' dismantled');
    };
  }
  private act(a: string, i: number) {
    const g = this.g,
      r = g.realm!;
    if (a === 'menu') {
      saveGame(g);
      if (document.body.classList.contains('no-save')) {
        if (!window.confirm('Local saving is unavailable. Leave this kingdom and lose unsaved progress?')) return;
      }
      menu();
      return;
    }
    if (a === 'open') {
      if (this.panel) this.close();
      else this.show(0);
      return;
    }
    if (a === 'tab') {
      this.show(i, this.destination);
      return;
    }
    if (a === 'close' || a === 'cancel') {
      this.cancel();
      return;
    }
    if (a === 'guide') {
      this.ui.showGuide('income');
      return;
    }
    if (a === 'find-supply') {
      this.cancel();
      this.ui.findSupply(i);
      return;
    }
    if (a === 'home') {
      this.view.home(true);
      this.close();
      return;
    }
    if (a === 'locate') {
      const s = SITES[i];
      this.view.lookAt(s.x, s.z);
      this.close();
      this.destination = i;
      const target = r.at(i)!;
      this.pin!.innerHTML = mark('pin') + craftName(target.kind, target.level);
      this.prompt(button('tab', mark('right') + ' Back to ' + tabs[this.tab], this.tab));
      return;
    }
    if (a === 'outer') {
      this.previewOuter(i);
      return;
    }
    if (a === 'confirm-wall' && this.outer?.plot.lane === i) {
      const error = r.buildOuter(g, i);
      if (error) { this.ui.toast(error); return; }
      this.cancel();
      saveGame(g);
      this.ui.toast(LANES[i].name + ' outer wall built');
      return;
    }
    if (a === 'gate') {
      this.beginGate(i);
      return;
    }
    if (a === 'frost' && g.phase === 'wave' && r.charges && g.enemies.length) {
      r.charges--;
      for (const e of g.enemies) e.freeze = Math.max(e.freeze, isBoss(e.type) ? 1.5 : 3.5);
      this.last = '';
      return;
    }
    if (g.phase !== 'build') return;
    if (a === 'dismantle') {
      this.confirmDismantle(i);
      return;
    }
    if (a === 'confirm' && this.pending >= 0) {
      const move = this.ui.hl.move;
      if (move) {
        this.placeDefense(move.unit, { kind: destinationKind(move.unit), i: this.pending }, false);
        return;
      }
      this.click({ kind: 'site', i: this.pending }, 0, 0, false, true);
      return;
    }
    if (a === 'confirm-gate' && this.gateTarget) {
      const { lane, offset } = this.gateTarget;
      const moving = r.gates[lane];
      const error = moving ? r.moveGate(g, lane, offset) : r.gate(g, lane, offset);
      if (error) {
        this.ui.toast(error);
        return;
      }
      this.cancel();
      saveGame(g);
      this.ui.toast(LANES[lane].name + (moving ? ' gate moved' : ' gate built'));
      return;
    }
    if (a === 'level' && r.upgrade(g)) this.ui.toast(stages[r.tier - 1] + ' · +8 keep health');
    if (a === 'event') r.choose(g, !!i);

    if (a === 'hire' && r.population < r.beds && r.pay(0, 0, 30)) {
      r.population++;
      this.ui.toast('Settler hired · Assign work in People');
    }
    if (a === 'place') {
      this.close();
      this.mode = i;
      this.anchor = -1;
      this.prompt(
        i === crafts.length
          ? 'Select a structure to dismantle.'
          : i === 4
          ? 'Wall · Select both ends or the same tile twice.'
          : crafts[i] + ' · Select a free tile. ' + price(i),
      );
      return;
    }
    const b = r.buildings[i];
    const selectBuilding = a === 'minus' || a === 'plus' || a === 'improve';
    const reveal = selectBuilding && this.destination !== b.site;
    if (selectBuilding) this.destination = b.site;
    if (a === 'minus' && b.workers) b.workers--;
    if (a === 'plus' && b.kind < 3 && b.workers < 4 && r.available) b.workers++;
    if (a === 'plus' && b.kind === 0) r.assignTrees(g);
    if (a === 'improve' && b.kind < 4 && b.level < 3 && r.pay(35, 20)) {
      b.level++;
      this.view.upgradeVillage(b.site, b.level);
      const gain = b.kind === 3 ? 4 * b.level + ' beds'
        : b.logging?.plantedAge !== undefined ? 'Waiting for trees'
        : r.output({ ...b, workers: 1 }) + ' ' + goods[b.kind].toLowerCase() + '/worker each wave';
      this.ui.toast(craftName(b.kind, b.level) + ' · Level ' + b.level + ' · ' + gain);
    }
    r.revision++;
    this.draw(reveal);
    saveGame(g);
  }
  private deliveryHint(site: number) {
    const r = this.g.realm!;
    if (this.mode === STOCKHOUSE) return ' · ' + r.stockhouseBenefit(site);
    if (this.mode >= 3) return '';
    const pines = this.mode === 0 ? r.pineHint(this.g, site) : null;
    if (pines?.count === 0) return ' · ' + pines.label;
    const { percent, destination } = r.delivery(site);
    const output = r.output({ kind: this.mode, site, level: 1, workers: 1 });
    const id = r.supplyPreview(this.g, site, this.mode);
    const extra = id === null ? '' : ' +1 ' + supplies[id].name;
    const yieldText = r.available
      ? '+' + output + ' ' + goods[this.mode].toLowerCase() + extra + '/wave'
      : 'No idle workers' + (extra ? ' ·' + extra + '/wave if staffed' : '');
    return (pines ? ' · ' + pines.label : '') + ' · ' + yieldText + ' · ' +
      (destination === null ? 'Keep' : 'Stockhouse') + ' ' + percent + '%';
  }
  private footprint(id: number) {
    const sites = [id];
    if (this.mode === 4 && this.anchor >= 0) {
      const a = SITES[this.anchor],
        b = SITES[id];
      if (a.x !== b.x && a.z !== b.z) return { sites: [this.anchor, id], error: 'Keep the wall straight' };
      const steps = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) / 3;
      for (let j = 0; j < steps; j++) {
        const spot = siteAt(a.x + Math.sign(b.x - a.x) * 3 * j, a.z + Math.sign(b.z - a.z) * 3 * j);
        if (spot == null) return { sites, error: 'Leave a gap for the road or river' };
        sites.unshift(spot);
      }
    }
    return { sites, error: this.g.realm!.placement(this.g, this.mode, sites) };
  }
  preview(p: Pick | null) {
    const r = this.g.realm,
      v = this.view;
    v.construction = null;
    v.gatePlan = null;
    const chosen = this.peek >= 0 ? this.peek : this.destination;
    v.inspectedSite = chosen >= 0 && r?.at(chosen) && !this.ui.hl.selected ? chosen : null;
    v.showStreetPreview = !!r && this.g.phase === 'build' && (this.ui.villageMenu || villageKinds.includes(this.mode));
    if (!r || this.g.phase !== 'build') return;
    const move = this.ui.hl.move;
    if (move) {
      move.target = this.pending < 0 ? p : { kind: destinationKind(move.unit), i: this.pending };
      move.error = this.moveError(move.unit, move.target);
      return;
    }
    if (this.outer) {
      const {plot, missing, blocked} = this.outer;
      v.gatePlan = {lane: plot.lane, plot: this.g.outerGate(plot.lane) ? undefined : plot,
        compact: false, wall: { missing, blocked }};
      return;
    }
    if (this.gateLane >= 0) {
      const hover = p?.kind === 'road' ? roadPlots[p.i] : undefined;
      const onGate = r.gates[this.gateLane] && this.g.gates[this.gateLane].d === hover?.d;
      const maxOffset = this.g.outerGate(this.gateLane) ? OUTER - 2 * TILE : Infinity;
      const plot = this.gateTarget ?? (hover?.lane === this.gateLane && !onGate && hover.offset <= maxOffset ? hover : undefined);
      v.gatePlan = { lane: this.gateLane, plot, maxOffset, compact: !!plot && !r.gateWings(this.g, plot).length };
      return;
    }
    if (this.mode < 0) return;
    if (this.pending >= 0) p = { kind: 'site', i: this.pending };
    if (p?.kind !== 'site') {
      if (this.anchor >= 0) v.construction = { sites: [this.anchor], ok: true, label: 'Wall start' };
      return;
    }
    if (this.mode === crafts.length) {
      const b = r.at(p.i);
      v.construction = {
        sites: [p.i],
        ok: false,
        label: b && b.kind < 7 ? 'Remove ' + craftName(b.kind, b.level) : 'Select a structure',
      };
      return;
    }
    const { sites, error } = this.footprint(p.i),
      cost = costs[this.mode];
    const bonus = error ? '' : this.deliveryHint(p.i);
    v.construction = {
      sites,
      craft: villageKinds.includes(this.mode) ? this.mode : undefined,
      ok: !error,
      label:
        error ||
        (this.pending >= 0
          ? crafts[this.mode] + bonus
          : sites.length * cost[0] + ' timber' + (cost[1] ? ' · ' + sites.length * cost[1] + ' stone' : '') + bonus),
    };
  }
  click(p: Pick | null, px: number, py: number, touch = false, confirmed = false) {
    const g = this.g,
      r = g.realm!;
    if (this.ui.hl.move) {
      this.placeDefense(this.ui.hl.move.unit, p, touch);
      return true;
    }
    if (this.panel) this.close();
    if (this.outer) {
      this.cancel();
      return true;
    }
    if (this.destination >= 0) this.prompt('');
    this.destination = -1;
    if (this.gateLane >= 0) {
      if (g.phase !== 'build') {
        this.ui.select(null);
        return true;
      }
      const plot = p?.kind === 'road' ? roadPlots[p.i] : undefined;
      if (this.gateLane >= 0 && p?.kind === 'gate' && p.i === this.gateLane) this.beginGate(p.i);
      else if (!plot || (this.gateLane >= 0 && this.gateLane !== plot.lane)) {
        this.ui.toast('Choose a spot on the ' + LANES[this.gateLane].name + ' road.');
      } else this.chooseGate(plot);
      return true;
    }
    if (this.mode >= 0) {
      if (!confirmed && this.pending >= 0) {
        this.pending = -1;
        this.prompt(
          this.mode === crafts.length
            ? 'Select a structure to dismantle.'
            : this.anchor >= 0
            ? 'Wall · Choose the other end.'
            : crafts[this.mode] + ' · Select a free tile.',
        );
      }
      if (!p || p.kind !== 'site') {
        this.ui.toast('Choose open land');
        return true;
      }
      if (this.mode === crafts.length) {
        const b = r.at(p.i);
        if (!confirmed && b && b.kind < 7 && !g.towerAt(p.i)) {
          this.pending = p.i;
          const refund = refundLabel(b.kind);
          this.prompt('<span>' + craftName(b.kind, b.level) + ' · Recover ' + refund + '</span>' + button('confirm', 'Remove'));
          return true;
        }
        const warning = r.remove(g, p.i);
        this.ui.toast(warning || 'Structure dismantled');
        if (!warning) {
          this.cancel();
          saveGame(g);
        }
        return true;
      }
      const { sites, error } = this.footprint(p.i);
      if (error) {
        this.ui.toast(error);
        return true;
      }
      if (this.mode === 4 && this.anchor < 0) {
        this.anchor = p.i;
        this.ui.select(null);
        this.prompt('Wall · Pick the other end along the same row or column.');
        return true;
      }
      if (!confirmed && (touch || innerWidth <= 600 || innerHeight <= 550)) {
        this.pending = p.i;
        const bill = costs[this.mode].map((n, i) => (n ? amount(i, n * sites.length) : '')).join(' ');
        const yieldText = this.deliveryHint(p.i);
        this.prompt('<span>' + crafts[this.mode] + ' · ' + bill + yieldText + '</span>' + button('confirm', 'Build'));
        return true;
      }
      const msg = r.build(g, this.mode, sites);
      if (msg) {
        this.ui.toast(msg);
        return true;
      }
      this.ui.toast(crafts[this.mode] + ' built');
      this.cancel();
      saveGame(g);
      return true;
    }
    if (p?.kind === 'site') {
      const b = r.at(p.i);
      const tile = SITES[p.i];
      if (!b && !g.towerAt(p.i) && wet(tile.x, tile.z)) {
        this.ui.toast('Choose dry ground');
        return true;
      }
      if (b && b.kind !== 4) {
        if (b.kind === 7) {
          const gate = g.gates.findIndex((v) => r.gates[v.lane] && !v.compact && gatePlotAt(v.x, v.z)?.wings.includes(p.i));
          if (gate >= 0) this.ui.select({ kind: 'gate', i: gate });
        } else this.show(2, p.i);
        return true;
      }
    }
    if (!p) {
      const t = this.view.tile(px, py);
      if (t && Math.max(Math.abs(t.x - centerX), Math.abs(t.z - centerZ)) <= 3) {
        this.show(0);
        return true;
      }
    }
    this.prompt('');
    return false;
  }
  private updatePins() {
    const pin = this.pin!;
    if (this.destination < 0 || this.panel || this.ui.hl.selected || this.g.phase !== 'build') {
      pin.hidden = true;
      return;
    }
    const s = SITES[this.destination];
    const { x, y } = this.view.project(s.x, 4, s.z);
    pin.hidden = x < 48 || x > innerWidth - 48 || y < 42 || y > innerHeight - 25 ||
      this.pinObstacles.some((el) => {
        const r = el.getBoundingClientRect();
        return r.width && r.height && x + 48 > r.left && x - 48 < r.right && y + 11 > r.top && y - 38 < r.bottom;
      });
    if (!pin.hidden) pin.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  update(now: number) {
    const g = this.g,
      r = g.realm;
    if (!r) return;
    this.updatePins();
    if (this.phase !== g.phase) {
      const news = 'Harvest ' + r.lastHarvest.map((n, i) => amount(i, n)).join(' ');
      this.phase = g.phase;
      saveGame(g);
      this.cancel();
      if (this.first) {
        if (g.phase === 'build')
          this.prompt(
            g.wave === 1
              ? 'Defend the ' + LANES[g.plan.lanes[0]].name + ' gate. Tap a wall for towers or a road for infantry.'
              : '<span>Wave ' + g.wave + ' · ' + news + '</span>',
          );
        this.first = false;
      } else if (g.phase === 'build')
        this.prompt(r.event >= 0 ? 'A visitor awaits in Kingdom · Town' : '<span>' + news + '</span>');
    }
    if ((g.phase === 'build' || g.phase === 'draft') && now - this.lastSave > 800) {
      this.lastSave = now;
      saveGame(g);
    }
    const values = [...r.stock, r.population + '/' + r.beds];
    const key = values.join() + g.phase + r.charges + String(!!g.enemies.length) + r.event;
    if (key === this.last) return;
    this.last = key;
    values.forEach((v, i) => (el('stock' + i).textContent = String(v)));
    el('city-open').innerHTML = mark('town') + 'Kingdom' + (r.event >= 0 ? '<b class="alert" aria-label="Visitor">!</b>' : '');
    const field = el('field');
    field.hidden = g.phase !== 'wave';
    const boss = g.champion;
    if (!field.hidden)
      field.innerHTML =
        (boss ? '<strong>' + boss + '</strong>' : '') +
        button('frost', mark('frost') + ' Freeze all · ' + r.charges, 0, !r.charges || !g.enemies.length);
  }
}
