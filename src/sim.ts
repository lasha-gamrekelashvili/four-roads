import {Realm, invasion} from './realm.ts';
import {campaign, founded, difficulty, expedition} from './world.ts';
// The whole game without any graphics. The view reads this state and draws it, and
// scripts/balance.ts plays it without a screen to check difficulty.

import {
  BEACON_BONUS, CHILL_SLOW, CHILL_TIME, ENEMIES, FITTINGS, GATE_COST, GATE_HP, KEEP_HP, LAST_WAVE, LEVEL_COST, LEVEL_DMG,
  LEVEL_RANGE, MASON_HEAL, MAX_LEVEL, MINE_COST_GROWTH, MINE_GOLD, OIL_DMG, OIL_EVERY, OPEN_LANES,
  PORTCULLIS_HP, REPAIR_COST, SELL_REFUND, START_GOLD, START_TOWERS, TESLA_FALLOFF, TESLA_JUMP,
  TESLA_TARGETS, TOWERS, WALL_RANGE, WAVES, hpScale, waveClearGold,
} from './config.ts';
import type { EnemyId, FittingId, TowerId } from './config.ts';
import { CARDS, CARD_BY_ID, newMods } from './cards.ts';
import type { Card, Mods } from './cards.ts';
import { GATES, KEEP_RADIUS, LANES, RING, SITES, mulberry32, poseAt } from './map.ts';
import type { Pose } from './map.ts';

export type Phase = 'build' | 'wave' | 'draft' | 'won' | 'lost';

export interface Enemy {
  id: number;
  type: EnemyId;
  lane: number;
  /** Distance walked along the road. */
  d: number;
  x: number;
  z: number;
  heading: number;
  /** Fixed sideways offset so a group does not walk in single file. */
  ox: number;
  oz: number;
  hp: number;
  maxHp: number;
  chill: number;
  freeze: number;
  burn: number;
  burnDps: number;
  flash: number;
  /** How far short of a gate it stops, so a crowd spreads out. */
  halt: number;
  /** True while it is hitting a gate. */
  bash: boolean;
  dead: boolean;
}

export interface Gate {
  lane: number;
  /** Omitted in older saves, which always had two flanking towers. */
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
interface Spawn { t: number; type: EnemyId; lane: number }

export interface WavePlan {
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
  | { t: 'boom'; x: number; z: number; r: number; kind: 'fire' | 'ice' }
  | { t: 'zap'; pts: [number, number][] }
  | { t: 'kill'; x: number; z: number; gold: number; type: EnemyId }
  | { t: 'leak'; lane: number; dmg: number }
  | { t: 'gate'; lane: number; what: 'broken' | 'dropped' }
  | { t: 'income'; x: number; z: number; gold: number }
  | { t: 'wave'; wave: number };

export class Sim {
  realm=founded?new Realm():null;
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
  towers: Tower[] = [];
  gates: Gate[] = GATES.map(([x, z], lane) => ({
    lane, x, z, d: LANES[lane].len - RING, level: 1, damage: 0, broken: false, fitting: null, dropped: false, oil: 0, shake: 0,
  }));
  shots: Shot[] = [];
  events: SimEvent[] = [];

  private bomblets: Bomblet[] = [];
  private waveTime = 0;
  private spawnAt = 0;
  private nextId = 1;
  private rand: ReturnType<typeof mulberry32>;
  private pose: Pose = { x: 0, z: 0, heading: 0 };

  constructor(seed: number) {
    this.rand = mulberry32(seed);
    this.laneOrder = this.shuffle([0, 1, 2, 3]);
    this.plan = this.planWave(1);
    if(this.realm){
      this.gold=expedition==='merchants'?370:250;
      if(expedition==='royal'){this.hp+=8;this.maxHp+=8}
      for (const gate of this.gates)gate.broken=true;
    }
  }

  // Save between waves so no transient enemy or projectile references can leak into a checkpoint.
  checkpoint(){
    return {phase:this.phase,wave:this.wave,gold:this.gold,hp:this.hp,maxHp:this.maxHp,kills:this.kills,
      mods:this.mods,taken:[...this.taken],unlocked:[...this.unlocked],free:[...this.free],
      draft:this.draft.map(c=>c.id),laneOrder:this.laneOrder,towers:this.towers,gates:this.gates,
      nextId:this.nextId,state:this.rand.state,realm:this.realm,plan:{...this.plan,
       perLane:[...this.plan.perLane].map(([i,m])=>[i,[...m]] as const)}};
  }
  restore(data:ReturnType<Sim['checkpoint']>){
    const {phase,wave,gold,hp,maxHp,kills,mods,taken,unlocked,free,draft,laneOrder,towers,gates,nextId,state,realm,plan}=data;
    if(!realm||!this.realm||!['build','draft'].includes(phase)||wave<1||wave>LAST_WAVE)throw Error('Incompatible save');
    Object.assign(this,{phase,wave,gold,hp,maxHp,kills,mods,laneOrder,towers,gates,nextId});
    Object.assign(this.realm,realm);
    this.realm.refreshWalls();
    this.taken=new Map(taken);this.unlocked=new Set(unlocked);this.free=new Map(free);
    this.draft=draft.map(id=>CARD_BY_ID.get(id)!);
    this.plan={...plan,perLane:new Map(plan.perLane.map(([i,m])=>[i,new Map(m)]))};
    this.rand.state=state;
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

  upgradeCost(t: Tower): number | null {
    if (t.level >= MAX_LEVEL) return null;
    return Math.round(TOWERS[t.type].cost * LEVEL_COST[t.level - 1] * this.mods.costMul);
  }

  sellValue(t: Tower): number {
    return Math.floor(t.spent * SELL_REFUND);
  }

  towerAt(spot: number): Tower | undefined {
    return this.towers.find(t => t.spot === spot);
  }

  get canBuild(): boolean {
    return this.phase === 'build' || this.phase === 'wave';
  }

  /** Whether this kind of building can stand on this site at all. */
  fits(type: TowerId, spot: number): boolean {
    if(this.realm?.reserved(spot)&&this.realm.at(spot)?.kind!==4)return false;
    const { place } = TOWERS[type];
    const { kind } = SITES[spot];
    return place === 'any' || (place === 'ground' && kind === 'ground') || (place === 'wall' && kind === 'wall');
  }

  build(spot: number, type: TowerId): Tower | null {
    const cost = this.buildCost(type);
    if (!this.canBuild || !this.unlocked.has(type) || !this.fits(type, spot) || this.gold < cost || this.towerAt(spot)) return null;
    const free = this.free.get(type) ?? 0;
    if (free > 0) this.free.set(type, free - 1);
    this.gold -= cost;
    const { x, z } = SITES[spot];
    const t: Tower = { id: this.nextId++, spot, type, level: 1, x, z, cd: 0.3, shots: 0, aim: Math.atan2(x, z), spent: cost, dealt: 0 };
    this.towers.push(t);
    return t;
  }

  upgrade(t: Tower): boolean {
    const cost = this.upgradeCost(t);
    if (cost === null || !this.canBuild || this.gold < cost) return false;
    this.gold -= cost;
    t.spent += cost;
    t.level++;
    return true;
  }

  sell(t: Tower): void {
    if (!this.canBuild) return;
    this.gold += this.sellValue(t);
    this.towers.splice(this.towers.indexOf(t), 1);
  }

  gateMax(g: Gate): number {
    const support=this.realm?1+.07*this.realm.buildings.filter(b=>b.kind===4&&SITES[b.site].side===g.lane).length+.3*(this.realm.tier-1):1;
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
  }

  // ---------------------------------------------------------------- numbers

  /** Stats for a tower of this type, level and spot, with every upgrade and neighbour counted. */
  stats(type: TowerId, level: number, spot: number): Stats {
    const def = TOWERS[type];
    const m = this.mods;
    const { x, z } = SITES[spot];
    let dmg = 1, rate = 1, alone = true;
    let aura = 0;
    for (const o of this.towers) {
      if (o.spot === spot) continue;
      const dist = Math.hypot(o.x - x, o.z - z);
      if (dist <= 9) alone = false;
      if (o.type === 'beacon' && dist <= this.range('beacon', o.level, o.spot)) aura = Math.max(aura, BEACON_BONUS[o.level - 1]);
    }
    if(this.realm){
      dmg+=.42*(this.realm.tier-1);
      if(this.realm.buildings.some(b=>b.kind===5&&Math.hypot(SITES[b.site].x-x,SITES[b.site].z-z)<=10))rate+=.22;
    }
    if (aura > 0) { dmg += aura; rate += m.beaconRate; }
    if (alone) dmg += m.loneWolf;
    if (level === MAX_LEVEL) rate += m.mastery;
    if (this.hp <= this.maxHp / 2) rate += m.lastStand;
    return {
      dmg: def.dmg * LEVEL_DMG[level - 1] * m.dmg[type] * m.dmgAll * dmg,
      rate: def.rate * m.rate[type] * rate,
      range: this.range(type, level, spot),
      splash: def.splash * (type === 'cannon' ? m.blast : 1),
    };
  }

  range(type: TowerId, level: number, spot: number): number {
    const high = SITES[spot].kind === 'ground' ? 1 : 1 + WALL_RANGE + this.mods.wallRange;
    return TOWERS[type].range * LEVEL_RANGE[level - 1] * this.mods.range[type] * high;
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
    if(this.realm)this.triggerRunes();
    this.moveEnemies(dt);
    if (this.hp <= 0) { this.hp = 0; this.phase = 'lost'; return; }
    this.runGates(dt);
    for (const t of this.towers) this.runTower(t, dt);
    this.moveShots(dt);
    this.runBomblets(dt);
    if (this.enemies.some(e => e.dead)) this.enemies = this.enemies.filter(e => !e.dead);

    if (this.spawnAt >= this.plan.spawns.length && this.enemies.length === 0) this.endWave();
  }

  private triggerRunes(){
    const r=this.realm!;
    for(let i=r.buildings.length-1;i>=0;i--){
      const b=r.buildings[i];
      if(b.kind!==6)continue;
      const {x,z}=SITES[b.site];
      const target=this.enemies.find(e=>!e.dead && e.freeze<=0 && Math.hypot(e.x-x,e.z-z)<4.7);
      if(!target)continue;
      for(const e of this.enemies)if(Math.hypot(e.x-target.x,e.z-target.z)<6)
        e.freeze=Math.max(e.freeze,e.type==='boss'?1:4);
      this.events.push({t:'boom',kind:'ice',x:target.x,z:target.z,r:6});
      r.buildings.splice(i,1);r.revision++;
    }
  }

  private spawn(s: Spawn): void {
    const def = ENEMIES[s.type];
    const w=this.wave;
    const scale = !campaign? hpScale(w):difficulty*(w<=10?hpScale(w)*.82:5.4+1.9*(w-10)+.115*(w-10)**2);
    // Elite waves need to keep pace with upgraded clusters and trading bonuses.
    const pressure = campaign ? Math.max(0,w-12)/88 : 0;
    const elite = s.type==='boss' ? 1+pressure*(difficulty>1?4.75:2.65) : 1+pressure*(w%5===0?1.18:.63);
    const hp = Math.round(def.hp * scale * elite);
    const spread = s.type === 'boss' ? 0 : 0.9;
    const e: Enemy = {
      id: this.nextId++, type: s.type, lane: s.lane, d: 0, x: 0, z: 0, heading: 0,
      ox: (this.rand() * 2 - 1) * spread, oz: (this.rand() * 2 - 1) * spread,
      hp, maxHp: hp, chill: 0, freeze: 0, burn: 0, burnDps: 0, flash: 0,
      halt: this.rand() * (s.type === 'boss' ? 0.2 : 1.6 + def.size * 1.2), bash: false, dead: false,
    };
    this.place(e);
    this.enemies.push(e);
  }

  private place(e: Enemy): void {
    const p = poseAt(LANES[e.lane], e.d, this.pose);
    e.x = p.x + e.ox;
    e.z = p.z + e.oz;
    e.heading = p.heading;
  }

  private moveEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      if (e.burn > 0) {
        e.burn -= dt;
        this.hurt(e, e.burnDps * dt, null, true);
        if (e.dead) continue;
      }
      const def = ENEMIES[e.type];
      let pace = 1;
      if (e.freeze > 0) { e.freeze -= dt; pace = 0; }
      if (e.chill > 0) { e.chill -= dt; pace *= 1 - (e.type === 'boss' ? CHILL_SLOW / 2 : CHILL_SLOW); }

      if(this.realm && e.type==='boss'){
        if(this.wave===20)pace=Math.max(.85,pace);
        if(this.wave===40)e.hp=Math.min(e.maxHp,e.hp+dt*.004*e.maxHp);
        if(this.wave===50)pace*=1.5;
        if(this.wave===60&&this.waveTime%6<1.4)pace*=2.2;
      }
      const gate = this.gates[e.lane];
      const stop = gate.d - 1 - def.size * 0.4 - e.halt;
      e.bash = !gate.broken && e.d < gate.d && e.d + def.speed * pace * dt >= stop;
      if (e.bash) {
        e.d = Math.max(e.d, stop);
        this.place(e);
        this.hitGate(gate, def.bash * pace * dt * (this.realm ? (1+this.wave*.05)*(this.wave===90?2:1):1));
        continue;
      }
      e.d += def.speed * pace * dt;
      if (e.d >= LANES[e.lane].len - KEEP_RADIUS) {
        const dmg = ENEMIES[e.type].leak;
        this.hp -= dmg;
        e.dead = true;
        this.events.push({ t: 'leak', lane: e.lane, dmg });
        continue;
      }
      this.place(e);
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
      this.events.push({ t: 'gate', lane: g.lane, what: 'dropped' });
      return;
    }
    g.broken = true;
    this.events.push({ t: 'gate', lane: g.lane, what: 'broken' });
  }

  private runGates(dt: number): void {
    for (const g of this.gates) {
      g.shake = Math.max(0, g.shake - dt);
      if (g.broken) continue;
      for (const t of this.towers) {
        if (t.type === 'masons' && SITES[t.spot].side === g.lane) g.damage = Math.max(0, g.damage - MASON_HEAL[t.level - 1] * dt);
      }
      const foes = this.attackers(g.lane);
      if (foes.length === 0) continue;
      if (g.fitting === 'ward') for (const e of foes) e.chill = Math.max(e.chill, 0.4);
      if (g.fitting === 'oil' && (g.oil -= dt) <= 0) {
        g.oil = OIL_EVERY;
        const p = poseAt(LANES[g.lane], g.d - 2, { x: 0, z: 0, heading: 0 });
        this.explode(p.x, p.z, 3.4, OIL_DMG * LEVEL_DMG[g.level - 1] * this.mods.dmgAll, null);
      }
    }
  }

  private attackers(lane: number): Enemy[] {
    return this.enemies.filter(e => e.bash && !e.dead && e.lane === lane);
  }

  /** How far an enemy still has to walk. Towers shoot the one closest to the keep. */
  remaining(e: Enemy): number {
    return LANES[e.lane].len - e.d;
  }

  private targets(x: number, z: number, range: number): Enemy[] {
    return this.enemies
      .filter(e => !e.dead && Math.hypot(e.x - x, e.z - z) <= range)
      .sort((a, b) => this.remaining(a) - this.remaining(b));
  }

  private nearest(x: number, z: number, range: number, skip: Set<number>): Enemy | null {
    let best: Enemy | null = null, bd = range;
    for (const e of this.enemies) {
      if (e.dead || skip.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d <= bd) { bd = d; best = e; }
    }
    return best;
  }

  private runTower(t: Tower, dt: number): void {
    if (TOWERS[t.type].rate === 0) return;
    t.cd -= dt;
    if (t.cd > 0) return;
    // Idle towers need no aura or attack calculations until a target comes within range.
    if(this.realm && t.type!=='spikes'){
      const r=this.range(t.type,t.level,t.spot);
      if(!this.enemies.some(e=>!e.dead && (e.x-t.x)**2+(e.z-t.z)**2<=r*r)){t.cd=0;return}
    }
    const s = this.stats(t.type, t.level, t.spot);
    if (t.type === 'spikes') {
      const foes = this.attackers(SITES[t.spot].side);
      t.cd = foes.length > 0 ? 1 / s.rate : 0;
      for (const e of foes) this.hurt(e, s.dmg, t, true);
      return;
    }
    const inRange = this.targets(t.x, t.z, s.range);
    if (inRange.length === 0) { t.cd = 0; return; }
    let target = inRange[0];
    if (t.type === 'frost') target = inRange.find(e => e.chill <= 0.3) ?? target;
    t.cd = 1 / s.rate;
    t.shots++;
    t.aim = Math.atan2(target.x - t.x, target.z - t.z);

    if (t.type === 'tesla') { this.zap(t, s, target); return; }
    const kind = t.type === 'cannon' ? 'ball' : t.type === 'frost' ? 'ice' : 'arrow';
    this.shoot(t, s, target, kind);
    if (t.type === 'arrow' && this.mods.volley > 0 && t.shots % 4 === 0) {
      for (let i = 1; i <= this.mods.volley; i++) this.shoot(t, s, inRange[i % inRange.length], kind);
    }
  }

  private shoot(t: Tower, s: Stats, target: Enemy, kind: Shot['kind']): void {
    this.shots.push({
      id: this.nextId++, kind, x: t.x, z: t.z, sx: t.x, sz: t.z, tx: target.x, tz: target.z, target,
      speed: TOWERS[t.type].shotSpeed, dmg: s.dmg, splash: s.splash, from: t,
      bounces: kind === 'arrow' ? this.mods.ricochet : 0, hit: new Set(),
    });
  }

  private zap(t: Tower, s: Stats, first: Enemy): void {
    const hit = new Set<number>();
    const pts: [number, number][] = [[t.x, t.z]];
    let cur: Enemy | null = first;
    let dmg = s.dmg;
    for (let i = 0; i < TESLA_TARGETS + this.mods.chains && cur; i++) {
      hit.add(cur.id);
      pts.push([cur.x, cur.z]);
      const { x, z } = cur;
      this.hurt(cur, dmg * (this.mods.conduct && cur.chill > 0 ? 2 : 1), t);
      dmg *= this.mods.chainGain ? 1.15 : TESLA_FALLOFF;
      cur = this.nearest(x, z, TESLA_JUMP, hit);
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
        const a = this.rand() * Math.PI * 2, r = 1.5 + this.rand() * 2;
        this.bomblets.push({ t: 0.25 + this.rand() * 0.2, x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r, r: s.splash * 0.65, dmg: s.dmg * 0.4, from: s.from });
      }
      return;
    }
    this.events.push({ t: 'boom', x: s.x, z: s.z, r: s.splash, kind: 'ice' });
    for (const e of this.enemies) {
      if (e.dead || Math.hypot(e.x - s.x, e.z - s.z) > s.splash + ENEMIES[e.type].size * 0.4) continue;
      e.chill = CHILL_TIME;
      if (m.freeze > 0 && e.type !== 'boss' && this.rand() < m.freeze) e.freeze = 1;
      this.hurt(e, s.dmg, s.from);
    }
  }

  private explode(x: number, z: number, r: number, dmg: number, from: Tower | null): void {
    this.events.push({ t: 'boom', x, z, r, kind: 'fire' });
    for (const e of this.enemies) {
      if (e.dead || Math.hypot(e.x - x, e.z - z) > r + ENEMIES[e.type].size * 0.4) continue;
      if (this.mods.burn && from?.type === 'cannon') { e.burn = 3; e.burnDps = Math.max(e.burnDps, dmg * 0.25); }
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

  private hurt(e: Enemy, amount: number, from: Tower | null, ignoreArmor = false): void {
    if (e.dead) return;
    let d = amount;
    if (e.chill > 0) d *= 1 + this.mods.brittle;
    if (e.bash) d *= 1 + this.mods.killZone;
    if (!ignoreArmor) {
      d = Math.max(d * 0.25, d - ENEMIES[e.type].armor);
      e.flash = 0.1;
    }
    if (from) from.dealt += Math.min(d, e.hp);
    e.hp -= d;
    if (e.hp > 0) return;

    e.dead = true;
    this.kills++;
    const gold = this.bounty(e.type);
    this.gold += gold;
    this.events.push({ t: 'kill', x: e.x, z: e.z, gold, type: e.type });
    if (this.mods.shatter > 0 && e.chill > 0) {
      const r = 3;
      this.events.push({ t: 'boom', x: e.x, z: e.z, r, kind: 'ice' });
      for (const o of this.enemies) {
        if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) <= r) this.hurt(o, e.maxHp * this.mods.shatter, from);
      }
    }
  }

  // ---------------------------------------------------------------- waves and drafts

  bounty(type: EnemyId): number {
    return Math.round(ENEMIES[type].gold * this.mods.bounty * (campaign && this.wave > 10 ? 0.48 : 1));
  }

  get clearBonus(): number {
    return waveClearGold(campaign ? Math.min(10, this.wave) : this.wave);
  }

  private endWave(): void {
    this.shots = [];
    this.bomblets = [];
    this.gold += this.clearBonus;
    this.realm?.harvest(this);
    if (this.mods.interest > 0) this.gold += Math.min(60, Math.floor(this.gold * this.mods.interest));
    for (const t of this.towers) {
      if (t.type !== 'mine') continue;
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
  }

  private planWave(wave: number): WavePlan {
    const open = this.laneOrder.slice(0, OPEN_LANES[wave - 1]??4);
    const before = wave === 1 ? 0 : OPEN_LANES[wave - 2]??4;
    const perLane = new Map<number, Map<EnemyId, number>>(open.map(l => [l, new Map()]));
    const spawns: Spawn[] = [];
    let offset = Math.floor(this.rand() * open.length);
    for (const [type, count, gap, delay] of (campaign && wave>=10?invasion(wave):WAVES[wave - 1])) {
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
    return { wave, lanes: open, opening: open.slice(before), perLane, spawns };
  }

  private rollDraft(): Card[] {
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
