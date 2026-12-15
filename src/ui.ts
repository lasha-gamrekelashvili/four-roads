import { gatePlotAt, roadPlots, type GatePlot } from './gate-plots.ts';
import { SQUADS, SQUAD_ORDER, type Squad, type SquadType } from './infantry.ts';
import { basicBill, enchantmentMenu, infantryMenu, moveButton, upgradeButton } from './defense-menu.ts';
import { portrait } from './portraits.ts';
import { mark, coin, amount } from './marks.ts';
import { openGuide, type Topic } from './guide.ts';
import {STOCKHOUSE,crafts,goods,costs,villageKinds} from './realm.ts';
import { campaign, hill, wet } from './world.ts';
import {newKingdom,addContinueButton,saveGame,menu,dialog,closeButton} from './campaign.ts';
import wordmark from './assets/island-logo.webp';
import {applyIslandTheme, palette} from './island-theme.ts';
import { winter } from './season.ts';
// Everything on top of the 3D view: gold, timer, minimap, build menu, draft, messages.

import {
  BEACON_BONUS, ENEMIES, FITTINGS, FITTING_ORDER, GATE_NAMES, LAST_WAVE, MASON_HEAL, MAX_LEVEL, MINE_GOLD, TOWERS, TOWER_ORDER, WALL_RANGE,
} from './config.ts';
import type { EnemyId, FittingId, TowerId } from './config.ts';
import { CARD_BY_ID } from './cards.ts';
import type { Card } from './cards.ts';
import { Color } from 'three';
import { climate, climates } from './climate.ts';
import { valleyLand, valleyRock } from './valley.ts';
import { centerX,centerZ, LANES, MAP_W, MAP_H, springX, streamBridgeX, OUTER, PORTAL_CLEARANCE, RING, SITES, TILE } from './map.ts';
import { priorities, type Gate, type Priority, type Sim, type Tower } from './sim.ts';
import { isBoss, regions } from './invasions.ts';
import { supplies, supplyAt, supplyIcon, supplyPlans } from './supplies.ts';
import { supplySite } from './supply-route.ts';
import type { Highlight, Pick, View } from './view.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function label(el: Node, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
const OPEN_KEY = 'showIncoming';
const damageFormat = new Intl.NumberFormat('en', {maximumFractionDigits: 0});
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

type GlyphId = TowerId | 'keep' | 'gate';
const cardGlyph = (c: Card): GlyphId => c.tower ?? (c.wall ? 'gate' : 'keep');
const cardSubject = (c: Card) => c.tower ? (c.specialty ? 'Level 3 · ' : '') + TOWERS[c.tower].name : c.wall ? 'Gates and walls' : 'Whole keep';

/** One number shown in the menus. `up` marks a value that beats the building's normal one. */
interface Fact { label: string; value: string; up: boolean }

export interface UiActions {
  fullscreen: () => void;
}

export class Ui {
  readonly hl: Highlight = { hover: null, selected: null, preview: null };
  speed = 1;
  paused = false;

  private sim!: Sim;
  private suggestedSupply?: number;
  private material?: number;
  roadGate?: (plot: GatePlot) => void;
  moveAction?: (unit: Tower | Squad) => void;
  private popKey = '';
  private dealtLabel: HTMLElement | null = null;
  private revealUpgrade = false;
  villageMenu = false;
  gateAction?: (lane: number, move?: boolean) => void;
  placeVillage?: (site: number, kind: number) => void;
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

    $('start').onclick = () => {
      saveGame(this.sim);
      this.paused = false;
      this.sim.startWave();
    };
    $('wavetoggle').onclick = () => this.showIncoming($('wavetoggle').getAttribute('aria-expanded') !== 'true');
    this.showIncoming(localStorage.getItem(OPEN_KEY) === '1');
    $('pause').onclick = () => this.togglePause();
    $('speed').onclick = () => this.toggleSpeed();
    $('full').innerHTML = mark('full');
    $('crest').onclick = () => $('recenter').click();
    $('start').innerHTML = mark('play') + 'Start wave';
    $('wavetoggle').insertAdjacentHTML('afterbegin', mark('flag'));
    $('full').hidden = !document.fullscreenEnabled;
    $('full').onclick = () => this.act.fullscreen();
    $('repair').onclick = () => this.repairAll();
    $('perks').onclick = () => this.showPerks();

    const help = document.createElement('button');
    help.id = 'game-help';
    help.title = 'Field guide';
    help.setAttribute('aria-label', 'Field guide');
    help.innerHTML = mark('guide');
    help.onclick = () => this.showGuide('basics');
    $('controls').append(help);
    const gold = $('treasury');
    gold.insertAdjacentHTML('afterbegin', coin);
    gold.tabIndex = 0;
    gold.setAttribute('role','button');
    gold.title = 'View income';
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
    const inspect = (e: Event) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-preview]');
      if (row) this.preview(row.dataset.preview!);
      else if (e.type === 'pointerover') this.preview(null);
    };
    pop.onpointerover = e => { if (e.pointerType === 'mouse') inspect(e); };
    pop.onpointerleave = e => { if (e.pointerType === 'mouse') this.preview(null); };
    pop.addEventListener('focusin', inspect);

    $('cards').onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
      if (b) this.sim.pick(Number(b.dataset.pick));
    };

    LANES.forEach((lane, i) => {
      const b = document.createElement('button');
      b.className = 'edge ui';
      b.hidden = true;
      b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 12 14"><path d="M1 1 11 7 1 13 3 7Z"/></svg><span></span>';
      b.title = lane.name + ' road';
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
        if (this.sim.realm) {
          const outer = this.sim.outerGate(i);
          const j = outer && this.gate !== outer ? this.sim.gates.indexOf(outer) : i;
          this.gateAction?.(j);
          return;
        }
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
    this.popKey = this.draftKey = this.waveKey = '';
    this.perkPhase = undefined;
    $('perks').hidden = true;
    this.paused = false;
  }

  // ---------------------------------------------------------------- actions

  select(p: Pick | null): void {
    $('pop').scrollTop = 0;
    this.revealUpgrade = false;
    if (p && (innerWidth <= 600 || (innerHeight <= 550 && innerWidth <= 1000))) {
      // Keep the selected spot in the exposed part of the map beside the touch sheet.
      const at = p.kind === 'site' ? SITES[p.i] : p.kind === 'road' ? roadPlots[p.i] : this.sim.gates[p.i];
      if (innerWidth > innerHeight) this.view.framePlot(at.x,at.z,innerWidth/2 - Math.min(innerWidth*.22,180),innerHeight*.6);
      else this.view.framePlot(at.x,at.z,innerWidth/2,innerHeight*.33);
    }
    this.suggestedSupply = undefined;
    this.material = undefined;
    this.hl.squad = undefined;
    this.villageMenu=false;
    this.hl.selected = p;
    this.hl.preview = null;
  }

  findSupply(id: number) {
    const g = this.sim;
    if (!g.realm || !supplies[id]) return;
    const site = supplySite(g, id);
    if (site === null) {
      this.toast(`No free ${supplies[id].name} sites · Check workers in People`);
      return;
    }
    const {x,z} = SITES[site];
    this.view.lookAt(x,z);
    if (g.phase !== 'build') {
      this.select(null);
      this.toast(`${supplies[id].name} · Place ${crafts[supplies[id].kind].toLowerCase()} between waves`);
      return;
    }
    this.select({kind:'site', i:site});
    this.suggestedSupply = id;
    this.villageMenu = true;
    this.hl.preview = supplies[id].kind;
    this.popKey = '';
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

  private preview(id: string | null): void {
    if (id === null && this.suggestedSupply !== undefined && this.villageMenu)
      id = String(supplies[this.suggestedSupply].kind);
    this.hl.squad = id && Object.hasOwn(SQUADS, id) ? id as SquadType : undefined;
    this.hl.preview = id === null || this.hl.squad ? null : /^\d+$/.test(id) ? Number(id) : id as TowerId;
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

  private get road() {
    return this.hl.selected?.kind === 'road' ? roadPlots[this.hl.selected.i] : undefined;
  }

  togglePause(): void { this.paused = !this.paused; }
  toggleSpeed(): void { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1; }

  /** Number keys pick a card during a draft, or an entry in the open menu. */
  digit(n: number): void {
    if (this.sim.phase === 'draft') { this.sim.pick(n - 1); return; }
    if (this.road) {
      if (!this.sim.squadAt(this.road.index) && SQUAD_ORDER[n - 1]) this.popAction('deploy', SQUAD_ORDER[n - 1]);
      return;
    }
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
    if (this.gate || this.road || (this.site !== null && this.sim.towerAt(this.site))) this.popAction('upgrade');
  }

  private popAction(act: string, id?: string): void {
    const g = this.sim;
    if (act === 'find' && id !== undefined) { this.findSupply(Number(id)); return; }
    if (act === 'switch') {
      $('pop').scrollTop = 0;
      this.villageMenu=id==='village';
      this.preview(null);
      this.popKey='';
      return;
    }
    if (act === 'village' && this.site !== null && g.phase === 'build') {
      this.placeVillage?.(this.site, Number(id));
      return;
    }
    if (act === 'close') { this.select(null); return; }
    if (act === 'preview' && id) { this.preview(id); return; }
    const poor = () => this.toast('Not enough gold');
    if (act === 'material' && id !== undefined) {
      this.material = Number(id);
      this.revealUpgrade = true;
      this.popKey = '';
      return;
    }

    const gate = this.gate;
    if (gate) {
      if (g.gatesLocked) this.toast('Gates can be changed between waves');
      else if (act === 'move-gate') this.gateAction?.(gate.lane, true);
      else if (act === 'upgrade' && gate.level < MAX_LEVEL) { if (g.upgradeGate(gate)) this.toast(GATE_NAMES[gate.level-1]+' built'); else poor(); }
      else if (act === 'repair' && !g.repair(gate)) poor();
      else if (act === 'fit' && gate.fitting !== id) { if (g.fitGate(gate,id as FittingId)) this.toast(FITTINGS[id as FittingId].name+' fitted'); else poor(); }
      return;
    }

    const road = this.road;
    if (road && act === 'road-gate') { this.roadGate?.(road); return; }
    if (road && act === 'deploy' && id) {
      const type = id as SquadType;
      const squad = g.deploy(road.index, type);
      if (squad) {
        this.toast(SQUADS[type].name + ' deployed');
        this.select(null);
      } else this.toast(g.squadError(road.index) || (!g.hasMaterials(type, 1) ? 'Need timber or stone' : 'Not enough gold'));
      return;
    }
    const site = this.site;
    const t = site === null ? undefined : g.towerAt(site);
    if (act === 'priority' && t && id && Object.hasOwn(priorities, id)) {
      t.priority = id as Priority;
      return;
    }
    if (act === 'build' && site !== null && id) {
      const type = id as TowerId;
      if (g.build(site, type)) { this.toast(TOWERS[type].name + ' built'); this.select(null); }
      else if (!g.hasMaterials(type, 1)) this.toast('Need timber or stone');
      else poor();
      return;
    }
    const unit = road ? g.squadAt(road.index) : t;
    if (!unit) return;
    if (act === 'move' && g.phase === 'build') { this.moveAction?.(unit); return; }
    if (road && g.phase !== 'build') { this.toast('Manage squads between waves'); return; }
    if (act === 'upgrade' && unit.level < MAX_LEVEL) {
      const name = 'spot' in unit ? TOWERS[unit.type].name : SQUADS[unit.type].name;
      if ('spot' in unit && !g.towerHp(unit)) this.toast('Repairs after this wave');
      else if (g.upgrade(unit, this.material)) this.toast(name + ' · Level ' + unit.level +
        (unit.material === undefined ? '' : ' · ' + supplies[unit.material].effect));
      else if (unit.level === 2 && this.material === undefined) this.toast('Choose a level 3 material first');
      else if (!g.hasMaterials(unit.type, unit.level + 1, this.material))
        this.toast(unit.level === 1 ? 'Need timber or stone' : 'Gather more ' + supplies[this.material!].name);
      else poor();
    } else if (act === 'sell') {
      this.toast('Recovered ' + g.sellValue(unit) + ' gold');
      g.sell(unit);
      this.select(null);
    }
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
    const g = this.sim;
    for (const e of g.events) {
      if (e.t === 'wave' && g.plan.opening.length && g.wave > 1) this.toast(`Enemies on the ${this.laneNames(g.plan.opening)} road`);
      if (e.t === 'gate') {
        const name = LANES[e.lane].name.toLowerCase() + (e.gate.outer ? ' outer' : '');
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
    const pause = $('pause');
    const action = this.paused ? 'Resume' : 'Pause';
    if (pause.title !== action + ' (P)') {
      pause.title = action + ' (P)';
      pause.setAttribute('aria-label', action);
      pause.classList.toggle('paused', this.paused);
      pause.innerHTML = mark(this.paused ? 'play' : 'pause');
    }
    const speed = String(this.speed);
    if ($('speed').dataset.speed !== speed) {
      $('speed').dataset.speed = speed;
      $('speed').innerHTML = mark('fast') + speed + '×';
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
    this.gateBars.forEach((b, i) => {
      const inner = g.gates[i], outer = g.outerGate(i);
      const bar = (gate: Gate, el: HTMLElement) => {
        const hp = g.gateHp(gate) / g.gateMax(gate);
        el.style.width = hp * 100 + '%';
        const state = gate.broken ? 'down' : hp <= .25 ? 'low' : hp <= .5 ? 'mid' : '';
        if (el.className !== state) el.className = state;
        return gate.broken ? 'broken' : Math.round(hp * 100) + '%';
      };
      let status = bar(inner, b.querySelector('em')!);
      if (outer) {
        if (b.children.length < 3) b.insertAdjacentHTML('beforeend', '<i><em></em></i>');
        status = 'inner ' + status + ' · outer ' + bar(outer, b.lastElementChild!.firstElementChild as HTMLElement);
      }
      b.classList.toggle('double', !!outer);
      b.classList.toggle('fight', g.enemies.some(e => e.bash && e.lane === i));
      b.classList.toggle('incoming', g.plan.lanes.includes(i));
      b.classList.toggle('broken', inner.broken && (!outer || outer.broken));
      b.title = LANES[i].name + ' gate · ' + status + (outer ? ' · Click to switch gates' : ' health');
      b.setAttribute('aria-label', b.title);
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
    if (this.paused) {
      label($('status'), 'Paused');
    } else if (g.phase === 'build') {
      const lead = LANES[g.plan.primary].name;
      const bosses = g.plan.lanes.filter(l => g.plan.perLane.get(l)!.has(regions[l].boss));
      const warning = bosses.length > 1 ? `${bosses.length} bosses` : bosses.length ? lead + ' boss'
        : g.wave > 1 && g.plan.opening.length ? LANES[g.plan.opening[0]].name + ' opens'
        : lead + (g.plan.lanes.length > 1 ? ' leads' : ' road');
      label($('status'), g.realm ? warning : g.plan.lanes.map(i => LANES[i].name).join(' · '));
    } else {
      label($('status'), `${g.enemiesLeft} ${g.enemiesLeft === 1 ? 'enemy' : 'enemies'} left`);
    }
    const key = `${g.plan.wave}`;
    if (key === this.waveKey) return;
    this.waveKey = key;
    $('incoming').innerHTML = this.waveTable(g)+'<tfoot><tr><td colspan="2"><button>'+mark('compass')+' Road guide &amp; bounties</button></td></tr></tfoot>';
  }

  private roadLabel(g: Sim, lane: number) {
    const name = LANES[lane].name;
    if (!g.realm) return name;
    if (g.plan.perLane.get(lane)!.has(regions[lane].boss)) return name + '<small>Boss</small>';
    if (g.wave > 1 && g.plan.opening.includes(lane)) return name + '<small>New</small>';
    return name + (g.plan.lanes.length > 1 && lane === g.plan.primary ? '<small>Lead</small>' : '');
  }

  private waveTable(g: Sim): string {
    return g.plan.lanes.map(l => {
      const counts = [...g.plan.perLane.get(l)!];
      const list = counts.map(([t, n]) => this.foe(t, n, counts.length > 1)).join('');
      return `<tr><th scope="row">${this.roadLabel(g, l)}</th><td><div class="wave-pack">${list}</div></td></tr>`;
    }).join('');
  }

  private incoming(g: Sim): string {
    return g.plan.lanes.map(l => {
      const counts = [...g.plan.perLane.get(l)!];
      return `<li><b>${this.roadLabel(g,l)}</b> ${counts.map(([t, n]) => this.foe(t, n)).join('')}</li>`;
    }).join('');
  }

  private foe(t: EnemyId, n: number, compact = false): string {
    const def = ENEMIES[t], tip = [def.name, def.trait].filter(Boolean).join(' · ');
    return `<span class="foe${isBoss(t) ? ' boss' : ''}" title="${tip}" aria-label="${n} × ${tip}">${portrait(t)}${compact ? '×' + n : n + ' × ' + def.name}</span>`;
  }

  private updatePop(): void {
    const g = this.sim, pop = $('pop');
    const gate = this.gate;
    const site = this.site;
    const road = this.road;
    const squad = road && g.squadAt(road.index);
    if ((site === null && !gate && !road) || !g.canBuild) { pop.hidden = true; this.popKey = ''; this.dealtLabel = null; return; }
    const t = site === null ? undefined : g.towerAt(site);
    let key: string, html: () => string;
    if (road) {
      key = `r${road.index}:${g.phase}:${squad?.level}:${Math.ceil(squad?.hp ?? 0)}:${g.phase === 'build' ? g.gold : 0}:${g.realm?.revision}`;
      html = () => infantryMenu(g, road, squad, this.material);
    } else if (gate) {
      key = `g${gate.lane}:${gate.outer}:${gate.level}:${gate.fitting}:${gate.broken}:${gate.dropped}:${Math.ceil(g.gateHp(gate))}:${g.gateMax(gate)}:${g.gatesLocked}:${g.gold}`;
      html = () => this.gateHtml(gate);
    } else if (t) {
      key = `t${t.id}:${t.level}:${t.priority}:${g.realm?.revision}:${g.phase}:${g.gold >= (g.upgradeCost(t) ?? 0)}:${g.sellValue(t)}:${g.towers.length}:${g.hp}:${Math.ceil(g.towerHp(t))}`;
      html = () => this.towerHtml(t);
    } else {
      if (g.phase !== 'build' && this.villageMenu) {
        this.villageMenu = false;
        this.hl.preview = null;
      }
      key = `s${site}:${g.phase}:${this.villageMenu}:${g.realm?.revision}:${g.hp}:${g.towers.length}:${this.buildable(site!).map(b => `${g.buildCost(b)}:${Math.max(0, g.buildCost(b) - g.gold)}`).join()}`;
      html = () => this.buildHtml(site!);
    }
    if (key !== this.popKey) {
      this.popKey = key;
      pop.classList.toggle('tower-menu', !!t || !!road);
      pop.innerHTML = html();
      this.dealtLabel = pop.querySelector('.tower-actions small b');
      if (this.hl.preview !== null) this.preview(String(this.hl.preview));
    }
    const unit = t ?? squad;
    if (this.dealtLabel && unit) label(this.dealtLabel, damageFormat.format(unit.dealt));
    pop.hidden = false;
    if (this.revealUpgrade) {
      this.revealUpgrade = false;
      pop.querySelector('.imbue-choice')?.scrollIntoView({block: 'nearest'});
    }
    if (innerWidth <= 600 || (innerHeight <= 550 && innerWidth <= 1000)) return;
    const at = gate ?? road ?? SITES[site!];
    const p = this.view.project(at.x, 1, at.z);
    const r = pop.getBoundingClientRect();
    // Leave the whole footprint visible at close zoom.
    const gap = Math.max(50, 2.25 / this.view.unitsPerPixel + 12);
    const right = p.x + gap + r.width < innerWidth - 12;
    const left = right ? p.x + gap : p.x - gap - r.width;
    const x = Math.max(12, Math.min(innerWidth - r.width - 12, left));
    pop.style.left = `${x}px`;
    const beside = right || left >= 12;
    const top = beside ? p.y - r.height / 2 : p.y < innerHeight / 2 ? p.y + gap : p.y - gap - r.height;
    let minY = 12, maxY = innerHeight - r.height - 12;
    if (g.realm) {
      const crosses = (box: DOMRect) => box.width && x < box.right + 6 && x + r.width > box.left - 6;
      const purse = $('purse').getBoundingClientRect();
      if (crosses(purse)) maxY = Math.max(minY, purse.top - r.height - 10);
      for (const id of ['controls','stats','wave']) {
        const box = $(id).getBoundingClientRect();
        if (crosses(box)) minY = Math.max(minY, box.bottom + 9);
      }
    }
    pop.style.top = `${Math.max(Math.min(minY, innerHeight - r.height - 12), Math.min(maxY, top))}px`;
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
    const move = g.realm && !gate.outer && !g.gatesLocked
      ? `<button data-act="move-gate" aria-label="Move gate" title="Move for free on this road. Health and upgrades stay the same.">${mark('pin')} Move</button>`
      : '';
    return `<header>${portrait('gate',gate.level)}<h2>${LANES[gate.lane].name} ${gate.outer ? 'outer ' : ''}gate <small>${GATE_NAMES[gate.level - 1]}</small></h2>${move}<button class="x" data-act="close" aria-label="Close">&times;</button></header>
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
    const r = this.sim.realm!;
    const { destination, percent } = r.delivery(site);
    const message = (destination === null ? 'Keep' : 'Stockhouse') + ' · ' + percent + '% yield each wave';
    const goal = this.suggestedSupply;
    const target = goal === undefined ? undefined : supplies[goal];
    const path = goal !== undefined && target ? `<div class="supply-path">${supplyIcon(goal)}
      <div><b>${target.name} · ${LANES[target.region].name} ${supplyPlans[target.region].place.toLowerCase()}</b>
      <span>Build ${target.kind ? 'a quarry' : 'woodcutters'} here. ${r.available ? 'One settler will start work.' : 'Assign a worker in People.'}</span></div></div>` : '';
    const rows = villageKinds.map(kind => {
      const name = crafts[kind];
      const price=costs[kind].map((q,i)=>q?amount(i,q,q>r.stock[i]):'').join(' ');
      const bonus=r.yieldBonus(site,kind);
      const output=r.output({site,kind,workers:1,level:1});
      const pines = kind === 0 ? r.pineHint(this.sim, site) : null;
      const detail = kind === STOCKHOUSE ? r.stockhouseBenefit(site)
        : kind === 3 ? '4 extra beds'
        : pines ? pines.label + (pines.count ? ' · +' + output + ' timber/worker' : '')
        : '+' + output + ' ' + goods[kind].toLowerCase() + '/worker' + (bonus === 1 ? ' · Double yield' : bonus ? ' · +50%' : '');
      const special = r.supplyPreview(this.sim, site, kind);
      const extra = special === null ? '' : `<small class="supply-yield">${supplyIcon(special)} +1 ${supplies[special].name}/worker</small>`;
      const suggested = goal === special;
      return `<div class="plot-choice${suggested ? ' suggested' : ''}" data-preview="${kind}">
        <button class="inspect" data-act="preview" data-id="${kind}" aria-label="Preview ${name}" aria-pressed="false">
          ${portrait('craft',1,kind)}
          <span class="what"><b>${name}</b><small>${detail}</small>${extra}<small>${price}</small></span>
        </button>
        <button class="place" data-act="village" data-id="${kind}" aria-label="Build ${name}" ${r.placement(this.sim,kind,[site])?'disabled':''}>Build</button>
      </div>`;
    }).join('');
    return path+'<div class="try">'+mark('pin')+message+'</div>'+rows+'<p class="hint">'+(r.available?'An idle settler will join a new workshop.':'No idle settlers. Move a worker in People.')+'</p>';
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
    const {x,z} = SITES[site];
    const perimeter = g.realm && kind === 'ground' && Math.max(Math.abs(x),Math.abs(z)) === OUTER;
    const source = g.realm && !g.towerAt(site) ? supplyAt(site) : null;
    const warning = source !== null ? `<div class="try resource-warning">${supplyIcon(source)} Building here covers ${supplies[source].name}. Place ${crafts[supplies[source].kind].toLowerCase()} within 2 tiles.</div>`
      : perimeter ? '<div class="try">' + mark('gate') + ' Building here will block the outer wall.</div>' : '';
    if(choices && this.villageMenu)return header+warning+this.villageHtml(site);
    if (SITES[site].nearPortal) {
      return header + `<div class="try resource-warning">${mark('pin')} Build towers at least ${PORTAL_CLEARANCE} tiles from portals.</div>` +
        (choices ? '<p class="hint">Village buildings can go here.</p>' : '');
    }
    const rows = this.buildable(site).map((id, i) => {
      const cost = g.buildCost(id);
      const repeat = g.realm && cost && id!=='mine' ? Math.max(0,g.towers.filter(t=>t.type===id).length-6) : 0;
      const facts = this.facts(id, 1, site).map(f => `<span>${f.label} <b class="${f.up ? 'up' : ''}">${f.value}</b></span>`).join('');
      const poor = g.gold < cost, short = !g.hasMaterials(id, 1);
      return `<div class="row build" data-preview="${id}">
        <button class="inspect" data-act="preview" data-id="${id}" aria-label="Preview ${TOWERS[id].name}" aria-pressed="false">
          ${portrait(id)}<span class="what"><b>${TOWERS[id].name}</b><small>${TOWERS[id].blurb}${repeat?' · +'+(7.5*repeat)+'% for repeats':''}</small>${basicBill(g, id, 1)}</span>
          <span class="facts">${facts}</span>
        </button>
        <button class="buy" data-act="build" data-id="${id}" aria-label="Build ${TOWERS[id].name} for ${cost} gold" ${poor || short?'disabled':''}>
          <span>${cost===0?'Free':coin+cost}</span><small>${poor?'Need '+(cost-g.gold):'Build'} <kbd>${i+1}</kbd></small>
        </button></div>`;
    }).join('');
    const left = TOWER_ORDER.length - g.unlocked.size;
    const hint = kind === 'ground' ? 'Select a tower to see its reach.'
      : '+' + Math.round(100 * (WALL_RANGE + g.mods.wallRange)) + '% wall range' +
        (g.cornerReach(site) ? ' · +1 tile on this corner' : '');
    return `${header}${warning || '<div class="try">' + mark('view') + ' ' + hint + '</div>'}${rows}
      ${left > 0 ? `<p class="hint">${left} more to find in upgrade drafts</p>` : ''}`;
  }

  private towerHtml(t: Tower): string {
    const g = this.sim;
    const def = TOWERS[t.type];
    const cost = g.upgradeCost(t);
    const next = cost === null ? null : this.facts(t.type, t.level + 1, t.spot);
    const stats = this.facts(t.type, t.level, t.spot).map(({label, value}, i) => {
      const after = next?.[i].value;
      const changed = after && after !== value;
      const tiles = label === 'Range';
      const current = changed && tiles ? value.replace(' tiles', '') : value;
      const gain = changed ? `<b class="up" title="Level ${t.level + 1}"> → ${after}</b>` : '';
      return `<span>${label} <b>${current}</b>${gain}</span>`;
    }).join('');
    const level = next ? `Level ${t.level} <span>→ Level ${t.level + 1}</span>` : `Level ${t.level} · Fully upgraded`;
    const dealt = def.dmg > 0 ? `<small>Damage dealt <b>${Math.round(t.dealt).toLocaleString('en')}</b></small>` : '';
    const spec = g.specialty(t.type, t.level);
    const card = spec && CARD_BY_ID.get('spec-' + spec);
    const detail = card ? `<p class="specialty"><b>${card.name}</b> · ${card.text}</p>`
      : g.realm && def.dmg && t.level === MAX_LEVEL ? '<p class="specialty">Choose a specialization after a wave.</p>' : '';
    const aim = g.realm && def.range && def.dmg ? `<div class="priority" role="group" aria-label="Target priority">
        <div class="tower-label"><b>Target</b><span>${priorities[t.priority]}</span></div>
        ${(Object.keys(priorities) as Priority[]).map(key => `<button data-act="priority" data-id="${key}" title="${priorities[key]}" aria-pressed="${key === t.priority}">${key[0].toUpperCase()+key.slice(1)}</button>`).join('')}
      </div>` : '';
    const upgrade = t.level === 1 ? upgradeButton(g, t) : '';
    const status = t.damage > 0 ? `<div class="try resource-warning">${mark('build')}
      ${g.towerHp(t) ? Math.ceil(g.towerHp(t)) + '/' + g.towerMax(t) + ' HP' : 'Disabled'} · Repairs after the wave</div>` : '';
    return `<header><h2>${def.name}</h2>${moveButton(g)}<button class="x" data-act="close" aria-label="Close">&times;</button></header>
      <div class="row build tower-level">
        <div class="inspect">${portrait(t.type,t.level)}
          <span class="what"><b>${level}</b><small>${def.blurb}</small>${basicBill(g, t.type, t.level + 1)}</span>
        </div>${upgrade}
        <div class="facts">${stats}</div>
      </div>
      ${status}${aim}${enchantmentMenu(g, t, this.material)}${detail}
      <div class="tower-actions">${dealt}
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
    const family = g.draft[0]?.specialty && g.draft[0].tower;
    $('draft').querySelector('h2')!.textContent = family ? 'Choose a specialization' : 'Choose an upgrade';
    $('cleared').textContent = family ? `${TOWERS[family].name} · All level 3 towers of this type`
      : g.realm && g.champion ? 'Next up · ' + g.champion : `Wave ${g.wave - 1} cleared`;
    $('draftnext').innerHTML = this.incoming(g);
    $('cards').innerHTML = g.draft.map((c, i) => {
      const have = g.taken.get(c.id) ?? 0;
      const about = cardSubject(c);
      return `<button class="card ${c.unlock ? 'new' : ''}" data-pick="${i}">
        <span class="top">${portrait(cardGlyph(c), c.specialty ? MAX_LEVEL : 1)}<small>${c.unlock ? 'New building' : about}</small></span>
        <b>${c.name}</b><p>${c.text}</p>
        <span class="foot"><small>${c.specialty ? 'For this run' : have > 0 ? `You have ${have} of ${c.max}` : c.max > 1 ? `Can be taken ${c.max} times` : ''}</small><kbd>${i + 1}</kbd></span></button>`;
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
  private frontOf(lane: number) {
    const [x, z] = LANES[lane].pts[0];
    const front = { x, z, left: Infinity, count: 0 };
    for (const e of this.sim.enemies) {
      if (e.dead || e.lane !== lane) continue;
      front.count++;
      const left = this.sim.remaining(e);
      if (left < front.left) {
        front.x = e.x;
        front.z = e.z;
        front.left = left;
      }
    }
    return front;
  }

  private updateEdges(): void {
    const g = this.sim;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const panels = ['stats', 'wave', 'controls', 'map-panel', 'perks', 'pop',
      ...(g.realm ? ['purse', 'field', 'notice', 'council'] : [])]
      .map(id => $(id).getBoundingClientRect()).filter(r => r.width && r.height);

    LANES.forEach((lane, i) => {
      const b = this.edges[i];
      const front = this.frontOf(i);
      const active = g.phase === 'wave' ? front.count > 0 : g.phase === 'build' && g.plan.lanes.includes(i);
      const direction = active && this.view.roadDirection(front.x, front.z, !front.count);
      if (!direction) { b.hidden = true; return; }

      // Always stay on the same ray as the target. If the edge is occupied,
      // move inward just far enough to clear the panel or previous marker.
      const { dx, dy } = direction;
      const mx = front.count ? 34 : 26, my = 26;
      let d = Math.min((cx - mx) / Math.abs(dx), (cy - my) / Math.abs(dy));
      let x = cx + dx * d, y = cy + dy * d;
      while (d > 0) {
        const r = panels.find(p => x > p.left - mx && x < p.right + mx && y > p.top - my && y < p.bottom + my);
        if (!r) break;
        const tx = dx === 0 ? -Infinity : ((dx > 0 ? r.left - mx : r.right + mx) - cx) / dx;
        const ty = dy === 0 ? -Infinity : ((dy > 0 ? r.top - my : r.bottom + my) - cy) / dy;
        d = Math.max(tx, ty) - 1;
        x = cx + dx * d;
        y = cy + dy * d;
      }
      // Leave the centre clear when a large menu occupies this side of the map.
      if (Math.abs(x - cx) < cx * .5 && Math.abs(y - cy) < cy * .5 || d <= 0) { b.hidden = true; return; }
      panels.push(new DOMRect(x - mx + 5, y - my + 5, 2 * mx - 10, 2 * my - 10));
      b.hidden = false;
      b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      const radius = 17 + (front.count ? 8 * dx * dx : 0);
      b.style.setProperty('--bearing', `rotate(${Math.atan2(dy, dx)}rad) translateX(${radius}px)`);
      label(b.lastChild!, lane.name[0] + (front.count ? ' ' + front.count : ''));
      b.classList.toggle('danger', front.count > 0 && front.left < RING + 12);
      b.classList.toggle('quiet', !front.count);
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
    // Geography stays fixed for a run.
    if (!this.miniTerrain) {
      const base = this.miniTerrain = document.createElement('canvas');
      base.width = W;
      base.height = H;
      const terrain = base.getContext('2d')!;
      const colors = winter ? ['#b3cfe6', '#bdd7ea', '#d6e5f1', '#e3f1fa', '#edf5ff'] : ['#82bd87', '#9ec878', '#c4d879', '#95b968', '#769962'];
      terrain.fillStyle = colors[0];
      terrain.fillRect(0, 0, W, H);
      if (g.realm) {
        const tone = new Color();
        for (let x = (TILE - MAP_W) / 2; x < MAP_W / 2; x += TILE) {
          for (let z = (TILE - MAP_H) / 2; z < MAP_H / 2; z += TILE) {
            const i = x / TILE, j = z / TILE;
            const {side,amount} = climate(x,z);
            const region = climates[side], rock = valleyRock(i,j);
            tone.set(rock ? '#938da2' : colors[hill(x,z)]).lerp(rock ? region.stone : region.ground,amount);
            terrain.fillStyle = !valleyLand(i,j) ? '#64bed3' : wet(x,z) ? '#52c8c7' : tone.getStyle();
            terrain.fillRect(px(x - TILE / 2), py(z - TILE / 2), k * TILE, k * TILE);
          }
        }
      }
    }
    c.drawImage(this.miniTerrain, 0, 0);
    for(const s of [-1,1]){
      c.fillStyle=winter?'#a9c4df':'#a1c575';
      if (!g.realm) for(const bank of [-1,1]) c.fillRect(px(s*(springX-4.5)),py(bank*24-7.5),s*15*k,15*k);
      c.fillStyle=g.realm && s>0 ? '#ff9b45' : '#65cbdc';
      c.fillRect(px(s*springX),py(-1.5),s*(MAP_W/2-springX)*k,3*k);
      c.fillStyle='#c67c53';
      c.fillRect(px(s*streamBridgeX-1),py(-2),2*k,4*k);
    }
    c.lineJoin = 'round';
    LANES.forEach((l, i) => {
      c.strokeStyle = this.view.gatePlan?.lane === i ? '#18ddc2' : g.plan.lanes.includes(i) ? '#ee7545' : winter ? '#f0f6ff' : '#fff0cb';
      const laneColor = c.strokeStyle;
      c.beginPath();
      l.pts.forEach(([x, z], j) => (j ? c.lineTo(px(x), py(z)) : c.moveTo(px(x), py(z))));
      if (g.realm) {
        c.strokeStyle = '#42323755';
        c.lineWidth = 4.3*k;
        c.stroke();
      }
      c.strokeStyle = laneColor;
      c.lineWidth = 3*k;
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
      const wide = Math.abs(Math.cos(gatePlotAt(gate.x,gate.z)?.turn ?? gate.lane * Math.PI / 2)) > .5;
      const span = gate.compact ? 1.6 : 2.4;
      const w = wide ? span : 1.2, h = wide ? 1.2 : span;
      c.fillRect(px(gate.x - w), py(gate.z - h), 2*w*k, 2*h*k);
    }
    for (const t of g.towers) {
      c.fillStyle = hex(TOWERS[t.type].color);
      c.fillRect(px(t.x) - 1.3 * k, py(t.z) - 1.3 * k, 2.6 * k, 2.6 * k);
    }
    for (const s of g.squads) {
      c.fillStyle = s.hp ? '#1c595f' : '#806048';
      c.fillRect(px(s.x) - 1.65*k, py(s.z) - 1.65*k, 3.3*k, 3.3*k);
      c.fillStyle = s.hp ? '#bcf6dc' : '#e7c996';
      c.fillRect(px(s.x) - k, py(s.z) - k, 2*k, 2*k);
    }
    c.fillStyle = palette.ink;
    c.fillRect(px(centerX-2.4), py(centerZ-2.4), 4.8 * k, 4.8 * k);
    for (const e of g.enemies) {
      if (e.dead) continue;
      c.fillStyle = isBoss(e.type) ? '#ff6ad5' : '#ff4b36';
      c.beginPath();
      c.arc(px(e.x), py(e.z), (isBoss(e.type) ? 2.2 : 0.9 + ENEMIES[e.type].size * 0.25) * k, 0, 7);
      c.fill();
    }
    const corners = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => this.view.groundAt(x, y));
    c.strokeStyle = palette.teal;
    c.lineWidth = 2;
    c.beginPath();
    corners.forEach((p, i) => (i ? c.lineTo(px(p.x), py(p.z)) : c.moveTo(px(p.x), py(p.z))));
    c.closePath();
    c.stroke();

    // Show the complete trip, even if the drop-off is behind the camera.
    const route = this.view.inspectedRoute;
    if (route?.length && this.view.inspectedSite !== null) {
      const from = SITES[this.view.inspectedSite], to = route[route.length - 1];
      c.save();
      c.beginPath();
      c.moveTo(px(from.x), py(from.z));
      for (const step of route) c.lineTo(px(step.x), py(step.z));
      c.strokeStyle = '#593922';
      c.lineWidth = 3.5*k;
      c.stroke();
      c.strokeStyle = '#ffdc70';
      c.lineWidth = 1.8*k;
      c.stroke();
      for (const point of [from,to]) {
        c.beginPath();
        c.arc(px(point.x), py(point.z), 2.5*k, 0, 2*Math.PI);
        c.fillStyle = point === from ? '#ffe481' : '#fffad8';
        c.fill();
        c.strokeStyle = '#654426';
        c.lineWidth = k;
        c.stroke();
      }
      c.restore();
    }

    // North stays up. Both arrows point along the actual view, including during easing.
    const { heading, focus } = this.view;
    c.save();
    c.translate(px(focus.x), py(focus.z));
    c.rotate(heading);
    if (route?.length) c.scale(.58,.58);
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
        <button class="main">${mark('town')}New kingdom</button>
        <button id="guide"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 4Q7 2 11 5V21Q7 18 1 20ZM23 4Q17 2 13 5V21Q17 18 23 20Z"/></svg>How to play</button>
      </footer>`, newKingdom);
    addContinueButton();
    const menu = $('modal').querySelectorAll<HTMLElement>('footer > *');
    menu.forEach(item => {
      item.addEventListener('pointerenter', () => item.focus({ preventScroll: true }));
    });
    $('guide').onclick = () => {
      const guide = dialog(`<header>${closeButton}<small>FIELD GUIDE</small><h1>How to play</h1></header>
      <section>
        <p>Hold Fortified Valley for 100 waves. Check which road opens first, then build a tower on the wall by that gate.</p>
        <div class="lesson">${portrait('arrow')}<div><b>Build towers</b><p>Select grass or a wall to preview a tower and its range. Keep gold, timber and stone for the first two levels. Choose a regional material for level 3.</p></div></div>
        <div class="lesson">${portrait('squad', 2, 0)}<div><b>Hold the line</b><p>Tap a road between waves to deploy a squad. Guards block three enemies, pikemen stop heavy units and blades sweep through groups. Squads regroup after each wave.</p></div></div>
        <div class="lesson">${portrait('gate')}<div><b>Defend a road</b><p>Check the wave bar for incoming enemies. Choose Kingdom → Build to add an outer wall with a second gate. Select either gate to repair or upgrade it.</p></div></div>
        <div class="lesson">${portrait('craft')}<div><b>Grow a settlement</b><p>Tap land and choose Village. Homes add beds. Place workshops near matching resources and assign workers in People.</p></div></div>
        <div class="lesson">${portrait('mine')}<div><b>Earn gold</b><p>Defeat enemies, finish waves or build mines. Tap your gold to see income.</p></div></div>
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
        <li>${portrait('keep',g.realm?.tier??1)}<b>${g.towers.length+(g.realm?.buildings.filter(b=>b.kind!==7).length??0)+g.gates.length}</b><span>Buildings standing</span></li>
        <li>${mark('upgrade')}<b>${taken}</b><span>Upgrades taken</span></li>
      </ul>
      <button class="main">Return to title</button>`, menu);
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
