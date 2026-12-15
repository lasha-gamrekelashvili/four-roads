// What the towers and the enemies look like: simple shapes, or model files from assets.ts
// where there are any. The castle is in castle.ts.
// Every model stands on y = 0 and faces +z.

import * as THREE from 'three';
import { asset } from './assets.ts';
import { ranger, WallArcher } from './archers.ts';
import { TOWERS } from './config.ts';
import type { TowerId } from './config.ts';
import { GOLD, IRON, STONE, STONE_DARK, STONE_LIT, WOOD, WOOD_DARK, WOOD_LIT, ball, box, cone, cyl, mat, part, shape } from './kit.ts';

/** Towers grow a little with each level. */
export const towerScale = (level: number) => 1 + (level - 1) * 0.08;

export interface TowerModel {
  root: THREE.Group;
  /** Turns to face the current target, if the tower aims. */
  head?: THREE.Object3D;
  /** Spins or bobs slowly so the tower looks alive. */
  idle?: THREE.Object3D;
  crew?: WallArcher[];
  teeth?: THREE.Object3D;
  /** Gold marks that show the level. The view keeps them turned to the camera. */
  pips?: THREE.Object3D;
  /** Whether it should be turned to face out of the castle. */
  outward?: boolean;
  /** Height that lightning and arrows leave from. */
  muzzle: number;
}

/** `onWall` is for a straight piece of wall. Ground and corners have room for the full tower. */
export function towerModel(type: TowerId, level: number, onWall = false, inlay?: number): TowerModel {
  const file = builtFromFiles(type, level);
  if (file) return file;
  const accent = inlay ?? TOWERS[type].color;
  const model = (onWall ? wallMounted(type, level, accent) : null) ?? towerBody(type, level, accent);
  if (level > 1 && type !== 'archers' && type !== 'arrow' && type !== 'cannon') {
    const r = onWall ? 0.97 : 1.24;
    model.root.add(shape(`trim-${type}-${level}-${onWall}-${accent}`, k => {
      for (const side of [-1, 1]) {
        const x = side * r * 0.72, z = -r * 0.68;
        const h = level === 3 ? 1.26 : 0.72;
        k.add(0x203b50, cyl(0.12, 0.19, h, 6).translate(x, h / 2, z));
        k.add(GOLD, cyl(0.17, 0.17, 0.12, 6).translate(x, h, z));
        if (level === 3) {
          k.add(accent, box(0.38, 0.57, 0.09).translate(x + side * 0.19, h - 0.35, z));
          k.glow(inlay ?? GOLD, new THREE.OctahedronGeometry(0.21).scale(0.83, 1.6, 0.83).translate(x, h + 0.24, z));
        }
      }
    }));
  }
  if (model.idle) {
    // The three magical buildings use different motifs on the same plinth.
    const radius = onWall ? .84 : 1.22;
    model.root.add(shape(`sanctum-${type}-${onWall}`, k => {
      const count = type === 'frost' ? 6 : type === 'beacon' ? 4 : 8;
      k.add(0x112633, cyl(radius,radius*1.04,.16,count).translate(0,.09,0));
      for (let i = 0; i < count; i++) {
        const a = (i+.5) * 2*Math.PI/count;
        const point = (g:THREE.BufferGeometry,y:number) => g.translate(0,y,radius*.94).rotateY(a);
        const h = (onWall ? .54 : .84) * (i%2 ? .7 : 1);
        k.add(0x14354d, point(cyl(.105,.17,h,5), h/2+.1));
        k.add(GOLD, point(cyl(.15,.14,.08,6), h+.08));
        if (type === 'frost') k.add(0x71edff, point(new THREE.OctahedronGeometry(.18).scale(1,2.4,1),h+.37));
        else if (type === 'tesla') k.add(0xba95ff,point(ball(.135),h+.22));
        else k.add(0xffce60,point(cone(.13,.39,5),h+.27));
      }
    }));
    const size = onWall ? 0.56 : 0.88;
    const halo = shape(`orbit-${type}-${onWall}-${accent}`, k => {
      k.add(accent, new THREE.TorusGeometry(size, 0.034, 5, 24).rotateX(1.12));
      for (let i = 0; i < 3; i++) {
        k.add(0xfff4b7, new THREE.OctahedronGeometry(0.125).translate(size, 0, 0).rotateZ(i * 2 * Math.PI / 3).rotateX(1.12));
      }
    });
    halo.scale.set(1, 1, 1).divide(model.idle.scale);
    model.idle.add(halo);
    model.idle.userData.baseY = model.idle.position.y;
  }
  return model;
}

/** A tower made from model files: `name.glb` stands still and `name-top.glb` turns to aim. */
function builtFromFiles(type: TowerId, level: number): TowerModel | null {
  const base = asset(type);
  if (!base) return null;
  const root = new THREE.Group();
  root.add(base.model);
  const top = asset(`${type}-top`);
  // Until the turning part has its own file, borrow the grey-box one.
  const head = top?.model ?? towerBody(type, 1).head;
  const s = towerScale(level);
  if (head) {
    head.position.y = base.deck + (top ? 0 : 0.35);
    root.add(head);
  }
  const pips = addPips(root, level);
  root.scale.setScalar(s);
  return { root, head, pips, muzzle: (base.deck + (top ? top.height * 0.65 : 0.5)) * s };
}

function addPips(root: THREE.Group, level: number, out = 1.45): THREE.Object3D {
  const pips = new THREE.Group();
  for (let i = 1; i < level; i++) {
    pips.add(part(new THREE.OctahedronGeometry(0.24), mat(0xffd75e, 0.6), (i - level / 2) * 0.6, 0.3, out));
  }
  root.add(pips);
  return pips;
}

// The base only swivels. Its moving parts pitch independently, with a
// separate release point so shots stay attached on walls and sloped ground.
export class Turret extends THREE.Group {
  carriage = new THREE.Group();
  tip = new THREE.Object3D();
  cord?: THREE.Mesh;
  arrow?: THREE.Mesh;
  lookout?: THREE.Mesh;

  constructor(type: 'arrow' | 'cannon', accent: number, level: number) {
    super();
    this.add(this.carriage);
    this.carriage.add(this.tip);
    const edging = level === 3 ? GOLD : 0xc4dbe7;
    if (type === 'arrow') {
      this.tip.position.set(0, .2, 1.23);
      this.carriage.add(shape('arrow-rest-' + level + '-' + accent, k => {
        k.surface('steel', IRON, cyl(.24, .34, .5, 8).translate(0, -.24, 0));
        k.surface('oak', WOOD_LIT, box(.28, .24, 1.7));
        k.surface('oak', WOOD_DARK, box(.36, .3, .3).translate(0, 0, -.72), box(.36, .3, .24).translate(0, 0, .6));
        for (const s of [-1, 1]) {
          const limb = (g: THREE.BufferGeometry, x: number) =>
            g.translate(s * x, 0, 0).rotateY(s * .35).translate(0, .06, .64);
          k.surface('oak', WOOD, limb(box(.98, .15, .22), .48));
          k.add(accent, limb(box(.76, .04, .21), .49).translate(0, .084, 0));
          k.surface('steel', IRON, limb(box(.12, .22, .28), .93));
          k.add(GOLD, limb(ball(.076), .93).translate(0, .12, 0));
          if (level > 1) {
            k.add(edging, limb(box(.29,.19,.32),.342));
            k.add(0x154463, limb(box(.193,.216,.33),.342));
          }
          if (level === 3) {
            k.add(GOLD, limb(cone(.143,.398,4).rotateZ(-s*1.24),1.052));
            k.glow(accent, limb(new THREE.OctahedronGeometry(.116),.342).translate(0,.116,0));
          }
        }
      }));
      // Scale the V about its two tips so the cord stays on the arms.
      this.cord = shape('bow-cord', k => {
        for (const s of [-1, 1])
          k.add(0xffe7b2, box(1.24, .04, .045).rotateY(-s * .79).translate(s * .437, 0, -.44));
      });
      this.cord.position.set(0, .18, .32);
      this.arrow = shape('loaded-arrow-' + accent, k => {
        k.add(0xf4ead2, box(.082, .082, 1.62).translate(0, .2, .26));
        k.add(IRON, cone(.15, .38, 4).rotateX(Math.PI / 2).translate(0, .2, 1.19));
        k.glow(accent, cyl(.116, .08, .18, 6).rotateX(Math.PI / 2).translate(0, .2, .93));
        for (const s of [-1, 1]) k.add(0xb73725, box(.12, .06, .34).rotateY(-s * .35).translate(s*.08,.2,-.34));
      });
      this.carriage.add(this.cord, this.arrow);
    } else {
      this.add(shape('cannon-seating', k => {
        k.surface('oak', WOOD_DARK, cyl(.72, .82, .24, 8).translate(0, -.3, 0));
        for (const x of [-.52, .52]) {
          k.surface('oak', WOOD, box(.18, .62, 1.15).translate(x, 0, 0));
          k.add(GOLD, box(.22, .14, 1.2).translate(x, .3, 0), ball(.11).translate(x*1.17, .14, 0));
        }
      }));
      this.carriage.position.y = .24;
      this.carriage.rotation.x = -.32;
      this.tip.position.z = 1.68;
      this.carriage.add(shape('cannon-moving-' + level + '-' + accent, k => {
        const along = (g: THREE.BufferGeometry, z: number) => g.rotateX(Math.PI / 2).translate(0, 0, z);
        k.surface('steel', 0x343a45, along(cyl(.35, .47, 2, 10), .6));
        k.add(0x262b34, along(ball(.44), -.4), along(cyl(.45, .45, .2, 10), 1.55), along(cyl(.5, .5, .14, 10), .1));
        k.add(GOLD, along(cyl(.42, .43, .08, 10), .95));
        k.glow(accent, along(cyl(.395, .415, .1, 10), 1.12));
        k.add(0x0f1115, along(cyl(.27, .27, .04, 10), 1.66));
        if (level > 1) {
          k.add(edging, along(cyl(.518,.518,.092,10),.081), along(cyl(.457,.457,.13,10),1.59));
          k.add(0x154463, along(cyl(.447,.488,.455,10),.427));
        }
        if (level === 3) {
          k.add(GOLD, along(cyl(.467,.467,.078,10),.664), along(cyl(.394,.394,.081,10),1.313));
          k.glow(accent, new THREE.OctahedronGeometry(.171).scale(.9,.625,1.1).translate(0,.46,.415));
        }
      }));
    }
  }
}

/** Low, narrow versions that fit between the battlements. They face outwards. */
function wallMounted(type: TowerId, level: number, inlay: number): TowerModel | null {
  const accent = TOWERS[type].color;
  const bright = mat(accent, 0.55);
  const root = new THREE.Group();
  let head: THREE.Object3D | undefined;
  let idle: THREE.Object3D | undefined;
  let muzzle: number;

  if (type === 'arrow') {
    // A crossbow on a small platform, behind wooden shields.
    root.add(shape('arrow-wall', k => {
      k.surface('oak', WOOD_DARK, box(1.5, 0.1, 0.2).translate(0, 0.05, 0.5), box(1.5, 0.1, 0.2).translate(0, 0.05, -0.5));
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.41, outer = i === 0 || i === 3;
        const h = outer ? 0.86 : 0.52;
        k.add(i % 2 ? WOOD_LIT : 0x8d6b4a, box(0.39, 0.1, 1.5).translate(x, 0.15, 0));
        k.add(i % 2 ? 0x8d6b4a : WOOD_LIT, box(0.39, h, 0.1).translate(x, 0.16 + h / 2, 0.74));
        if (outer) k.add(accent, box(0.24, 0.24, 0.04).rotateZ(Math.PI / 4).translate(x, 0.72, 0.8));
      }
      k.surface('steel', IRON, box(1.7, 0.1, 0.16).translate(0, 0.42, 0.74), cyl(0.22, 0.36, 0.5, 8).translate(0, 0.42, 0));
      // Spare bolts in a box at the back.
      k.surface('oak', WOOD, box(0.36, 0.34, 0.3).translate(-0.6, 0.36, -0.52));
      for (const [x, z] of [[-0.69, -0.56], [-0.6, -0.48], [-0.51, -0.57]]) {
        k.add(0xf4ead2, box(0.05, 0.36, 0.05).translate(x, 0.62, z));
        k.add(0xd5dae2, cone(0.06, 0.13, 4).translate(x, 0.86, z));
      }
    }));
    head = new Turret('arrow', inlay, level);
    head.scale.setScalar(0.8);
    head.position.y = 1.04;
    muzzle = 1.2;
  } else if (type === 'cannon') {
    // The gun turns on an iron ring, with powder and shot within reach.
    root.add(shape('cannon-wall', k => {
      k.add(STONE_DARK, cyl(0.95, 1, 0.12, 12).translate(0, 0.06, 0));
      k.surface('steel', IRON, cyl(0.88, 0.88, 0.08, 12).translate(0, 0.15, 0));
      k.surface('oak', WOOD_LIT, cyl(0.68, 0.68, 0.08, 12).translate(0, 0.18, 0));
      for (let i = 0; i < 6; i++) k.add(0xc9cdd4, ball(0.06).translate(0, 0.2, 0.78).rotateY(((i + 0.5) / 6) * Math.PI * 2));
      for (const [x, y, z] of [[-0.92, 0.15, -0.74], [-0.64, 0.15, -0.96], [-0.94, 0.15, -1.02], [-0.83, 0.38, -0.9]]) k.add(0x2b2f37, ball(0.17).translate(x, y, z));
      k.surface('oak', WOOD, cyl(0.19, 0.19, 0.46, 8).translate(0.8, 0.23, -0.9));
      for (const y of [0.1, 0.36]) k.surface('steel', IRON, cyl(0.21, 0.21, 0.06, 8).translate(0.8, y, -0.9));
    }));
    head = new Turret('cannon', inlay, level);
    head.scale.setScalar(0.78);
    head.position.y = 0.54;
    muzzle = 1;
  } else if (type === 'frost') {
    root.add(shape('frost-wall', k => {
      k.add(STONE_DARK, cyl(0.78, 0.86, 0.16, 6).translate(0, 0.08, 0));
      k.surface('stone', STONE, cyl(0.46, 0.68, 0.34, 6).translate(0, 0.33, 0));
      k.add(STONE_LIT, cyl(0.8, 0.5, 0.22, 6).translate(0, 0.6, 0));
      k.add(0xe9f7fb, cyl(0.64, 0.76, 0.08, 6).translate(0, 0.74, 0));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        k.add(i % 2 ? 0xbdeefb : accent, cone(0.17, 0.62 + (i % 3) * 0.14, 4).rotateX(0.38).translate(0, 1, 0.46).rotateY(a));
      }
    }));
    idle = part(new THREE.OctahedronGeometry(0.85), bright, 0, 1.62);
    idle.scale.set(0.36, 0.72, 0.36);
    muzzle = 1.62;
  } else if (type === 'tesla') {
    root.add(shape('tesla-wall', k => {
      k.surface('steel', 0x3b414c, cyl(0.8, 0.88, 0.16, 8).translate(0, 0.08, 0));
      k.surface('steel', IRON, cyl(0.54, 0.7, 0.32, 8).translate(0, 0.32, 0));
      k.add(0xb0794a, cyl(0.6, 0.6, 0.07, 8).translate(0, 0.5, 0), cyl(0.15, 0.24, 0.85, 8).translate(0, 0.94, 0), cyl(0.3, 0.17, 0.12, 8).translate(0, 1.38, 0));
      k.add(accent, new THREE.TorusGeometry(0.48, 0.085, 6, 14).rotateX(Math.PI / 2).translate(0, 0.76, 0));
      k.add(0x8d79e6, new THREE.TorusGeometry(0.36, 0.08, 6, 14).rotateX(Math.PI / 2).translate(0, 1.08, 0));
      for (const x of [-0.95, 0.95]) {
        k.add(0xd9dde4, cyl(0.08, 0.13, 0.46, 6).translate(x, 0.23, 0));
        k.add(accent, ball(0.14).translate(x, 0.54, 0));
      }
    }));
    idle = part(new THREE.IcosahedronGeometry(0.36, 0), bright, 0, 1.68);
    muzzle = 1.68;
  } else if (type === 'beacon') {
    // A hanging banner. It always faces the camera, whichever wall it is on.
    root.add(shape('beacon-wall', k => {
      k.add(STONE_DARK, cyl(0.56, 0.66, 0.2, 6).translate(0, 0.1, 0));
      k.add(STONE_LIT, cyl(0.32, 0.46, 0.2, 6).translate(0, 0.3, 0));
      k.surface('oak', WOOD, cyl(0.07, 0.09, 1.7, 6).translate(0, 1.2, 0), box(1.16, 0.09, 0.09).translate(0, 1.92, 0.05));
      k.add(GOLD, ball(0.08).translate(-0.6, 1.92, 0.05), ball(0.08).translate(0.6, 1.92, 0.05));
      k.add(accent, box(0.92, 0.9, 0.06).translate(0, 1.42, 0.12));
      k.add(0x3f9c76, box(0.92, 0.13, 0.08).translate(0, 1.78, 0.12));
      for (const x of [-0.23, 0.23]) k.add(accent, cone(0.33, 0.32, 4).rotateX(Math.PI).rotateY(Math.PI / 4).scale(1, 1, 0.13).translate(x, 0.81, 0.12));
      k.add(GOLD, new THREE.OctahedronGeometry(0.22).scale(1, 1.2, 0.35).translate(0, 1.38, 0.14));
    }));
    idle = part(new THREE.OctahedronGeometry(0.25), bright, 0, 2.32);
    muzzle = 2.3;
  } else return null;

  if (head) root.add(head);
  if (idle) root.add(idle);
  const pips = addPips(root, level, 1.02);
  const s = towerScale(level);
  root.scale.setScalar(s);
  return { root, head, idle, pips, outward: type !== 'beacon', muzzle: muzzle * s };
}

// Round galleries use the same white coping and recessed boards as the castle corners.
function watchDeck(h: number, r: number, sides: number, level: number, inlay: number) {
  return shape('watch-deck-' + sides + '-' + level + '-' + inlay, k => {
    k.add(0xaba4b6, cyl(r*.93,r,.24,sides).translate(0,.12,0));
    k.add(0xefeaf0, cyl(r*.72,r*.9,h-.5,sides).translate(0,h/2-.05,0));
    k.add(0xc3bdcd, cyl(r,r*.72,.32,sides).translate(0,h-.4,0));
    k.add(0xfffbfa, cyl(r,r,.22,sides).translate(0,h-.15,0));
    k.add(0xf09a6d, cyl(r*.9,r*.9,.12,sides).translate(0,h-.045,0));
    if (level > 1) {
      k.add(0x174362, cyl(r*1.01,r*.947,.168,sides).translate(0,h-.27,0));
      k.add(level === 3 ? GOLD : 0xb0c9dc, cyl(r*1.027,r*1.027,.072,sides).translate(0,h-.181,0));
    }
    for (let i=0;i<8;i++){
      const a=i*Math.PI/4;
      k.add(0xfff8f6,box(.43,.32,.22).translate(0,h+.11,r*.9).rotateY(a));
      k.add(0x77738c,box(.13,h*.31,.18).translate(0,h*.46,r*.821).rotateY(a));
      if (level > 1)
        k.add(level === 3 ? GOLD : 0x95b3cb,box(.45,.075,.25).translate(0,h+.274,r*.9).rotateY(a));
      if (level === 3 && i%2 === 0) {
        k.add(IRON,box(.254,.254,.094).rotateZ(.785).translate(0,h-.218,r).rotateY(a));
        k.glow(inlay,new THREE.OctahedronGeometry(.124).translate(0,h-.218,r+.047).rotateY(a));
      }
    }
  });
}

function towerBody(type: TowerId, level: number, inlay = TOWERS[type].color): TowerModel {
  const root = new THREE.Group();
  const accent = TOWERS[type].color;
  const bright = mat(accent, 0.55);
  let head: THREE.Object3D | undefined;
  let idle: THREE.Object3D | undefined;
  let teeth: THREE.Object3D | undefined, crew: WallArcher[] | undefined;
  let muzzle = 2.5;

  if (type === 'arrow') {
    root.add(watchDeck(2.94, 1.24, 16, level, inlay));
    const platform = new Turret('arrow', inlay, level);
    platform.lookout = ranger(level, inlay, true);
    platform.lookout.position.set(.52, -.48, -.436);
    platform.lookout.scale.setScalar(.797);
    platform.add(platform.lookout);
    head = platform;
    head.position.y = 3.42;
    muzzle = 3.55;
  } else if (type === 'cannon') {
    root.add(watchDeck(1.53, 1.35, 12, level, inlay));
    head = new Turret('cannon', inlay, level);
    head.position.y = 1.95;
    muzzle = 2.3;
  } else if (type === 'frost') {
    root.add(shape('frost', k => {
      k.add(STONE_DARK, cyl(1.28, 1.38, 0.26, 6).translate(0, 0.13, 0));
      k.surface('stone', STONE, cyl(0.78, 1.08, 0.8, 6).translate(0, 0.66, 0));
      k.add(STONE_LIT, cyl(0.92, 0.76, 0.18, 6).translate(0, 1.12, 0));
      k.add(0xe9f7fb, cyl(0.7, 0.88, 0.12, 6).translate(0, 1.27, 0));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        k.add(accent, cone(0.26, 1.15, 4).rotateX(0.4).translate(0, 0.8, 0.98).rotateY(a));
        k.add(0xbdeefb, cone(0.15, 0.6, 4).rotateX(0.5).translate(0.36, 0.5, 1.02).rotateY(a), cone(0.12, 0.45, 4).rotateX(0.5).translate(-0.34, 0.42, 1.04).rotateY(a));
        // Three claws hold the crystal.
        k.surface('steel', IRON, box(0.16, 0.75, 0.2).rotateX(0.5).translate(0, 1.55, 0.74).rotateY(a + Math.PI / 3));
        k.add(0x5d6470, box(0.13, 0.7, 0.16).rotateX(-0.32).translate(0, 2.16, 0.82).rotateY(a + Math.PI / 3));
      }
    }));
    idle = part(new THREE.OctahedronGeometry(0.85), bright, 0, 2.55);
    idle.scale.set(0.72, 1.45, 0.72);
    muzzle = 2.7;
  } else if (type === 'tesla') {
    root.add(shape('tesla', k => {
      k.surface('steel', 0x3b414c, cyl(1.18, 1.28, 0.3, 8).translate(0, 0.15, 0));
      k.surface('steel', IRON, cyl(0.85, 1.02, 0.5, 8).translate(0, 0.55, 0));
      k.add(0xb0794a, cyl(0.9, 0.9, 0.1, 8).translate(0, 0.78, 0), cyl(0.22, 0.34, 2.4, 8).translate(0, 1.9, 0));
      for (let i = 0; i < 4; i++) {
        const a = ((i + 0.5) / 4) * Math.PI * 2;
        // Small posts with a light on top, and struts that hold the coil up.
        k.add(0xd9dde4, cyl(0.09, 0.14, 0.5, 6).translate(0, 0.52, 1.06).rotateY(a));
        k.add(accent, ball(0.15).translate(0, 0.86, 1.06).rotateY(a));
        k.add(0x5d6470, box(0.1, 1, 0.1).rotateX(-0.5).translate(0, 1.15, 0.5).rotateY(a + Math.PI / 4));
      }
      for (let i = 0; i < 4; i++) k.add(i % 2 ? 0x8d79e6 : accent, new THREE.TorusGeometry(0.72 - i * 0.12, 0.1, 6, 14).rotateX(Math.PI / 2).translate(0, 1.35 + i * 0.45, 0));
      k.add(0xb0794a, cyl(0.42, 0.24, 0.16, 8).translate(0, 3.02, 0));
    }));
    idle = part(new THREE.IcosahedronGeometry(0.5, 0), bright, 0, 3.45);
    muzzle = 3.45;
  } else if (type === 'mine') {
    root.add(shape('mine', k => {
      k.surface('oak', WOOD, box(2, 1.15, 1.5).translate(0, 0.58, -0.2));
      for (const x of [-1, -0.62, 0.62, 1]) k.surface('oak', WOOD_DARK, box(0.12, 1.15, 0.1).translate(x * 0.97, 0.58, 0.57));
      for (const z of [-0.7, -0.2, 0.3]) for (const x of [-1, 1]) k.surface('oak', WOOD_DARK, box(0.1, 1.15, 0.12).translate(x * 1.02, 0.58, z));
      // The way in, with a heavy timber frame and a lamp.
      k.add(0x1e1a18, box(0.8, 0.86, 0.1).translate(0, 0.43, 0.56));
      k.surface('oak', WOOD_LIT, box(0.16, 0.95, 0.22).translate(-0.48, 0.47, 0.62), box(0.16, 0.95, 0.22).translate(0.48, 0.47, 0.62), box(1.3, 0.18, 0.26).translate(0, 1, 0.62));
      k.add(0xffce6b, ball(0.11).translate(0, 0.82, 0.74));
      const slope = (g: THREE.BufferGeometry, up: number) => g.rotateY(Math.PI / 4).translate(0, up, -0.15);
      k.surface('steel', 0x3d434e, slope(cyl(1.1, 1.78, 0.4, 4), 1.35));
      k.surface('steel', 0x525966, slope(cyl(0.05, 1.22, 0.62, 4), 1.82));
      k.add(GOLD, slope(cyl(1.18, 1.3, 0.1, 4), 1.56));
      k.add(0xffcc45, new THREE.OctahedronGeometry(0.26).translate(0, 2.19, -0.15));
      k.surface('stone',STONE,box(.41,1.22,.44).translate(.61,1.62,-.46));
      k.add(0x172638,box(.56,.15,.56).translate(.61,2.22,-.46));
      k.add(GOLD,box(.46,.066,.46).translate(.61,2.12,-.46));
      for (const s of [-1,1]) k.add(0xffbe44,box(.16,.33,.1).translate(s*.77,.68,.59));
      // A cart on rails.
      k.surface('oak', WOOD_DARK, ...[0.85, 1.1, 1.35].map(z => box(0.7, 0.05, 0.1).translate(0.1, 0.04, z)));
      k.surface('stone', 0x8b929e, box(0.06, 0.07, 0.8).translate(-0.12, 0.08, 1.05), box(0.06, 0.07, 0.8).translate(0.32, 0.08, 1.05));
      k.surface('steel', IRON, cyl(0.36, 0.25, 0.32, 4).rotateY(Math.PI / 4).translate(0.1, 0.32, 1.15));
      for (const [x, y, z, s] of [[0.02, 0.52, 1.12, 0.17], [0.22, 0.52, 1.2, 0.15], [0.12, 0.6, 1.08, 0.12], [-0.8, 0.2, 1.12, 0.3], [-0.46, 0.15, 1.34, 0.2], [0.92, 0.17, 1.08, 0.25]]) {
        k.add(accent, new THREE.DodecahedronGeometry(s).translate(x, y, z));
      }
    }));
    muzzle = 2;
  } else if (type === 'archers') {
    // Leave the skyline to the hoods and plumes. Rank colours repeat
    // across the front shields so the whole team reads as one placement.
    root.add(shape('archers-' + level + '-' + inlay, k => {
      const edge = level === 3 ? GOLD : level === 2 ? 0xcfdeed : WOOD_LIT;
      k.surface('oak', WOOD, box(2.64,.13,1.5).translate(0,.065,0));
      k.surface('oak', WOOD_DARK, box(2.69,.14,.16).translate(0,.35,.767));
      for (const x of [-1.25,1.25]) {
        k.add(IRON, cyl(.065,.083,.704,6).translate(x,.352,.768));
        k.add(edge, ball(.091).translate(x,.706,.768));
      }
      for (const x of [-.848,0,.848]) {
        for (const [scale, z, color] of [[1,.827,edge],[.842,.89,0x14506d]]) {
          k.add(color, box(.723*scale,.36*scale,.072).translate(x,.383,z),
            cone(.451*scale,.174*scale,4).rotateX(Math.PI).rotateY(.785).scale(1,1,.12).translate(x,.383-.22*scale,z));
        }
        k.add(0xffefc9, box(.186,.186,.042).rotateZ(.785).translate(x,.365,.937));
        k.glow(level === 3 ? inlay : accent, new THREE.OctahedronGeometry(.103).translate(x,.365,.978));
      }
    }));
    crew = [-.846, 0, .846].map(x => {
      const archer = new WallArcher(level,inlay);
      archer.position.set(x,.13,x ? -.136 : .104);
      archer.rotation.y = x * .123;
      root.add(archer);
      return archer;
    });
    muzzle = .91;
  } else if (type === 'spikes') {
    teeth = shape('spikes-' + inlay, k => {
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 0.58, up = i % 2 ? -0.1 : -0.75;
        const lean = (g: THREE.BufferGeometry, along: number) => g.translate(0, along, 0).rotateX(Math.PI / 2 - 0.25).translate(x, up, 1.75);
        k.surface('oak', WOOD_DARK, lean(cyl(0.16, 0.19, 0.9, 6), -0.5));
        k.surface('steel', IRON, lean(cyl(0.19, 0.19, 0.12, 6), -0.05));
        k.add(i % 2 ? inlay : 0xc9cdd4, lean(cone(0.15, 0.95, 5), 0.45));
      }
    });
    root.add(shape('spikes-base', k => {
      k.add(0x21354a, box(2.66,.15,1.24).translate(0,.08,.03));
      for (const x of [-1,0,1]) k.add(0xcb391e,box(.42,.07,1.17).translate(x,.17,.03));
      k.surface('steel', IRON, box(2.9, 0.35, 0.5).translate(0, 0.1, 0.95));
      k.add(0x6b7280, box(2.9, 0.1, 0.56).translate(0, 0.28, 0.95));
      for (let i = 0; i < 4; i++) k.add(0xc9cdd4, ball(0.08).translate((i - 1.5) * 0.72, 0.1, 1.21));
      // Braces that hold the beam from behind.
      for (const x of [-1, 1]) k.surface('oak', WOOD, box(0.18, 0.18, 1.5).rotateX(0.28).translate(x, 0.24, 0.15));
    }));
    root.add(teeth);
  } else if (type === 'masons') {
    root.add(shape('masons', k => {
      k.add(0x233340, box(2.36,.11,1.55).translate(0,.04,0));
      k.add(0xb82916, box(.46,.56,.09).translate(-.61,1.85,-.18));
      k.add(GOLD,box(.18,.18,.13).rotateZ(.785).translate(-.61,1.84,-.18));
      // Cut stone, ready to use.
      for (const [x, y, z, s] of [[0.5, 0.17, 0.3, 0], [1, 0.17, 0.28, 1], [0.74, 0.17, -0.1, 2], [0.72, 0.49, 0.2, 1]]) {
        k.add([STONE, STONE_LIT, 0x838a96][s], box(0.46, 0.3, 0.36).translate(x, y, z));
      }
      // The crane, with a block on its rope.
      k.surface('oak', WOOD_DARK, box(0.7, 0.14, 0.7).translate(-0.6, 0.07, 0));
      k.surface('oak', WOOD, cyl(0.1, 0.13, 2.4, 6).translate(-0.6, 1.2, 0), box(0.16, 0.16, 2).translate(-0.6, 2.35, 0.5));
      k.surface('oak', WOOD_LIT, box(0.1, 0.1, 0.95).rotateX(0.8).translate(-0.6, 2, 0.34));
      k.surface('steel', IRON, cyl(0.16, 0.16, 0.1, 8).rotateZ(Math.PI / 2).translate(-0.6, 2.26, 1.35));
      k.add(0xe6dcc2, cyl(0.03, 0.03, 0.8, 4).translate(-0.6, 1.9, 1.35));
      k.add(accent, box(0.46, 0.34, 0.46).translate(-0.6, 1.35, 1.35));
      k.add(0xe6dcc2, box(0.5, 0.05, 0.1).translate(-0.6, 1.53, 1.35), box(0.1, 0.38, 0.5).translate(-0.6, 1.35, 1.35));
      // The mason, in an apron and a cap.
      k.add(0xc2803f, cyl(0.2, 0.29, 0.75, 6).translate(0, 0.38, -0.5));
      k.add(0xe6dcc2, box(0.28, 0.46, 0.1).translate(0, 0.36, -0.27));
      k.add(0xe8c9a6, ball(0.19).translate(0, 0.92, -0.5));
      k.add(0x6f4a2a, cyl(0.14, 0.22, 0.14, 6).translate(0, 1.07, -0.5));
    }));
  } else {
    const beacon = shape('beacon', k => {
      k.add(STONE_DARK, cyl(1.22, 1.32, 0.26, 6).translate(0, 0.13, 0));
      k.surface('stone', STONE, cyl(0.86, 1.02, 0.36, 6).translate(0, 0.44, 0));
      k.add(STONE_LIT, cyl(0.5, 0.64, 0.3, 6).translate(0, 0.76, 0));
      k.surface('oak', WOOD, cyl(0.1, 0.14, 2.9, 6).translate(0, 2.25, 0), box(0.11, 0.11, 1.6).translate(0, 3.56, 0.62));
      k.add(GOLD, cyl(0.2, 0.2, 0.1, 6).translate(0, 1, 0), cyl(0.18, 0.18, 0.1, 6).translate(0, 3.5, 0), ball(0.1).translate(0, 3.56, 1.46));
      for (let i = 0; i < 3; i++) k.add(accent, cone(0.13, 0.5, 4).translate(0, 0.5, 1.05).rotateY(((i + 0.5) / 3) * Math.PI * 2));
      // The banner: two tones, a swallowtail and a gold mark.
      k.add(accent, box(0.07, 1.15, 1.25).translate(0, 2.93, 0.76));
      k.add(0x3f9c76, box(0.09, 0.16, 1.25).translate(0, 3.38, 0.76), box(0.09, 1.15, 0.12).translate(0, 2.93, 0.2));
      for (const z of [0.45, 1.07]) k.add(accent, cone(0.44, 0.45, 4).rotateX(Math.PI).rotateY(Math.PI / 4).scale(0.11, 1, 1).translate(0, 2.14, z));
      k.add(GOLD, new THREE.OctahedronGeometry(0.28).scale(0.3, 1.2, 1).translate(0, 2.88, 0.8));
    });
    // Turned halfway, so the banner can be seen from the front on every side of the wall.
    beacon.rotation.y = Math.PI / 4;
    root.add(beacon);
    idle = part(new THREE.OctahedronGeometry(0.34), bright, 0, 4.1);
    muzzle = 4;
  }

  if (head) root.add(head);
  if (idle) root.add(idle);
  const pips = addPips(root, level);
  const s = towerScale(level);
  root.scale.setScalar(s);
  // Full-grown towers just fill a tile, so height has to do the work of looking big.
  muzzle *= 1.2;
  const body = new THREE.Group();
  body.add(...root.children);
  body.scale.y = 1.2;
  root.add(body);
  return { root, head, idle, pips, crew, teeth, outward: TOWERS[type].place === 'wall', muzzle: muzzle * s };
}
