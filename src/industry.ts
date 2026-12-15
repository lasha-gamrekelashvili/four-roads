import * as T from 'three';
import { shape, box, cyl, cone, ball, type Kit } from './kit.ts';
import { noise } from './world.ts';

const oak = 0x86503b, cut = 0xf2bf76, pine = 0xb97645, iron = 0x475368, brass = 0xf5b741;
const jade = 0x218584, tile = 0xce5034, plaster = 0xffefcd, dark = 0x493c40;
const half = Math.PI / 2;

function roof(k: Kit, x: number, y: number, z: number, width: number, depth: number, tint: number) {
  for (const side of [-1, 1]) {
    const pitch = -.54 * side;
    const panel = (h: number, d: number) => box(width * .61, h, d).rotateZ(pitch);
    const cx = x + side * width / 4;
    k.add(oak, panel(.16, depth + .05).translate(cx, y, z));
    k.add(tint, panel(.115, depth).translate(cx, y + .105, z));
    for (let i = 0; i < 3; i++)
      k.add(tint, panel(.045, .05).translate(cx, y + .18, z + (i - 1) * depth * .36));
  }
  k.add(cut, box(.115,.13,depth + .08).translate(x,y + width * .15 + .14,z));
}

function log(k: Kit, x: number, y: number, z: number, size: number) {
  k.add(pine, cyl(.14,.14,size,8).rotateX(half).translate(x,y,z));
  k.add(cut, cyl(.119,.119,.025,8).rotateX(half).translate(x,y,z + size / 2));
  k.add(oak, cyl(.05,.05,.028,8).rotateX(half).translate(x,y,z + size / 2));
}

// The little flywheel sits in front of the open mill bay.
export function timberYard(level: number) {
  const mill = level === 3;
  const root = shape('yard' + level, k => {
    k.add(oak, box(2.7,.17,2.3).translate(0,.085,0));
    k.add(plaster, box(1.39,1.52,1.37).translate(-.5,.92,-.34));
    k.add(dark, box(1.07,1.26,.09).translate(-.48,.79,.36));
    for (const x of [-1.14,.15,1.15]) {
      k.add(oak, box(.14,1.74,.14).translate(x,1,.49), box(.14,1.74,.14).translate(x,1,-.94));
      k.add(brass, box(.16,.12,.16).translate(x,1.43,.49));
    }
    k.add(oak, box(2.58,.19,.18).translate(0,1.6,.49));
    roof(k,-.48,1.96,-.28,1.84,1.98,jade);
    k.add(jade, box(1.13,.14,1.82).rotateZ(-.27).translate(.81,1.8,-.24));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++)
      log(k,.35 + i * .15 + j * .32,.31 + .27 * i,-.02,1.75);
    k.add(pine,box(1.38,.17,.54).translate(-.53,.61,.92));
    for (const x of [-1.02,-.07]) k.add(oak,box(.14,.5,.44).translate(x,.38,.92));
    if (mill) {
      k.add(iron,box(.43,1.6,.42).translate(.71,2.21,-.67));
      k.add(brass,box(.52,.12,.51).translate(.71,2.88,-.67));
      k.add(dark,box(.54,.14,.52).translate(.71,3.04,-.67));
      k.add(cut,box(.11,1.04,.13).rotateZ(.68).translate(-.52,1.31,.6));
    } else log(k,-.44,.81,.64,1.05);
  });
  if (mill) {
    const wheel = shape('mill-wheel', k => {
      k.add(iron, new T.TorusGeometry(.53,.085,5,14));
      k.add(brass, new T.TorusGeometry(.43,.044,5,14));
      for (let j = 0; j < 4; j++) k.add(pine,box(.09,1.05,.11).rotateZ(j * Math.PI / 4));
      k.add(brass,cyl(.16,.16,.25,8).rotateX(half));
    });
    wheel.position.set(-.5,.91,1.06);
    root.add(wheel);
    root.userData.animate = (t: number) => { wheel.rotation.z = -t * 1.4; };
  }
  return root;
}

export function farm(level: number) {
  const mill = level >= 2, estate = level === 3;
  const cx = estate ? -.16 : -.32, cy = estate ? 2.21 : 1.74;
  const root = shape('field' + level, k => {
    k.add(oak,box(2.54,.16,2.46).translate(0,.08,0));
    k.add(0x96502d,box(2.47,.14,2.38).translate(0,.2,0));
    for (const side of [-1,1]) {
      for (const z of [-1,0,1]) k.add(pine,box(.12,.59,.12).translate(side * 1.17,.4,z));
      k.add(cut,box(.09,.12,2.19).translate(side * 1.17,.53,0));
    }
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      if (mill && j <= 0 && (i < 1 || estate)) continue;
      const h = .36 + .28 * noise(i,j,3);
      k.add(0x8fa83c, cyl(.085,.145,h,5).translate(i*.43,.22+h/2,j*.45));
      k.add((i+j)%2 ? 0xffca47 : 0xe99a32, cyl(.056,.146,.25,5).translate(i*.43,.24+h,j*.45));
    }
    if (!mill) {
      k.add(pine,cyl(.04,.06,1.44).translate(-1,.82,-1));
      k.add(tile,box(.55,.33,.05).translate(-.75,1.34,-1));
      return;
    }
    k.add(plaster,cyl(.48,.7,cy,9).translate(cx,.22+cy/2,-.47));
    k.add(oak,cyl(.51,.53,.14,9).translate(cx,cy+.17,-.47),
      box(.36,.65,.14).translate(cx,.56,.16));
    k.add(tile,cone(.72,.83,9).translate(cx,cy+.63,-.47));
    k.add(brass,ball(.114).translate(cx,cy+1.07,-.47));
    k.add(iron,box(.2,.26,.11).translate(cx,cy-.52,.08));
    if (estate) {
      k.add(oak,cyl(.77,.75,.16,9).translate(cx,1.36,-.47));
      for (let i = 0; i < 9; i++) {
        const a = 2 * Math.PI * i / 9;
        k.add(pine,box(.08,.36,.08).translate(cx+.71*Math.cos(a),1.55,-.47+.71*Math.sin(a)));
      }
      k.add(pine,cyl(.34,.4,1.26,8).translate(.89,.86,-.66));
      k.add(jade,cone(.49,.46,8).translate(.89,1.7,-.66));
      for (const y of [.51,1.22]) k.add(brass,cyl(.4,.4,.105,8).translate(.89,y,-.66));
    }
  });
  if (mill) {
    const span = estate ? 1.33 : 1.08;
    const sails = shape('flour-sails' + level, k => {
      for (let i = 0; i < 4; i++) {
        const a = i * half;
        k.add(oak,box(.075,span,.084).translate(0,span/2,0).rotateZ(a));
        k.add(0xfff3cf,box(.238,span*.69,.044).translate(.139,span*.638,0).rotateZ(a));
        for (const at of [.37,.65,.97])
          k.add(at === .97 ? tile : pine,box(.31,.055,.065).translate(.125,span*at,.018).rotateZ(a));
      }
      k.add(brass,cyl(.157,.157,.28,9).rotateX(half));
    });
    sails.position.set(cx,cy,.47);
    sails.rotation.z = .57;
    root.add(sails);
    root.userData.animate = (t: number) => { sails.rotation.z = .57 - .77 * t; };
  }
  return root;
}

export function quarry(level: number) {
  const root = shape('mine-yard' + level, k => {
    k.add(0x776879,box(2.58,.21,2.41).translate(0,.12,0));
    for (let i = 0; i < 9; i++) {
      if (level === 3 && i === 7) continue;
      const x = (i%3-1)*(level === 3 && i > 5 ? .98 : .79), z = Math.floor(i/3)*.65-.75;
      const h = .42 + noise(i,1)*.39 + (i < 3 ? .35 : 0);
      k.add(i%2 ? 0x8e8da3 : 0xbab6c9,
        new T.DodecahedronGeometry(.55).scale(1,h*1.65,.93).translate(x,h*.55+.18,z));
    }
    k.add(oak,box(.21,2.28,.22).translate(-.99,1.24,-.1),box(2.43,.21,.24).translate(.03,2.3,-.1));
    if (level > 1) {
      k.add(oak,box(.2,2.23,.22).translate(1,1.24,-.1));
      for (const side of [-1,1]) {
        k.add(pine, box(.135,1.02,.16).rotateZ(side*.83).translate(side*.68,1.96,-.1));
        k.add(brass,box(.24,.16,.26).translate(side,1.72,-.1));
      }
      if (level === 2) {
        // A striped canvas canopy distinguishes the open stoneworks from the roofed shaft.
        for (let i = 0; i < 7; i++) k.add(i % 2 ? plaster : tile,
          box(.356,.1,.94).rotateX(.2).translate((i-3)*.35,2.55,-.42));
      }
      for (let i = 0; i < 6; i++) k.add(pine,box(.16,.1,.58).translate(-1+.4*i,.24,.91));
      for (const z of [.72,1.09]) k.add(iron,box(2.47,.11,.069).translate(0,.31,z));
    }
    if (level === 3) {
      for (const x of [-.84,.84]) k.add(oak,box(.18,2.5,.2).translate(x,1.37,-.96));
      roof(k,0,2.73,-.55,2.52,1.31,0x357786);
      k.add(dark,box(1.04,1.18,.27).translate(-.1,.79,.6));
      for (const x of [-.62,.42]) k.add(cut,box(.12,1.17,.17).translate(x,.78,.74));
      k.add(pine,box(1.29,.16,.26).translate(-.1,1.38,.74));
      k.glow(0xffdb72,ball(.12).translate(-.42,1.11,.79));
    }
  });
  const pulley = shape('quarry-wheel', k => {
    k.add(iron,cyl(.29,.29,.18,10).rotateX(half));
    k.add(brass,box(.43,.086,.21),box(.086,.43,.21));
  });
  pulley.position.set(.56,2.31,.09);
  const line = shape('hoist-line', k => k.add(oak,box(.046,1,.045).translate(0,-.5,0)));
  line.position.set(.79,2.32,.17);
  const bucket = shape('bucket', k => {
    k.add(pine,cyl(.27,.21,.4,8));
    for (const y of [-.114,.135]) k.add(iron,cyl(.265,.26,.07,8).translate(0,y,0));
    k.add(0xc1beca,ball(.185).translate(0,.19,0));
  });
  bucket.position.set(.79,1.57,.17);
  root.add(pulley,line,bucket);
  root.userData.animate = (t: number) => {
    const travel = .64 + .34*Math.sin(t*1.44);
    line.scale.y = travel;
    pulley.rotation.z = -travel*3.7;
    bucket.position.y = 2.23-travel;
  };
  root.userData.animate(0);
  return root;
}
