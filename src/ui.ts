import {champions,traits} from './realm.ts';
import {campaign,survey} from './world.ts';
import {titleButtons,saveGame,menu} from './voyage.ts';
import wordmark from './assets/island-logo.webp';
import {applyIslandTheme, palette} from './island-theme.ts';
import { winter } from './season.ts';
// Everything on top of the 3D view: gold, timer, minimap, build menu, draft, messages.

import {
  BEACON_BONUS, ENEMIES, FITTINGS, FITTING_ORDER, GATE_NAMES, LAST_WAVE, MASON_HEAL, MAX_LEVEL, MINE_GOLD, TOWERS, TOWER_ORDER,
} from './config.ts';
import type { EnemyId, FittingId, TowerId } from './config.ts';
import { CARD_BY_ID } from './cards.ts';
import type { Card } from './cards.ts';
import { centerX,centerZ, LANES, MAP_W, MAP_H, springX, streamBridgeX, RING, SITES, TILE } from './map.ts';
import type { Gate, Sim, Tower } from './sim.ts';
import type { Highlight, Pick, View } from './view.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function label(el: Node, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
const OPEN_KEY = 'showIncoming';
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

type GlyphId = TowerId | 'keep' | 'gate';
const GLYPHS: Record<GlyphId, string> = {
  arrow: '<path d="M4 20 18 6M18 6h-6M18 6v6M4 20l1-5M4 20l5-1"/>',
  cannon: '<path d="M4 15 16 6l3 4L7 19z"/><circle cx="7" cy="18" r="3"/>',
  frost: '<path d="M12 3v18M4 7.5l16 9M20 7.5l-16 9"/>',
  tesla: '<path d="M13 3 6 13h5l-1 8 8-11h-5z"/>',
  mine: '<path d="M4 9c5-6 11-6 16 0M12 5v16"/>',
  beacon: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
  archers: '<path d="M8 4c8 4 8 12 0 16M8 4v16M4 12h15M19 12l-3-3M19 12l-3 3"/>',
  spikes: '<path d="M3 19h18M5 19 7 6l3 13M10 19l2-13 3 13M15 19l2-13 2 13"/>',
  masons: '<path d="m14 5 5 5M16.500 7.500 6 18l-2 2M11 4l3 1 5 5 1 3"/>',
  keep: '<path d="M5 20V5h3v3h3V5h2v3h3V5h3v15z"/>',
  gate: '<path d="M4 20V10a8 7 0 0 1 16 0v10M4 20h16M9 20V5M15 20V5M4 13h16"/>',
};
const glyph = (id: GlyphId) =>
  `<svg class="glyph" viewBox="0 0 24 24" style="color:${id === 'keep' || id === 'gate' ? palette.stone : hex(TOWERS[id].color)}" aria-hidden="true">${GLYPHS[id]}</svg>`;
const cardGlyph = (c: Card): GlyphId => c.tower ?? (c.wall ? 'gate' : 'keep');

/** One number shown in the menus. `up` marks a value that beats the building's normal one. */
interface Fact { label: string; value: string; up: boolean }

export interface UiActions {
  restart: () => void;
  begin: () => void;
  fullscreen: () => void;
}

export class Ui {
  readonly hl: Highlight = { hover: null, selected: null, preview: null };
  speed = 1;
  paused = false;

  private sim!: Sim;
  private popKey = '';
  private draftKey = '';
  private perkKey = '';
  private waveKey = '';
  private edges: HTMLButtonElement[] = [];
  private gateBars: HTMLButtonElement[] = [];
  private toastTimer = 0;
  private view: View;
  private act: UiActions;

  constructor(view: View, act: UiActions) {
    applyIslandTheme();
    this.view = view;
    this.act = act;

    $('start').onclick = () => {saveGame(this.sim);this.sim.startWave()};
    $('wavetoggle').onclick = () => this.showIncoming($('wavetoggle').getAttribute('aria-expanded') !== 'true');
    this.showIncoming(localStorage.getItem(OPEN_KEY) === '1');
    $('pause').onclick = () => this.togglePause();
    $('speed').onclick = () => this.toggleSpeed();
    $('full').hidden = !document.fullscreenEnabled;
    $('full').onclick = () => this.act.fullscreen();
    $('repair').onclick = () => this.repairAll();

    const pop = $('pop');
    pop.onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      if (b && !b.disabled) this.popAction(b.dataset.act!, b.dataset.id);
    };
    pop.onpointerover = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act=build]');
      if (b) this.hl.preview = b.dataset.id as TowerId;
    };

    $('cards').onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
      if (b) this.sim.pick(Number(b.dataset.pick));
    };

    LANES.forEach((lane, i) => {
      const b = document.createElement('button');
      b.className = 'edge ui';
      b.hidden = true;
      b.innerHTML = '<i></i><span></span>';
      b.setAttribute('aria-label', `Look at the ${lane.name.toLowerCase()} road`);
      b.onclick = () => {
        const p = this.frontOf(i);
        this.view.lookAt(p.x, p.z);
      };
      $('edges').append(b);
      this.edges.push(b);

      const bar = document.createElement('button');
      bar.innerHTML = `<span>${lane.name[0]}</span><i><em></em></i>`;
      bar.onclick = () => {
        if(this.sim.realm&&!this.sim.realm.gates[i]){document.getElementById('city-open')?.click();document.getElementById('tab-1')?.click();return}
        this.view.lookAt(this.sim.gates[i].x, this.sim.gates[i].z);
        this.select({ kind: 'gate', i });
      };
      $('gates').append(bar);
      this.gateBars.push(bar);
    });

    $('turn-left').onclick = () => view.stepTurn(-1);
    $('turn-right').onclick = () => view.stepTurn(1);
    $('recenter').onclick = () => { this.select(null); view.home(true); };
    $('compass').onclick = () => view.resetDirection();
    const mini = $<HTMLCanvasElement>('mini');
    const jump = (e: PointerEvent) => {
      const r = mini.getBoundingClientRect();
      const x = (e.clientX - r.left - mini.clientLeft) / mini.clientWidth;
      const z = (e.clientY - r.top - mini.clientTop) / mini.clientHeight;
      this.view.lookAt((x - 0.5) * MAP_W, (z - 0.5) * MAP_H);
    };
    mini.onpointerdown = e => { mini.setPointerCapture(e.pointerId); jump(e); };
    mini.onpointermove = e => { if (e.buttons & 1) jump(e); };
    if(!campaign)this.showIntro();
    mini.width=MAP_W*4;mini.height=MAP_H*4;
  }

  attach(sim: Sim): void {
    this.sim = sim;
    this.select(null);
    this.popKey = this.draftKey = this.perkKey = this.waveKey = '';
    this.paused = false;
  }

  // ---------------------------------------------------------------- actions

  select(p: Pick | null): void {
    this.hl.selected = p;
    this.hl.preview = null;
  }

  repairAll(): void {
    const g = this.sim;
    if (g.repairAllCost === 0) return;
    if (g.gatesLocked) this.toast('Gates can be repaired between waves');
    else if (!g.repairAll()) this.toast('Not enough gold');
  }

  private get site(): number | null {
    return this.hl.selected?.kind === 'site' ? this.hl.selected.i : null;
  }

  private get gate(): Gate | null {
    return this.hl.selected?.kind === 'gate' ? this.sim.gates[this.hl.selected.i] : null;
  }

  togglePause(): void { this.paused = !this.paused; }
  toggleSpeed(): void { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1; }

  /** Number keys pick a card during a draft, or an entry in the open menu. */
  digit(n: number): void {
    if (this.sim.phase === 'draft') { this.sim.pick(n - 1); return; }
    if (this.gate) {
      const f = FITTING_ORDER[n - 1];
      if (f) this.popAction('fit', f);
      return;
    }
    const site = this.site;
    if (site === null || this.sim.towerAt(site)) return;
    const type = this.buildable(site)[n - 1];
    if (type) this.popAction('build', type);
  }

  upgradeSelected(): void {
    if (this.gate || (this.site !== null && this.sim.towerAt(this.site))) this.popAction('upgrade');
  }

  private popAction(act: string, id?: string): void {
    const g = this.sim;
    if (act === 'close') { this.select(null); return; }
    const poor = () => this.toast('Not enough gold');

    const gate = this.gate;
    if (gate) {
      if (g.gatesLocked) this.toast('Gates can be changed between waves');
      else if (act === 'upgrade' && gate.level < MAX_LEVEL && !g.upgradeGate(gate)) poor();
      else if (act === 'repair' && !g.repair(gate)) poor();
      else if (act === 'fit' && gate.fitting !== id && !g.fitGate(gate, id as FittingId)) poor();
      return;
    }

    const site = this.site;
    if (site === null) return;
    const t = g.towerAt(site);
    if (act === 'build' && id) { if (g.build(site, id as TowerId)) this.select(null); else poor(); }
    else if (act === 'upgrade' && t) { if (!g.upgrade(t) && t.level < MAX_LEVEL) poor(); }
    else if (act === 'sell' && t) { g.sell(t); this.select(null); }
  }

  private buildable(site: number): TowerId[] {
    return TOWER_ORDER.filter(t => this.sim.unlocked.has(t) && this.sim.fits(t, site));
  }

  toast(text: string): void {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('on'), 2400);
  }

  // ---------------------------------------------------------------- per frame

  update(): void {
    if(survey)return;
    const g = this.sim;
    for (const e of g.events) {
      if (e.t === 'wave' && g.plan.opening.length && g.wave > 1) this.toast(`Enemies on the ${this.laneNames(g.plan.opening)} road`);
      if (e.t === 'gate') {
        const name = LANES[e.lane].name.toLowerCase();
        this.toast(e.what === 'broken' ? `The ${name} gate has fallen` : `The ${name} gate is down to its portcullis`);
      }
      if (e.t === 'leak') { const s = $('stats'); s.classList.remove('hurt'); void s.offsetWidth; s.classList.add('hurt'); }
    }
    label($('hp'), `${g.hp} / ${g.maxHp}`);
    $('hpbar').style.width = `${(g.hp / g.maxHp) * 100}%`;
    label($('gold'), String(g.gold));
    $('pause').classList.toggle('playing', !this.paused);
    label($('pause'), this.paused ? 'Resume' : 'Pause');
    label($('speed'), `Speed ${this.speed}x`);
    const speed = String(this.speed);
    if ($('speed').dataset.speed !== speed) {
      $('speed').dataset.speed = speed;
      $('speed').setAttribute('aria-label', 'Speed '+speed+'x');
    }
    this.updateGates();
    this.updateWave();
    this.updatePop();
    this.updateDraft();
    this.updatePerks();
    this.updateEdges();
    this.drawMini();
  }

  private updateGates(): void {
    const g = this.sim;
    g.gates.forEach((gate, i) => {
      const b = this.gateBars[i];
      if(g.realm&&!g.realm.gates[i]){b.title='Build the '+LANES[i].name+' gate';b.setAttribute('aria-label',b.title);b.querySelector("em")!.style.width="0%";return;}
      b.title="";
      const full = g.gateHp(gate) / g.gateMax(gate);
      const fighting = g.enemies.some(e => e.bash && e.lane === i);
      const state = gate.broken ? 'broken' : full <= 0.25 ? 'low' : full <= 0.5 ? 'mid' : '';
      const classes = fighting ? (state + ' fight').trim() : state;
      if (b.className !== classes) b.className = classes;
      (b.querySelector('em') as HTMLElement).style.width = `${full * 100}%`;
      b.setAttribute('aria-label', `${LANES[i].name} gate, ${gate.broken ? 'broken' : `${Math.round(full * 100)}% health`}. Go there.`);
    });
    const r = $<HTMLButtonElement>('repair');
    const cost = g.repairAllCost;
    r.hidden = cost === 0 || g.gatesLocked;
    if (!r.hidden && r.dataset.cost !== String(cost)) {
      r.dataset.cost = String(cost);
      r.innerHTML = `Repair gates for ${cost} <kbd>R</kbd>`;
    }
  }

  private laneNames(lanes: number[]): string {
    return lanes.map(l => LANES[l].name.toLowerCase()).join(' and ');
  }

  /** Opens or closes the list of enemies under the wave bar, and remembers the choice. */
  private showIncoming(open: boolean): void {
    $('incoming').hidden = !open;
    $('wavetoggle').setAttribute('aria-expanded', String(open));
    $('wavetoggle').title = open ? 'Hide the enemy list' : 'Show the enemy list';
    localStorage.setItem(OPEN_KEY, open ? '1' : '0');
  }

  private updateWave(): void {
    const g = this.sim;
    $('wave').hidden = g.phase === 'draft';
    label($('wavenum'), `Wave ${g.wave}/${LAST_WAVE}`);
    const start = $<HTMLButtonElement>('start');
    start.hidden = g.phase !== 'build';
    if (g.phase === 'build') {
      label($('status'), g.realm&&g.wave%10===0?'Boss wave':g.plan.opening.length && g.wave > 1 ? `New road: ${this.laneNames(g.plan.opening)}` : 'Time to build');
      label(start, 'Start wave');
    } else {
      label($('status'), `${g.enemiesLeft} ${g.enemiesLeft === 1 ? 'enemy' : 'enemies'} left`);
    }
    const key = `${g.plan.wave}`;
    if (key === this.waveKey) return;
    this.waveKey = key;
    $('incoming').innerHTML = this.waveTable(g);
  }

  /** One line per road, with each kind of enemy lined up in its own column. */
  private waveTable(g: Sim): string {
    const rows = g.plan.lanes.map(l => ({ name: LANES[l].name, counts: new Map(g.plan.perLane.get(l)!) }));
    const types = (Object.keys(ENEMIES) as EnemyId[]).filter(t => rows.some(r => r.counts.has(t)));
    // Up to three kinds fit on a line with their names. With more, the names move to one shared top row.
    const many = types.length > 3;
    const cell = (n: number | undefined, t: EnemyId) => `<td>${!n ? '' : many ? n : this.foe(t, n)}</td>`;
    const head = types.map(t => `<th scope="col"><span class="foe"><i style="background:${hex(ENEMIES[t].color)}"></i>${PLURAL[t]}</span></th>`).join('');
    return (many ? `<tr class="names"><td></td>${head}</tr>` : '')
      + rows.map(r => `<tr><th scope="row">${r.name}</th>${types.map(t => cell(r.counts.get(t), t)).join('')}</tr>`).join('');
  }

  private incoming(g: Sim): string {
    return g.plan.lanes.map(l => {
      const counts = [...g.plan.perLane.get(l)!];
      return `<li><b>${LANES[l].name}</b> ${counts.map(([t, n]) => this.foe(t, n)).join('')}</li>`;
    }).join('');
  }

  private foe(t: EnemyId, n: number): string {
    return `<span class="foe" title="${ENEMIES[t].name}"><i style="background:${hex(ENEMIES[t].color)}"></i>${n} ${n === 1 ? ENEMIES[t].name : PLURAL[t]}</span>`;
  }

  private updatePop(): void {
    const g = this.sim, pop = $('pop');
    const gate = this.gate;
    const site = this.site;
    if ((site === null && !gate) || !g.canBuild) { pop.hidden = true; this.popKey = ''; return; }
    const t = site === null ? undefined : g.towerAt(site);
    let key: string, html: () => string;
    if (gate) {
      key = `g${gate.lane}:${gate.level}:${gate.fitting}:${gate.broken}:${gate.dropped}:${Math.ceil(g.gateHp(gate))}:${g.gateMax(gate)}:${g.gatesLocked}:${g.gold}`;
      html = () => this.gateHtml(gate);
    } else if (t) {
      key = `t${t.id}:${t.level}:${g.gold >= (g.upgradeCost(t) ?? 0)}:${g.sellValue(t)}:${g.towers.length}:${Math.floor(t.dealt / 50)}:${g.hp}`;
      html = () => this.towerHtml(t);
    } else {
      key = `s${site}:${g.hp}:${g.towers.length}:${this.buildable(site!).map(b => `${g.buildCost(b)}${g.gold >= g.buildCost(b)}`).join()}`;
      html = () => this.buildHtml(site!);
    }
    if (key !== this.popKey) {
      this.popKey = key;
      pop.innerHTML = html();
    }
    pop.hidden = false;
    if (innerWidth <= 600 || (innerHeight <= 550 && innerWidth <= 1000)) return;
    const at = gate ?? SITES[site!];
    const p = this.view.project(at.x, 1, at.z);
    const r = pop.getBoundingClientRect();
    const right = p.x + 46 + r.width < innerWidth - 12;
    const left = right ? p.x + 46 : p.x - 46 - r.width;
    pop.style.left = `${Math.max(12, Math.min(innerWidth - r.width - 12, left))}px`;
    const beside = right || left >= 12;
    const top = beside ? p.y - r.height / 2 : p.y < innerHeight / 2 ? p.y + 48 : p.y - 48 - r.height;
    pop.style.top = `${Math.max(12, Math.min(innerHeight - r.height - 12, top))}px`;
  }

  private gateHtml(gate: Gate): string {
    const g = this.sim;
    const up = g.gateUpgradeCost(gate);
    const fix = g.repairCost(gate);
    const max = g.gateMax(gate);
    const off = (cost: number) => (g.gatesLocked || g.gold < cost ? 'disabled' : '');
    const state = gate.broken ? 'Broken' : gate.dropped ? 'Portcullis' : `${Math.ceil(g.gateHp(gate))} of ${max}`;
    const next = up === null ? '' : String(g.gateMax({...gate,level:gate.level+1}));
    const rows = FITTING_ORDER.map((f, i) => {
      const cost = g.fittingCost(f);
      const on = gate.fitting === f;
      return `<button class="row ${on ? 'on' : ''}" data-act="fit" data-id="${f}" ${on ? 'disabled' : off(cost)}>
        <i class="dot" style="background:${hex(FITTINGS[f].color)}"></i><span class="what"><b>${FITTINGS[f].name}</b><small>${FITTINGS[f].blurb}</small></span>
        <span class="cost">${on ? 'Fitted' : cost}</span><kbd>${i + 1}</kbd></button>`;
    }).join('');
    return `<header>${glyph('gate')}<h2>${LANES[gate.lane].name} gate <small>${GATE_NAMES[gate.level - 1]}</small></h2><button class="x" data-act="close" aria-label="Close">&times;</button></header>
      <table><thead><tr><td></td><td>Now</td><td>${next ? `Level ${gate.level + 1}` : ''}</td></tr></thead>
        <tbody><tr><th>Health</th><td>${state}</td><td>${next}</td></tr></tbody></table>
      <p class="hint">${gate.fitting ? 'Swap the fitting' : 'Add one fitting'}</p>${rows}
      ${g.gatesLocked ? '<p class="hint">Gates can be changed between waves</p>' : `<div class="acts">
        ${up === null ? '<span class="hint">Fully upgraded</span>' : `<button class="main" data-act="upgrade" ${off(up)}>Upgrade for ${up} <kbd>U</kbd></button>`}
        ${fix > 0 ? `<button data-act="repair" ${g.gold < 1 ? 'disabled' : ''}>${gate.broken ? 'Rebuild' : 'Repair'} for ${fix}</button>` : ''}
      </div>`}`;
  }

  /** What a building does at this level on this spot, as label and value pairs. */
  private facts(type: TowerId, level: number, spot: number): Fact[] {
    const g = this.sim, def = TOWERS[type];
    const s = g.stats(type, level, spot);
    const num = (n: number, digits = 1) => String(Number(n.toFixed(digits)));
    const range: Fact = { label: 'Range', value: `${num(s.range / TILE)} tiles`, up: s.range > def.range * 1.01 };
    if (type === 'mine') return [{ label: 'Gold per wave', value: String(g.mineIncome(level)), up: g.mineIncome(level) > MINE_GOLD[0] }];
    if (type === 'masons') return [{ label: 'Repairs', value: `${MASON_HEAL[level - 1]}/s`, up: false }];
    if (type === 'spikes') return [{ label: 'Damage', value: `${num(s.dmg * s.rate)}/s`, up: s.dmg * s.rate > def.dmg * def.rate * 1.01 }];
    if (type === 'beacon') return [{ label: 'Nearby damage', value: `+${num(BEACON_BONUS[level - 1] * 100, 0)}%`, up: false }, range];
    return [
      { label: 'Damage', value: num(s.dmg, 0), up: s.dmg > def.dmg * 1.01 },
      { label: 'Speed', value: `${num(s.rate)}/s`, up: s.rate > def.rate * 1.01 },
      range,
    ];
  }

  private buildHtml(site: number): string {
    const g = this.sim;
    const { kind } = SITES[site];
    const title = kind === 'wall' ? `Build beside the ${LANES[SITES[site].side].name.toLowerCase()} gate` : kind === 'corner' ? 'Build on the corner' : 'Build here';
    const rows = this.buildable(site).map((id, i) => {
      const cost = g.buildCost(id);
      const repeat = g.realm && cost && id!=='mine' ? Math.max(0,g.towers.filter(t=>t.type===id).length-6) : 0;
      const facts = this.facts(id, 1, site).map(f => `<span>${f.label} <b class="${f.up ? 'up' : ''}">${f.value}</b></span>`).join('');
      return `<button class="row build" data-act="build" data-id="${id}" ${g.gold < cost ? 'disabled' : ''}>
        ${glyph(id)}<span class="what"><b>${TOWERS[id].name}</b><small>${TOWERS[id].blurb}${repeat?' · +'+(7.5*repeat)+'% for repeats':''}</small></span>
        <span class="cost">${cost === 0 ? 'Free' : cost}</span><kbd>${i + 1}</kbd><span class="facts">${facts}</span></button>`;
    }).join('');
    const left = TOWER_ORDER.length - g.unlocked.size;
    return `<header><h2>${title}</h2><button class="x" data-act="close" aria-label="Close">&times;</button></header>${rows}
      ${left > 0 ? `<p class="hint">${left} more to find in upgrade drafts</p>` : ''}`;
  }

  private towerHtml(t: Tower): string {
    const g = this.sim;
    const def = TOWERS[t.type];
    const cost = g.upgradeCost(t);
    const next = cost === null ? null : this.facts(t.type, t.level + 1, t.spot);
    const line = (label: string, a: string, b?: string) => `<tr><th>${label}</th><td>${a}</td><td>${b && b !== a ? b : ''}</td></tr>`;
    const rows = this.facts(t.type, t.level, t.spot).map((f, i) => line(f.label, f.value, next?.[i].value)).join('')
      + (def.dmg > 0 ? line('Damage dealt', Math.round(t.dealt).toLocaleString('en')) : '');
    return `<header>${glyph(t.type)}<h2>${def.name} <small>Level ${t.level}</small></h2><button class="x" data-act="close" aria-label="Close">&times;</button></header>
      <table><thead><tr><td></td><td>Now</td><td>${next ? `Level ${t.level + 1}` : ''}</td></tr></thead><tbody>${rows}</tbody></table>
      <div class="acts">
        ${cost === null ? '<span class="hint">Fully upgraded</span>' : `<button class="main" data-act="upgrade" ${g.gold < cost ? 'disabled' : ''}>Upgrade for ${cost} <kbd>U</kbd></button>`}
        <button data-act="sell">Sell for ${g.sellValue(t)}</button>
      </div>`;
  }

  private updateDraft(): void {
    const g = this.sim;
    const key = g.phase === 'draft' ? g.draft.map(c => c.id).join() : '';
    if (key === this.draftKey) return;
    this.draftKey = key;
    $('draft').hidden = key === '';
    if (key === '') return;
    this.select(null);
    const boss=g.realm?champions[g.wave/10-1]:null;
    $('cleared').textContent = boss ? 'Next up · '+boss+' · '+traits[g.wave/10-1] : `Wave ${g.wave - 1} cleared`;
    $('draftnext').innerHTML = this.incoming(g);
    $('cards').innerHTML = g.draft.map((c, i) => {
      const have = g.taken.get(c.id) ?? 0;
      const about = c.tower ? TOWERS[c.tower].name : c.wall ? 'Gates and walls' : 'Whole keep';
      return `<button class="card ${c.unlock ? 'new' : ''}" data-pick="${i}">
        <span class="top">${glyph(cardGlyph(c))}<small>${c.unlock ? 'New building' : about}</small></span>
        <b>${c.name}</b><p>${c.text}</p>
        <span class="foot"><small>${have > 0 ? `You have ${have} of ${c.max}` : c.max > 1 ? `Can be taken ${c.max} times` : ''}</small><kbd>${i + 1}</kbd></span></button>`;
    }).join('');
    $('cards').querySelector('button')?.focus({ preventScroll: true });
  }

  private updatePerks(): void {
    const key = [...this.sim.taken].join(';');
    if (key === this.perkKey) return;
    this.perkKey = key;
    $('perks').innerHTML = [...this.sim.taken].map(([id, n]) => {
      const c = CARD_BY_ID.get(id)!;
      return c.unlock ? '' : `<li tabindex="0">${glyph(cardGlyph(c))}${c.name}${n > 1 ? ` x${n}` : ''}<span class="tip">${c.text}</span></li>`;
    }).join('');
  }

  /** The point worth looking at on a road: the leading enemy, or the entrance. */
  private frontOf(lane: number): { x: number; z: number; left: number } {
    let best = { x: LANES[lane].pts[0][0] * 0.92, z: LANES[lane].pts[0][1] * 0.92, left: Infinity };
    for (const e of this.sim.enemies) {
      if (e.dead || e.lane !== lane) continue;
      const left = this.sim.remaining(e);
      if (left < best.left) best = { x: e.x, z: e.z, left };
    }
    return best;
  }

  private updateEdges(): void {
    const g = this.sim;
    const w = innerWidth, h = innerHeight;
    const panels = ['hud', 'controls', 'map-panel',...(g.realm?['purse','field']:[])].map(id => $(id).getBoundingClientRect());
    LANES.forEach((lane, i) => {
      const b = this.edges[i];
      const n = g.enemies.filter(e => e.lane === i && !e.dead).length;
      const p0 = this.frontOf(i);
      const p = this.view.project(p0.x, 0.5, p0.z);
      const onScreen = p.x > 20 && p.x < w - 20 && p.y > 20 && p.y < h - 20;
      const wanted = g.phase === 'wave' ? n > 0 : g.phase === 'build' && g.plan.lanes.includes(i);
      b.hidden = !wanted || onScreen;
      if (b.hidden) return;
      const dx = p.x - w / 2, dy = p.y - h / 2;
      const k = Math.min(
        dx === 0 ? Infinity : (w / 2 - 70) / Math.abs(dx),
        dy === 0 ? Infinity : (h / 2 - 44) / Math.abs(dy),
      );
      let x = w / 2 + dx * k, y = h / 2 + dy * k;
      // Slide a marker off any panel it would cover, whichever way is shorter.
      for (const r of panels) {
        if (x < r.left - 60 || x > r.right + 60 || y < r.top - 26 || y > r.bottom + 26) continue;
        const toX = r.left > w / 2 ? r.left - 60 : r.right + 60;
        const toY = r.top > h / 2 ? r.top - 26 : r.bottom + 26;
        if (Math.abs(toX - x) < Math.abs(toY - y)) x = toX;
        else y = toY;
      }
      b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      (b.firstChild as HTMLElement).style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      label(b.lastChild!, n > 0 ? `${lane.name} ${n}` : lane.name);
      b.classList.toggle('danger', n > 0 && p0.left < RING + 12);
      b.classList.toggle('quiet', n === 0);
    });
  }

  private lastHeading?: number;

  private drawMini(): void {
    const cv = $<HTMLCanvasElement>('mini');
    const c = cv.getContext('2d')!;
    const W = cv.width, H = cv.height, k = W / MAP_W;
    const px = (x: number) => (x + MAP_W / 2) * k, py = (z: number) => (z + MAP_H / 2) * k;
    const g = this.sim;
    c.fillStyle = winter ? '#bed4e9' : '#bbd78b';
    c.fillRect(0, 0, W, H);
    for(const s of [-1,1]){
      c.fillStyle=winter?'#a9c4df':'#a1c575';
      for(const bank of [-1,1]) c.fillRect(px(s*(springX-4.5)),py(bank*24-7.5),s*15*k,15*k);
      c.fillStyle='#65cbdc';
      c.fillRect(px(s*springX),py(-1.5),s*(MAP_W/2-springX)*k,3*k);
      c.fillStyle='#c67c53';
      c.fillRect(px(s*streamBridgeX-1),py(-2),2*k,4*k);
    }
    c.lineJoin = 'round';
    LANES.forEach((l, i) => {
      c.strokeStyle = g.plan.lanes.includes(i) ? '#ee7545' : winter ? '#f0f6ff' : '#fff0cb';
      c.lineWidth = 3 * k;
      c.beginPath();
      l.pts.forEach(([x, z], j) => (j ? c.lineTo(px(x), py(z)) : c.moveTo(px(x), py(z))));
      c.stroke();
    });
    c.strokeStyle = palette.ink;
    c.lineWidth = 1.3 * k;
    if(!g.realm)c.strokeRect(px(-RING), py(-RING), RING * 2 * k, RING * 2 * k);
    else for(const b of g.realm.buildings){
      const s=SITES[b.site];c.fillStyle=b.kind===4?palette.ink:palette.gold;
      c.fillRect(px(s.x-1.5),py(s.z-1.5),3*k,3*k);
    }
    for (const gate of g.gates) {
      if(g.realm&&!g.realm.gates[gate.lane])continue;
      const full = g.gateHp(gate) / g.gateMax(gate);
      c.fillStyle = full > 0.5 ? palette.teal : full > 0 ? '#f0b04c' : '#1b1e22';
      const wide = gate.lane%2===0;
      c.fillRect(px(gate.x - (wide ? 2.4 : 1.2)), py(gate.z - (wide ? 1.2 : 2.4)), (wide ? 4.8 : 2.4) * k, (wide ? 2.4 : 4.8) * k);
    }
    for (const t of g.towers) {
      c.fillStyle = hex(TOWERS[t.type].color);
      c.fillRect(px(t.x) - 1.3 * k, py(t.z) - 1.3 * k, 2.6 * k, 2.6 * k);
    }
    c.fillStyle = palette.ink;
    c.fillRect(px(centerX-2.4), py(centerZ-2.4), 4.8 * k, 4.8 * k);
    for (const e of g.enemies) {
      if (e.dead) continue;
      c.fillStyle = e.type === 'boss' ? '#ff6ad5' : '#ff4b36';
      c.beginPath();
      c.arc(px(e.x), py(e.z), (e.type === 'boss' ? 2.2 : 0.9 + ENEMIES[e.type].size * 0.25) * k, 0, 7);
      c.fill();
    }
    const corners = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => this.view.groundAt(x, y));
    c.strokeStyle = palette.teal;
    c.lineWidth = 2;
    c.beginPath();
    corners.forEach((p, i) => (i ? c.lineTo(px(p.x), py(p.z)) : c.moveTo(px(p.x), py(p.z))));
    c.closePath();
    c.stroke();

    // North stays up. Both arrows point along the actual view, including during easing.
    const { heading, focus } = this.view;
    c.save();
    c.translate(px(focus.x), py(focus.z));
    c.rotate(heading);
    c.beginPath();
    c.moveTo(0, -19);
    c.lineTo(12, 12);
    c.lineTo(0, 7);
    c.lineTo(-12, 12);
    c.closePath();
    c.fillStyle = palette.coral;
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = palette.ink;
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = palette.stone;
    c.stroke();
    c.restore();

    const degrees = Math.round(heading * 180 / Math.PI);
    if (this.lastHeading !== degrees) {
      this.lastHeading = degrees;
      $('needle').setAttribute('transform', 'rotate(' + degrees + ')');
      const bearing = ((degrees % 360) + 360) % 360;
      const direction = ['N','NE','E','SE','S','SW','W','NW'][Math.round(bearing / 45) % 8];
      $('compass').title = 'Facing ' + direction + ' ' + bearing + '\u00b0. Click to restore the starting angle.';
      $('compass').setAttribute('aria-label', 'Reset camera direction. Facing ' + direction + ', ' + bearing + ' degrees.');
    }
  }

  // ---------------------------------------------------------------- start and end screens

  private showIntro(): void {
    document.body.classList.add('title');
    this.modal(`<header class="wordmark">
        <h1><img src="${wordmark}" alt="Four Roads"></h1>
      </header>
      <footer>
        <button class="classic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3Q5 1 7 2L22 11Q23 12 22 13L7 22Q5 23 5 21Z"/></svg>Classic · 10 waves</button>
        <button id="guide"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 4Q7 2 11 5V21Q7 18 1 20ZM23 4Q17 2 13 5V21Q17 18 23 20Z"/></svg>How to play</button>
        <a class="season" href="?season=${winter ? 'summer' : 'winter'}" aria-label="Switch to ${winter ? 'summer' : 'winter'}">
          <span>Season</span><b>${winter ? 'Winter' : 'Summer'}</b>
        </a>
      </footer>
      <section id="instructions" class="panel" hidden>
      <h2>How to play</h2>
      <p>In Classic, defend your castle for 10 waves. In Kingdom, choose a dry tile on the island, pin it and found your keep. Hold four roads for 100 waves.</p>
      <ul class="tiles">
        <li>${glyph('arrow')}<b>Open ground</b><span>Select a free tile to build a tower.</span></li>
        <li>${glyph('archers')}<b>The wall</b><span>Towers up here reach further.</span></li>
        <li>${glyph('gate')}<b>The gates</b><span>Strengthen them and add traps.</span></li>
      </ul>
      <p><b>Kingdom</b> opens your town. Use Build to add a gate on the first active road, then select grass for towers. Place camps, farms and quarries near resources. Assign workers in People and collect production after each wave. Upgrade your keep in Town from wave 6.</p>
      <p class="touch-guide"><b>Touch controls</b><br>Tap to select. Drag one finger to rotate. Move two fingers together to pan, or pinch to zoom. Tap the minimap to travel, the compass to reset the angle or the castle to return home.</p>
      <ul class="keys">
        <li><kbd>WASD</kbd>Pan camera</li>
        <li><kbd>Q / E</kbd>Turn 45 degrees</li>
        <li><kbd>Drag</kbd>Rotate freely</li>
        <li><kbd>Compass</kbd>Reset angle</li>
        <li><kbd>Wheel</kbd>Zoom</li>
        <li><kbd>Space</kbd>Back to the keep</li>
        <li><kbd>R</kbd>Repair all gates</li>
        <li><kbd>P</kbd>Pause</li>
        <li><kbd>F</kbd>Full screen</li>
      </ul>
      <p class="hint">Drag left or right to turn the view. Hold the right mouse button to pan. Click the compass to restore the starting angle.</p>
      <button id="back">Back to title</button></section>`, () => {
        document.body.classList.remove('title');
        this.act.begin();
      });
    titleButtons();
    const guide = $('instructions');
    const menu = $('modal').querySelectorAll<HTMLElement>('footer > *');
    menu.forEach(item => {
      item.addEventListener('pointerenter', () => item.focus({ preventScroll: true }));
    });
    $('guide').onclick = () => {
      guide.hidden = false;
      $('back').focus({ preventScroll: true });
      $('modal').scrollTop = 0;
    };
    $('back').onclick = () => {
      guide.hidden = true;
      $('guide').focus();
    };
    $('modal').onkeydown = e => {
      if (!document.body.classList.contains('title')) return;
      if (e.key === 'Escape' && !guide.hidden) $('back').click();
      if (guide.hidden && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        const index = Array.from(menu).findIndex(item => item === document.activeElement);
        menu[(index + (e.key === 'ArrowUp' ? -1 : 1) + menu.length) % menu.length].focus();
      }
    };
  }

  showEnd(): void {
    const g = this.sim;
    const won = g.phase === 'won';
    const taken = [...g.taken.values()].reduce((a, b) => a + b, 0);
    this.modal(`<h1>${won ? 'The keep stands' : 'The keep has fallen'}</h1>
      <p>${won ? `You held all ${LAST_WAVE} waves with ${g.hp} health left.` : `You reached wave ${g.wave} of ${LAST_WAVE}.`}</p>
      <ul class="tiles score">
        <li><b>${g.kills}</b><span>Enemies killed</span></li>
        <li><b>${g.towers.length+(g.realm?.buildings.filter(b=>b.kind!==7).length??0)+(g.realm?.gates.filter(Boolean).length??0)}</b><span>Buildings standing</span></li>
        <li><b>${taken}</b><span>Upgrades taken</span></li>
      </ul>
      <button class="main">${campaign?"Return to title":"Start a new run"}</button>`, () => campaign?menu():this.act.restart());
  }

  private modal(html: string, go: () => void): void {
    const m = $('modal');
    m.innerHTML = `<div class="panel">${html}</div>`;
    m.hidden = false;
    const b = m.querySelector('button')!;
    b.onclick = () => { m.hidden = true; go(); };
    b.focus({ preventScroll: true });
  }
}

const PLURAL: Record<EnemyId, string> = { grunt: 'Grunts', runner: 'Runners', swarm: 'Swarmlings', brute: 'Brutes', boss: 'Warlords' };
