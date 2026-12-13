import { gateCost, gatePlotAt, lanePlots, roadPlots, type GatePlot } from './gate-plots.ts';
import { landing } from './harbor.ts';
import { survey, validSite, seed, realmName, ratings, routes, hill, wet } from './world.ts';
import { setup, settle, reroll, menu, el, saveGame, details, escapeText } from './voyage.ts';
import { LANES, SITES, TILE, siteAt, centerX, centerZ } from './map.ts';
import { REACH, champions, costs, crafts, discoveries, goods, ports, research, stages, traits, treasures } from './realm.ts';
import { councilPage, button } from './ledger.ts';
import { amount, badges, mark, tabIcons, waves } from './marks.ts';
import type { Sim } from './sim.ts';
import type { Ui } from './ui.ts';
import type { View, Pick } from './view.ts';

const price = (i: number) => costs[i][0] + ' timber' + (costs[i][1] ? ' · ' + costs[i][1] + ' stone' : '');
const tabs = ['Town', 'Build', 'People', 'Study', 'Harbor'];
const name = escapeText(realmName);
export class Council {
  private g: Sim;
  private view: View;
  private ui: Ui;
  private x = 0;
  private z = 0;
  private locked = false;
  private tab = 0;
  private mode = -1;
  private anchor = -1;
  private pending = -1;
  private destination = -1;
  private hints: HTMLButtonElement[] = [];
  private pinObstacles: Element[] = [];
  private dock?: HTMLButtonElement;
  private pin?: HTMLButtonElement;
  private panel = false;
  private last = '';
  private lastSave = 0;
  private phase = '';
  private gateLane = -1;
  private gateTarget?: GatePlot;
  private first = true;
  constructor(sim: Sim, view: View, ui: Ui) {
    this.g = sim;
    this.view = view;
    this.ui = ui;
    document.body.classList.add(survey ? 'survey' : 'kingdom');
    const root = document.createElement('div');
    root.id = 'realm-ui';
    root.className = 'ui';
    document.body.append(root);
    root.innerHTML = survey
      ? `<section id="atlas" class="panel"><small>ISLAND SURVEY &nbsp; / &nbsp; ${escapeText(
          seed,
        )}</small><h2>${name}</h2><p>${escapeText(details)}</p><div>${button('menu', 'Back')}${button(
          'setup',
          'Settings',
        )}${button('roll', 'New seed')}</div></section>
   <section id="claim" class="panel"><small>CHOOSE YOUR KEEP</small><div id="readout"></div><button id="found" class="main" data-do="found">Found kingdom</button></section>
   <div class="compass-help mouse-guide">Drag to rotate &nbsp; · &nbsp; Right-drag to pan &nbsp; · &nbsp; Scroll to zoom</div><div class="touch-guide survey-help">Drag to turn · Two fingers to pan · Pinch to zoom</div>`
      : `<section id="purse" class="panel">${badges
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
    <section id="council" class="panel" hidden><header><div><small id="rank"></small><h2>${name}</h2></div>${button(
      'close',
      '×',
    )}</header>
    <nav>${tabs
      .map((n, i) => '<button id="tab-' + i + '" data-do="tab" data-n="' + i + '">' + tabIcons[i] + n + '</button>')
      .join('')}</nav>
    <div id="ledger"></div><footer><small>Saved between waves</small>${button('menu', 'Save & exit')}</footer></section>
    <div id="notice" class="panel" hidden></div><div id="field" class="panel" hidden></div>`;
    if (!survey) {
      this.pinObstacles = Array.from(
        document.querySelectorAll('#hud, #controls, #mini, #camera-controls, #purse, #notice, #perks'),
      );
      const tag = () => {
        const b = document.createElement('button');
        b.className = 'place-tag';
        b.hidden = true;
        root.append(b);
        return b;
      };
      ui.placeVillage = (site, kind) => {
        this.mode = kind;
        this.anchor = -1;
        ui.select(null);
        this.click({ kind: 'site', i: site }, 0, 0, false, true);
      };
      ui.gateAction = (i, move) => this.beginGate(i, move);
      ui.landmark = (site) => this.inspectLandmark(site);
      ui.expand = (site) => this.act('expand', site);
      this.hints = sim.realm!.finds.map((site, index) => {
        const b = tag();
        b.classList.add('discovery');
        b.textContent = '?';
        b.setAttribute('aria-label', 'Inspect landmark ' + (index + 1));
        b.onclick = () => this.inspectLandmark(site);
        return b;
      });
      this.dock = tag();
      this.dock.innerHTML = mark('ship') + 'Harbor';
      this.dock.onclick = () => this.show(4);
      this.pin = tag();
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
    }
    root.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-do]');
      if (!b || b.disabled) return;
      this.act(b.dataset.do!, Number(b.dataset.n || 0));
    };
    if (survey) {
      if (!validSite(0, 0)) {
        for (let x = 3; x <= 12; x += 3)
          if (validSite(x, 0) || validSite(-x, 0)) {
            this.x = validSite(x, 0) ? x : -x;
            break;
          }
      }
      this.readout();
    } else {
      addEventListener('pagehide', () => saveGame(sim));
      this.prompt('Tap a road for a gate or grass for towers and village buildings.');
    }
  }
  private prompt(message: string) {
    const n = el('notice');
    n.hidden = !message;
    n.innerHTML = message + (message ? button('cancel', '×') : '');
  }
  private readout() {
    const ok = validSite(this.x, this.z);
    this.view.marker?.move(this.x, this.z);
    const stats = ratings(this.x, this.z);
    const lengths = routes(this.x, this.z).map((p) =>
      Math.round(p.slice(1).reduce((d, [x, z], i) => d + Math.abs(x - p[i][0]) + Math.abs(z - p[i][1]), 0) / 3),
    );
    el('readout').innerHTML = ok
      ? `<h2>${['Lowland', 'Hillside', 'Summit'][hill(this.x, this.z)]} · ${
          ['Pine hollow', 'Stone ridge', 'Sunmeadow', 'Harbor hills'][stats.indexOf(Math.max(...stats))]
        }</h2>
   <div class="ratings">${[...goods, 'Trade']
     .map(
       (l, i) =>
         '<span>' + (i === 3 ? mark('ship') : badges[i]) + l + '</span><i><b style="width:' + stats[i] * 20 + '%"></b></i>',
     )
     .join('')}</div>
   <p class="road-label">Road length in tiles</p><strong>N ${lengths[0]} &nbsp; E ${lengths[1]} &nbsp; S ${
     lengths[2]
   } &nbsp; W ${lengths[3]}</strong>
   <p>${this.locked ? 'Site pinned. Select another tile to move.' : 'Select a site inside the outline.'}</p>`
      : '<h2>Choose dry land</h2><p>Stay within the pale boundary so every road has room to reach the keep.</p>';
    el<HTMLButtonElement>('found').disabled = !ok || !this.locked;
  }
  point(px: number, py: number, pin = false) {
    if (!survey || (this.locked && !pin)) return;
    const hit = this.view.tile(px, py);
    if (!hit) return;
    if (!pin && !validSite(hit.x, hit.z)) return;
    if (pin) this.locked = validSite(hit.x, hit.z);
    if (!pin && hit.x === this.x && hit.z === this.z) return;
    this.x = hit.x;
    this.z = hit.z;
    this.readout();
  }
  private show(tab: number, site = -1) {
    this.gateTarget = undefined;
    this.gateLane = this.pending = this.destination = -1;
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
    tabs.forEach((_, i) => el('tab-' + i).classList.toggle('on', i === tab));
    this.draw();
    if (site >= 0) {
      const row = el('ledger')
        .querySelector('[data-do="locate"][data-n="' + site + '"]')
        ?.closest('.ledger');
      row?.classList.add('marked');
      row?.scrollIntoView({ block: 'nearest' });
    }
  }
  private close() {
    this.panel = false;
    el('council').hidden = true;
    el('city-open').setAttribute('aria-expanded', 'false');
  }
  cancel() {
    if (!survey) {
      this.close();
      this.gateTarget = undefined;
      this.gateLane = this.mode = this.anchor = this.pending = this.destination = -1;
      this.prompt('');
    }
  }
  private draw() {
    const g = this.g,
      r = g.realm!,
      ok = g.phase === 'build';
    el('council').querySelector('footer small')!.textContent = ok
      ? 'Saved between waves'
      : 'Resume at the start of this wave';
    el('council').querySelector('footer button')!.textContent = ok ? 'Save & exit' : 'Exit to title';
    el('rank').textContent = 'TIER ' + r.tier + '  /  ' + stages[r.tier - 1].toUpperCase();
    el('ledger').innerHTML = councilPage(g, this.tab);
  }
  private beginGate(lane: number, moving = false) {
    this.cancel();
    this.ui.select(null);
    const built = this.g.realm!.gates[lane];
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
    this.prompt((moving ? 'Move ' : '') + LANES[lane].name + ' gate · Tap a highlighted tile.');
  }
  private chooseGate(plot: GatePlot) {
    const r = this.g.realm!;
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
    if (a === 'setup') {
      setup();
      return;
    }
    if (a === 'roll') {
      reroll();
      return;
    }
    if (a === 'found') {
      if (this.locked && validSite(this.x, this.z)) settle(this.x, this.z);
      return;
    }
    if (a === 'open') {
      if (this.panel) this.close();
      else this.show(0);
      return;
    }
    if (a === 'tab') {
      this.show(i);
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
      this.pin!.innerHTML = mark('pin') + crafts[r.at(i)!.kind];
      this.prompt(button('tab', mark('right') + ' Back to ' + tabs[this.tab], this.tab));
      return;
    }
    if (a === 'port') {
      this.view.lookAt(landing.x, landing.z, true);
      this.close();
      this.prompt('');
      return;
    }
    if (a === 'gate') {
      this.beginGate(i);
      return;
    }
    if (a === 'frost' && g.phase === 'wave' && r.charges && g.enemies.length) {
      r.charges--;
      for (const e of g.enemies) e.freeze = Math.max(e.freeze, e.type === 'boss' ? 1.5 : 3.5);
      this.last = '';
      return;
    }
    if (g.phase !== 'build') return;
    if (a === 'expand') {
      const site = r.nextPlot(g, i);
      if (site < 0) {
        this.ui.toast('No free plots in reach');
        return;
      }
      this.cancel();
      const s = SITES[site];
      this.view.lookAt(s.x, s.z);
      this.ui.select({ kind: 'site', i: site });
      this.ui.villageMenu = true;
      return;
    }
    if (a === 'confirm' && this.pending >= 0) {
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
    if (a === 'study' && r.study < 0 && !r.tech.includes(i) && r.pay(0, 40, 25)) {
      r.study = i;
      r.studyLeft = 3;
      this.ui.toast(research[i] + ' started · 3 waves');
    }
    if (a === 'sail' && r.dispatch(g, i)) {
      this.ui.toast(ports[i].name + ' · ' + ports[i].reward + ' in ' + waves(r.tripLeft));
      el('ledger').scrollTop = 0;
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
    if (a === 'minus' && b.workers) b.workers--;
    if (a === 'plus' && b.workers < 4 && r.available) b.workers++;
    if (a === 'improve' && b.level < 3 && r.pay(35, 20)) b.level++;
    r.revision++;
    this.draw();
    saveGame(g);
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
    v.showReach = !!r && this.g.phase === 'build' && (this.ui.villageMenu || (this.mode >= 0 && this.mode < 4));
    if (!r || this.g.phase !== 'build') return;
    if (this.gateLane >= 0) {
      const hover = p?.kind === 'road' ? roadPlots[p.i] : undefined;
      const onGate = r.gates[this.gateLane] && this.g.gates[this.gateLane].d === hover?.d;
      const plot = this.gateTarget ?? (hover?.lane === this.gateLane && !onGate ? hover : undefined);
      v.gatePlan = { lane: this.gateLane, plot, compact: !!plot && !r.gateWings(this.g, plot).length };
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
        label: b && b.kind < 7 ? 'Remove ' + crafts[b.kind] : 'Select a structure',
      };
      return;
    }
    const { sites, error } = this.footprint(p.i),
      cost = costs[this.mode];
    const boost = r.yieldBonus(p.i, this.mode),
      find = this.mode < 4 ? r.discoveryAt(p.i) : -1;
    const bonus = find >= 0 ? ' · ' + treasures[find] : boost ? ' · +' + boost * 100 + '% yield' : '';
    v.construction = {
      sites,
      ok: !error,
      label:
        error ||
        (this.pending >= 0
          ? crafts[this.mode] + bonus
          : sites.length * cost[0] + ' timber' + (cost[1] ? ' · ' + sites.length * cost[1] + ' stone' : '') + bonus),
    };
  }
  click(p: Pick | null, px: number, py: number, touch = false, confirmed = false) {
    if (survey) {
      this.point(px, py, true);
      return true;
    }
    const g = this.g,
      r = g.realm!;
    if (this.panel) this.close();
    this.destination = -1;
    if (this.gateLane >= 0 || (this.mode < 0 && p?.kind === 'road')) {
      if (g.phase !== 'build') {
        this.ui.select(null);
        return true;
      }
      const plot = p?.kind === 'road' ? roadPlots[p.i] : undefined;
      if (this.gateLane >= 0 && p?.kind === 'gate' && p.i === this.gateLane) this.beginGate(p.i);
      else if (!plot || (this.gateLane >= 0 && this.gateLane !== plot.lane)) {
        this.ui.toast('Tap a highlighted tile on the ' + LANES[this.gateLane].name + ' road.');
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
          const refund = costs[b.kind].map((n, i) => (n > 1 ? amount(i, Math.floor(n / 2)) : '')).join(' ');
          this.prompt('<span>' + crafts[b.kind] + ' · Recover ' + refund + '</span>' + button('confirm', 'Remove'));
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
        const yieldText =
          this.mode < 3
            ? r.available
              ? ' · +' +
                r.output({ kind: this.mode, site: p.i, workers: 1, level: 1 }) +
                ' ' +
                goods[this.mode].toLowerCase() +
                '/wave'
              : ' · No idle workers'
            : '';
        this.prompt('<span>' + crafts[this.mode] + ' · ' + bill + yieldText + '</span>' + button('confirm', 'Build'));
        return true;
      }
      const find = this.mode < 4 ? r.discoveryAt(p.i) : -1;
      const msg = r.build(g, this.mode, sites);
      if (msg) {
        this.ui.toast(msg);
        return true;
      }
      this.ui.toast(find >= 0 ? discoveries[find] + ' restored · ' + treasures[find] : crafts[this.mode] + ' built');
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
      if (r.finds.includes(p.i)) {
        this.inspectLandmark(p.i);
        return true;
      }
      if (b && b.kind !== 4) {
        if (b.kind === 7) {
          const gate = g.gates.findIndex((v) => r.gates[v.lane] && !v.compact && gatePlotAt(v.x, v.z)?.wings.includes(p.i));
          if (gate >= 0) this.ui.select({ kind: 'gate', i: gate });
        } else this.show(b.kind >= 5 ? 1 : 2, p.i);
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
  private inspectLandmark(site: number) {
    const r = this.g.realm!,
      i = r.finds.indexOf(site);
    const s = SITES[site];
    this.cancel();
    this.ui.select(null);
    this.view.lookAt(s.x, s.z);
    const done = r.scouted.includes(site);
    const info = done
      ? discoveries[i] + ' restored · ' + treasures[i]
      : (r.reach(site) <= REACH ? discoveries[i] + ' · ' + treasures[i] : 'Unexplored landmark') +
        '<br>Build a home or workshop within 2 tiles.';
    this.prompt(
      '<span>' + info + '</span>' + (!done && this.g.phase === 'build' ? button('expand', 'Next plot', site) : ''),
    );
  }
  private updatePins() {
    const available = !this.panel && this.mode < 0 && this.gateLane < 0 && !this.ui.hl.selected && this.g.phase === 'build';
    const covered = available
      ? this.pinObstacles.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height)
      : [];
    const place = (b: HTMLButtonElement, x: number, y: number, z: number) => {
      const p = this.view.project(x, y, z);
      const w = b.classList.contains('revealed') ? 76 : b.classList.contains('discovery') ? 20 : 48;
      const hidden =
        p.x < w ||
        p.x > innerWidth - w ||
        p.y < 42 ||
        p.y > innerHeight - 25 ||
        covered.some((r) => p.x + w > r.left && p.x - w < r.right && p.y + 11 > r.top && p.y - 38 < r.bottom);
      if (b.hidden !== hidden) b.hidden = hidden;
      if (!b.hidden) b.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)';
    };
    this.hints.forEach((b, i) => {
      const r = this.g.realm!,
        site = r.finds[i],
        s = SITES[site];
      if (available && !r.scouted.includes(site)) {
        const nearby = r.reach(site) <= REACH;
        const title = nearby ? discoveries[i] : '?';
        if (b.textContent !== title) {
          b.textContent = title;
          b.classList.toggle('revealed', nearby);
          b.setAttribute('aria-label', 'Inspect ' + (nearby ? title : 'landmark ' + (i + 1)));
        }
        place(b, s.x, 3.8, s.z);
      } else if (!b.hidden) b.hidden = true;
    });
    if (available) place(this.dock!, landing.x, -1.4, landing.z);
    else if (!this.dock!.hidden) this.dock!.hidden = true;
    if (available && this.destination >= 0) {
      const s = SITES[this.destination];
      place(this.pin!, s.x, 4, s.z);
    } else if (!this.pin!.hidden) this.pin!.hidden = true;
  }
  update(now: number) {
    const g = this.g,
      r = g.realm;
    if (!r) return;
    this.updatePins();
    if (this.phase !== g.phase) {
      const news = escapeText(r.story).replace(
        /Harvest \+(\d+) \/ (\d+) \/ (\d+)/,
        (_, w, s, f) => 'Harvest ' + [w, s, f].map((n, i) => amount(i, Number(n))).join(' '),
      );
      this.phase = g.phase;
      saveGame(g);
      this.cancel();
      if (this.first) {
        if (g.phase === 'build')
          this.prompt(
            g.wave === 1
              ? 'Tap a road for a gate or grass for towers and village buildings.'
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
    const key = values.join() + g.phase + r.charges + String(!!g.enemies.length) + r.event + r.tripLeft;
    if (key === this.last) return;
    this.last = key;
    values.forEach((v, i) => (el('stock' + i).textContent = String(v)));
    el('city-open').innerHTML = mark('town') + (r.event >= 0 ? 'Kingdom !' : 'Kingdom');
    this.dock!.innerHTML = mark('ship') + 'Harbor' + (r.trip >= 0 ? ' · ' + waves(r.tripLeft) : '');
    const field = el('field');
    field.hidden = g.phase !== 'wave';
    const boss = champions[g.wave / 10 - 1];
    if (!field.hidden)
      field.innerHTML =
        (boss ? '<strong>' + boss + ' · ' + traits[g.wave / 10 - 1] + '</strong>' : '') +
        button('frost', mark('frost') + ' Freeze all · ' + r.charges, 0, !r.charges || !g.enemies.length);
  }
}
