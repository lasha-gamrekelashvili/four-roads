import * as T from 'three';
import { ball, box, cone, cyl, shape, type Kit } from './kit.ts';
import { winter } from './season.ts';
import { SITES } from './map.ts';
import { noise } from './world.ts';

const timber = 0x764137, oak = 0xad6841, cream = 0xffe7bf, honey = 0xffc35c;
const teal = 0x227570, brass = 0xf6b54a, brick = 0xb3563d, slate = 0x514051;
const halfTurn = Math.PI, quarterTurn = Math.PI / 2;

// The same pitched roof fits a little porch, a dormer or the whole house.
// Its ridge runs towards the street unless turned across the plot.
function gable(k: Kit, x: number, y: number, z: number, span: number, rise: number,
  depth: number, turn = 0, courses = 3) {
  const put = (g: T.BufferGeometry) => g.rotateY(turn).translate(x, y, z);
  const pitch = Math.atan2(rise, span), length = Math.hypot(span, rise);
  const trim = courses === 2 ? .065 : .1;
  k.add(cream, put(cyl(1, 1, depth, 3).rotateX(-quarterTurn)
    .scale(span * 2 / Math.sqrt(3), rise / 1.5, 1).translate(0, rise / 3, 0)));
  for (const s of [-1, 1]) {
    const slope = (g: T.BufferGeometry) => put(g.rotateZ(-s * pitch).translate(0, rise, 0));
    k.add(timber, slope(box(length + trim * 2, trim, depth + trim * 3)
      .translate(s * (length / 2 + trim * .6), 0, 0)));
    for (let i = 0; i < courses; i++) {
      const tile = length / courses;
      const tint = [0xe4744c, 0xd75a3d, 0xcb5035, 0xbd452e][i];
      k.add(winter && i === 0 ? 0xedf7ff : tint, slope(box(tile + trim * 1.65, trim, depth + trim * 2.5)
        .translate(s * ((i + .5) * tile + trim * .48), trim * (1.45 - i * .16), 0)));
    }
  }
  k.add(winter ? 0xe4f6ff : 0xfa9561, put(cyl(trim * 1.11, trim * 1.11, depth + trim * 3.3)
    .rotateX(quarterTurn).translate(0, rise + trim * 1.54, 0)));
}

function windowPane(k: Kit, x: number, y: number, z: number, turn = 0, shutters = false) {
  const put = (g: T.BufferGeometry) => g.rotateY(turn).translate(x, y, z);
  k.add(timber, put(box(.51, .56, .09)));
  k.glow(honey, put(box(.39, .42, .045).translate(0, 0, .05)));
  k.add(oak, put(box(.046, .44, .055).translate(0, 0, .065)),
    put(box(.41, .045, .055).translate(0, .025, .066)),
    put(box(.59, .08, .17).translate(0, -.29, .04)));
  if (shutters) for (const s of [-1, 1])
    k.add(teal, put(box(.14, .5, .07).translate(.33 * s, 0, .018)));
}

function flowers(k: Kit, x: number, y: number, z: number, facing = 1) {
  k.add(oak, box(.81, .19, .26).translate(x, y, z));
  k.add(timber, box(.85, .058, .29).translate(x, y + .07, z));
  for (const s of [-1, 0, 1]) {
    k.add(0x6a993d, ball(.175).scale(1, .84, 1).translate(x + s * .25, y + .17, z));
    k.add(s === 0 ? 0xffcc4a : 0xfc635d, ball(.097).translate(x + s * .25, y + .27 - .04 * s, z + facing * .07));
  }
}

function entrance(k: Kit, porch: boolean) {
  const x = -.43;
  k.add(0xd5b099, box(.84, .15, .65).translate(x, .085, .93));
  k.add(0xffddb4, box(.77, .11, .44).translate(x, .19, .81));
  for (const [r, z, color] of [[.334, .633, timber], [.264, .697, teal]]) {
    k.add(color, box(2 * r, .61, .085).translate(x, .53, z),
      cyl(r, r, .085, 12).rotateX(quarterTurn).translate(x, .835, z));
  }
  k.add(brass, ball(.056).translate(x + .155, .56, .77));
  k.glow(honey, box(.15, .15, .035).rotateZ(Math.PI / 4).translate(x, .887, .747));
  if (porch) {
    for (const s of [-1, 1]) k.add(oak, box(.082, 1.18, .09).translate(x + s * .43, .63, 1.01));
    k.add(timber, box(1.04, .12, .58).rotateX(.29).translate(x, 1.29, .86));
    k.add(teal, box(1.09, .089, .62).rotateX(.29).translate(x, 1.38, .86));
  }
  const lampZ = porch ? 1.125 : .762;
  k.add(timber, box(.19, .078, .23).translate(.016, 1.07, lampZ - .04));
  k.glow(0xffcb65, box(.135, .19, .14).translate(.016, .948, lampZ));
  k.add(brass, box(.17, .049, .17).translate(.016, .836, lampZ));
}

function woodpile(k: Kit) {
  k.add(timber, box(.97, .125, .34).translate(.46, .182, -1.12));
  k.add(teal, box(1.03, .115, .38).rotateX(-.32).translate(.46, .896, -1.13));
  for (const x of [.006, .914]) k.add(oak, box(.083, .723, .1).translate(x, .515, -1.137));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4 - row; col++) {
    const x = .16 + .1 * row + .2 * col, y = .346 + row * .179;
    k.add(timber, cyl(.102, .102, .28).rotateX(quarterTurn).translate(x, y, -1.131));
    k.add(0xefb674, cyl(.073, .073, .02).rotateX(quarterTurn).translate(x, y, -1.273));
  }
}

export function cottage(level: number) {
  const loft = level === 2, upper = level === 3;
  const w = upper ? 2.18 : loft ? 2.06 : 1.86;
  const eaves = upper ? 2.3 : loft ? 1.55 : 1.34;
  const stackX = upper ? .69 : -.65, stackZ = level === 1 ? -.61 : .075;
  const cap = upper ? 3.64 : loft ? 2.78 : 2.21;
  const house = shape('cottage-' + level, k => {
    k.surface('stone', 0xc4a396, box(w + .13, .28, 1.73).translate(0, .14, -.2));
    k.add(cream, box(w, eaves - .19, 1.6).translate(0, (eaves + .19) / 2, -.2));
    for (const side of [-1, 1]) {
      for (const z of [-.98, .58])
        k.surface('oak', timber, box(.127, eaves, .127).translate(side * (w / 2 - .025), eaves / 2, z));
      windowPane(k, side * w / 2, .8, -.2, side * quarterTurn, true);
      if (upper) windowPane(k, side * w / 2, 1.86, -.2, side * quarterTurn);
      windowPane(k, side * .46, upper ? 1.85 : .8, -1, halfTurn, loft || upper);
    }
    k.add(timber, box(w + .15, .14, 1.75).translate(0, eaves - .025, -.2));
    entrance(k, loft);
    windowPane(k, .48, .85, .61, 0, loft || upper);
    flowers(k, .48, .3, .841);
    if (level === 1) {
      gable(k, 0, eaves, -.2, w / 2, .78, 1.6);
      for (const s of [-1, 1]) {
        k.add(timber, cyl(.193, .193, .084, 10).rotateX(quarterTurn).translate(0, 1.67, -.2 + s * .81));
        k.glow(honey, cyl(.126, .126, .09, 10).rotateX(quarterTurn).translate(0, 1.67, -.2 + s * .825));
      }
    } else {
      gable(k, 0, eaves, -.2, .8, loft ? .88 : .98, w, quarterTurn, 4);
      // A single dormer grows into a projecting gable above the balcony.
      const x = loft ? .41 : -.34, span = loft ? .39 : .6;
      k.add(cream, box(span * 2, .6, .84).translate(x, eaves + .24, .288));
      gable(k, x, eaves + .54, .288, span, loft ? .38 : .53, .84, 0, 2);
      windowPane(k, x, eaves + .227, .718, 0, upper);
      for (const s of [-1, 1]) k.add(timber, box(.085, .62, .1).translate(x + s * (span - .03), eaves + .24, .7));
    }
    if (upper) {
      woodpile(k);
      windowPane(k, -.46, .8, -1, halfTurn);
      flowers(k, -.46, .32, -1.14, -1);
      k.add(timber, box(w + .2, .15, 1.79).translate(0, 1.34, -.2),
        box(.117, .94, .1).translate(.02, 1.83, .615));
      for (const s of [-1, 1]) {
        windowPane(k, s * .51, 1.87, .61, 0, true);
        k.add(timber, box(.128, 1.75, .137).translate(s * .956, .965, .995));
        k.add(oak, box(.117, .504, .13).rotateZ(s * .7).translate(s * .815, 1.124, .98));
      }
      k.add(oak, box(2.25, .134, .69).translate(0, 1.34, .855));
      for (let i = -3; i <= 3; i++) k.add(timber, box(.068, .4, .073).translate(i * .31, 1.568, 1.103));
      k.add(oak, box(2.1, .074, .121).translate(0, 1.765, 1.103));
      for (const x of [-.52, .52]) flowers(k, x, 1.62, 1.146);
    }
    // A stone flue, then a brick stack with one and finally two clay pots.
    const width = upper ? .544 : .34;
    k.add(level === 1 ? 0xa58e89 : brick, box(width, cap - eaves, .354).translate(stackX, (cap + eaves) / 2, stackZ));
    k.add(0xffd6ab, box(width + .103, .114, .45).translate(stackX, cap - .056, stackZ));
    if (level === 1) k.add(slate, box(.246, .023, .246).translate(stackX, cap, stackZ));
    else for (const dx of upper ? [-.14, .14] : [0]) {
      const x = stackX + dx;
      k.add(brick, cyl(.096, .125, .237).translate(x, cap + .104, stackZ));
      k.add(0xe67449, cyl(.133, .133, .084).translate(x, cap + .214, stackZ));
      k.add(slate, cyl(.091, .091, .02).translate(x, cap + .253, stackZ));
    }
  });
  if (upper) {
    const vane = shape('cottage-vane', k => {
      k.add(timber, cyl(.023, .042, .51).translate(0, .203, 0));
      k.add(brass, ball(.07).translate(0, .476, 0), box(.507, .052, .054).translate(0, .327, 0),
        cone(.125, .23, 4).rotateZ(-quarterTurn).translate(.311, .327, 0),
        box(.162, .162, .053).rotateZ(.785).translate(-.231, .327, 0));
    });
    vane.position.set(-.34, 3.44, .443);
    house.add(vane);
    house.userData.animate = (t: number) => { vane.rotation.y = .49 * Math.sin(.76 * t) + .15 * Math.sin(1.9 * t); };
  }
  house.userData.flue = new T.Vector3(stackX - (upper ? .14 : 0), cap + (level === 1 ? 0 : .26), stackZ);
  return house;
}

// All the hearths share one draw, outside the pickable building models.
export class Chimneys {
  private homes: { house: T.Object3D; flue: T.Vector3; phase: number }[] = [];
  private matrix = new T.Matrix4();
  readonly smoke = new T.InstancedMesh(ball(1), new T.MeshBasicMaterial({
    color: 0xfff5de, transparent: true, opacity: .34, depthWrite: false,
  }), SITES.length * 3);

  constructor() {
    this.smoke.frustumCulled = false;
    this.smoke.count = 0;
    this.smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  clear() { this.homes.length = 0; }

  add(house: T.Object3D, site: number) {
    this.homes.push({ house, flue: house.userData.flue, phase: noise(site, 7, 14) });
  }

  update(time: number) {
    const smoke = this.smoke;
    smoke.count = 0;
    if (!time || !this.homes.length) return;
    for (const { house, flue, phase } of this.homes) {
      const { position, scale } = house;
      const x = position.x + scale.x * flue.x, y = position.y + scale.y * flue.y;
      const z = position.z + scale.z * flue.z;
      for (let i = 0; i < 3; i++) {
        const age = (time * .31 + phase + i / 3) % 1;
        const r = .2 * Math.sin(Math.PI * Math.pow(age, .85));
        const wind = age * (.47 * age + .12 * Math.sin(time * 1.7 + phase * 6 - age * 4));
        this.matrix.makeScale(r, r * .87, r).setPosition(x + wind, y + age * 1.12, z - .16 * age);
        smoke.setMatrixAt(smoke.count++, this.matrix);
      }
    }
    smoke.instanceMatrix.clearUpdateRanges();
    smoke.instanceMatrix.addUpdateRange(0, smoke.count * 16);
    smoke.instanceMatrix.needsUpdate = true;
  }
}
