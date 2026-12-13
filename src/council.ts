import { survey, validSite, seed, realmName, ratings, routes } from './world.ts';
import { setup, settle, reroll, menu, el, saveGame, details, escapeText } from './voyage.ts';
import { LANES, SITES, siteAt, centerX, centerZ } from './map.ts';
import {
  nearResource,
  benefits,
  champions,
  choices,
  costs,
  crafts,
  discoveries,
  goods,
  milestones,
  ports,
  research,
  stages,
  traits,
  treasures,
} from './realm.ts';
import type { Sim } from './sim.ts';
import type { Ui } from './ui.ts';
import type { View, Pick } from './view.ts';

const badges = [
  '<path fill="#aa5534" d="m2 13 10-10q5-2 9 5l-10 12Z"/><path fill="#dc9155" d="m3 12 10-10 4 1L7 15z"/><circle cx="7" cy="16" r="5" fill="#ffce87"/><circle cx="7" cy="16" r="2" fill="#b76638"/>',
  '<path fill="#918ba1" d="M1 15 7 5l9-2 7 12-6 5H6Z"/><path fill="#d5cdcd" d="m1 15 6-10 9-2-5 10Z"/><path fill="#b6b2c3" d="m11 13 5-10 7 12Z"/>',
  '<path fill="#788c2d" d="M14 9Q12-1 5 3q0 6 9 6M12 8q-1-7 8-6-1 6-8 6"/><path fill="#dc4b38" d="M12 8C-1 1 1 21 9 21h6c8 0 10-20-3-13"/><circle cx="8" cy="12" r="2" fill="#ffb674"/>',
  '<path fill="#228686" d="M2 22V18q10-11 20 0v4Z"/><circle cx="12" cy="8" r="6" fill="#eda56c"/><path fill="#87503a" d="M5 9Q4 0 12 1q7 0 7 8L12 5Z"/>',
].map((s) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + s + '</svg>');
const button = (action: string, text: string, n = 0, disabled = false) =>
  '<button data-do="' + action + '" data-n="' + n + '" ' + (disabled ? 'disabled' : '') + '>' + text + '</button>';
const row = (title: string, desc: string, actions = '') =>
  '<div class="ledger"><div><strong>' + title + '</strong><small>' + desc + '</small></div>' + actions + '</div>';
const price = (i: number) => costs[i][0] + ' timber' + (costs[i][1] ? ' · ' + costs[i][1] + ' stone' : '');
const tabs = ['Town', 'Build', 'People', 'Study', 'Harbor', 'Explore'];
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
  private panel = false;
  private last = '';
  private lastSave = 0;
  private phase = '';
  private gateDistance = 12;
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
              '<span title="' +
              [...goods, 'Population'][i] +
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
      .map((n, i) => '<button id="tab-' + i + '" data-do="tab" data-n="' + i + '">' + n + '</button>')
      .join('')}</nav>
    <div id="ledger"></div><footer><small>Saved between waves</small>${button('menu', 'Save & exit')}</footer></section>
    <div id="notice" class="panel" hidden></div><div id="field" class="panel" hidden></div>`;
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
      this.prompt('Place towers on the grass. Open Kingdom to build a village and gates.');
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
      ? `<h2>${['Pine hollow', 'Stone ridge', 'Sunmeadow', 'Harbor hills'][stats.indexOf(Math.max(...stats))]}</h2>
   <div class="ratings">${[...goods, 'Trade']
     .map((l, i) => '<span>' + l + '</span><i><b style="width:' + stats[i] * 20 + '%"></b></i>')
     .join('')}</div>
   <p class="road-label">Road length in tiles</p><strong>N ${lengths[0]} &nbsp; E ${lengths[1]} &nbsp; S ${lengths[2]} &nbsp; W ${
     lengths[3]
   }</strong>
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
  private show(tab: number) {
    this.panel = true;
    if (this.tab !== tab) el('ledger').scrollTop = 0;
    this.tab = tab;
    this.ui.select(null);
    this.mode = -1;
    this.anchor = -1;
    this.prompt('');
    el('council').hidden = false;
    tabs.forEach((_, i) => el('tab-' + i).classList.toggle('on', i === tab));
    this.draw();
  }
  private close() {
    this.panel = false;
    el('council').hidden = true;
  }
  cancel() {
    if (!survey) {
      this.close();
      this.mode = this.anchor = -1;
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
    const [w, s, f] = r.levelCost();
    const earn = r.income();
    let html = '';
    if (!ok) html += '<p>Construction and assignments reopen after the wave.</p>';
    if (this.tab === 0) {
      html += '<p>' + r.story + '</p>';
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
      if (r.tier < 7)
        html += row(
          stages[r.tier] + ' · Wave ' + milestones[r.tier],
          w + ' timber · ' + s + ' stone · ' + f + ' food<br>+8 keep health and stronger gates and towers',
          button(
            'level',
            'Upgrade',
            0,
            !ok || g.wave < milestones[r.tier] || w > r.stock[0] || s > r.stock[1] || f > r.stock[2],
          ),
        );
      html += row('Income each wave', goods.map((n, i) => n + ' +' + earn[i]).join(' · '));
      html += row(
        'Settlers',
        r.available + ' idle · ' + r.population + ' of ' + r.beds + ' beds',
        button('hire', 'Hire · 30 food', 0, !ok || r.stock[2] < 30 || r.population >= r.beds),
      );
      html += row('Castle view', 'Return to the keep and reset the compass.', button('home', 'Center'));
      html +=
        '<p>Use Build for gates, walls and workshops. Select clear land for towers.</p><p class="mouse-guide">Drag to turn, right-drag to pan and scroll to zoom.</p><p class="touch-guide">Drag to turn. Pan with two fingers and pinch to zoom.</p>';
    } else if (this.tab === 1) {
      html +=
        '<p>Gate distance from the keep</p><div class="pair">' +
        [9, 12].map((d) => button('distance', d / 3 + ' tiles' + (this.gateDistance === d ? ' ✓' : ''), d)).join('') +
        '</div>';
      html += row('Gatehouse', '22 timber · 10 stone · Needs a clear tile on either side.');
      html +=
        '<div class="gaterow">' +
        LANES.map((l, i) => button('gate', l.name + (r.gates[i] ? ' ✓' : ''), i, !ok && !r.gates[i])).join('') +
        '</div>';
      html += crafts
        .map((n, i) =>
          row(
            n,
            price(i) +
              '<br>' +
              [
                'Harvest timber',
                'Gather stone',
                'Grow food',
                'Add four beds',
                'Draw a line · +7% gate health per section',
                '+22% tower speed within 10 paces',
                'Freezes a group once. Place beside a road.',
              ][i],
            button('place', 'Place', i, !ok || r.stock[0] < costs[i][0] || r.stock[1] < costs[i][1]),
          ),
        )
        .join('');
      html += row(
        'Dismantle',
        'Remove one structure and recover half its base materials. Gates stay in place.',
        button('place', 'Remove', crafts.length, !ok),
      );
    } else if (this.tab === 2) {
      html += row(
        'Workforce',
        r.available + ' idle · ' + r.population + ' of ' + r.beds + ' beds',
        button('hire', 'Hire · 30 food', 0, !ok || r.stock[2] < 30 || r.population >= r.beds),
      );
      html +=
        '<p>Neighboring trees and fields boost output by half. Quarries can reach rocks two tiles away. Upgrades cost 35 timber and 20 stone.</p>';
      r.buildings.forEach((b, i) => {
        if (b.kind > 3) return;
        html += row(
          crafts[b.kind] + ' ' + b.level,
          b.kind < 3
            ? b.workers +
                (b.workers === 1 ? ' worker' : ' workers') +
                ' · +' +
                r.output(b) +
                ' ' +
                goods[b.kind].toLowerCase()
            : 'Beds +' + 4 * b.level,
          (b.kind < 3
            ? button('minus', '−', i, !ok || b.workers === 0) + button('plus', '+', i, !ok || !r.available || b.workers >= 4)
            : '') +
            button('improve', '↑', i, !ok || b.level >= 3 || r.stock[0] < 35 || r.stock[1] < 20) +
            button('locate', 'View', b.site),
        );
      });
      if (!r.buildings.some((b) => b.kind < 4))
        html += row('No workshops yet', 'Start with a farm or a lumber camp.', button('tab', 'Build', 1));
    } else if (this.tab === 3) {
      html += '<p>Each study costs 40 stone and 25 food. Your scholars need three waves to finish.</p>';
      html += research
        .map((n, i) =>
          row(
            n,
            benefits[i],
            button(
              'study',
              r.tech.includes(i) ? 'Learned' : i === r.study ? r.studyLeft + ' waves' : 'Study',
              i,
              !ok || r.tech.includes(i) || r.study >= 0 || r.stock[1] < 40 || r.stock[2] < 25,
            ),
          ),
        )
        .join('');
    } else if (this.tab === 4) {
      html += row(
        'Merchant ship',
        r.trip < 0 ? 'Ready to set sail' : ports[r.trip].name + ' · ' + r.tripLeft + ' waves left',
        button('port', 'Visit'),
      );
      html += ports
        .map((p, i) =>
          row(
            p.name,
            p.cost + ' ' + (goods[p.pay] || 'gold') + ' for ' + p.reward + '<br>' + r.duration(i) + ' waves',
            button('sail', 'Send', i, !ok || r.trip >= 0 || (p.pay === 3 ? g.gold : r.stock[p.pay]) < p.cost),
          ),
        )
        .join('');
    } else {
      html += '<p>Send scouts to a misty landmark for 25 food to reveal a one-time reward.</p>';
      html += r.finds
        .map((site, i) =>
          row(
            discoveries[i],
            r.scouted.includes(site) ? treasures[i] : 'Unexplored',
            button('locate', 'View', site) +
              button(
                'scout',
                r.scouted.includes(site) ? 'Found' : 'Scout',
                site,
                !ok || r.stock[2] < 25 || r.scouted.includes(site),
              ),
          ),
        )
        .join('');
    }
    el('ledger').innerHTML = html;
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
    if (a === 'home') {
      this.view.home(true);
      this.close();
      return;
    }
    if (a === 'locate') {
      const s = SITES[i];
      this.view.lookAt(s.x, s.z);
      this.close();
      return;
    }
    if (a === 'port') {
      this.view.lookAt(22, LANES[2].pts[0][1] + 3);
      this.close();
      return;
    }
    if (a === 'gate' && r.gates[i]) {
      this.close();
      this.ui.select({ kind: 'gate', i });
      this.view.lookAt(g.gates[i].x, g.gates[i].z);
      return;
    }
    if (a === 'frost' && g.phase === 'wave' && r.charges && g.enemies.length) {
      r.charges--;
      for (const e of g.enemies) e.freeze = Math.max(e.freeze, e.type === 'boss' ? 1.5 : 3.5);
      this.last = '';
      return;
    }
    if (g.phase !== 'build') return;
    if (a === 'distance') {
      this.gateDistance = i;
      this.draw();
      return;
    }
    if (a === 'level') r.upgrade(g);
    if (a === 'event') r.choose(g, !!i);
    if (a === 'scout' && r.explore(g, i)) this.ui.toast(treasures[r.finds.indexOf(i)]);
    if (a === 'hire' && r.population < r.beds && r.pay(0, 0, 30)) r.population++;
    if (a === 'study' && r.study < 0 && !r.tech.includes(i) && r.pay(0, 40, 25)) {
      r.study = i;
      r.studyLeft = 3;
    }
    if (a === 'sail') r.dispatch(g, i);
    if (a === 'gate') {
      const err = r.gate(g, i, this.gateDistance);
      this.ui.toast(err || LANES[i].name + ' gate built');
      if (!err) this.view.lookAt(g.gates[i].x, g.gates[i].z);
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
    if (!r || this.g.phase !== 'build') return;
    if (this.tab === 1 && this.panel) {
      const sites = r.gates.flatMap((exists, i) => (exists ? [] : r.gateSlots(i, this.gateDistance)));
      v.construction = {
        sites: sites.filter((s) => s != null),
        ok: !sites.some((i) => i == null || r.reserved(i) || this.g.towerAt(i)),
        label: '',
      };
      return;
    }
    if (this.mode < 0) return;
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
    const bonus = this.mode < 3 && nearResource(p.i, this.mode) !== null ? ' · +50% yield' : '';
    v.construction = {
      sites,
      ok: !error,
      label: error || sites.length * cost[0] + ' timber · ' + sites.length * cost[1] + ' stone' + bonus,
    };
  }
  click(p: Pick | null, px: number, py: number) {
    if (survey) {
      this.point(px, py, true);
      return true;
    }
    const g = this.g,
      r = g.realm!;
    if (this.panel) this.close();
    if (this.mode >= 0) {
      if (!p || p.kind !== 'site') {
        this.ui.toast('Choose open land');
        return true;
      }
      if (this.mode === crafts.length) {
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
      if (r.finds.includes(p.i)) {
        this.show(5);
        return true;
      }
      if (b && b.kind !== 4) {
        if (b.kind === 7) {
          const gate = g.gates.findIndex((v) => Math.hypot(v.x - SITES[p.i].x, v.z - SITES[p.i].z) === 3);
          if (gate >= 0) this.ui.select({ kind: 'gate', i: gate });
        } else this.show(b.kind >= 5 ? 1 : 2);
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
  update(now: number) {
    const g = this.g,
      r = g.realm;
    if (!r) return;
    if (this.phase !== g.phase) {
      this.phase = g.phase;
      saveGame(g);
      this.cancel();
      if (this.first) {
        if (g.phase === 'build')
          this.prompt(
            g.wave === 1
              ? 'Select grass for towers. Open Kingdom for gates and workshops.'
              : 'Wave ' + g.wave + ' · ' + r.story,
          );
        this.first = false;
      } else if (g.phase === 'build') this.prompt(r.event >= 0 ? 'A visitor awaits in Kingdom · Town' : r.story);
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
    el('city-open').textContent = r.event >= 0 ? 'Kingdom !' : 'Kingdom';
    const field = el('field');
    field.hidden = g.phase !== 'wave';
    const boss = champions[g.wave / 10 - 1];
    if (!field.hidden)
      field.innerHTML =
        (boss ? '<strong>' + boss + ' · ' + traits[g.wave / 10 - 1] + '</strong>' : '') +
        button('frost', 'Freeze · ' + r.charges, 0, !r.charges || !g.enemies.length);
  }
}
