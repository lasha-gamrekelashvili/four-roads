import { gatePlotAt } from './gate-plots.ts';
import { portrait } from './portraits.ts';
import { mark,coin, amount } from './marks.ts';
import { openGuide, type Topic } from './guide.ts';
import {REACH,champions,traits,crafts,goods,costs,discoveries,treasures} from './realm.ts';
import { campaign, hill, survey, wet } from './world.ts';
import {titleButtons,saveGame,menu,dialog,closeButton} from './voyage.ts';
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
const cardGlyph = (c: Card): GlyphId => c.tower ?? (c.wall ? 'gate' : 'keep');
const cardSubject = (c: Card) => c.tower ? TOWERS[c.tower].name : c.wall ? 'Gates and walls' : 'Whole keep';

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
  villageMenu = false;
  gateAction?: (lane: number, move?: boolean) => void;
  placeVillage?: (site: number, kind: number) => void;
  landmark?: (site: number) => void;
  expand?: (site: number) => void;
  private draftKey = '';
  private perkPhase?: Sim['phase'];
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
    $('perks').onclick = () => this.showPerks();

    const help = document.createElement('button');
    help.id = 'game-help';
    help.title = 'Field guide';
    help.setAttribute('aria-label', 'Field guide');
    help.innerHTML = mark('guide')+'Help';
    help.onclick = () => this.showGuide('basics');
    $('controls').append(help);
    const gold = $('gold').parentElement!;
    gold.id = 'treasury';
    gold.tabIndex = 0;
    gold.setAttribute('role','button');
    gold.title = 'Income and trade';
    gold.onclick = () => this.showGuide('income');
    gold.onkeydown = e => {
      if(e.key === 'Enter' || e.key === ' '){e.preventDefault();e.stopPropagation();gold.click();}
    };
    $('incoming').onclick = () => this.showGuide('roads');

    const pop = $('pop');
    pop.onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      if (b && !b.disabled) this.popAction(b.dataset.act!, b.dataset.id);
    };
    const inspect = (e:Event) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-tower]');
      if (row) this.preview(row.dataset.tower as TowerId);
    };
    pop.onpointerover = e => { if (e.pointerType === 'mouse') inspect(e); };
    pop.addEventListener('focusin',inspect);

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
        if (this.sim.realm) { this.gateAction?.(i); return; }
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
      if(e.type==='pointerdown' && this.sim.realm && this.sim.phase==='build'){
        const target=this.sim.realm.finds.filter(i=>!this.sim.realm!.scouted.includes(i)).map(i=>({
          i,d:Math.hypot((SITES[i].x/MAP_W+.5-x)*r.width,(SITES[i].z/MAP_H+.5-z)*r.height)
        })).sort((a,b)=>a.d-b.d)[0];
        if(target && target.d<8){this.landmark?.(target.i);return;}
      }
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
    this.popKey = this.draftKey = this.waveKey = '';
    this.perkPhase = undefined;
    $('perks').hidden = true;
    this.paused = false;
  }

  // ---------------------------------------------------------------- actions

  select(p: Pick | null): void {
    if (p?.kind === 'road') p = null;
    if (p && (innerWidth <= 600 || (innerHeight <= 550 && innerWidth <= 1000))) {
      // Keep the selected spot in the exposed part of the map beside the touch sheet.
      const at = p.kind === 'site' ? SITES[p.i] : this.sim.gates[p.i];
      this.view.lookAt(at.x,at.z);
      const scale = this.view.unitsPerPixel;
      if (innerWidth > innerHeight) this.view.pan(Math.min(innerWidth*.22,180)*scale,-.1*innerHeight*scale);
      else this.view.pan(0,.19*innerHeight*scale);
    }
    this.villageMenu=false;
    this.hl.selected = p;
    this.hl.preview = null;
  }

  showGuide(topic: Topic): void {
    const paused = this.paused;
    this.paused = true;
    const guide = openGuide(this.sim, topic, lane => {
      document.getElementById('council')?.querySelector<HTMLButtonElement>('[data-do=close]')?.click();
      this.select(null);
      const p=this.frontOf(lane);
      this.view.lookAt(p.x,p.z);
    });
    guide.addEventListener('close', () => { this.paused = paused; }, {once:true});
  }

  private preview(id: TowerId): void {
    this.hl.preview = id;
    $('pop').querySelectorAll<HTMLElement>('[data-act=preview]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.id === id)));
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
    if(this.villageMenu)return;
    const type = this.buildable(site)[n - 1];
    if (type) this.popAction('build', type);
  }

  upgradeSelected(): void {
    if (this.gate || (this.site !== null && this.sim.towerAt(this.site))) this.popAction('upgrade');
  }

  private popAction(act: string, id?: string): void {
    const g = this.sim;
    if (act === 'expand' && this.site !== null) {
      this.expand?.(this.site);
      return;
    }
    if (act === 'switch') {
      this.villageMenu=id==='village';
      this.hl.preview=null;
      this.popKey='';
      return;
    }
    if(act==='village' && this.site!==null && g.phase==='build'){this.placeVillage?.(this.site,Number(id));return;}
    if (act === 'close') { this.select(null); return; }
    if (act === 'preview' && id) { this.preview(id as TowerId); return; }
    const poor = () => this.toast('Not enough gold');

    const gate = this.gate;
    if (gate) {
      if (g.gatesLocked) this.toast('Gates can be changed between waves');
      else if (act === 'move-gate') this.gateAction?.(gate.lane, true);
      else if (act === 'upgrade' && gate.level < MAX_LEVEL) { if (g.upgradeGate(gate)) this.toast(GATE_NAMES[gate.level-1]+' built'); else poor(); }
      else if (act === 'repair' && !g.repair(gate)) poor();
      else if (act === 'fit' && gate.fitting !== id) { if (g.fitGate(gate,id as FittingId)) this.toast(FITTINGS[id as FittingId].name+' fitted'); else poor(); }
      return;
    }

    const site = this.site;
    if (site === null) return;
    const t = g.towerAt(site);
    if (act === 'build' && id) { if (g.build(site, id as TowerId)) { this.toast(TOWERS[id as TowerId].name+' built'); this.select(null); } else poor(); }
    else if (act === 'upgrade' && t) { if (g.upgrade(t)) this.toast(TOWERS[t.type].name+' · Level '+t.level); else if (t.level < MAX_LEVEL) poor(); }
    else if (act === 'sell' && t) { this.toast('Sold for '+g.sellValue(t)+' gold'); g.sell(t); this.select(null); }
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
    if ($('treasury').dataset.gold !== String(g.gold)) {
      $('treasury').dataset.gold = String(g.gold);
      $('treasury').setAttribute('aria-label',g.gold+' gold · See income');
    }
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
      r.innerHTML = `Repair gates for ${coin} ${cost} <kbd>R</kbd>`;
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
    $('incoming').innerHTML = this.waveTable(g)+'<tfoot><tr><td colspan="6"><button>'+mark('explore')+' Road guide &amp; bounties</button></td></tr></tfoot>';
  }

  /** One line per road, with each kind of enemy lined up in its own column. */
  private waveTable(g: Sim): string {
    const rows = g.plan.lanes.map(l => ({ name: LANES[l].name, counts: new Map(g.plan.perLane.get(l)!) }));
    const types = (Object.keys(ENEMIES) as EnemyId[]).filter(t => rows.some(r => r.counts.has(t)));
    // Up to three kinds fit on a line with their names. With more, the names move to one shared top row.
    const many = types.length > 3;
    const cell = (n: number | undefined, t: EnemyId) => `<td>${!n ? '' : many ? n : this.foe(t, n)}</td>`;
    const head = types.map(t => `<th scope="col"><span class="foe">${portrait(t)}${PLURAL[t]}</span></th>`).join('');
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
    return `<span class="foe" title="${ENEMIES[t].name}">${portrait(t)}${n} ${n === 1 ? ENEMIES[t].name : PLURAL[t]}</span>`;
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
      if(g.phase!=='build')this.villageMenu=false;
      key = `s${site}:${g.phase}:${this.villageMenu}:${g.realm?.revision}:${g.hp}:${g.towers.length}:${this.buildable(site!).map(b => `${g.buildCost(b)}:${Math.max(0, g.buildCost(b) - g.gold)}`).join()}`;
      html = () => this.buildHtml(site!);
    }
    if (key !== this.popKey) {
      this.popKey = key;
      pop.innerHTML = html();
      if (this.hl.preview) this.preview(this.hl.preview);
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
        <span class="fitting ${f}">${mark(f==="ward"?"frost":f)}</span><span class="what"><b>${FITTINGS[f].name}</b><small>${FITTINGS[f].blurb}</small></span>
        <span class="cost">${on ? 'Fitted' : cost}</span><kbd>${i + 1}</kbd></button>`;
    }).join('');
    const move = g.realm && !g.gatesLocked
      ? `<button data-act="move-gate" aria-label="Move gate" title="Move for free on this road. Health and upgrades stay the same.">${mark('pin')} Move</button>`
      : '';
    return `<header>${portrait('gate',gate.level)}<h2>${LANES[gate.lane].name} gate <small>${GATE_NAMES[gate.level - 1]}</small></h2>${move}<button class="x" data-act="close" aria-label="Close">&times;</button></header>
      <table><thead><tr><td></td><td>Now</td><td>${next ? `Level ${gate.level + 1}` : ''}</td></tr></thead>
        <tbody><tr><th>Health</th><td>${state}</td><td>${next}</td></tr></tbody></table>
      <p class="hint">${gate.fitting ? 'Swap the fitting' : 'Add one fitting'}</p>${rows}
      ${g.gatesLocked ? '<p class="hint">Gates can be changed between waves</p>' : `<div class="acts">
        ${up === null ? '<span class="hint">Fully upgraded</span>' : `<button class="main" aria-label="Upgrade gate for ${up} gold" data-act="upgrade" ${off(up)}>${mark('upgrade')} Upgrade ${coin}${up} <kbd>U</kbd></button>`}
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

  private villageHtml(site:number){
    const r=this.sim.realm!, n=r.discoveryAt(site);
    const reach=r.reach(site);
    const message=reach>REACH?'Beyond your village. Build within 5 tiles first. <button data-act="expand">Next plot</button>':
      n>=0?'Restore '+discoveries[n]+' · '+treasures[n]:'The gold line shows your path. Build here to reach 5 tiles farther.';
    const rows=crafts.slice(0,4).map((name,kind)=>{
      const price=costs[kind].map((q,i)=>q?amount(i,q,q>r.stock[i]):'').join(' ');
      const bonus=r.yieldBonus(site,kind);
      const output=r.output({site,kind,workers:1,level:1});
      const detail=kind===3?'4 extra beds':('+'+output+' '+goods[kind].toLowerCase()+'/worker'+(bonus===1?' · Double yield':bonus?' · +50%':''));
      return `<div class="plot-choice">${portrait('craft',1,kind)}<div><b>${name}</b><small>${detail}</small><small>${price}</small></div>
      <button data-act="village" data-id="${kind}" aria-label="Build ${name}" ${r.placement(this.sim,kind,[site])?'disabled':''}>Build</button></div>`;
    }).join('');
    return '<div class="try">'+mark('pin')+message+'</div>'+rows+'<p class="hint">'+(r.available?'One available settler starts work automatically.':'No idle settlers. Move a worker in People.')+'</p>';
  }

  private buildHtml(site: number): string {
    const g = this.sim;
    const { kind } = SITES[site];
    const title = kind === 'wall' ? `Build on the ${LANES[SITES[site].side].name.toLowerCase()} wall` : kind === 'corner' ? 'Build on the corner' : 'Build here';
    const choices = kind==='ground' && g.realm && g.phase==='build';
    const header=choices?`<header class="plot-tabs"><button data-act="switch" data-id="towers" aria-pressed="${!this.villageMenu}">${mark('gate')} Towers</button>
      <button data-act="switch" data-id="village" aria-pressed="${this.villageMenu}">${mark('town')} Village</button>
      <button class="x" data-act="close" aria-label="Close">&times;</button></header>`:
      `<header><h2>${title}</h2><button class="x" data-act="close" aria-label="Close">&times;</button></header>`;
    if(choices && this.villageMenu)return header+this.villageHtml(site);
    const rows = this.buildable(site).map((id, i) => {
      const cost = g.buildCost(id);
      const repeat = g.realm && cost && id!=='mine' ? Math.max(0,g.towers.filter(t=>t.type===id).length-6) : 0;
      const facts = this.facts(id, 1, site).map(f => `<span>${f.label} <b class="${f.up ? 'up' : ''}">${f.value}</b></span>`).join('');
      const poor = g.gold < cost;
      return `<div class="row build" data-tower="${id}">
        <button class="inspect" data-act="preview" data-id="${id}" aria-label="Preview ${TOWERS[id].name}" aria-pressed="false">
          ${portrait(id)}<span class="what"><b>${TOWERS[id].name}</b><small>${TOWERS[id].blurb}${repeat?' · +'+(7.5*repeat)+'% for repeats':''}</small></span>
          <span class="facts">${facts}</span>
        </button>
        <button class="buy" data-act="build" data-id="${id}" aria-label="Build ${TOWERS[id].name} for ${cost} gold" ${poor?'disabled':''}>
          <span>${cost===0?'Free':coin+cost}</span><small>${poor?'Need '+(cost-g.gold):'Build'} <kbd>${i+1}</kbd></small>
        </button></div>`;
    }).join('');
    const left = TOWER_ORDER.length - g.unlocked.size;
    return `${header}<div class="try">${mark('view')} Select a tower to preview. Build spends gold.</div>${rows}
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
    return `<header>${portrait(t.type,t.level)}<h2>${def.name} <small>Level ${t.level}</small></h2><button class="x" data-act="close" aria-label="Close">&times;</button></header>
      <table><thead><tr><td></td><td>Now</td><td>${next ? `Level ${t.level + 1}` : ''}</td></tr></thead><tbody>${rows}</tbody></table>
      <div class="acts">
        ${cost === null ? '<span class="hint">Fully upgraded</span>' : `<button class="main" aria-label="Upgrade for ${cost} gold" data-act="upgrade" ${g.gold < cost ? 'disabled' : ''}>${mark('upgrade')} Upgrade ${coin}${cost} <kbd>U</kbd></button>`}
        <button data-act="sell" aria-label="Sell for ${g.sellValue(t)} gold">Sell ${coin}${g.sellValue(t)}</button>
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
      const about = cardSubject(c);
      return `<button class="card ${c.unlock ? 'new' : ''}" data-pick="${i}">
        <span class="top">${portrait(cardGlyph(c))}<small>${c.unlock ? 'New building' : about}</small></span>
        <b>${c.name}</b><p>${c.text}</p>
        <span class="foot"><small>${have > 0 ? `You have ${have} of ${c.max}` : c.max > 1 ? `Can be taken ${c.max} times` : ''}</small><kbd>${i + 1}</kbd></span></button>`;
    }).join('');
    $('cards').querySelector('button')?.focus({ preventScroll: true });
  }

  // A building unlock goes into the build menu. Group repeated perks into one entry.
  private perks() {
    const entries: {card: Card; count: number}[] = [];
    for (const [id, count] of this.sim.taken) {
      const card = CARD_BY_ID.get(id);
      if (card && !card.unlock) entries.push({card, count});
    }
    return entries;
  }

  private updatePerks(): void {
    // New picks take effect when the draft closes.
    const { phase } = this.sim;
    if (phase === this.perkPhase) return;
    this.perkPhase = phase;
    const count = this.perks().length;
    const button = $('perks');
    button.hidden = !count || (phase !== 'wave' && phase !== 'build');
    label($('perk-count'), String(count));
    button.setAttribute('aria-label', 'Perks · ' + count);
  }

  private showPerks(): void {
    const entries = this.perks();
    if (!entries.length) return;
    const paused = this.paused;
    this.paused = true;
    const rows = entries.reverse().map(({card, count}) => `
      <li>
        ${portrait(cardGlyph(card))}
        <div>
          <small>${cardSubject(card)}</small>
          <h2>${card.name}</h2>
          <p>${card.text}</p>
        </div>
        ${count > 1 ? `<b aria-label="Picked ${count} times">×${count}</b>` : ''}
      </li>`).join('');
    const stacked = entries.some(({count}) => count > 1);
    const panel = dialog(`<header>${closeButton}<h1 id="perk-title">Your perks</h1>
      ${stacked ? '<p>Effects are shown per pick.</p>' : ''}</header>
      <ul>${rows}</ul>`);
    panel.classList.add('perk-book');
    panel.setAttribute('aria-labelledby', 'perk-title');
    panel.addEventListener('click', e => {
      if (e.target === panel) panel.close();
    });
    panel.addEventListener('close', () => { this.paused = paused; }, {once:true});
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
    const panels = ['hud', 'controls', 'map-panel', 'perks',...(g.realm?['purse','field']:[])].map(id => $(id).getBoundingClientRect());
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
  private miniTerrain?: HTMLCanvasElement;

  private drawMini(): void {
    const cv = $<HTMLCanvasElement>('mini');
    const c = cv.getContext('2d')!;
    const W = cv.width, H = cv.height, k = W / MAP_W;
    const px = (x: number) => (x + MAP_W / 2) * k, py = (z: number) => (z + MAP_H / 2) * k;
    const g = this.sim;
    // Preserve the same river crossings and hill contours when navigating
    // to a landmark from the minimap. Geography stays fixed for a run.
    if (!this.miniTerrain) {
      const base = this.miniTerrain = document.createElement('canvas');
      base.width = W;
      base.height = H;
      const terrain = base.getContext('2d')!;
      const colors = winter ? ['#bed4e9', '#d6e5f1', '#edf5ff'] : ['#bbd78b', '#a5c477', '#8caf6c'];
      terrain.fillStyle = colors[0];
      terrain.fillRect(0, 0, W, H);
      if (g.realm) {
        for (let x = (TILE - MAP_W) / 2; x < MAP_W / 2; x += TILE) {
          for (let z = (TILE - MAP_H) / 2; z < MAP_H / 2; z += TILE) {
            terrain.fillStyle = wet(x, z) ? '#5dc9d6' : colors[hill(x, z)];
            terrain.fillRect(px(x - TILE / 2), py(z - TILE / 2), k * TILE, k * TILE);
          }
        }
      }
    }
    c.drawImage(this.miniTerrain, 0, 0);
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
      c.strokeStyle = this.view.gatePlan?.lane === i ? '#18ddc2' : g.plan.lanes.includes(i) ? '#ee7545' : winter ? '#f0f6ff' : '#fff0cb';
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
    if (g.realm) {
      for (const site of g.realm.finds) {
        const restored = g.realm.scouted.includes(site);
        const s=SITES[site];
        c.save();
        c.translate(px(s.x),py(s.z));
        c.rotate(Math.PI/4);
        c.fillStyle='#fff9eb';
        c.fillRect(-3.6*k,-3.6*k,7.2*k,7.2*k);
        c.fillStyle=restored ? palette.teal : '#845ead';
        c.fillRect(-2.7*k,-2.7*k,5.4*k,5.4*k);
        c.restore();
      }
    }
    for (const gate of g.gates) {
      if(g.realm&&!g.realm.gates[gate.lane])continue;
      const full = g.gateHp(gate) / g.gateMax(gate);
      c.fillStyle = full > 0.5 ? palette.teal : full > 0 ? '#f0b04c' : '#1b1e22';
      const wide = Math.abs(Math.cos(gatePlotAt(gate.x,gate.z)?.turn ?? gate.lane * Math.PI / 2)) > .5;
      const span = gate.compact ? 1.6 : 2.4;
      const w = wide ? span : 1.2, h = wide ? 1.2 : span;
      c.fillRect(px(gate.x - w), py(gate.z - h), 2*w*k, 2*h*k);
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
`, () => {
        document.body.classList.remove('title');
        this.act.begin();
      });
    titleButtons();
    const menu = $('modal').querySelectorAll<HTMLElement>('footer > *');
    menu.forEach(item => {
      item.addEventListener('pointerenter', () => item.focus({ preventScroll: true }));
    });
    $('guide').onclick = () => {
      const guide = dialog(`<header>${closeButton}<small>FOUR ROADS &nbsp; / &nbsp; FIELD GUIDE</small><h1>How to play</h1></header>
      <section>
        <p>Protect your keep for 10 waves in Classic or settle an island and survive 100 waves in Kingdom.</p>
        <div class="lesson">${portrait('arrow')}<div><b>Build towers</b><p>Select grass or a wall. Preview a tower and its range, then press Build to spend gold. Wall towers reach farther.</p></div></div>
        <div class="lesson">${portrait('gate')}<div><b>Defend a road</b><p>Check the wave bar for incoming enemies. In Kingdom, tap a road tile to build or move one gate per side. Select a gate to repair or upgrade it.</p></div></div>
        <div class="lesson">${portrait('craft')}<div><b>Grow a settlement</b><p>Tap land and choose Village. Extend your paths toward purple diamonds. Build within two tiles to restore a landmark and collect its reward.</p></div></div>
        <div class="lesson">${portrait('ship')}<div><b>Earn gold</b><p>Defeat enemies, finish waves or build mines. At Harbor, send 50 timber to Oakwood for 120 gold. Tap your gold to see income.</p></div></div>
        <p class="touch-guide"><b>Camera</b> · Drag to rotate. Pan with two fingers and pinch to zoom. Tap the minimap to travel or the compass to reset the angle.</p>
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
        <button id="back">Back to title</button>
      </section>`);
      guide.id = 'instructions';
      $('back').onclick = () => guide.close();
    };
    $('modal').onkeydown = e => {
      if (!document.body.classList.contains('title')) return;
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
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
        <li>${portrait('grunt')}<b>${g.kills}</b><span>Enemies killed</span></li>
        <li>${portrait('keep',g.realm?.tier??1)}<b>${g.towers.length+(g.realm?.buildings.filter(b=>b.kind!==7).length??0)+(g.realm?.gates.filter(Boolean).length??0)}</b><span>Buildings standing</span></li>
        <li>${mark('upgrade')}<b>${taken}</b><span>Upgrades taken</span></li>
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
