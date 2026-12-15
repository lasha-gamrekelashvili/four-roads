import * as T from 'three';
import { Turret, type TowerModel } from './models.ts';
import { ENEMIES } from './config.ts';
import { roadY } from './grade.ts';
import type { Sim, Tower, Enemy } from './sim.ts';
import type { Projectiles } from './projectiles.ts';

const { smoothstep, clamp, lerp } = T.MathUtils;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Aiming is cosmetic. Predict the next target from the same priority rules
// as the simulation, then lock to the actual target on the release frame.
export class TowerMotion {
  socket = new T.Vector3();
  private shots: number;
  private fired = -10;
  private damage: number;
  private struck = -10;
  private nextLook = 0;
  private target?: Enemy;
  private pitch = 0;
  private cooldown: number;

  constructor(t: Tower) {
    this.shots = t.shots;
    this.cooldown = t.cd;
    this.damage = t.damage;
    this.pitch = t.type === 'cannon' ? .32 : 0;
  }

  update(sim: Sim, t: Tower, model: TowerModel, fx: Projectiles, dt: number) {
    const { head, idle, root, crew, teeth } = model;
    const { time, motionTime, reduced } = fx;
    const disabled = sim.towerHp(t) <= 0;
    if (t.damage > this.damage) {
      fx.blast('stone', t.x, model.muzzle - .35, t.z, 1.8, 0xf7864c);
      this.struck = motionTime;
    }
    this.damage = t.damage;
    const hit = reduced ? 0 : Math.max(0, 1 - (motionTime - this.struck) / .37);
    root.rotation.z = hit * .085 * Math.sin((motionTime - this.struck) * 31) + (disabled ? .046 : 0);
    if (t.damage) fx.damage(t, model.muzzle, disabled);
    const firing = t.shots !== this.shots || (!!teeth && t.cd > this.cooldown);
    this.cooldown = t.cd;
    this.shots = t.shots;
    if (firing) this.fired = motionTime;
    const elapsed = reduced ? 10 : motionTime - this.fired;
    const follow = !disabled && sim.phase === 'wave' && sim.enemies.length && (head || crew || idle && t.type !== 'beacon');
    if (!follow) this.target = undefined;
    else if (time >= this.nextLook && t.cd < .45) {
      // Stagger scans and look just beyond range to anticipate the first hit.
      this.nextLook = time + .12 + (t.id % 7) * .009;
      const range = sim.range(t.type,t.level,t.spot);
      const candidates = sim.targets(t.x,t.z,range + 1.25,t.priority);
      // A nearby unit leaving the lane can be ranked first even after it
      // has passed out of range. Prefer a target the tower can actually hit.
      this.target = candidates.find(e => (e.x - t.x)**2 + (e.z - t.z)**2 <= range*range) ?? candidates[0];
    }
    const target = this.target?.dead || this.target?.traits.burrow ? undefined : this.target;
    const aim = firing || !target || elapsed < .1 ? t.aim : Math.atan2(target.x - t.x, target.z - t.z);
    const pull = target && !reduced ? 1 - smoothstep(t.cd, .02, .32) : 0;
    const beat = reduced || disabled ? 0 : motionTime * 2.4 + t.id * 1.7;
    const pulse = 1 - smoothstep(elapsed, 0, .28);
    this.socket.set(t.x, model.muzzle, t.z);
    if (head) {
      const cannon = t.type === 'cannon';
      const hunt = firing || reduced ? 1 : 1 - Math.exp(-dt * (cannon ? 12 : 18));
      head.rotation.y += turn(aim - root.rotation.y - head.rotation.y) * hunt;
      if (head instanceof Turret) {
        const range = target ? Math.hypot(target.x - t.x, target.z - t.z) : 0;
        const rise = target ? roadY(target.x, target.z) + ENEMIES[target.type].size - model.muzzle : 0;
        const slope = Math.atan2(rise + range * (cannon ? 1.08 : .16), range);
        const pitch = disabled ? -.28 : cannon ? (target ? clamp(slope, .2, .71) : .32)
          : target ? clamp(slope, -.32, .3) : .04;
        this.pitch = lerp(this.pitch, pitch, hunt);
        const recoil = Math.exp(-elapsed * (cannon ? 8 : 17));
        const kick = recoil * Math.sin(elapsed * (cannon ? 17 : 32));
        const travel = cannon ? .75 * kick + .06 * pull : .19 * kick;
        const moving = head.carriage;
        moving.rotation.x = -(this.pitch + kick * (cannon ? .29 : .09));
        moving.position.z = -travel * Math.cos(this.pitch);
        moving.position.y = (cannon ? .24 : 0) - travel * Math.sin(this.pitch);
        if (head.lookout) {
          head.lookout.rotation.y = -.43;
          head.lookout.rotation.x = disabled ? .38 : .12 + pull*.117 - kick*.32 + Math.sin(beat)*.022;
          head.lookout.rotation.z = .1 + pulse*.086;
        }
        if (head.arrow && head.cord) {
          const cycle = Math.min(.39, (elapsed + t.cd) * .84);
          const loaded = smoothstep(elapsed, cycle * .22, cycle);
          head.cord.scale.z = .1 + loaded * .9 + pull * .1;
          head.arrow.visible = !disabled && loaded > .05;
          head.arrow.position.set(0, (1 - loaded) * .24, (1 - loaded) * .42 - pull * .09);
          head.arrow.scale.setScalar(.65 + .35 * loaded);
        }
        if (firing) head.tip.getWorldPosition(this.socket);
      }
    }
    if (crew) {
      const active = (t.shots + 1) % 3;
      if (target) {
        const range = Math.hypot(target.x-t.x,target.z-t.z);
        const rise = roadY(target.x,target.z) + ENEMIES[target.type].size*.93 - model.muzzle;
        this.pitch = lerp(this.pitch,clamp(Math.atan2(rise + .2*range,range),-.38,.29),1-Math.exp(-dt*14));
      }
      for (const [i, a] of crew.entries()) {
        const releasing = i === active ? pulse : 0;
        const ready = i === (active + 1) % 3 ? pull : 0;
        const fan = !target && elapsed > .5 ? (i-1)*.147 : 0;
        a.rotation.y += turn(aim + fan - root.rotation.y - a.rotation.y) *
          (firing || reduced ? 1 : 1 - Math.exp(-dt * 12));
        const breath = reduced ? 0 : beat + i*2;
        if (firing && i === active) {
          // Capture the launch point before posing the follow-through.
          a.pose(breath,1,0,false,this.pitch);
          a.origin(this.socket);
        }
        a.pose(breath, ready, releasing, disabled,this.pitch);
      }
    }
    if (teeth) teeth.position.z = disabled ? -.38 : .48 * pulse - .16;
    if (idle) {
      const base = idle.userData.baseY;
      const lift = disabled ? -.34 : Math.sin(beat) * .105 + pulse * .28 - pull * .12;
      idle.position.y = base + lift;
      idle.rotation.y = beat * .6 + pulse * 1.4;
      const orbit = idle.children[0];
      orbit.rotation.y = -beat * 1.4 + pull;
      orbit.rotation.z = Math.sin(beat) * .35;
      orbit.visible = !disabled;
      if (firing || pull > 0) {
        idle.getWorldPosition(this.socket);
        if (!firing) fx.gather(this.socket, pull, t);
      }
    }
    if (model.pips) model.pips.position.y = .09 + .07 * Math.sin(beat);
    if (firing && !teeth) fx.release(t, this.socket);
  }
}
