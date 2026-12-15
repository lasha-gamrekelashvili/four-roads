import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENEMIES } from './config.ts';
import type { EnemyId } from './config.ts';
import { Kit, ball, box, cone, cyl } from './kit.ts';
import { gestures, regionalRaiders, type Piece } from './regional-raiders.ts';
import type { Enemy } from './sim.ts';
import { pulseTime, shieldFall } from './traits.ts';

const ink = 0x201b30, steel = 0x555471, gold = 0xffb634, ivory = 0xffedc2;
const gem = (r: number) => new THREE.OctahedronGeometry(r);
const sides = [-1, 1];

// Large blocks of faction colour stay visible from overhead, even from behind.
export function enemyGeometry(type: EnemyId): THREE.BufferGeometry {
  const k = new Kit();
  // One instanced draw per troop. Pack each hinge, stride and gesture on
  // the geometry so a moving hand keeps hold of everything it carries.
  const moving: THREE.BufferGeometry[] = [];
  const cloth = ENEMIES[type].color;
  const piece: Piece = (role, y, z, angle, color, ...parts) => {
    const group = new Kit();
    group.add(color === 'livery' ? cloth : color, ...parts);
    const geo = group.joined();
    const joint = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4);
    const code = gestures[role] + (color === 'livery' ? 32 : 0);
    for (let i = 0; i < joint.count; i++) joint.setXYZW(i, y, z, angle, code);
    geo.setAttribute('joint', joint);
    moving.push(geo);
  };
  function limb(y: number, z: number, angle: number, color: number, ...parts: THREE.BufferGeometry[]) {
    piece('march',y,z,angle,color,...parts);
  }
  const regional = regionalRaiders[type];
  if (regional) {
    regional(k,limb,cloth,piece);
  } else if (type === 'swarm') {
    // Jewel beetle with a split shell, little feet and luminous antennae.
    k.add(ink, ball(0.56).scale(1, 0.8, 1.25).translate(0, 0.46, 0),
      ball(0.36).translate(0, 0.46, 0.55));
    for (const s of sides) {
      k.add(cloth, ball(0.43).scale(0.78, 1, 1.48).translate(s * 0.26, 0.67, -0.08));
      k.add(0xffabcf, gem(0.16).translate(s * 0.28, 1.02, -0.03));
      k.add(ivory, ball(0.105).translate(s * 0.15, 0.56, 0.82));
      k.add(ink, cone(0.09, 0.48, 4).rotateZ(-s * 0.6).translate(s * 0.28, 0.89, 0.54));
      for (const z of [-0.36, 0, 0.36]) {
        limb(0.49, z, (z ? 0.55 : -0.55) * s, 0x53234a, box(0.14, 0.58, 0.15).rotateZ(s * 0.72).translate(s * 0.54, 0.28, z));
      }
    }
  } else if (type === 'runner') {
    // Fox with a swept tail, dark stockings and a red scarf.
    k.add(cloth, ball(0.46).scale(0.82, 0.88, 1.6).translate(0, 0.6, 0),
      ball(0.49).translate(0, 0.96, 0.54));
    limb(0.56, -0.39, 0.21, cloth,
      cyl(0.32, 0.09, 0.96, 6).rotateX(-0.89).translate(0, 0.83, -0.76));
    limb(0.56, -0.39, 0.21, ivory, cone(0.32, 0.48).rotateX(-0.89).translate(0, 1.283, -1.319));
    k.add(ivory,
      ball(0.29).scale(1.25, 0.7, 1).translate(0, 0.79, 0.87));
    k.add(ink, ball(0.12).translate(0, 0.87, 1.11));
    k.add(0xb92138, cyl(0.45, 0.42, 0.21).translate(0, 0.75, 0.32),
      box(0.24, 0.08, 0.94).rotateX(0.22).translate(0.14, 1.02, -0.2));
    for (const s of sides) {
      k.add(ink, cone(0.22, 0.58, 4).rotateZ(-s * 0.38).translate(s * 0.32, 1.35, 0.44),
        box(0.1, 0.13, 0.1).translate(s * 0.19, 1.05, 0.94));
      for (const z of [-0.38, 0.38]) limb(0.48, z, (z > 0 ? 0.87 : -0.87) * s, ink, cyl(0.12, 0.1, 0.46, 5).translate(s * 0.21, 0.25, z));
    }
  } else {
    const lord = type === 'boss', heavy = type !== 'grunt';
    const rim = lord ? gold : heavy ? 0xb0a4a0 : 0xff9a52;
    const width = heavy ? 0.55 : 0.38;
    const hood = lord ? 0x952694 : heavy ? 0xb22e50 : 0xf04430;
    k.add(ink, cyl(width, width * 0.91, 0.76).translate(0, 0.74, 0));
    k.add(cloth, cyl(width * 0.86, width * 1.23, 0.43).translate(0, 0.52, 0),
      box(width * 1.93, 0.92, 0.13).rotateX(0.36).translate(0, 0.72, -width));
    k.add(0x482438, cyl(width * 1.07, width * 1.1, 0.13).translate(0, 0.67, 0));
    k.add(gold, gem(0.14).translate(0, 0.69, width));
    k.add(hood, cyl(0.35, 0.46, 0.55).translate(0, 1.29, 0),
      cyl(0.18, 0.36, 0.14).translate(0, 1.63, 0));
    k.add(ink, box(0.56, 0.34, 0.21).translate(0, 1.27, 0.33));
    k.add(rim, cyl(0.39, 0.41, 0.085).translate(0, 1.47, 0));
    for (const s of sides) {
      limb(0.4, 0, s * 0.69, ink, box(0.26, 0.38, 0.36).translate(s * width * 0.55, 0.19, 0.05));
      limb(1, 0, -s * 0.64, ink,
        cyl(0.17, 0.15, 0.5, 6).translate(s * (width + 0.08), 0.74, 0.06));
      k.add(0xffed74, box(0.137, 0.075, 0.05).rotateZ(0.19 * s).translate(s * 0.135, 1.29, 0.44));
      k.add(heavy ? steel : cloth, ball(heavy ? 0.34 : 0.23).translate(s * width, 1, 0));
      limb(1, 0, -s * 0.64, rim, ball(heavy ? 0.23 : 0.16).translate(s * (width + 0.09), 0.62, 0.21));
      if (heavy) {
        k.add(ivory, cone(0.135, 0.56, 5).rotateZ(-s * 0.76).translate(s * 0.46, 1.62, 0));
        k.add(rim, gem(0.14).translate(s * 0.61, 1.25, 0.05));
      }
    }
    if (lord) {
      for (let i = 0; i < 6; i++) k.add(gold, cone(0.14, 0.47, 4).translate(0, 1.78, 0.31).rotateY(i * Math.PI / 3));
      k.add(0xff69c2, gem(0.19).translate(0, 1.81, 0));
    } else if (!heavy) {
      k.add(0x9c1d33, cone(0.24, 0.66, 5).rotateX(-1.17).translate(0, 1.59, -0.35));
    }
  }
  const body = k.joined();
  body.setAttribute('joint', new THREE.BufferAttribute(new Float32Array(body.attributes.position.count * 4), 4));
  return mergeGeometries([body, ...moving]);
}

// Keep poses with the creature, not its slot in the instanced mesh. Slots
// change on every kill. Freezing a unit now holds its actual stance.
const poses = new WeakMap<Enemy, {
  x: number; z: number; time: number; phase: number; walk: number;
  yaw: number; roll: number; lunge: number; motion: THREE.Vector4; gait: THREE.Vector4;
}>();
const smooth = THREE.MathUtils.smoothstep;
const pulse = (t: number, a: number, b: number, c: number) => smooth(t,a,b) - smooth(t,b,c);

export function poseRaider(mesh: THREE.InstancedMesh, i: number, e: Enemy, now: number,
  clash: number | undefined, scale: number, reduced: boolean) {
  const t = e.traits;
  const melee = clash !== undefined || e.bash;
  const cart = e.type === 'catapult';
  let anim = poses.get(e);
  const first = !anim;
  if (!anim) {
    anim = {
      x: e.x, z: e.z, time: now, phase: cart ? 0 : e.rank === undefined ? e.id*1.73 : e.lane + e.rank*.145,
      walk: melee ? 0 : 1, yaw: 0, roll: 0, lunge: 0, motion: new THREE.Vector4(), gait: new THREE.Vector4(),
    };
    poses.set(e,anim);
  }
  const dt = Math.max(0,now - anim.time);
  const travel = Math.hypot(e.x - anim.x, e.z - anim.z);
  anim.x = e.x; anim.z = e.z; anim.time = now;
  if (e.freeze <= 0 || reduced || first) {
    const quadruped = e.type === 'wolf' || e.type === 'ram' || e.type === 'rider' || e.type === 'mirage';
    const heavy = e.type === 'golem' || e.type === 'treant' || e.type === 'magma';
    const beetle = e.type === 'beetle';
    const springy = e.type === 'sprout' || e.type === 'emberling';
    // Measure the actual path, including the longer outside of a bend.
    const step = quadruped ? .83 : beetle ? .52 : .73;
    anim.phase += cart ? travel / (.36 * scale) : Math.PI * travel / (step * scale);
    anim.walk += (Number(!melee && e.pace > 0) - anim.walk) * (1 - Math.exp(-dt*16));
    const walk = reduced ? 0 : anim.walk;
    const stride = Math.sin(anim.phase)*walk, lift = Math.cos(anim.phase)*walk;
    const breath = reduced ? 0 : Math.sin(now*(heavy ? 2.1 : 3.55) + e.id*2.22);
    const recoil = reduced ? 0 : smooth(e.flash,0,.1);
    const release = t.pulse / pulseTime;
    const period = .66 + .17*ENEMIES[e.type].size;
    // Negative before contact, positive through follow-through and recovery.
    const hit = clash ?? ((now + e.id*.173) % period - period/2);
    const wind = melee && !reduced ? pulse(hit,-.325,-.133,-.025) : 0;
    const drive = melee && !reduced ? pulse(hit,-.128,0,.278) : 0;
    const follow = melee && !reduced ? pulse(hit,-.05,.076,.313) : 0;
    const strike = (drive - .31*wind) * (1-walk);
    const cast = e.type === 'ram' || e.type === 'sandrunner' ? 0 : t.charge;
    const bounce = springy ? .124 : quadruped ? .092 : beetle ? .028 : heavy ? .04 : .063;
    const hip = lift*lift*bounce + .011*breath - .042*wind + .018*drive;
    const pitch = .047*walk + .126*strike - .115*recoil - .04*wind + .014*breath;
    anim.yaw = .052*stride + .128*strike - .051*follow + .038*recoil;
    anim.roll = lift*(heavy ? .081 : quadruped ? .024 : .045) - .039*wind + .021*follow;
    anim.lunge = (clash !== undefined ? .197 : .445) * strike - .11 * recoil;
    anim.gait.set(lift,hip,pitch,recoil);
    let brace = reduced ? Number(melee) : 1 - walk;
    if (e.type === 'shieldbearer') brace = t.shield > 0 ? 1 : reduced ? 0 : t.clock / shieldFall;
    else if (e.type === 'ram') {
      brace = reduced ? 0 : t.charge;
      if (!reduced && e.bash && (t.charge || release)) anim.lunge = -.65*t.charge + .9*release;
    } else if (e.type !== 'pikeman') brace = reduced ? 0 : cast;
    anim.motion.set(stride,strike,brace,e.lane + (e.id%5)*.1);
    if (cart) {
      // The wheel angle accumulates only while moving. Release the stone
      // on the exact tick that the projectile appears in the simulation.
      const arm = 1.5*THREE.MathUtils.smootherstep(t.charge,.83,1) - .24*t.charge +
        (t.casts ? 1.26*smooth(release,0,.83) : 0);
      const load = !t.casts ? 1 : t.casts === 1 ? Math.min(1,t.charge*6) : 0;
      anim.motion.set(reduced ? 0 : anim.phase,reduced ? 0 : arm,load,e.lane);
      anim.yaw = anim.roll = 0;
      anim.lunge = t.aim && !reduced ? -.15*release : .15*strike;
      anim.gait.set(0,0,0,0);
    }
  }
  if (!mesh.geometry.attributes.gait)
    mesh.geometry.setAttribute('gait',new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*4),4));
  const { motion, gait } = anim;
  mesh.geometry.attributes.motion.setXYZW(i,motion.x,motion.y,motion.z,motion.w);
  mesh.geometry.attributes.gait.setXYZW(i,gait.x,gait.y,gait.z,gait.w);
  return anim;
}

function animate(vertex: string) {
  return 'attribute vec4 joint; attribute vec4 motion; attribute vec4 gait;\n' + vertex.replace('#include <begin_vertex>', `
    vec3 transformed = position;
    float a = joint.z * motion.x;
    float role = mod(joint.w,32.);
    float brace = 1. - min(1.,dot(vec2(motion.x,gait.x),vec2(motion.x,gait.x)));
    float follow = gait.y - .04 * gait.w;
    if (role == ${gestures.guard}.) {
      float fall = 1. - motion.z;
      transformed = mix(vec3(.368,.8,.47), transformed, motion.z);
      transformed.x += .42 * fall;
      transformed.z += .11 * motion.y + .13 * fall - .09 * gait.w;
      a += .9 * fall - .13 * gait.w + .095 * brace;
    } else if (role == ${gestures.blade}.) {
      a += 1.19 * motion.y - .18 * brace;
      transformed.x += .14 * motion.y;
    } else if (role == ${gestures.pike}.) {
      a += .83 * motion.z + .25 * motion.y;
      transformed.y += .281 * motion.y - .134 * motion.z;
    } else if (role == ${gestures.wheel}.) {
      a = motion.x;
    } else if (role == ${gestures.stone}. || role == ${gestures.sling}.) {
      if (role == ${gestures.stone}.) transformed = mix(vec3(0.,1.35,-.57), transformed, motion.z);
      a = motion.y;
    } else if (role == ${gestures.cloth}.) {
      a = joint.z * sin(motion.x) + .09 * gait.x + .15 * motion.y - .07 * gait.w;
    } else if (role == ${gestures.plume}.) {
      transformed.y = joint.x + (position.y - joint.x) * (.84 + fract(motion.w));
      a -= .12 * floor(motion.w) + .13 * motion.y - .11 * gait.x;
    } else if (role == ${gestures.fist}.) {
      a -= (joint.z > 0. ? 1.02 : .44) * motion.y + .19*brace + .88*motion.z;
    } else if (role == ${gestures.snout}.) {
      a = joint.z*gait.x + .25*motion.y + .32*motion.z - .11*gait.w;
      transformed.z += .13*motion.y;
    } else if (role == ${gestures.rider}.) {
      a = -.081*gait.x + .18*motion.y - .09*gait.w;
      transformed.y += .052*motion.x*motion.x;
    } else if (role == ${gestures.tail}.) {
      a = .11*gait.x - .18*motion.y;
      transformed.x += (joint.y - position.z)*(.22*motion.x + .08*brace);
    } else if (role == ${gestures.flame}.) {
      transformed.y += (position.y - joint.x)*follow*1.13;
      a += .16*gait.x - .27*motion.y;
    } else if (role == ${gestures.frond}.) {
      transformed.y += .25*gait.x*abs(position.x);
      a -= .31*motion.y;
    }
    if (role >= ${gestures.boot}. && role <= ${gestures.claw}.) {
      // A stance foot tracks back, flat on the road. On the return
      // the heel comes up first, then the toe tips up to land.
      float swing = max(0.,-joint.z*gait.x);
      float stride = motion.x*(.71 + .29*motion.x*motion.x);
      float span = role == ${gestures.claw}. ? .26 : joint.x > .5 ? .415 : .365;
      float lift = swing*swing * (span*.425);
      float toe = clamp((joint.x-position.y)/(joint.x-.136),0.,1.);
      if (role == ${gestures.boot}. || role == ${gestures.paw}.) {
        toe = 1.;
        transformed.y -= (position.z - joint.y)*swing*motion.x*joint.z*.345;
      }
      float reach = joint.z * (.091*brace - stride*span);
      // When the fore and hind paws gather, keep the toes apart.
      if (joint.x > .5 && reach*joint.y < 0.) reach *= .78;
      transformed.z += reach * toe;
      transformed.y += mix(gait.y,lift,toe);
    } else {
      mat2 rotation = mat2(cos(a), sin(a), -sin(a), cos(a));
      transformed.yz = joint.xy + rotation * (transformed.yz - joint.xy);
      if (role == ${gestures.guard}.) transformed.y -= .68 * (1. - motion.z) * (1. - motion.z);
      if (role == ${gestures.blade}.) transformed.z += .16 * motion.y;
      // Weight shifts over the hips, independently of the planted feet.
      transformed.y += gait.y - transformed.z*gait.z;
      transformed.z += (position.y - .41)*gait.z;
    }
  `);
}

export function raiderShadow() {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = shader => { shader.vertexShader = animate(shader.vertexShader); };
  return depth;
}

// Use instance colour as a status overlay so even dark armour flashes on hit.
export function raiderMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = animate(shader.vertexShader).replace('#include <color_vertex>', `
      vColor = vec4(color.rgb, 1.0);
      if (joint.w >= 32.) {
        // Snow blue, ember, saffron and fern. Preserve dark metal and
        // brass rims while the banner, plumes and shield show the road.
        vColor.rgb = motion.w < 1. ? vec3(.027,.31,.92) : motion.w < 2. ? vec3(.9,.044,.011)
                   : motion.w < 3. ? vec3(.94,.4,.014) : vec3(.06,.5,.11);
        vColor.rgb *= .88 + fract(motion.w)*.45;
      }
      #ifdef USE_INSTANCING_COLOR
        float strength = max(instanceColor.r, max(instanceColor.g, instanceColor.b));
        vColor.rgb = vColor.rgb * (1.0 - strength) + instanceColor;
      #endif
    `);
  };
  return mat;
}
