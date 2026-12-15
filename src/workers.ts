import * as T from 'three';
import { shape, box, cyl, ball, type Kit } from './kit.ts';
import type { Structure } from './realm.ts';
import type { Stop } from './streets.ts';
import { treeBase, stroke, felling } from './woodlot.ts';

const cut = 0xffcc79, jade = 0x218584, roof = 0xdb6344, gold = 0xffbe4e, wood = 0x96553c;
const linen = 0xffedc4, leather = 0x743f32, iron = 0x384461, straw = 0xffcf65;
const locals = [roof, 0x8863a9, 0x4e9196, 0xb64756];
const faces = [0xf5b478, 0xaf6848, 0xdc915d, 0xf8c190];
const hair = [0x704032, 0x3f2531, 0x502832, 0xb35630];

// The crown and the back of a worker are the most visible parts from the
// overhead camera. Keep the outfit and accessories on the existing torso mesh.
function outfit(k: Kit, role: number, style: number, cloth: number) {
  const skin = faces[style], locks = hair[style];
  const forester = role === 0, miner = role === 1, farmer = role === 2;
  const apron = farmer || (role === 3 && style === 2);
  const trim = forester ? gold : miner ? 0xf6a94a : farmer ? 0x609049 : linen;
  k.add(cloth, cyl(.154, .205, .337, 8).translate(0, .415, 0));
  k.add(trim, cyl(.204, .208, .034, 8).translate(0, .263, 0));
  k.add(leather, cyl(.196, .201, .068).translate(0, .369, 0));
  k.add(gold, box(.079, .054, .036).translate(0, .37, .193));
  if (apron) {
    k.add(linen, box(.224, .154, .057).translate(0, .307, .166),
      box(.149, .165, .055).translate(0, .457, .153));
    k.add(trim, box(.158, .066, .031).translate(0, .316, .196));
  }
  for (const side of [-1, 1]) {
    if (miner || apron) {
      const strap = miner ? 0xcc7c40 : linen;
      k.add(strap, box(.049,.199,.062).rotateZ(-side*.19).translate(.081*side,.474,.13),
        box(.048,.247,.058).rotateZ(-side*.67).translate(.042*side,.473,-.145));
      k.add(gold, box(.047,.04,.031).translate(side*.078,.477,.161));
    }
  }
  if (forester || (role === 3 && !apron)) {
    // Rolled cloth and a cross-body satchel.
    k.add(leather, box(.056,.306,.047).rotateZ(.78).translate(0,.474,.159),
      box(.204,.17,.106).rotateZ(.12).translate(-.038,.41,-.17));
    k.add(0xcc7942, box(.214,.091,.058).translate(-.038,.451,-.218));
    k.add(gold, box(.041,.042,.026).translate(-.038,.424,-.253));
    if (forester) k.add(cut, cyl(.049,.049,.255,7).rotateZ(1.57).translate(-.036,.528,-.181));
  }
  if (miner) k.add(leather, box(.143,.124,.095).translate(.088,.354,-.144));
  k.add(trim, cyl(.141,.185,.078).translate(0,.564,0));
  k.add(skin, ball(.205).scale(.98, 1.02, .98).translate(0,.741,.024));
  k.add(locks, ball(.211).scale(1,.95,.78).translate(0,.756,-.066));
  for (const side of [-1, 1]) {
    k.add(skin, ball(.055).translate(.176*side,.699,.008));
    k.add(0x39263a, box(.035,.055,.032).translate(.069*side,.722,.196));
    k.add(locks, ball(.077).scale(.69,1.17,.95).translate(.156*side,.785,.088));
  }
  if (style % 2) {
    k.add(locks, ball(.095).translate(0,.695,-.218), ball(.078).translate(0,.601,-.234));
    k.add(trim, cyl(.077,.068,.044).translate(0,.634,-.233));
  } else if (forester || miner) {
    k.add(locks, ball(.149).scale(1.04,.66,.755).translate(0,.623,.115));
  }
  k.add(skin, ball(.041).translate(0,.673,.216));
  if (forester) {
    // Knitted cap with a turned cuff and a folded crown.
    k.add(0xab3f30, cyl(.144,.223,.151).translate(0,.898,-.017),
      ball(.114).scale(1,.58,1.31).translate(-.041,.957,-.081));
    k.add(0xea6142, cyl(.232,.229,.087).translate(0,.836,-.008));
    k.add(linen, box(.075,.061,.019).rotateY(.72).translate(.151,.836,.154));
  } else if (miner) {
    // Ridged steel cap, short visor and a warm brass lamp.
    k.add(iron, cyl(.237,.251,.052).translate(0,.818,-.009));
    k.add(0x577093, cyl(.125,.226,.151).translate(0,.912,-.009));
    k.add(0xe09b45, box(.074,.066,.254).translate(0,.983,-.011),
      cyl(.088,.085,.101,9).rotateX(1.57).translate(0,.88,.201));
    k.glow(0xffed91, cyl(.071,.071,.021,8).rotateX(1.57).translate(0,.88,.257));
  } else if (farmer) {
    k.add(0xda883b, cyl(.298,.309,.032,10).translate(0,.825,-.013));
    k.add(straw, cyl(.181,.307,.073,10).translate(0,.866,-.013),
      cyl(.117,.174,.133,9).translate(0,.955,-.013));
    k.add(0x477f42, cyl(.155,.182,.058,9).translate(0,.923,-.013));
    k.add(0xfff3b9, ball(.048).translate(.158,.929,.052));
  } else if (style === 2) {
    k.add(linen, cyl(.197,.206,.096).translate(0,.85,0),
      ball(.146).translate(-.123,.942,0), ball(.165).translate(.096,.934,0), ball(.124).translate(0,1.014,0));
  } else if (style === 1) {
    k.add(cloth, ball(.236).scale(1,1,.81).translate(0,.766,-.071),
      cyl(.123,.222,.149).translate(0,.918,-.057));
    k.add(linen, box(.221,.051,.127).translate(0,.831,.11));
  } else {
    k.add(locks, ball(.206).scale(1.05,.65,1).translate(0,.83,0));
    k.add(cloth, cyl(.158,.22,.106).rotateZ(.19).translate(.02,.918,-.021));
    k.add(gold, ball(.049).translate(-.119,.922,.123));
  }
}

export function walker(role: number, index = 0) {
  const g = new T.Group();
  const style = (index + role) % 4;
  const cloth = [jade, 0x405f9b, 0xdf873b, locals[style]][role];
  const variant = role + '-' + style;
  g.add(shape('walker-' + variant, k => outfit(k, role, style, cloth)));
  for (const s of [-1, 1]) {
    const leg = shape('worker-leg', (k) => {
      k.add(0x574055, box(.119, .24, .14).translate(0, -.103, 0));
      k.add(0x55312e, box(.139, .116, .197).translate(0, -.221, .022));
      k.add(0x935439, box(.145,.043,.162).translate(0,-.159,0));
    });
    leg.position.set(.092 * s, .29, 0);
    g.add(leg);
  }
  const logCart = role === 0 && index === 0;
  const cargo = shape(logCart ? 'cart-logs' : 'load' + role, (k) => {
    if (logCart) {
      for (const [x, y, length] of [[-.122,-.154,.94],[.122,-.154,1],[0,.055,.88]]) {
        k.add(0xa15c36, cyl(.117,.117,length,9).rotateX(Math.PI/2).translate(x,y,0));
        for (const sign of [-1,1]) {
          const z = sign * length/2;
          k.add(cut, cyl(.098,.098,.013,9).rotateX(Math.PI/2).translate(x,y,z));
          k.add(0xd6924d, cyl(.047,.047,.018,8).rotateX(Math.PI/2).translate(x,y,z));
        }
      }
      for (const z of [-.23,.23]) {
        k.add(leather, cyl(.257,.257,.057,9).scale(1,.98,.98).rotateX(Math.PI/2).translate(0,-.076,z));
        k.add(gold, box(.072,.042,.061).translate(0,.179,z));
      }
    } else if (role === 0) {
      for (let j = 0; j < 3; j++)
        k.add(0xc4804b, cyl(.078, .078, .61).rotateZ(1.57).translate(0, -.11 + j * .14, 0));
    } else if (role === 1) {
      k.add(0x7a7892, ball(.174).translate(.084,-.024,-.044), ball(.137).translate(-.081,-.015,.116));
      k.add(0xc4bcd1, ball(.128).translate(-.121,.034,-.086));
      k.add(0xb1a8c5, ball(.095).translate(.09,.067,.112));
    } else {
      // A broad wicker trug with two stacked rows of orchard fruit.
      k.add(0xb26637, cyl(.258,.207,.172,9).scale(1,1,.73).translate(0,-.074,0));
      k.add(cut, cyl(.266,.266,.037,9).scale(1,1,.73).translate(0,.005,0),
        cyl(.234,.234,.023,9).scale(1,1,.73).translate(0,-.09,0));
      k.add(0xd74732, ball(.089).translate(-.114,.056,.025), ball(.092).translate(.123,.056,.021));
      k.add(gold, ball(.087).translate(.001,.094,-.053));
      k.add(0x7fa33d, ball(.069).scale(.56,1.15,.41).rotateZ(.61).translate(-.147,.141,.046),
        ball(.074).scale(.49,1.04,.56).rotateZ(-.62).translate(.159,.148,.028));
    }
  });
  cargo.position.set(0, .46, .295);
  cargo.visible = false;
  g.add(cargo);
  for (const s of [-1, 1]) {
    const arm = shape('worker-arm-' + variant, (k) => {
      k.add(cloth, cyl(.074,.068,.197,6).translate(0,-.059,0));
      k.add(role === 1 ? 0xdf9844 : linen, cyl(.084,.078,.061,6).translate(0,-.136,0));
      k.add(role < 2 ? 0x9e5634 : faces[style], cyl(.052,.052,.08,6).translate(0,-.201,0),
        ball(.075).translate(0,-.242,0));
    });
    arm.position.set(.19 * s, .53, 0);
    g.add(arm);
  }
  if (role === 0 || role === 1) {
    const tool = shape('work-tool-' + role, k => {
      k.add(wood, cyl(.039,.044,.675,6).rotateX(Math.PI/2).translate(0,0,.232));
      k.add(gold, cyl(.054,.054,.073,6).rotateX(Math.PI/2).translate(0,0,.401));
      k.add(iron, box(.112,.122,.131).translate(0,0,.504));
      if (role === 0) {
        k.add(0x90a4b3, cyl(.094,.149,.148,5).scale(.52,1,1).translate(0,-.104,.508));
        k.add(0xfff1ce, cyl(.154,.159,.045,5).scale(.42,1,1).translate(0,-.195,.508));
      } else {
        for (const side of [-1, 1]) {
          const turn = side < 0 ? Math.PI : 0;
          k.add(0xb5bdce, cyl(.053,.084,.137,5).rotateX(-.24).rotateZ(turn).translate(0,.108*side,.504));
          k.add(0xe4e8ff, cyl(.014,.054,.129,5).rotateX(-.49).rotateZ(turn).translate(0,.219*side,.457));
        }
      }
    });
    tool.visible = false;
    g.add(tool);
    const flecks = shape('work-flecks-'+role, k => {
      for(let i=0;i<5;i++) k.add(role ? 0xd0ccdc : cut,
        box(.07,.05,.064).rotateZ(i).translate(.18*Math.sin(i*5),.09*Math.cos(i),.12*Math.cos(i*4)));
    });
    flecks.visible = false;
    g.add(flecks);
  }
  if (role === 2) {
    const tools = new T.Group();
    const wheat = shape('handful-wheat', k => {
      for (const i of [-1, 0, 1]) {
        const a = i * .31;
        k.add(0xb68a37, cyl(.019,.022,.31,5).translate(0,.036,0).rotateZ(a));
        k.add(0xffdb6d, cyl(.025,.056,.157,5).translate(0,.225,0).rotateZ(a));
      }
      k.add(wood, cyl(.064,.06,.06,7));
    });
    const can = shape('watering-can', k => {
      k.add(0x328c97, cyl(.138,.16,.235,8));
      k.add(0xa4dfd8, cyl(.15,.15,.035,8).translate(0,.112,0),
        cyl(.044,.06,.29).rotateX(1.02).translate(0,.035,.211),
        cyl(.085,.04,.09).rotateX(1.02).translate(0,.124,.35));
      k.add(0x2b6067, new T.TorusGeometry(.124,.026,5,10).rotateY(Math.PI/2).translate(0,.122,0));
    });
    const water = shape('watering-drops', k => {
      for (let i = 0; i < 5; i++)
        k.add(0x99edff, ball(.035).scale(1,1.6,1).translate(.066*Math.sin(i*4),-.067*i,.03*i));
    });
    tools.add(wheat, can);
    tools.visible = water.visible = false;
    g.add(tools, water);
  }
  if (logCart || (role === 1 && index === 0)) {
    const axle = logCart ? .78 : .65;
    const cart = shape(logCart ? 'log-cart' : 'ore-cart', k => {
      for (const s of [-1,1])
        k.add(wood,box(.065,.071,.6).rotateX(.15).translate(s*.21,.37,.31));
      if (logCart) {
        k.add(wood,box(.59,.115,.83).translate(0,.22,axle));
        for (const x of [-.27,.27]) for (const z of [.52,1.04]) {
          k.add(0xd88f4b,box(.065,.39,.08).translate(x,.44,z));
          k.add(jade,box(.075,.09,.09).translate(x,.58,z));
        }
      } else {
        k.add(leather,box(.58,.078,.64).translate(0,.221,.65));
        for (const s of [-1,1]) {
          k.add(wood,box(.072,.268,.66).translate(s*.25,.34,.65));
          k.add(iron,box(.096,.057,.68).translate(s*.26,.48,.65));
        }
        for (const z of [.344,.956]) {
          k.add(0xc78349,box(.517,.25,.062).translate(0,.345,z));
          k.add(iron,box(.625,.058,.08).translate(0,.264,z));
          k.add(iron,box(.625,.058,.08).translate(0,.48,z));
          k.add(gold,box(.647,.054,.074).translate(0,.424,z));
        }
      }
    });
    for (const side of [-1,1]) {
      const wheel = shape('cart-wheel', k => {
        k.add(iron,new T.TorusGeometry(.142,.031,5,10).rotateY(Math.PI/2));
        for (let i = 0; i < 3; i++) k.add(cut, box(.047,.286,.031).rotateX(i*Math.PI/3));
        k.add(wood, cyl(.068,.068,.113,8).rotateZ(1.57));
        k.add(gold, cyl(.038,.038,.134,6).rotateZ(1.57));
      });
      wheel.position.set(.315*side,.17,axle);
      cart.add(wheel);
    }
    cart.visible = false;
    cargo.position.set(0,.55,axle);
    g.add(cart);
  }
  return g;
}

export type Walker = {
  model: T.Group; path: Stop[]; offset: number; role: number; index: number;
  yard?: Structure; trail?: Stop[];
  departure?: { trip: Haul; position: T.Vector3; yaw: number };
  stride?: number; passing?: number;
};
const smooth = T.MathUtils.smootherstep;

// Keep shoulders and hands with the torso as it bends from the waist.
function lean(model: T.Group, angle: number) {
  const [body,,,, armL, armR] = model.children;
  body.rotation.x = angle;
  body.position.z = -.26 * Math.sin(angle);
  armL.position.z = armR.position.z = .27 * Math.sin(angle);
  armL.rotation.y = armR.rotation.y = 0;
}

function work(w: Walker, time: number, x: number, y: number, z: number, heading: number) {
  const [, left, right, cargo, armL, armR, tool, flecks, cart] = w.model.children;
  const beat = stroke(time + w.index * .32);
  const age = ((time + w.index * .32) % 1.16 - .53) / .4;
  w.model.position.set(x,y,z);
  w.model.rotation.y = heading;
  cargo.visible = false;
  if (cart) cart.visible = false;
  lean(w.model, -.075 + beat*.32);
  left.rotation.x = .26;
  right.rotation.x = -.23;
  const swing = -2.38 + beat*1.11;
  armL.position.z = armR.position.z = armL.position.z + .065 * (1-beat);
  armL.rotation.set(swing, .58, 0, 'YXZ');
  armR.rotation.set(swing, -.58, 0, 'YXZ');
  tool.visible = true;
  tool.position.set(0,.53 - .242*Math.cos(swing),armL.position.z - .202*Math.sin(swing));
  tool.rotation.x = -1.24 + 1.48*beat;
  flecks.visible = age >= 0 && age < 1;
  if (flecks.visible) {
    flecks.position.set(.09 + age*.27, .37 + .39*Math.sin(age*Math.PI), .7 - age*.4);
    flecks.scale.setScalar(1-age);
    flecks.rotation.x = age*3;
  }
}

// Speeds are measured along the route. Allow extra time on long stairs so
// steep routes don't lift the cart several levels in a single walking step.
const lengths = new WeakMap<Stop[], number[]>();
function distances(path: Stop[]) {
  const saved = lengths.get(path);
  if (saved) return saved;
  const route = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    route.push(route[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  lengths.set(path, route);
  return route;
}

const loadedSpeed = 1.46, returnSpeed = 1.8;
const pickup = .65, unload = .94, settle = .69, ramp = .24;
function distanceAt(t: number, duration: number, speed: number) {
  t = T.MathUtils.clamp(t, 0, duration);
  const edge = Math.min(t, duration - t);
  const nearEnd = speed * (edge < ramp ? edge * edge / (2 * ramp) : edge - ramp / 2);
  return t < duration / 2 ? nearEnd : speed * (duration - ramp) - nearEnd;
}

export function startHaul(start: number, outbound: Stop[], home: Stop[]) {
  const outTime = distances(outbound).at(-1)! / loadedSpeed + ramp;
  const homeTime = distances(home).at(-1)! / returnSpeed + ramp;
  const arrive = start + pickup + outTime;
  const finish = arrive + unload + homeTime + settle;
  return { start, outbound, home, outTime, homeTime, arrive, finish };
}
export type Haul = ReturnType<typeof startHaul>;

function joinPose(model: T.Group, position: T.Vector3, yaw: number, t: number) {
  model.position.lerp(position, 1 - t);
  const angle = model.rotation.y - yaw;
  model.rotation.y = yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * t;
  const walk = Math.sin(t * Math.PI * 3) * .49;
  model.children[1].rotation.x = walk;
  model.children[2].rotation.x = -walk;
  model.position.y += .051 * Math.abs(walk);
}

function deliver(w: Walker, time: number, haul: Haul, progress: number) {
  const { outbound, home, outTime, homeTime } = haul, { model } = w;
  const elapsed = time - haul.start, back = time - haul.arrive - unload;
  if (back >= homeTime) {
    if (!w.departure) w.departure = { trip: haul, position: model.position.clone(), yaw: model.rotation.y };
    atWork(w, time, progress);
    joinPose(model, w.departure.position, w.departure.yaw, T.MathUtils.smoothstep(back - homeTime, 0, settle));
  } else if (back >= 0) {
    const d = distanceAt(homeTime - back, homeTime, returnSpeed);
    travel(w, home, d, true, false, 0, distances(outbound).at(-1)! + distances(home).at(-1)! - d);
  } else {
    if (elapsed < pickup && !w.departure)
      w.departure = { trip: haul, position: model.position.clone(), yaw: model.rotation.y };
    const rest = Math.max(0, (time - haul.arrive) / unload);
    const lift = smooth(elapsed, .092, pickup) * (1 - smooth(rest, .22, .49));
    travel(w, outbound, distanceAt(elapsed - pickup, outTime, loadedSpeed), false, true, rest);
    const cargo = model.children[3];
    cargo.scale.setScalar(Math.sqrt(lift));
    cargo.position.y -= (1 - lift) * (w.role === 2 ? .095 : .23);
    if (elapsed < pickup && w.departure) {
      if (model.position.distanceToSquared(w.departure.position) < 5)
        joinPose(model, w.departure.position, w.departure.yaw, T.MathUtils.smoothstep(elapsed, 0, pickup));
    } else w.departure = undefined;
  }
}

function logging(w: Walker, time: number, progress: number) {
  const yard = w.yard!, job = yard.logging!;
  const cart = w.model.children[8];
  if (cart) cart.visible = false;
  if (job.plantedAge !== undefined) {
    const door = w.path[0];
    // Keep the path clear while a grove regrows. One pair waits by the hut.
    const side = w.index % 2 ? 1 : -1;
    const t = time * 1.52 + w.offset * 6.27;
    w.model.position.set(door.x + side * .69, door.y + .067, door.z - .058);
    w.model.rotation.y = -side * 1.22 + .16 * Math.sin(t * .41);
    const [,left,right,cargo,armL,armR,tool,flecks] = w.model.children;
    tool.visible = flecks.visible = cargo.visible = false;
    left.rotation.x = right.rotation.x = armL.rotation.x = armR.rotation.x = 0;
    lean(w.model, .042 * Math.sin(t));
    armR.rotation.x = -.82 * Math.max(0, Math.sin(t * .65)) ** 4;
    return;
  }
  const planted = job.tree === yard.site;
  const tree = treeBase(job.tree, planted);
  const access = w.trail?.[0] ?? w.path[0];
  const side = access.x < tree.x ? -1 : 1;
  // Give the courier the side closest to the hauling trail.
  const slot = planted || access.x !== tree.x ? w.index
    : access.z < tree.z ? [3, 1, 2, 0][w.index] : [2, 1, 0, 3][w.index];
  const angle = planted ? [.76, .05, 1.57, 2.31][slot]
    : [1.21, -1.21, .18, -2.25][slot] * side;
  const fall = felling(yard, progress);
  const y = tree.y + .045;
  if (!fall) {
    work(w, time, tree.x + Math.sin(angle)*.79, y, tree.z + Math.cos(angle)*.79, angle+Math.PI);
    return;
  }

  // Step clear, then work from both sides of the pile. Only the perk
  // selection sends the crew onto the trail.
  const [, left, right, bundle, armL, armR, tool, flecks] = w.model.children;
  const settle = smooth(fall, .62, 1);
  const radius = .79 + .32 * smooth(fall, 0, .38);
  const dx = planted ? Math.sin(angle)*.91 : [.95, -.89, .12, -.96][slot] * side;
  const dz = planted ? Math.cos(angle)*.91 : [-.52, .2, .89, -.97][slot];
  const x = tree.x + T.MathUtils.lerp(Math.sin(angle)*radius, dx, settle);
  const z = tree.z + T.MathUtils.lerp(Math.cos(angle)*radius, dz, settle);
  const splitting = !w.index || slot === 0 || slot === 3;
  const facing = planted ? angle + Math.PI : Math.atan2(-dx, slot === 0 || slot === 3 ? 0 : -dz);
  if (fall < 1) {
    const turn = facing - (angle + Math.PI);
    w.model.position.set(x,y,z);
    w.model.rotation.y = angle + Math.PI + Math.atan2(Math.sin(turn), Math.cos(turn))*settle;
    tool.visible = flecks.visible = bundle.visible = false;
    lean(w.model, -.13 * Math.sin(Math.PI*fall));
    left.rotation.x = Math.sin(fall*Math.PI*4)*.45;
    right.rotation.x = -left.rotation.x;
    armL.rotation.x = -.24 - left.rotation.x;
    armR.rotation.x = -.24 + left.rotation.x;
    return;
  }
  if (splitting) {
    work(w, time, x, y, z, facing);
    return;
  }

  // Lift loose wood, turn and set it down, with different timing for each hand.
  const t = (time + w.offset * 3.6) % 3.6;
  const lift = smooth(t,.53,1.14) - smooth(t,1.81,2.41);
  const turn = smooth(t,1,1.86) - smooth(t,2.53,3.53);
  const bend = smooth(t,0,.5) - smooth(t,.56,1.18) + smooth(t,1.78,2.32) - smooth(t,2.42,2.97);
  w.model.position.set(x,y,z);
  w.model.rotation.y = facing + (turn - .5) * .98;
  lean(w.model, .06 + bend*.57);
  left.rotation.x = .16 + .15*Math.sin(turn*Math.PI*2);
  right.rotation.x = -left.rotation.x;
  armL.rotation.x = armR.rotation.x = -.19 - .62*bend - 1.05*lift;
  tool.visible = flecks.visible = false;
  bundle.visible = t > .52 && t < 2.38;
  bundle.position.set(0, .25 + .23*lift, .31 + .16*bend);
}

// The two front pickers tend separate halves of the row. Extra hands
// work the side fences, leaving the middle of the path open.
function tendField(w: Walker, time: number) {
  const { model, index, offset } = w;
  const [, left, right, basket, armL, armR, tools, water] = model.children;
  const [wheat, can] = tools.children;
  const door = w.path[0];
  const flank = index >= 2;
  const side = index % 2 ? 1 : -1;
  const cycle = (time * (1 + index * .045) + offset * 8.4) % 8.4;
  const t = cycle % 4.2;
  const direction = cycle < 4.2 ? 1 : -1;
  const watering = direction === side;
  const step = smooth(t,.08,1.26);
  const distance = (step - .5) * direction;
  const walking = smooth(t,0,.33) - smooth(t,.98,1.37);
  const stride = Math.sin(step * Math.PI * 4) * walking;
  const reach = smooth(t,1.45,2.12) - smooth(t,2.75,3.51);
  const lift = smooth(t,2.22,2.87) - smooth(t,3.32,3.84);
  const x = flank ? side * 1.25 : side * (.687 + .54 * distance);
  const z = flank ? -1.22 + .45 * distance + side * .28 : -.105;
  const facing = flank ? -side * Math.PI/2 : Math.PI;
  const turn = direction * side * (flank ? 1 : -1);
  model.position.set(door.x + x, door.y + (flank ? .046 : .1) + .042 * Math.abs(stride), door.z + z);
  model.rotation.y = facing + turn * walking * 1.54 + .16 * Math.sin(t*2) * reach;
  lean(model, .055 + reach * (watering ? .32 : .53) + .024 * Math.sin(3*t));
  left.rotation.x = .61*stride + .18*reach;
  right.rotation.x = -left.rotation.x;
  armL.rotation.x = -.2 - .4*stride - reach*.75 - lift*.78;
  armR.rotation.x = -.2 + .4*stride - reach*1.08 - lift*.72;
  basket.visible = false;
  tools.visible = true;
  wheat.visible = !watering && lift > .01;
  can.visible = watering && t > 1.25 && t < 3.89;
  water.visible = watering && reach > .42;
  if (watering) {
    const pour = smooth(t,1.65,2.1) - smooth(t,2.81,3.32);
    tools.scale.setScalar(smooth(t,1.25,1.63) - smooth(t,3.41,3.89));
    tools.position.set(.055,.36 + .126*reach,.225 + .221*reach);
    tools.rotation.x = .08 + .8*pour;
    const sin = Math.sin(tools.rotation.x), cos = Math.cos(tools.rotation.x);
    water.position.set(.055, tools.position.y + .124*cos - .35*sin - (time*1.7 % .089),
      tools.position.z + .124*sin + .35*cos);
    water.scale.setScalar(pour);
  } else {
    tools.scale.setScalar(Math.sqrt(lift));
    tools.position.set(.105,.37 + .173*lift,.32 + .22*reach);
    tools.rotation.x = .83 * reach - .21 * lift;
  }
}

function mineStone(w: Walker, time: number) {
  const { index, model, offset } = w;
  const door = w.path[0];
  const side = index % 2 ? 1 : -1;
  const flank = index >= 2;
  const x = side * (flank ? 1.28 : .81);
  const z = flank ? -1.55 + side*.24 : -.035;
  const heading = flank ? -side*1.59 : Math.PI + side*.14;
  const clock = time * (1 + index*.041) + offset*4.64;
  work(w, clock, door.x + x, door.y + (flank ? .055 : .11), door.z + z, heading);
  if (index !== 0) return;

  // The lead miner turns to stack stone in the one cart the whole crew uses.
  const [, left, right, ore, armL, armR, tool, chips, cart] = model.children;
  const t = clock % 5.16;
  const load = smooth(t,3.3,3.97) - smooth(t,4.4,5.13);
  if (load > 0) {
    model.rotation.y = heading - 1.44 * load;
    tool.visible = chips.visible = false;
    const bend = smooth(t,3.22,3.44) - smooth(t,3.44,3.86);
    lean(model,.42*bend + .13*load);
    left.rotation.x = .21*Math.sin(load*Math.PI*2);
    right.rotation.x = -left.rotation.x;
    armL.rotation.x = armR.rotation.x = -1.32 + .62*bend;
    ore.visible = t > 3.43 && t < 4.23;
    ore.position.set(0,.46 - .19*bend + .13*load,.31 + .12*load);
  }
  // Counter-rotate the cart so it stays parked when the miner turns.
  const yaw = model.rotation.y, size = model.scale.x;
  cart.visible = true;
  cart.rotation.y = Math.PI/2 - yaw;
  cart.position.set((-x/size - .65)*Math.cos(yaw), 0, (-x/size - .65)*Math.sin(yaw));
}

function atWork(w: Walker, time: number, progress: number) {
  if (w.role === 0 && w.yard?.logging) return logging(w,time,progress);
  if (w.role === 1) return mineStone(w,time);
  if (w.role === 2) return tendField(w,time);
  // Casual strolls are a little slower than a delivery and slightly out of step.
  const length = distances(w.path).at(-1)!;
  const pace = 1.13 + .047 * (w.index % 4);
  const out = length / pace + ramp, back = length / (pace + .08) + ramp, pause = 1.06;
  const cycle = out + back + 2 * pause;
  const t = (time + w.offset * cycle) % cycle;
  const returning = t >= out + pause;
  const d = returning ? distanceAt(out + pause + back - t, back, pace + .08) : distanceAt(t, out, pace);
  const rest = returning ? Math.max(0, (t - out - pause - back) / pause) : Math.max(0, (t - out) / pause);
  travel(w, w.path, d, returning, false, rest);
}

export function moveWorker(w: Walker, time: number, progress: number, haul?: Haul) {
  const [, left, right, cargo,,,,, cart] = w.model.children;
  w.stride = 0;
  left.position.y = right.position.y = .29;
  cargo.rotation.x = 0;
  cargo.scale.setScalar(1);
  if (cart) cart.rotation.x = 0;
  if (w.departure?.trip !== haul) w.departure = undefined;
  // After felling, the next job can already point to another grove. Keep a
  // queued courier with the previous load until their departure slot opens.
  const felled = w.yard?.lastCut !== undefined && w.yard.lastCut !== w.yard.logging?.tree;
  if (haul && w.index === 0 && (time >= haul.start || felled) && time < haul.finish)
    return deliver(w, time, haul, progress);
  atWork(w, time, progress);
}

function travel(w: Walker, path: Stop[], d: number, returning: boolean, carrying: boolean, rest: number, rolled = d) {
  const { model } = w;
  const route = distances(path), length = route.at(-1)!;
  let j = 0, hi = route.length - 1;
  while (hi - j > 1) {
    const mid = (hi + j) >> 1;
    if (route[mid] > d) hi = mid;
    else j = mid;
  }
  const u = T.MathUtils.clamp((d - route[j]) / (route[j + 1] - route[j]), 0, 1);
  const a = path[j], b = path[j + 1];
  const dx = b.x - a.x, dz = b.z - a.z;
  const turn = smooth(rest, .34, .98);
  const lane = a.water || b.water ? .044 : w.role < 2 ? .104 : .181;
  const stride = lane * (returning ? -1 : 1) * (1 - 2 * turn);
  const gait = Math.min(1, d * 3, (length - d) * 3);
  w.stride = a.water || b.water ? 0 : gait;
  const beat = Math.sin(d * 6.56) * gait;
  const lift = Math.cos(d * 6.56) * gait * (returning ? -1 : 1);
  const bend = w.role < 3 ? Math.sin(Math.PI * smooth(rest, 0, .65)) : 0;
  const rise = Math.abs(a.y - b.y) > 1.8 ? T.MathUtils.clamp(u * 2 - (a.y > b.y ? 1 : 0), 0, 1) : u;
  // Round each bend with the same quadratic curve for position and heading.
  const prev = path[Math.max(0, j - 1)], next = path[Math.min(path.length - 1, j + 2)];
  const lead = next === b ? 0 : Math.max(0, (u - .57) / .86);
  const trail = prev === a ? 0 : Math.max(0, (.43 - u) / .86);
  const hx = dx * (1 - lead - trail) + (next.x - b.x) * lead + (a.x - prev.x) * trail;
  const hz = dz * (1 - lead - trail) + (next.z - b.z) * lead + (a.z - prev.z) * trail;
  const heading = Math.atan2(hx, hz);
  const bendIn = .43 * trail * trail, bendOut = .43 * lead * lead;
  const sway = stride + .018 * beat, bob = .032 * beat * beat - .04 * bend;
  model.rotation.y = heading + Math.PI * (turn + Number(returning));
  model.position.set(
    a.x + u * dx + sway * Math.cos(heading) + (prev.x - a.x + dx) * bendIn + (next.x - b.x - dx) * bendOut,
    a.y + (b.y - a.y) * rise + .093 + bob,
    a.z + u * dz - sway * Math.sin(heading) + (prev.z - a.z + dz) * bendIn + (next.z - b.z - dz) * bendOut,
  );
  const [, left, right, load, armL, armR, tool, flecks, cart] = model.children;
  if (tool) tool.visible = flecks.visible = false;
  lean(model, bend * .39 + (carrying && rest < .48 ? .103 : .035) + .025 * lift);
  left.rotation.x = beat * .62;
  right.rotation.x = -left.rotation.x;
  left.position.y += .062 * Math.max(0, lift);
  right.position.y += .062 * Math.max(0, -lift);
  load.visible = carrying && rest < .49;
  if (cart) {
    cart.visible = true;
    cart.rotation.y = 0;
    const incline = (b.y - a.y) * (1 - lead - trail) + (a.y - prev.y) * trail + (next.y - b.y) * lead;
    const pitch = T.MathUtils.clamp(-Math.atan(incline) * (returning ? -1 : 1), -.54, .54) * gait;
    cart.rotation.x = load.rotation.x = pitch;
    cart.position.set(0, -bob / model.scale.x, 0);
    load.position.set(0,.55,cart.children[0].position.z).applyQuaternion(cart.quaternion).add(cart.position);
    for (const wheel of cart.children) wheel.rotation.x = rolled / (.17 * model.scale.x);
    armL.rotation.x = armR.rotation.x = -.994 - pitch * .28;
    return;
  }
  load.position.set(0, .46 - .16 * bend, .295);
  armL.rotation.x = load.visible ? -1.27 + .59 * bend : -beat * .48;
  armR.rotation.x = load.visible ? armL.rotation.x : -armL.rotation.x;
}

// Sidestep on a shared path. Compare the original positions before applying
// the offsets, so two approaching carts give each other equal space.
export function passWorkers(people: Walker[], dt: number) {
  const blend = 1 - Math.exp(-Math.max(0, dt) * 9);
  const step = Math.max(0, dt) * 1.05;
  for (const w of people) {
    if (!w.stride || !w.model.visible) { w.passing = 0; continue; }
    const { position, rotation } = w.model;
    const sin = Math.sin(rotation.y), cos = Math.cos(rotation.y);
    let shift = 0;
    for (const other of people) {
      if (w === other || !other.model.visible) continue;
      const p = other.model.position;
      const x = p.x - position.x, z = p.z - position.z;
      if (x*x + z*z > 2.56 || Math.abs(p.y - position.y) > .66) continue;
      const side = x*cos - z*sin;
      const approach = 1 - smooth(Math.abs(x*sin + z*cos), .42, 1.54);
      const room = Math.max(0, .65 - Math.abs(side)) * approach * (other.stride ? .5 : 1);
      if (room > Math.abs(shift)) shift = side > .01 ? -room : room;
    }
    const move = w.passing ?? 0;
    w.passing = move + T.MathUtils.clamp((T.MathUtils.clamp(shift, -.35, .28) - move) * blend, -step, step);
  }
  for (const w of people) {
    if (!w.passing || !w.stride) continue;
    const { position, rotation } = w.model;
    position.x += Math.cos(rotation.y) * w.passing * w.stride;
    position.z -= Math.sin(rotation.y) * w.passing * w.stride;
  }
}
