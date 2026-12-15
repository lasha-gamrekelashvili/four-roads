import { Realm } from './realm.ts';
import { SUPPLY_COST, supplies } from './supplies.ts';
import { SQUADS, infantrySiteError, muster, resetSquad, runInfantry, squadPosition, squadStats, type Squad, type SquadType } from './infantry.ts';
import { roadPlots } from './gate-plots.ts';
import { Siege } from './siege.ts';
import { isBoss, regionalBounty, regionalScale, regionalWave } from './invasions.ts';
import { createTraits, gatePower, handleHit, onDeath, updateTraits, type EnemyTraits, type TraitContext } from './traits.ts';
import {campaign} from './world.ts';
// The whole game without any graphics. The view reads this state and draws it, and
// scripts/balance.ts plays it without a screen to check difficulty.

import {
  BEACON_BONUS, CHILL_SLOW, CHILL_TIME, ENEMIES, FITTINGS, GATE_COST, GATE_HP, KEEP_HP, LAST_WAVE, LEVEL_COST, LEVEL_DMG,
  LEVEL_RANGE, MASON_HEAL, MAX_LEVEL, MINE_COST_GROWTH, MINE_GOLD, OIL_DMG, OIL_EVERY, OPEN_LANES,
  PORTCULLIS_HP, REPAIR_COST, SELL_REFUND, START_GOLD, START_TOWERS, TESLA_FALLOFF, TESLA_JUMP,
  TESLA_TARGETS, TOWERS, WALL_RANGE, WAVES, hpScale, waveClearGold,
} from './config.ts';
import type { EnemyId, FittingId, TowerId } from './config.ts';
import { CARDS, CARD_BY_ID, SPECIALTIES, newMods } from './cards.ts';
import type { Card, Mods } from './cards.ts';
import { GATES, KEEP_RADIUS, LANES, PORTAL_CLEARANCE, RING, SITES, TILE, mulberry32, poseAt } from './map.ts';
import { marchPose, steerColumns } from './march.ts';

export type Phase = 'build' | 'wave' | 'draft' | 'won' | 'lost';

export const priorities = {
  first: 'Closest to the keep',
  strongest: 'Most health and shield remaining',
  fastest: 'Highest current speed',
  support: 'Catapults, healers and casters first',
};
export type Priority = keyof typeof priorities;
const support = new Set<EnemyId>(['shaman', 'frostKing', 'ashKing', 'pharaoh', 'treant', 'rider', 'catapult']);

export interface Enemy {
  engaged?: boolean;
  exposed?: number;
  freezeLock?: number;
  traits: EnemyTraits;
  summoned: boolean;
  pace: number;
  id: number;
  type: EnemyId;
  lane: number;
  /** Distance walked along the road. */
  d: number;
  x: number;
  z: number;
  heading: number;
  /** Usual file, current lateral position, passing target and turn into a sidestep. */
  rank?: -1 | 0 | 1;
  file: number;
  side: number;
  track: number;
  lean: number;
  hp: number;
  maxHp: number;
  chill: number;
  freeze: number;
  burn: number;
  burnDps: number;
  burnFrom?: Tower | Squad;
  flash: number;
  /** How far short of a gate it stops, so a crowd spreads out. */
  halt: number;
  /** True while it is hitting a gate. */
  bash: boolean;
  targetGate?: Gate;
  dead: boolean;
}

export interface Gate {
  lane: number;
  outer?: boolean;
  compact?: boolean;
  x: number;
  z: number;
  /** How far along the road it stands. */
  d: number;
  level: number;
  damage: number;
  broken: boolean;
  fitting: FittingId | null;
  /** The portcullis is down, standing in for the broken gate until the wave ends. */
  dropped: boolean;
  oil: number;
  /** Seconds left of shaking after being hit. */
  shake: number;
}

export interface Tower {
  material?: number;
  damage: number;
  priority: Priority;
  id: number;
  spot: number;
  type: TowerId;
  level: number;
  x: number;
  z: number;
  cd: number;
  shots: number;
  aim: number;
  spent: number;
  dealt: number;
}

export interface Shot {
  id: number;
  kind: 'arrow' | 'ball' | 'ice';
  x: number;
  z: number;
  /** Where it was fired from, so the view can draw an arc. */
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  target: Enemy;
  speed: number;
  dmg: number;
  splash: number;
  from: Tower;
  bounces: number;
  hit: Set<number>;
}

interface Bomblet { t: number; x: number; z: number; r: number; dmg: number; from: Tower }
interface Spawn { t: number; type: EnemyId; lane: number; rank?: -1 | 0 | 1 }

export interface WavePlan {
  primary: number;
  wave: number;
  lanes: number[];
  /** A road that opens for the first time on this wave. */
  opening: number[];
  perLane: Map<number, Map<EnemyId, number>>;
  spawns: Spawn[];
}

export interface Stats {
  dmg: number;
  rate: number;
  range: number;
  splash: number;
}

export type SimEvent =
  | { t: 'boom'; x: number; z: number; r: number; kind: 'fire' | 'ice'; from?: Tower | null }
  | { t: 'arrowHit'; x: number; z: number; from: Tower; shot: Shot }
  | { t: 'clash' }
  | { t: 'zap'; pts: [number, number][] }
  | { t: 'kill'; x: number; z: number; gold: number; type: EnemyId }
  | { t: 'leak'; lane: number; dmg: number }
  | { t: 'gate'; lane: number; gate: Gate; what: 'broken' | 'dropped' }
  | { t: 'income'; x: number; z: number; gold: number }
  | { t: 'haul' }
  | { t: 'wave'; wave: number };

export class Sim {
  realm=campaign?new Realm():null;
  phase: Phase = 'build';
  wave = 1;
  gold = START_GOLD;
  hp = KEEP_HP;
  maxHp = KEEP_HP;
  kills = 0;
  mods: Mods = newMods();
  taken = new Map<string, number>();
  unlocked = new Set<TowerId>(START_TOWERS);
  free = new Map<TowerId, number>();
  draft: Card[] = [];
  laneOrder: number[];
  plan: WavePlan;

  enemies: Enemy[] = [];
  private reinforcements: (Spawn & { d: number })[] = [];
  private traitContext: TraitContext = {
    enemies: this.enemies,
    summon: (e, type, offset) => this.reinforcements.push({ type, lane: e.lane, d: Math.max(0, e.d + offset), t: 0 }),
  };
  towers: Tower[] = [];
  squads: Squad[] = [];
  siege = new Siege();
  gates: Gate[] = GATES.map(([x, z], lane) => ({
    lane, x, z, d: LANES[lane].len - RING, level: 1, damage: 0, broken: false, fitting: null, dropped: false, oil: 0, shake: 0,
  }));
  shots: Shot[] = [];
  events: SimEvent[] = [];

  private bomblets: Bomblet[] = [];
  private waveTime = 0;
  private spawnAt = 0;
  private nextId = 1;
  // Only lane selection and perk offers draw from the new run's random sequence.
  private rand: ReturnType<typeof mulberry32>;
  private combat = mulberry32(135);

  constructor(seed: number) {
    this.rand = mulberry32(seed);
    this.laneOrder = this.shuffle([0, 1, 2, 3]);
    this.plan = this.planWave(1);
    if(this.realm){
      this.gold = 250;
      for (const gate of this.gates) gate.broken = !this.realm.gates[gate.lane];
    }
  }

  // Save between waves so no transient enemy or projectile references can leak into a checkpoint.
  checkpoint(){
    return {phase:this.phase,wave:this.wave,gold:this.gold,hp:this.hp,maxHp:this.maxHp,kills:this.kills,
      mods:this.mods,taken:[...this.taken],unlocked:[...this.unlocked],free:[...this.free],
      draft:this.draft.map(c=>c.id),laneOrder:this.laneOrder,towers:this.towers,gates:this.gates,squads:this.squads,
      nextId:this.nextId,state:this.rand.state,combatState:this.combat.state,realm:this.realm,plan:{...this.plan,
       perLane:[...this.plan.perLane].map(([i,m])=>[i,[...m]] as const)}};
  }
  restore(data:ReturnType<Sim['checkpoint']>){
    const {phase,wave,gold,hp,maxHp,kills,mods,taken,unlocked,free,draft,laneOrder,towers,gates,nextId,state,realm,plan}=data;
    if(!realm||!this.realm||!['build','draft'].includes(phase)||wave<1||wave>LAST_WAVE)throw Error('Incompatible save');
    Object.assign(this,{phase,wave,gold,hp,maxHp,kills,mods,laneOrder,towers,gates,nextId});
    this.squads = data.squads ?? [];
    for (const t of towers) t.damage ??= 0;
    Object.assign(this.realm,realm);
    this.realm.refreshWalls();
    this.realm.assignTrees(this);
    this.taken=new Map(taken);this.unlocked=new Set(unlocked);this.free=new Map(free);
    this.draft=draft.map(id=>CARD_BY_ID.get(id)!);
    this.plan={...plan,perLane:new Map(plan.perLane.map(([i,m])=>[i,new Map(m)]))};
    this.rand.state=state;
    this.combat.state=data.combatState;
  }

  // ---------------------------------------------------------------- player actions

  buildCost(type: TowerId): number {
    if ((this.free.get(type) ?? 0) > 0) return 0;
    let c = TOWERS[type].cost * this.mods.costMul;
    if(this.realm && type!=='mine'){
      const built=this.towers.filter(t=>t.type===type).length;
      c*=1+.075*Math.max(0,built-6);
    }
    if (type === 'mine') c *= 1 + MINE_COST_GROWTH * this.towers.filter(t => t.type === 'mine').length;
    return Math.round(c);
  }

  upgradeCost(t: Tower | Squad): number | null {
    if (t.level >= MAX_LEVEL) return null;
    const base = 'spot' in t ? TOWERS[t.type].cost : SQUADS[t.type].cost;
    return Math.round(base * LEVEL_COST[t.level - 1] * this.mods.costMul);
  }

  // The two early levels use local goods. A free draft placement covers the whole bill.
  basicCost(type: TowerId | SquadType, level: number): [number, number] {
    if (!this.realm || level >= MAX_LEVEL || (level === 1 && type in TOWERS && this.free.get(type as TowerId))) return [0, 0];
    const base = type in SQUADS ? SQUADS[type as SquadType].cost : TOWERS[type as TowerId].cost;
    const timber = Math.round(base * (level === 1 ? .10 : .16));
    return [timber, Math.ceil(timber / 2)];
  }

  hasMaterials(type: TowerId | SquadType, level: number, material?: number) {
    if (!this.realm) return true;
    if (level === MAX_LEVEL) return material !== undefined && !!supplies[material] && this.realm.supplies[material] >= SUPPLY_COST;
    const [wood, stone] = this.basicCost(type, level);
    return this.realm.stock[0] >= wood && this.realm.stock[1] >= stone;
  }

  private buy(type: TowerId | SquadType, level: number, gold: number, material?: number) {
    if (this.gold < gold || !this.hasMaterials(type, level, material)) return false;
    if (this.realm) {
      if (level === MAX_LEVEL) this.realm.supplies[material!] -= SUPPLY_COST;
      else this.realm.pay(...this.basicCost(type, level));
      this.realm.revision++;
    }
    this.gold -= gold;
    return true;
  }

  sellValue(t: Tower | Squad): number {
    return Math.floor(t.spent * SELL_REFUND);
  }

  towerMax(t: Tower) { return 60 + t.level * 40; }
  towerHp(t: Tower) { return Math.max(0, this.towerMax(t) - t.damage); }

  squadAt(plot: number) { return this.squads.find(s => s.plot === plot); }

  squadCost(type: SquadType) { return Math.round(SQUADS[type].cost * this.mods.costMul); }

  get squadPower() { return (1 + .42 * ((this.realm?.tier ?? 1) - 1)) * this.mods.dmgAll; }

  squadError(plot: number) {
    if (!this.realm || !roadPlots[plot]) return 'Choose a road tile.';
    if (this.phase !== 'build') return 'Deploy between waves.';
    return infantrySiteError(roadPlots[plot], this.squads, this.gates);
  }

  deploy(plot: number, type: SquadType): Squad | null {
    if (!Object.hasOwn(SQUADS, type) || this.squadError(plot)) return null;
    const cost = this.squadCost(type);
    if (!this.buy(type, 1, cost)) return null;
    const squad = muster(this.nextId++, roadPlots[plot], type);
    squad.spent = cost;
    this.squads.push(squad);
    return squad;
  }

  towerAt(spot: number): Tower | undefined {
    return this.towers.find(t => t.spot === spot);
  }

  get canBuild(): boolean {
    return this.phase === 'build' || this.phase === 'wave';
  }

  /** Whether this kind of building can stand on this site at all. */
  fits(type: TowerId, spot: number): boolean {
    if (!SITES[spot] || SITES[spot].nearPortal) return false;
    if(this.realm?.reserved(spot)&&this.realm.at(spot)?.kind!==4)return false;
    const { place } = TOWERS[type];
    const { kind } = SITES[spot];
    return place === 'any' || (place === 'ground' && kind === 'ground') || (place === 'wall' && kind === 'wall');
  }

  moveError(unit: Tower | Squad, destination: number): string {
    if (this.phase !== 'build') return 'Move defenses between waves.';
    if ('plot' in unit) {
      if (!this.squads.includes(unit)) return 'Squad unavailable.';
      if (unit.plot === destination) return 'Choose a different road tile.';
      return this.squadError(destination);
    }
    if (!this.towers.includes(unit)) return 'Tower unavailable.';
    if (unit.spot === destination) return 'Choose a different tile.';
    const site = SITES[destination];
    const place = TOWERS[unit.type].place;
    if (site?.nearPortal) return `Stay at least ${PORTAL_CLEARANCE} tiles from portals.`;
    if (this.towerAt(destination)) return 'This tile is occupied.';
    if (this.fits(unit.type, destination)) return '';
    if (place === 'wall') return 'Choose an empty straight wall section.';
    if (place === 'ground') return 'Choose open ground.';
    return 'Choose open ground or an empty wall.';
  }

  // Move the original unit so paid upgrades, targeting and combat history travel with it.
  moveDefense(unit: Tower | Squad, destination: number): string {
    const error = this.moveError(unit, destination);
    if (error) return error;
    if ('plot' in unit) {
      Object.assign(unit, squadPosition(roadPlots[destination]));
    } else {
      const { x, z } = SITES[destination];
      Object.assign(unit, { spot: destination, x, z, aim: Math.atan2(x, z) });
      if (this.realm) {
        this.realm.assignTrees(this);
        this.realm.revision++;
      }
    }
    return '';
  }

  build(spot: number, type: TowerId): Tower | null {
    const cost = this.buildCost(type);
    if (!this.canBuild || !this.unlocked.has(type) || !this.fits(type, spot) || this.towerAt(spot) || !this.buy(type, 1, cost)) return null;
    const free = this.free.get(type) ?? 0;
    if (free > 0) this.free.set(type, free - 1);
    const { x, z } = SITES[spot];
    const t: Tower = { priority: 'first', id: this.nextId++, spot, type, level: 1, x, z, cd: 0.3, shots: 0, aim: Math.atan2(x, z), spent: cost, dealt: 0, damage: 0 };
    this.towers.push(t);
    this.realm?.assignTrees(this);
    return t;
  }

  upgrade(t: Tower | Squad, material?: number): boolean {
    const cost = this.upgradeCost(t);
    if (cost === null || !this.canBuild) return false;
    if ('spot' in t ? !this.towers.includes(t) || !this.towerHp(t) : this.phase !== 'build' || !this.squads.includes(t)) return false;
    if (!this.buy(t.type, t.level + 1, cost, material)) return false;
    t.spent += cost;
    t.level++;
    if (t.level === MAX_LEVEL && material !== undefined) t.material = material;
    if ('plot' in t) resetSquad(t);
    return true;
  }

  sell(t: Tower | Squad): void {
    if (!this.canBuild) return;
    if ('spot' in t) {
      if (!this.towers.includes(t)) return;
      this.towers.splice(this.towers.indexOf(t), 1);
      if (this.realm) this.realm.revision++;
    } else {
      if (this.phase !== 'build' || !this.squads.includes(t)) return;
      this.squads.splice(this.squads.indexOf(t), 1);
    }
    this.gold += this.sellValue(t);
    this.realm?.assignTrees(this);
  }

  outerGate(lane: number) {
    return this.gates.find(g => g.outer && g.lane === lane);
  }

  // A section, its masons and its spikes support only one line of defence.
  private wallGate(spot: number) {
    const s = SITES[spot];
    return this.realm?.at(spot)?.outer ? this.outerGate(s.side) : this.gates[s.side];
  }

  gateMax(g: Gate): number {
    let sections = 0;
    if (this.realm) for (const b of this.realm.buildings) {
      if (b.kind === 4 && !!b.outer === !!g.outer && SITES[b.site].side === g.lane) sections++;
    }
    const support = 1 + .07 * sections + .3 * ((this.realm?.tier ?? 1) - 1);
    return Math.round(GATE_HP[g.level - 1] * support * this.mods.gateHp * (g.dropped ? PORTCULLIS_HP : 1));
  }

  gateHp(g: Gate): number {
    return g.broken ? 0 : Math.max(0, this.gateMax(g) - g.damage);
  }

  gateUpgradeCost(g: Gate): number | null {
    return g.level >= MAX_LEVEL ? null : Math.round(GATE_COST[g.level - 1] * this.mods.costMul);
  }

  /** Gates can only be repaired, upgraded and fitted between waves. */
  get gatesLocked(): boolean {
    return this.phase !== 'build';
  }

  upgradeGate(g: Gate): boolean {
    const cost = this.gateUpgradeCost(g);
    if (cost === null || this.realm&&!this.realm.gates[g.lane] || this.gatesLocked || this.gold < cost) return false;
    this.gold -= cost;
    g.level++;
    return true;
  }

  fittingCost(f: FittingId): number {
    return Math.round(FITTINGS[f].cost * this.mods.costMul);
  }

  fitGate(g: Gate, f: FittingId): boolean {
    const cost = this.fittingCost(f);
    if (g.fitting === f || this.realm&&!this.realm.gates[g.lane] || this.gatesLocked || this.gold < cost) return false;
    this.gold -= cost;
    g.fitting = f;
    g.oil = 1;
    return true;
  }

  repairCost(g: Gate): number {
    if(this.realm&&!this.realm.gates[g.lane])return 0;
    return Math.ceil((this.gateMax(g) - this.gateHp(g)) * REPAIR_COST * this.mods.costMul);
  }

  get repairAllCost(): number {
    return this.gates.reduce((n, g) => n + this.repairCost(g), 0);
  }

  /** Repairs as much as you can pay for. A broken gate stands again at once. */
  repair(g: Gate): boolean {
    const cost = this.repairCost(g);
    if (cost === 0 || this.gatesLocked || this.gold < 1) return false;
    const pay = Math.min(this.gold, cost);
    const max = this.gateMax(g);
    const hp = this.gateHp(g);
    this.gold -= pay;
    g.broken = false;
    g.damage = pay === cost ? 0 : max - hp - (max - hp) * (pay / cost);
    return true;
  }

  repairAll(): boolean {
    let any = false;
    for (const g of this.gates) any = this.repair(g) || any;
    return any;
  }

  /** Enemies on the map plus those still to arrive this wave. */
  get enemiesLeft(): number {
    return this.enemies.length + this.plan.spawns.length - this.spawnAt;
  }

  // Time the final cut before the draft. Hauling starts separately on perk selection.
  get workProgress() {
    return this.phase === 'wave' ? Math.min(1, this.waveTime / Math.max(1, this.plan.spawns.at(-1)?.t ?? 0)) : 0;
  }

  /** Waves only start when the player says so. */
  startWave(): void {
    if (this.phase !== 'build') return;
    this.phase = 'wave';
    this.waveTime = 0;
    this.spawnAt = 0;
    this.events.push({ t: 'wave', wave: this.wave });
  }

  pick(i: number): void {
    const card = this.draft[i];
    if (this.phase !== 'draft' || !card) return;
    this.taken.set(card.id, (this.taken.get(card.id) ?? 0) + 1);
    if (card.unlock && card.tower) {
      this.unlocked.add(card.tower);
      this.free.set(card.tower, 1);
    }
    card.apply(this);
    this.draft = [];
    this.phase = 'build';
    if (this.realm) this.events.push({ t: 'haul' });
  }

  // ---------------------------------------------------------------- numbers

  specialty(type: TowerId, level: number) {
    return level === MAX_LEVEL ? this.mods.specialty[type] : undefined;
  }

  /** Stats for a tower of this type, level and spot, with every upgrade and neighbour counted. */
  stats(type: TowerId, level: number, spot: number): Stats {
    const def = TOWERS[type];
    const m = this.mods;
    const { x, z } = SITES[spot];
    let dmg = 1, rate = 1, alone = true;
    let aura = 0;
    for (const o of this.towers) {
      if (o.spot === spot || !this.towerHp(o)) continue;
      const dist = Math.hypot(o.x - x, o.z - z);
      if (dist <= 9) alone = false;
      if (o.type === 'beacon' && dist <= this.range('beacon', o.level, o.spot)) aura = Math.max(aura, BEACON_BONUS[o.level - 1]);
    }
    if (this.realm) dmg += .42 * (this.realm.tier - 1);
    if (aura > 0) { dmg += aura; rate += m.beaconRate; }
    if (alone) dmg += m.loneWolf;
    if (level === MAX_LEVEL) rate += m.mastery;
    if (this.hp <= this.maxHp / 2) rate += m.lastStand;
    const spec = this.specialty(type, level);
    if (spec === 'rapid') rate *= 1.55;
    if (spec === 'power') { dmg *= 1.9; rate *= .8; }
    if (spec === 'reload') rate *= 1.45;
    if (spec === 'longbow') dmg *= 1.2;
    if (spec === 'barbs') dmg *= 1.5;
    return {
      dmg: def.dmg * LEVEL_DMG[level - 1] * m.dmg[type] * m.dmgAll * dmg,
      rate: def.rate * m.rate[type] * rate,
      range: this.range(type, level, spot),
      splash: def.splash * (type === 'cannon' ? m.blast : 1) * (spec === 'blast' ? 1.5 : spec === 'blizzard' ? 1.6 : 1),
    };
  }

  // Five tiles only touches the gate centre. Give the valley's four
  // bastions room to cover the approach on either side of the corner.
  cornerReach(spot: number): number {
    const s = SITES[spot];
    return campaign && s.kind === 'corner' && Math.abs(s.x) === RING && Math.abs(s.z) === RING ? TILE : 0;
  }

  range(type: TowerId, level: number, spot: number): number {
    if (!TOWERS[type].range) return 0;
    const high = SITES[spot].kind === 'ground' ? 1 : 1 + WALL_RANGE + this.mods.wallRange;
    const spec = this.specialty(type, level);
    const reach = TOWERS[type].range * LEVEL_RANGE[level - 1] * this.mods.range[type] * high + this.cornerReach(spot);
    return reach * (spec === 'arc' || spec === 'longbow' ? 1.35 : 1);
  }

  mineIncome(level: number): number {
    return Math.round(MINE_GOLD[level - 1] * this.mods.mineMul);
  }

  // ---------------------------------------------------------------- simulation

  step(dt: number): void {
    // Nothing moves between waves, so waiting never gains you anything.
    if (this.phase !== 'wave') return;
    this.waveTime += dt;
    const s = this.plan.spawns;
    while (this.spawnAt < s.length && s[this.spawnAt].t <= this.waveTime) this.spawn(s[this.spawnAt++]);
    this.traitContext.enemies = this.enemies;
    this.siege.step(dt, this.towers, (tower, damage) => {
      tower.damage = Math.min(this.towerMax(tower), tower.damage + damage);
    });
    runInfantry(this.squads, this.enemies, this.wave, dt, (s, enemy, damage) => {
      this.hurt(enemy, damage * this.squadPower, s);
    });
    if (this.squads.some(s => s.clashAge === 0)) this.events.push({ t: 'clash' });
    steerColumns(this.enemies, dt);
    this.moveEnemies(dt);
    if (this.hp <= 0) { this.hp = 0; this.phase = 'lost'; return; }
    this.runGates(dt);
    for (const t of this.towers) this.runTower(t, dt);
    this.moveShots(dt);
    this.runBomblets(dt);
    if (this.enemies.some(e => e.dead)) this.enemies = this.enemies.filter(e => !e.dead);

    // Let a split survive its parent's killing blast, even on the last frame of a wave.
    for (const spawn of this.reinforcements) this.spawn(spawn, spawn.d);
    this.reinforcements.length = 0;
    if (this.spawnAt >= this.plan.spawns.length && this.enemies.length === 0) this.endWave();
  }

  private spawn(s: Spawn, d?: number): void {
    const def = ENEMIES[s.type];
    const scale = campaign ? regionalScale(this.wave, isBoss(s.type)) : hpScale(this.wave);
    const hp = Math.max(1, Math.round(def.hp * scale));
    const spread = isBoss(s.type) || s.type === 'catapult' ? 0 : .83;
    const file = s.rank === undefined ? (this.combat() * 2 - 1) * spread : .98 * s.rank;
    const e: Enemy = {
      id: this.nextId++, type: s.type, lane: s.lane, d: d ?? 0, x: 0, z: 0, heading: 0,
      rank: s.rank, file, side: file, track: file, lean: 0,
      traits: createTraits(s.type, hp), summoned: d !== undefined, pace: 1,
      hp, maxHp: hp, chill: 0, freeze: 0, burn: 0, burnDps: 0, flash: 0,
      halt: s.rank !== undefined ? .38 : this.combat() * (isBoss(s.type) ? 0.2 : 1.6 + def.size * 1.2), bash: false, dead: false,
    };
    marchPose(e);
    this.enemies.push(e);
  }

  private moveEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      if (e.exposed) e.exposed = Math.max(0, e.exposed - dt);
      if (e.freezeLock) e.freezeLock = Math.max(0, e.freezeLock - dt);
      if (e.burn > 0) {
        const elapsed = Math.min(e.burn, dt);
        e.burn -= elapsed;
        this.hurt(e, e.burnDps * elapsed, e.burnFrom ?? null, true, 'burn');
        if (!e.burn) e.burnFrom = undefined;
        if (e.dead) continue;
      }
      const def = ENEMIES[e.type];
      let pace = campaign ? updateTraits(e, dt, this.traitContext) : 1;
      if (e.dead) continue;
      if (e.freeze > 0) { e.freeze -= dt; pace = 0; }
      if (e.chill > 0) { e.chill -= dt; pace *= 1 - (isBoss(e.type) ? CHILL_SLOW / 2 : CHILL_SLOW); }

      if (e.type === 'catapult' && this.siege.aim(e, dt * pace, this.towers, t => this.towerHp(t) > 0)) pace = 0;
      e.pace = pace;
      if (e.engaged) {
        e.bash = false;
        e.targetGate = undefined;
        marchPose(e);
        continue;
      }
      const outer = this.outerGate(e.lane);
      const gate = outer && !outer.broken && e.d < outer.d ? outer : this.gates[e.lane];
      // An attacker standing off from a gate must still meet its front rank first.
      const defended = !gate.broken && e.d > gate.d - 2 * TILE &&
        this.squads.some(s => s.hp > 0 && s.lane === e.lane && s.d < gate.d && gate.d - s.d < 1.5 * TILE);
      const stop = gate.d - 1 - def.size * 0.4 - (defended ? 0 : e.halt);
      if ((!gate.broken && e.d >= stop - 1) || e.d >= LANES[e.lane].len - KEEP_RADIUS - 1) e.traits.burrow = 0;
      e.bash = !gate.broken && e.d < gate.d && e.d + def.speed * pace * dt >= stop;
      e.targetGate = e.bash ? gate : undefined;
      if (e.bash) {
        e.d = Math.max(e.d, stop);
        marchPose(e);
        if (def.bash > 0) {
          const power = this.realm ? (1 + this.wave * .05) * gatePower(e, dt * pace) : 1;
          if (power > 0 && pace > 0) this.hitGate(gate, def.bash * pace * dt * power);
        }
        continue;
      }
      e.d += def.speed * pace * dt;
      if (e.d >= LANES[e.lane].len - KEEP_RADIUS) {
        const dmg = ENEMIES[e.type].leak;
        this.hp -= dmg;
        e.dead = true;
        if (dmg) this.events.push({ t: 'leak', lane: e.lane, dmg });
        continue;
      }
      marchPose(e);
    }
  }

  private hitGate(g: Gate, dmg: number): void {
    if (dmg <= 0) return;
    g.damage += dmg;
    g.shake = 0.15;
    if (this.gateHp(g) > 0) return;

    if (this.mods.kegs) {
      const p = poseAt(LANES[g.lane], g.d - 2, { x: 0, z: 0, heading: 0 });
      this.explode(p.x, p.z, 5, 40 + 35 * this.wave, null);
    }
    if (g.fitting === 'portcullis' && !g.dropped) {
      g.dropped = true;
      g.damage = 0;
      this.events.push({ t: 'gate', lane: g.lane, gate: g, what: 'dropped' });
      return;
    }
    g.broken = true;
    this.events.push({ t: 'gate', lane: g.lane, gate: g, what: 'broken' });
  }

  private runGates(dt: number): void {
    for (const g of this.gates) {
      g.shake = Math.max(0, g.shake - dt);
      if (g.broken) continue;
      for (const t of this.towers) {
        if (t.type === 'masons' && this.towerHp(t) && this.wallGate(t.spot) === g) g.damage = Math.max(0, g.damage - MASON_HEAL[t.level - 1] * dt);
      }
      const foes = this.attackers(g);
      if (foes.length === 0) continue;
      if (g.fitting === 'ward') for (const e of foes) e.chill = Math.max(e.chill, 0.4);
      if (g.fitting === 'oil' && (g.oil -= dt) <= 0) {
        g.oil = OIL_EVERY;
        const p = poseAt(LANES[g.lane], g.d - 2, { x: 0, z: 0, heading: 0 });
        this.explode(p.x, p.z, 3.4, OIL_DMG * LEVEL_DMG[g.level - 1] * this.mods.dmgAll, null);
      }
    }
  }

  private attackers(gate?: Gate): Enemy[] {
    if (!gate) return [];
    return this.enemies.filter(e => e.bash && !e.dead && e.targetGate === gate);
  }

  /** Distance to the keep breaks ties for every targeting priority. */
  remaining(e: Enemy): number {
    return LANES[e.lane].len - e.d;
  }

  targets(x: number, z: number, range: number, priority: Priority): Enemy[] {
    const score = (e: Enemy) => {
      switch (priority) {
        case 'strongest': return e.hp + e.traits.shield;
        case 'fastest': return ENEMIES[e.type].speed * e.pace;
        case 'support': return Number(support.has(e.type));
        default: return 0;
      }
    };
    return this.enemies
      .filter(e => !e.dead && !e.traits.burrow && Math.hypot(e.x - x, e.z - z) <= range)
      .sort((a, b) => score(b) - score(a) || this.remaining(a) - this.remaining(b));
  }

  private nearest(x: number, z: number, range: number, skip: Set<number>): Enemy | null {
    let best: Enemy | null = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead || e.traits.burrow || skip.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d <= bd) { bd = d; best = e; }
    }
    return best;
  }

  private runTower(t: Tower, dt: number): void {
    if (!this.towerHp(t)) return;
    // A fully upgraded support building releases its chosen enchantment in a short pulse.
    if (!TOWERS[t.type].rate) {
      if (t.material === undefined || (t.cd -= dt) > 0) return;
      t.cd = 2;
      const target = this.targets(t.x, t.z, 3 * TILE, 'first')[0];
      if (target) {
        this.events.push({ t: 'zap', pts: [[t.x, t.z], [target.x, target.z]] });
        this.hurt(target, 12 * this.mods.dmgAll, t);
      }
      return;
    }
    t.cd -= dt;
    if (t.cd > 0) return;
    // Idle towers need no aura or attack calculations until a target comes within range.
    if(this.realm && t.type!=='spikes'){
      const r=this.range(t.type,t.level,t.spot);
      if(!this.enemies.some(e=>!e.dead && !e.traits.burrow && (e.x-t.x)**2+(e.z-t.z)**2<=r*r)){t.cd=0;return}
    }
    const s = this.stats(t.type, t.level, t.spot);
    if (t.type === 'spikes') {
      const foes = this.attackers(this.wallGate(t.spot));
      t.cd = foes.length > 0 ? 1 / s.rate : 0;
      const spec = this.specialty(t.type, t.level);
      for (const e of foes) {
        if (spec === 'snare') e.chill = Math.max(e.chill, 1);
        this.hurt(e, spec === 'finish' && e.hp < e.maxHp / 2 ? 3 * s.dmg : s.dmg, t, true);
      }
      return;
    }
    const inRange = this.targets(t.x, t.z, s.range, t.priority);
    if (inRange.length === 0) { t.cd = 0; return; }
    let target = inRange[0];
    if (!campaign && t.type === 'frost') target = inRange.find(e => e.chill <= 0.3) ?? target;
    t.cd = 1 / s.rate;
    t.shots++;
    t.aim = Math.atan2(target.x - t.x, target.z - t.z);

    if (t.type === 'tesla') { this.zap(t, s, target); return; }
    const kind = t.type === 'cannon' ? 'ball' : t.type === 'frost' ? 'ice' : 'arrow';
    this.shoot(t, s, target, kind);
    if (this.specialty(t.type, t.level) === 'crossfire' && inRange[1]) this.shoot(t, s, inRange[1], kind);
    if (t.type === 'arrow' && this.mods.volley > 0 && t.shots % 4 === 0) {
      for (let i = 1; i <= this.mods.volley; i++) this.shoot(t, s, inRange[i % inRange.length], kind);
    }
  }

  private shoot(t: Tower, s: Stats, target: Enemy, kind: Shot['kind']): void {
    this.shots.push({
      id: this.nextId++, kind, x: t.x, z: t.z, sx: t.x, sz: t.z, tx: target.x, tz: target.z, target,
      speed: TOWERS[t.type].shotSpeed, dmg: s.dmg, splash: s.splash, from: t,
      bounces: kind === 'arrow' ? this.mods.ricochet + (this.specialty(t.type, t.level) === 'bounce' ? 2 : 0) : 0, hit: new Set(),
    });
  }

  private zap(t: Tower, s: Stats, first: Enemy): void {
    const hit = new Set<number>();
    const pts: [number, number][] = [[t.x, t.z]];
    let cur: Enemy | null = first;
    let dmg = s.dmg;
    const spec = this.specialty(t.type, t.level);
    const jumps = TESLA_TARGETS + this.mods.chains + (spec === 'storm' ? 3 : 0);
    for (let i = 0; i < jumps && cur; i++) {
      hit.add(cur.id);
      pts.push([cur.x, cur.z]);
      const { x, z } = cur;
      this.hurt(cur, dmg * (i === 0 && spec === 'surge' ? 2 : 1) * (this.mods.conduct && cur.chill > 0 ? 2 : 1), t);
      dmg *= this.mods.chainGain ? 1.15 : TESLA_FALLOFF;
      cur = this.nearest(x, z, TESLA_JUMP * (spec === 'arc' ? 1.35 : 1), hit);
    }
    this.events.push({ t: 'zap', pts });
  }

  private moveShots(dt: number): void {
    const keep: Shot[] = [];
    // Bounces add to this.shots while we loop, so walk a copy.
    const flying = this.shots;
    this.shots = [];
    for (const s of flying) {
      if (!s.target.dead) { s.tx = s.target.x; s.tz = s.target.z; }
      const dx = s.tx - s.x, dz = s.tz - s.z;
      const dist = Math.hypot(dx, dz);
      const move = s.speed * dt;
      if (dist > move) {
        s.x += (dx / dist) * move;
        s.z += (dz / dist) * move;
        keep.push(s);
      } else {
        s.x = s.tx;
        s.z = s.tz;
        this.land(s);
      }
    }
    this.shots = keep.concat(this.shots);
  }

  private land(s: Shot): void {
    const m = this.mods;
    if (s.kind === 'arrow') {
      this.events.push({ t: 'arrowHit', x: s.x, z: s.z, from: s.from, shot: s });
      if (!s.target.dead) {
        const low = s.target.hp / s.target.maxHp < 0.35;
        this.hurt(s.target, s.dmg * (m.execute && low ? 3 : 1), s.from);
      }
      s.hit.add(s.target.id);
      if (s.bounces > 0) {
        const next = this.nearest(s.x, s.z, 6, s.hit);
        if (next) {
          this.shots.push({ ...s, id: this.nextId++, sx: s.x, sz: s.z, tx: next.x, tz: next.z, target: next, bounces: s.bounces - 1 });
        }
      }
      return;
    }
    if (s.kind === 'ball') {
      this.explode(s.x, s.z, s.splash, s.dmg, s.from);
      for (let i = 0; i < m.cluster; i++) {
        const a = this.combat() * Math.PI * 2, r = 1.5 + this.combat() * 2;
        this.bomblets.push({ t: 0.25 + this.combat() * 0.2, x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, r: s.splash * 0.65, dmg: s.dmg * 0.4, from: s.from });
      }
      return;
    }
    this.events.push({ t: 'boom', x: s.x, z: s.z, r: s.splash, kind: 'ice', from: s.from });
    for (const e of this.enemies) {
      if (e.dead || e.traits.burrow || Math.hypot(e.x - s.x, e.z - s.z) > s.splash + ENEMIES[e.type].size * 0.4) continue;
      const spec = this.specialty(s.from.type, s.from.level);
      const chilled = e.chill > 0;
      e.chill = Math.max(e.chill, CHILL_TIME * (spec === 'drift' ? 2 : 1));
      if (m.freeze > 0 && !isBoss(e.type) && this.combat() < m.freeze) e.freeze = 1;
      this.hurt(e, spec === 'icicle' && chilled ? 3 * s.dmg : s.dmg, s.from);
    }
  }

  private explode(x: number, z: number, r: number, dmg: number, from: Tower | null): void {
    this.events.push({ t: 'boom', x, z, r, kind: 'fire', from });
    for (const e of this.enemies) {
      if (e.dead || e.traits.burrow || Math.hypot(e.x - x, e.z - z) > r + ENEMIES[e.type].size * 0.4) continue;
      if (this.mods.burn && from?.type === 'cannon') this.ignite(e, from, dmg * .25);
      this.hurt(e, dmg, from);
    }
  }

  private runBomblets(dt: number): void {
    const due: Bomblet[] = [];
    this.bomblets = this.bomblets.filter(b => {
      b.t -= dt;
      if (b.t > 0) return true;
      due.push(b);
      return false;
    });
    for (const b of due) this.explode(b.x, b.z, b.r, b.dmg, b.from);
  }

  private ignite(e: Enemy, source: Tower | Squad, dps: number) {
    // Refresh the duration, but credit the strongest active fire only once.
    if (!e.burn || dps >= e.burnDps) {
      e.burnDps = dps;
      e.burnFrom = source;
    }
    e.burn = 3;
  }

  private hurt(e: Enemy, amount: number, from: Tower | Squad | null, ignoreArmor = false,
    kind: 'direct' | 'secondary' | 'burn' = 'direct'): void {
    if (e.dead || e.hp <= 0 || e.traits.burrow) return;
    let d = amount;
    const direct = kind === 'direct';
    const spec = kind !== 'burn' && from && 'spot' in from && this.specialty(from.type, from.level);
    const effect = direct && from?.material !== undefined ? supplies[from.material].effect : null;
    if (e.exposed) d *= 1.2;
    if (effect === 'Slow') {
      if (e.chill > 0) d *= 1.2;
      e.chill = Math.max(e.chill, 2);
    } else if (effect === 'Freeze' && !e.freezeLock && !isBoss(e.type)) {
      e.freeze = Math.max(e.freeze, .8);
      e.freezeLock = 4;
    } else if (effect === 'Crush') {
      ignoreArmor = true;
      if (ENEMIES[e.type].armor || isBoss(e.type)) d *= 1.3;
    } else if (effect === 'Finish' && e.hp < e.maxHp * .35) d *= 2;
    else if (effect === 'Expose') e.exposed = 3;
    if (spec === 'guard' && e.bash) d *= 2;
    if (spec === 'siege' && (ENEMIES[e.type].armor || isBoss(e.type))) d *= 2;
    if (e.chill > 0) d *= 1 + this.mods.brittle;
    if (e.bash) d *= 1 + this.mods.killZone;
    if (!ignoreArmor) d = Math.max(d * 0.25, d - ENEMIES[e.type].armor);
    if (direct && from) e.flash = .1;
    if (effect === 'Burn' && from) this.ignite(e, from, d * .25);
    const hit = handleHit(e, d);
    const dealt = Math.min(d, e.hp + d - hit);
    if (from) from.dealt += dealt;
    if (effect === 'Mend' && from) {
      if ('spot' in from) {
        if (this.towerHp(from)) from.damage = Math.max(0, from.damage - .1 * dealt);
      }
      else from.hp = Math.min(squadStats(from.type, from.level).hp, from.hp + .1 * dealt);
    }
    e.hp -= hit;
    if (effect === 'Arc') {
      const next = this.nearest(e.x, e.z, 2 * TILE, new Set([e.id]));
      if (next) {
        this.events.push({ t: 'zap', pts: [[e.x, e.z], [next.x, next.z]] });
        this.hurt(next, .4 * amount, from, false, 'secondary');
        if (e.dead) return;
      }
    }
    if (e.hp > 0) return;

    e.dead = true;
    if (e.type === 'mirage') return;
    if (campaign) onDeath(e, this.traitContext);
    this.kills++;
    const gold = e.summoned ? 0 : this.bounty(e.type);
    this.gold += gold;
    this.events.push({ t: 'kill', x: e.x, z: e.z, gold, type: e.type });
    if (this.mods.shatter > 0 && e.chill > 0) {
      const r = 3;
      this.events.push({ t: 'boom', x: e.x, z: e.z, r, kind: 'ice' });
      for (const o of this.enemies) {
        if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) <= r) this.hurt(o, e.maxHp * this.mods.shatter, from, false, 'secondary');
      }
    }
  }

  // ---------------------------------------------------------------- waves and drafts

  bounty(type: EnemyId): number {
    return Math.round(ENEMIES[type].gold * this.mods.bounty * (campaign ? regionalBounty(this.wave) : 1));
  }

  get clearBonus(): number {
    return waveClearGold(campaign ? Math.min(10, this.wave) : this.wave);
  }

  private endWave(): void {
    this.shots = [];
    this.siege.reset();
    for (const squad of this.squads) resetSquad(squad);
    this.bomblets = [];
    this.gold += this.clearBonus;
    this.realm?.harvest(this);
    if (this.mods.interest > 0) this.gold += Math.min(60, Math.floor(this.gold * this.mods.interest));
    for (const t of this.towers) {
      const active = this.towerHp(t) > 0;
      t.damage = 0;
      if (t.type !== 'mine' || !active) continue;
      const gold = this.mineIncome(t.level);
      this.gold += gold;
      this.events.push({ t: 'income', x: t.x, z: t.z, gold });
    }
    for (const g of this.gates) {
      g.shake = 0;
      // The portcullis goes back up. If it was needed, the gate behind it is still broken.
      if (g.dropped) { g.dropped = false; g.broken = true; }
      if (this.mods.nightShift > 0 && (!this.realm||this.realm.gates[g.lane])) {
        const max = this.gateMax(g);
        g.damage = Math.max(0, max - this.gateHp(g) - max * this.mods.nightShift);
        g.broken = false;
      }
    }
    if (this.wave >= LAST_WAVE) { this.phase = 'won'; return; }
    this.draft = this.rollDraft();
    this.wave++;
    this.plan = this.planWave(this.wave);
    this.phase = this.draft.length?'draft':'build';
    if (this.realm && !this.draft.length) this.events.push({ t: 'haul' });
  }

  get champion(): string {
    const bosses = this.plan.spawns.filter(s => isBoss(s.type));
    return bosses.length === 4 ? 'All four champions' : bosses.map(s => ENEMIES[s.type].name).join(' & ');
  }

  private planWave(wave: number): WavePlan {
    if (campaign) {
      const plan = regionalWave(wave, this.laneOrder);
      const perLane = new Map<number, Map<EnemyId, number>>(plan.lanes.map(l => [l, new Map()]));
      for (const {type, lane} of plan.spawns) {
        const counts = perLane.get(lane)!;
        counts.set(type, (counts.get(type) ?? 0) + 1);
      }
      return { wave, ...plan, perLane };
    }
    const open = this.laneOrder.slice(0, OPEN_LANES[wave - 1]??4);
    const before = wave === 1 ? 0 : OPEN_LANES[wave - 2]??4;
    const perLane = new Map<number, Map<EnemyId, number>>(open.map(l => [l, new Map()]));
    const spawns: Spawn[] = [];
    let offset = Math.floor(this.rand() * open.length);
    for (const [type, count, gap, delay] of WAVES[wave - 1]) {
      for (let i = 0; i < count; i++) {
        const lane = open[(i + offset) % open.length];
        // Each road gets its own steady stream, so more roads means thinner streams.
        spawns.push({ t: delay + Math.floor(i / open.length) * gap * Math.sqrt(open.length), type, lane });
        const m = perLane.get(lane)!;
        m.set(type, (m.get(type) ?? 0) + 1);
      }
      offset++;
    }
    spawns.sort((a, b) => a.t - b.t);
    return { wave, primary: open[0], lanes: open, opening: open.slice(before), perLane, spawns };
  }

  private rollDraft(): Card[] {
    if (campaign) {
      for (const t of this.towers) {
        if (t.level !== MAX_LEVEL || !TOWERS[t.type].dmg || this.mods.specialty[t.type]) continue;
        return this.shuffle(SPECIALTIES.filter(c => c.tower === t.type));
      }
    }
    const open = CARDS.filter(c => (campaign || !c.id.startsWith('realm-')) &&
      (this.taken.get(c.id) ?? 0) < c.max && (c.unlock || !c.tower || this.unlocked.has(c.tower)));
    const built = new Set(this.towers.map(t => t.type));
    const picks: Card[] = [];
    const draw = (pool: Card[]) => {
      const left = pool.filter(c => !picks.includes(c));
      const weight = (c: Card) => (c.unlock ? 1.6 : c.tower && built.has(c.tower) ? 1.8 : 1);
      let roll = this.rand() * left.reduce((n, c) => n + weight(c), 0);
      for (const c of left) {
        roll -= weight(c);
        if (roll <= 0) { picks.push(c); return; }
      }
    };
    // The early odd-numbered drafts always offer a new building.
    const unlocks = open.filter(c => c.unlock);
    if (unlocks.length > 0 && this.wave <= 5 && this.wave % 2 === 1) draw(unlocks);
    while (picks.length < 3 && picks.length < open.length) draw(open);
    return this.shuffle(picks);
  }

  private shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  cardName(id: string): string {
    return CARD_BY_ID.get(id)?.name ?? id;
  }
}
