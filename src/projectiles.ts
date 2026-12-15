import * as T from 'three';
import { Kit, ball, box, cone, cyl } from './kit.ts';
import { paint } from './materials.ts';
import { ENEMIES, TOWERS } from './config.ts';
import { roadY, footingY } from './grade.ts';
import { SITES, TILE, WALL_H } from './map.ts';
import { supplies } from './supplies.ts';
import type { Sim, Tower, Shot } from './sim.ts';
import type { TowerModel } from './models.ts';
import type { TowerMotion } from './tower-motion.ts';

type TowerViews = ReadonlyMap<number, { model: TowerModel; motion: TowerMotion }>;
type Impact = 'stone' | 'fire' | 'ice' | 'arrow' | 'muzzle';
interface Burst {
  kind: Impact;
  x: number; y: number; z: number;
  r: number; color: number; start: number; duration: number; heading: number;
}
interface Arc { points: T.Vector3[]; start: number; color: number; tower?: Tower }
interface Launch { point: T.Vector3; spread: number; arc: number }
interface Streak { start: number; tail: T.Vector3; mid: T.Vector3; tip: T.Vector3; color: number }
const { lerp, clamp } = T.MathUtils;
const forward = new T.Vector3(0, 0, 1), up = new T.Vector3(0, 1, 0);
const axis = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
const rotation = new T.Quaternion(), identity = new T.Quaternion();
const matrix = new T.Matrix4(), color = new T.Color(), scale = new T.Vector3();
const position = new T.Vector3(), direction = new T.Vector3(), chord = new T.Vector3();
const amber = 0xffb153, white = 0xfffbdd;
const tint = (t: Tower | null | undefined, fallback: number) => t?.material === undefined ? fallback : supplies[t.material].color;

// Low shots across the high terraces can disappear into the grass. Sample
// once at release and keep the same clearance as the target rounds a bend.
function arcHeight(point: T.Vector3, shot: Shot, end: number, distance: number, spread: number) {
  const dx = shot.tx-point.x, dz = shot.tz-point.z;
  let arc = shot.kind === 'ball' ? .31*distance+.48 : (shot.kind === 'ice' ? .103 : .05)*distance;
  const check = (p: number) => {
    if (p <= 0 || p >= 1) return;
    const lift = 4*p*(1-p);
    const floor = roadY(point.x + dx*p + dz*spread*lift, point.z + dz*p - dx*spread*lift);
    const required = (floor + .32 - lerp(point.y,end,p))/lift;
    if (required > arc) arc = Math.min(required,5.5);
  };
  if (spread) {
    // The sides of a volley curve off the main line.
    const steps = Math.ceil(distance/.4);
    for (let i = 1; i < steps; i++) check(i/steps);
  } else {
    // The road grade changes at tile centres and boundaries. Sampling
    // either side catches a cliff even when we only skim a corner.
    const crossings = (start: number, delta: number) => {
      if (!delta) return;
      const step = TILE/2;
      const lo = Math.min(start,start+delta), hi = Math.max(start,start+delta);
      for (let edge = Math.ceil(lo/step)*step; edge <= hi; edge += step) {
        const p = (edge-start)/delta;
        check(p-.00001);
        check(p+.00001);
      }
    };
    crossings(point.x,dx);
    crossings(point.z,dz);
  }
  return arc;
}

function sample(v: T.Vector3, { point, arc, spread }: Launch, dx: number, dz: number, h: number, p: number) {
  const lift = 4*p*(1-p);
  v.set(point.x + dx*p + dz*spread*lift, lerp(point.y,h,p) + arc*lift, point.z + dz*p - dx*spread*lift);
}

// A fixed draw budget, shared by all towers and enemies. Every mesh is
// reused across frames, including smoke, glints and secondary lightning.
class Batch extends T.InstancedMesh {
  constructor(geometry: T.BufferGeometry, material: T.Material, capacity: number) {
    super(geometry, material, capacity);
    this.count = 0;
    this.frustumCulled = false;
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  place(x: number, y: number, z: number, w: number, h: number, d: number, rgb?: number, q = identity) {
    if (this.count >= this.instanceMatrix.count || w < .001 || d < .001) return;
    this.setMatrixAt(this.count, matrix.compose(position.set(x,y,z), q, scale.set(w,h,d)));
    if (rgb !== undefined) this.setColorAt(this.count, color.setHex(rgb));
    this.count++;
  }

  segment(a: T.Vector3, b: T.Vector3, width: number, rgb: number) {
    const length = chord.subVectors(b,a).length();
    if (!length) return;
    this.place((a.x+b.x)*.5, (a.y+b.y)*.5, (a.z+b.z)*.5, width, width, length+.025, rgb,
      rotation.setFromUnitVectors(forward, chord.divideScalar(length)));
  }

  commit() {
    if (this.count === 0) return;
    for (const a of [this.instanceMatrix, this.instanceColor]) if (a) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

function dart() {
  const k = new Kit();
  k.add(0x552e2d, box(.12,.125,1.04).translate(0,0,-.02));
  k.add(0xffeebb, box(.075,.074,.93).translate(0,.052,-.025));
  k.add(0x293746, cone(.197,.47,4).rotateX(Math.PI/2).translate(0,0,.63));
  k.glow(0xffd068, cyl(.115,.095,.16,6).rotateX(Math.PI/2).translate(0,0,.34));
  for (const sign of [-1,1]) k.add(0xd94e31, box(.065,.16,.42).rotateY(-sign*.32).translate(sign*.103,0,-.52));
  return k.joined();
}
function shell() {
  const k = new Kit();
  k.add(0x252336, new T.IcosahedronGeometry(.34, 1));
  k.glow(0xff9d46, new T.TorusGeometry(.326,.036,4,12));
  k.add(0xdaddd9, ball(.069).translate(-.12,.296,.045));
  return k.joined();
}
function meteor() {
  const k = new Kit();
  k.add(0x4a3944, new T.DodecahedronGeometry(.5).scale(.96,1.19,1));
  for (let i = 0; i < 6; i++) {
    k.add(i%2 ? 0x76534b : 0x31293c, ball(.231).translate(0,.12*(i%3-1),.36).rotateY(i*1.047));
    k.glow(0xff6841, new T.OctahedronGeometry(.105).scale(.75,1.9,1)
      .translate(0,.08,.446).rotateY(i*1.047 + .53));
  }
  return k.joined();
}

const solid = () => new T.MeshBasicMaterial();
const mist = (opacity: number) => new T.MeshBasicMaterial({ opacity, transparent: true, depthWrite: false });
export class Projectiles {
  private arrows = new Batch(dart(), paint, 400);
  private shells = new Batch(shell(), paint, 200);
  private boulders = new Batch(meteor(), paint, 24);
  private gems = new Batch(new T.OctahedronGeometry(1), solid(), 1200);
  private lines = new Batch(box(1,1,1), solid(), 1050);
  private halos = new Batch(box(1,1,1), mist(.4), 610);
  private cloud = new Batch(ball(1), mist(.48), 520);
  private flare = new Batch(ball(1), solid(), 240);
  private rings = new Batch(new T.RingGeometry(.932,1,36).rotateX(-Math.PI/2), mist(.73), 108);
  private batches = [this.arrows, this.shells, this.boulders, this.gems, this.lines, this.halos, this.cloud, this.flare, this.rings];
  private arcs: Arc[] = [];
  private bursts: Burst[] = [];
  private streaks: Streak[] = [];
  private launches = new WeakMap<Shot, Launch>();
  private volley = new Map<number, number>();
  time = 0;
  motionTime = 0;
  reduced = false;

  constructor(scene: T.Scene) {
    scene.add(...this.batches);
  }

  reset() {
    this.bursts.length = this.arcs.length = this.streaks.length = 0;
    this.launches = new WeakMap();
  }

  begin(time: number, reduced: boolean) {
    // A fast-forward frame can contain an entire recoil or spark. Keep
    // these readable for a few frames and leave actual shot timing alone.
    this.motionTime += clamp(time - this.time, 0, 1/24);
    this.time = time;
    this.reduced = reduced;
    for (const b of this.batches) b.count = 0;
    this.volley.clear();
  }

  blast(kind: Impact, x: number, y: number, z: number, r: number, color: number, heading = 0) {
    if (this.bursts.length >= 180 || (this.reduced && (kind === 'arrow' || kind === 'muzzle'))) return;
    const duration = kind === 'arrow' ? .21 : kind === 'muzzle' ? .43 : .55;
    this.bursts.push({ kind, x, y, z, r, color, start: this.motionTime, duration, heading });
  }

  zap(points: T.Vector3[], tower?: Tower) {
    if (this.arcs.length >= 48) return;
    const color = tint(tower, tower ? 0xaf7eff : 0xffca44);
    this.arcs.push({ points, start: this.motionTime, color, tower });
    if (!this.reduced) for (let i=1; i<points.length; i++) {
      const p = points[i];
      this.blast('arrow', p.x,p.y,p.z, .65, color);
    }
  }

  release(t: Tower, p: T.Vector3) {
    if (this.reduced) return;
    if (t.type === 'cannon') this.blast('muzzle', p.x,p.y,p.z, .89, tint(t,amber), t.aim);
    else this.blast('arrow', p.x,p.y,p.z, t.type === 'arrow' || t.type === 'archers' ? .42 : .83,
      tint(t, TOWERS[t.type].color), t.aim);
  }

  gather(p: T.Vector3, pull: number, t: Tower) {
    const rgb = tint(t,TOWERS[t.type].color);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + this.motionTime * 5, d = 1.24 - .97 * pull, s = .11 * pull;
      this.gems.place(p.x + Math.sin(a)*d, p.y + Math.cos(a)*.38, p.z + Math.cos(a)*d, s,s*1.6,s,rgb);
    }
  }

  damage(t: Tower, h: number, disabled: boolean) {
    if (this.reduced) return;
    for (let i = 0; i < (disabled ? 6 : 3); i++) {
      const age = (this.motionTime * (disabled ? .64 : .86) + i * .359 + t.id * .553) % 1;
      const r = (disabled ? .34 : .18) * Math.sin(Math.PI * age) ** .6;
      this.cloud.place(t.x + .28 + age * .74 + Math.sin(i*2.49)*.24, h-.33 + age*2.52, t.z + Math.cos(i)*.38,
        r,r*1.18,r, disabled ? 0x53404a : 0x968077);
      if (disabled && i < 3) this.gems.place(t.x + .36 * Math.sin(i*2),h-.35 + age*1.5,t.z + .31*Math.cos(i*2),
        .07,.12,.055,amber);
    }
  }

  draw(sim: Sim, towers: TowerViews) {
    for (const shot of sim.shots) this.flight(shot, towers);
    // At 3x an arrow can be launched and hit between renders. Give those
    // shots a brief streak on the impact frame, keeping the hit in sync.
    if (!this.reduced) for (const e of sim.events) {
      if (e.t === 'arrowHit' && !this.launches.has(e.shot) && this.streaks.length < 64)
        this.flight(e.shot, towers, true);
    }
    for (const e of sim.enemies) {
      if (e.type === 'catapult' && e.traits.aim && e.traits.charge > 0)
        this.warning(e.traits.aim, e.traits.charge);
    }
    for (const s of sim.siege.shots) {
      const target = towers.get(s.target.id);
      const end = (target?.model.muzzle ?? footingY(s.x1,s.z1)+1.3) - .35;
      if (target) this.warning(s.target, 1);
      const f = s.t/s.duration, h = 4.1 + .16 * Math.hypot(s.x1-s.x0,s.z1-s.z0);
      const start = roadY(s.x0,s.z0)+2.6;
      for (let i = 0; i <= (this.reduced ? 0 : 7); i++) {
        const p = f - i*.024;
        if (p < 0) break;
        const x = lerp(s.x0,s.x1,p), y = lerp(start,end,p)+4*h*p*(1-p), z = lerp(s.z0,s.z1,p);
        if (!i) {
          rotation.setFromAxisAngle(axis.set(.75,.4,-.3).normalize(), s.id + f * (this.reduced ? 0 : 11));
          this.boulders.place(x,y,z,1,1,1,undefined,rotation);
        } else {
          const r = .34 * (1 - i/8);
          this.cloud.place(x,y,z,r,r,r,0x654048);
          this.gems.place(x+.16*Math.sin(i*2),y+.15,z+.12*Math.cos(i*2),r*.48,r*.5,r*.48,0xff7545);
        }
      }
    }
    let live = 0;
    for (const s of this.streaks) {
      const age = (this.motionTime - s.start)/.095;
      if (age >= 1) continue;
      const width = .103*(1-age);
      from.copy(s.tail).lerp(s.mid,age);
      to.copy(s.mid).lerp(s.tip,age);
      this.lines.segment(from,to,width*.71,s.color);
      this.lines.segment(to,s.tip,width,white);
      this.halos.segment(to,s.tip,width*2.15,s.color);
      this.streaks[live++] = s;
    }
    this.streaks.length = live;
    live = 0;
    for (const b of this.bursts) {
      const p = (this.motionTime - b.start)/b.duration;
      if (p >= 1) continue;
      this.impact(b,p);
      this.bursts[live++] = b;
    }
    this.bursts.length = live;
    live = 0;
    for (const a of this.arcs) {
      const p = (this.motionTime - a.start)/.19;
      if (p >= 1) continue;
      if (p === 0 && a.tower?.type === 'tesla') {
        const tip = towers.get(a.tower.id)?.motion.socket;
        if (tip) a.points[0].copy(tip);
      }
      this.lightning(a,p);
      this.arcs[live++] = a;
    }
    this.arcs.length = live;
    for (const b of this.batches) b.commit();
  }

  private warning(t: Tower, charge: number) {
    const y = footingY(t.x,t.z) + (SITES[t.spot].kind === 'ground' ? 0 : WALL_H) + .13;
    const r = 1.86 - .37*charge;
    this.rings.place(t.x,y,t.z,r,1,r,0xe34b39);
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2 + (this.reduced ? 0 : charge*1.4);
      this.gems.place(t.x + r*Math.sin(a),y+.12,t.z + r*Math.cos(a),.115,.21,.115,0xffbd52);
    }
  }

  // Each projectile keeps its launch socket even as the turret turns away.
  // Sample the same curve backwards for a tapered trail and forward for pitch.
  private flight(s: Shot, towers: TowerViews, instant = false) {
    const ice = s.kind === 'ice', ball = s.kind === 'ball';
    const total = Math.hypot(s.tx-s.sx,s.tz-s.sz) || 1;
    const h = roadY(s.tx,s.tz) + ENEMIES[s.target.type].size * (ball ? .46 : .93);
    let launch = this.launches.get(s);
    if (!launch) {
      const bounce = s.sx !== s.from.x || s.sz !== s.from.z;
      const socket = !bounce && towers.get(s.from.id)?.motion.socket;
      const point = socket ? socket.clone() : new T.Vector3(s.sx, roadY(s.sx,s.sz)+.82, s.sz);
      const i = bounce ? 0 : this.volley.get(s.from.id) ?? 0;
      if (!bounce) this.volley.set(s.from.id, i+1);
      const spread = Math.ceil(i/2) * (i % 2 ? -.78 : .78) / total;
      launch = { point, spread, arc: arcHeight(point,s,h,total,spread) };
      this.launches.set(s,launch);
    }
    const { point } = launch;
    const travelled = Math.hypot(s.x-s.sx,s.z-s.sz);
    const f = travelled / (travelled + Math.hypot(s.tx-s.x,s.tz-s.z) || 1);
    const dx = s.tx - point.x, dz = s.tz - point.z;
    const rgb = tint(s.from, ball ? 0xff8d37 : ice ? 0x60d8ff : 0xffdc83);
    if (instant) {
      const tip = new T.Vector3(s.tx,h,s.tz), mid = new T.Vector3();
      sample(mid,launch,dx,dz,h,.5);
      this.streaks.push({ start: this.motionTime, tail: point, mid, tip, color: rgb });
      return;
    }
    sample(from,launch,dx,dz,h,f);
    sample(to,launch,dx,dz,h,f+.014);
    direction.subVectors(to,from).normalize();
    rotation.setFromUnitVectors(forward,direction);
    const {x,y,z} = from;
    if (ice) {
      this.gems.place(x,y,z,.298,.298,.72,rgb,rotation);
      this.gems.place(x,y,z,.19,.19,.84,0xedfcff,rotation);
      for (const side of [-1,1]) {
        const a = f*9 + s.id, dist = side*.34;
        this.gems.place(x+.2*Math.cos(a)*side,y+dist*Math.sin(a),z+dist*Math.cos(a),.096,.096,.36,white,rotation);
      }
    } else if (ball) {
      this.shells.place(x,y,z,1,1,1,undefined,rotation);
      this.cloud.place(x,y,z,.46,.46,.46,rgb);
    } else {
      this.arrows.place(x,y,z,1,1,1,undefined,rotation);
      if (s.from.material !== undefined)
        this.gems.place(x+direction.x*.48,y+direction.y*.48,z+direction.z*.48,.163,.163,.44,rgb,rotation);
    }
    if (this.reduced) return;
    const len = Math.min(f, (ball ? 2.15 : ice ? 1.83 : 2.72) / total);
    const material = s.from.material;
    const phase = s.id * 1.7 + f * 7;
    for (let i = 1; i <= 5; i++) {
      const k = 1 - i / 6;
      sample(to,launch,dx,dz,h,f-len*i/5);
      if (ball) {
        this.cloud.place(to.x,to.y,to.z,.26*k,.26*k,.26*k,i < 3 ? rgb : 0x9a7e66);
        this.gems.place(to.x,to.y+.13,to.z,.116*k,.116*k,.116*k,white);
      } else {
        this.lines.segment(from,to,(ice ? .173 : .082)*k, i === 1 ? white : rgb);
        if (i < 4) this.halos.segment(from,to,(ice ? .32 : .158)*k,rgb);
        if (ice && material === undefined)
          this.gems.place(to.x+.15*Math.sin(i+s.id),to.y+.15*Math.sin(3*i),to.z,.064,.109,.064,rgb);
      }
      if (material !== undefined) {
        // The chosen material also changes the motion of the wake. Rotate
        // around the path tangent, so the pattern follows a curving shot.
        const a = phase - i * 1.19;
        const w = Math.sin(a) * (.33 - .16*k);
        const u = to.x + direction.z*w, v = to.y + Math.cos(a)*.23, z = to.z - direction.x*w;
        const size = (.055 + .061*k);
        if (material === 2) { // embers drifting up
          this.flare.place(u,v+i*.07,z,size,size*.84,size,i%2 ? rgb : 0xffce49);
        } else if (material === 3) { // chips of dark stone
          this.cloud.place(u,v-.09*i,z,size*1.42,size,size,i%2 ? 0x342e49 : rgb);
        } else if (material === 4 || material === 5) { // bright, angular forks
          axis.set(u,v,z);
          this.lines.segment(from,axis,.057,rgb);
          this.lines.segment(axis,to,.057,white);
        } else {
          this.gems.place(u,v,z,size*.74,size*1.48,size, i%2 || material >= 6 ? rgb : white);
        }
      }
      from.copy(to);
    }
  }

  private impact(b: Burst, p: number) {
    const {x,y,z,kind,r,color: rgb} = b;
    const muzzle = kind === 'muzzle', ice = kind === 'ice', arrow = kind === 'arrow';
    if (!arrow && !muzzle) {
      const radius = r * (.2+.8*(1-(1-p)**3));
      const q = kind === 'stone' ? identity : rotation.setFromUnitVectors(up, axis.set(
        roadY(x-.5,z) - roadY(x+.5,z), 1, roadY(x,z-.5) - roadY(x,z+.5)).normalize());
      if (p < .62) this.rings.place(x,y,z,radius,1,radius,rgb,q);
      if (p < .32) this.rings.place(x,y+.02,z,radius*.78,1,radius*.78,white,q);
    }
    if (this.reduced) return;
    // A short bright centre, then a much slower outer wave of fragments.
    const radius = Math.min(1.1, r*(arrow ? .29 : .55))*Math.max(0,1-p*3.9);
    this.flare.place(x,y,z,radius,radius*1.2,radius,white);
    if (muzzle && p < .29) {
      const flick = 1 - p/.29;
      const dx = Math.sin(b.heading), dz = Math.cos(b.heading);
      const tip = .82 - flick*.48;
      this.gems.place(x+dx*tip,y+.49*tip,z+dz*tip,.41*flick,.41*flick,.94*flick,rgb,
        rotation.setFromUnitVectors(forward,direction.set(dx,.49,dz).normalize()));
    }
    const count = arrow ? 5 : muzzle ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const a = i*2.4 + x + z;
      const speed = .53 + .45*Math.sin(7.7*i)**2;
      const loose = .02 + speed*(1-(1-p)**3);
      const dx = Math.sin(a), dz = Math.cos(a);
      const rise = i % 3 === 0 ? 1.6 : .91;
      const h = rise*p*(1-p)*2.15;
      const dirX = muzzle ? .36*dx + Math.sin(b.heading) : dx;
      const dirZ = muzzle ? .36*dz + Math.cos(b.heading) : dz;
      const fx = x + r*dirX*loose, fy = y + r*(h+(muzzle ? loose*.42 : 0)), fz = z + r*dirZ*loose;
      if (ice && i%2===0) {
        const size = Math.sin(Math.PI*p)**.65;
        const height = size*(.54+.42*speed);
        this.gems.place(x+.68*r*dx,y+height*.5,z+.68*r*dz,.18*size,.18*size,height,rgb,
          rotation.setFromUnitVectors(forward,direction.set(.43*dx,1,.43*dz).normalize()));
      } else if (!arrow && i%3===0) {
        const size = Math.min(.64,r*.48)*Math.sin(Math.PI*(.12 + p*.88))**.84;
        this.cloud.place(fx,fy+p*.81,fz,size,size*.88,size, p<.24 ? rgb : kind==='stone' ? 0x8f7970 : 0xd8c6ab);
      } else {
        const size = (1-p) * (arrow ? .07 : .128);
        this.gems.place(fx,fy,fz,size,size,size*2.68,i%2 ? rgb : white,
          rotation.setFromUnitVectors(forward,direction.set(dirX,.8-1.19*p,dirZ).normalize()));
      }
    }
  }

  private lightning(arc: Arc, p: number) {
    const width = .134*(1-p**2), tick = this.reduced ? 0 : Math.floor(p*4);
    for (let i=1; i<arc.points.length; i++) {
      const a = arc.points[i-1], b = arc.points[i];
      const n = clamp(Math.round(a.distanceTo(b)*1.6),4,14);
      from.copy(a);
      for (let j=1; j<=n; j++) {
        to.lerpVectors(a,b,j/n);
        if (j!==n) {
          const seed = j*32.37 + tick*7 + i*4.52;
          to.x += .265*Math.sin(seed);
          to.y += .28*Math.cos(seed*3.95);
          to.z += .265*Math.sin(seed*2.52);
          if (!this.reduced && j % 4 === 2) {
            direction.set(.67*Math.cos(seed),.52,.72*Math.sin(seed)).add(to);
            this.lines.segment(to,direction,width*.43,arc.color);
          }
        }
        this.halos.segment(from,to,width*2.6,arc.color);
        this.lines.segment(from,to,width,0xfffcf4);
        from.copy(to);
      }
    }
  }
}
