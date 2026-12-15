import { Kit, cyl } from './kit.ts';
import { winter } from './season.ts';
import { mulberry32 } from './map.ts';
import * as THREE from 'three';

// Broken fans of needles, with alternating long tips and recessed notches.
// The lighter upper layer follows the same branches as the dark silhouette.
export function pine(seed: number, pruned = false, snowy = winter) {
  const k = new Kit(),
    rand = mulberry32(seed);
  k.add(0x311f25, cyl(0.07, 0.19, 3.1, 5).translate(0, 1.55, 0));
  const light = snowy ? [0x94bcca, 0xbddcef, 0xdaefff, 0xf2f9ff] : [0x94a530, 0xadc63d, 0xc9dc54, 0xd9e96a];
  const shadow = snowy ? [0x38596c, 0x42657a, 0x517c93, 0x6b94aa] : [0x678231, 0x829539, 0x9bb53c, 0xb3cf4c];
  for (let tier = 0; tier < 4; tier++) {
    const n = 18 - tier * 2;
    const radius = 1.55 - tier * 0.233;
    const base = 0.57 + tier * 0.72 + (pruned ? .32 : 0);
    const height = tier === 3 ? 1.65 : 1.96;
    const angle = rand() * 6;
    const tips = Array.from({ length: n }, (_, i) => ({
      r: radius * (i % 2 ? 0.65 + rand() * 0.14 : 0.91 + rand() * 0.21),
      y: (i % 2 ? 0.53 : -0.09) + rand() * 0.19,
      a: angle + ((i + rand() * 0.3) * Math.PI * 2) / n,
    }));
    // Clear low boughs for the logging crew, keeping the crown of this pine.
    if (pruned && tier === 0) continue;
    for (const snow of [false, true]) {
      const cone = new THREE.ConeGeometry(1, 1, n);
      const p = cone.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i);
        if (p.getY(i) > 0) {
          p.setXYZ(i, 0.09 * tier, base + height + (snow ? 0.12 : 0), 0.03 * tier);
        } else if (x || z) {
          const tip = tips[(Math.round((Math.atan2(x, z) * n) / (2 * Math.PI)) + n) % n];
          const r = tip.r * (snow ? 0.96 : 1);
          p.setXYZ(i, Math.sin(tip.a) * r + tier * 0.04, base + tip.y + (snow ? 0.21 : 0), Math.cos(tip.a) * r);
        } else p.setXYZ(i, 0, base + 0.5, 0);
      }
      k.add(snow ? light[tier] : shadow[tier], cone);
    }
  }
  if (!pruned && seed % 2 && !snowy) {
    for (const x of [-0.43, 0.22, 0.61]) {
      const r = 0.28 + rand() * 0.21;
      k.add(x > 0 ? 0xacc449 : 0x87ab44, new THREE.IcosahedronGeometry(r).translate(x, 0.19, 0.69));
    }
    for (const x of [-0.18, 0.08]) {
      const h = 0.32 + x * 0.55;
      k.add(0xffefce, cyl(0.04, 0.07, h, 5).translate(x, h / 2, 1.15));
      k.add(0xf06644, cyl(0.07, 0.16, 0.14, 7).translate(x, h, 1.15));
    }
  }
  return k.joined();
}

// Crooked date palms share the woodcutters' trunk pivot with the pines.
export function palm() {
  const k = new Kit();
  for (let i=0; i<9; i++) {
    const r = .24-i*.009;
    k.add(i%2 ? 0x985635 : 0xad683b,cyl(r*.76,r,.37,7).translate(.28*Math.sin(i*.36),i*.32+.15,0));
  }
  for (let i=0; i<10; i++) {
    const a = i*2.4, rise = i%2 ? .66 : .24;
    const blade = new THREE.OctahedronGeometry(1).scale(.94,.09,.28);
    k.add(i%2 ? 0x659437 : 0x448760,blade.clone().rotateZ(rise).translate(.78,2.95+rise*.7,0).rotateY(a));
    k.add(i%2 ? 0x9cba45 : 0x70a437,blade.scale(.63,1,.8).rotateZ(rise-.99)
      .translate(i%2 ? 1.39 : 1.5,2.75+rise*1.36,0).rotateY(a));
    if (i<4) k.add(0xbd6528,new THREE.DodecahedronGeometry(.19).translate(.19,2.69,0).rotateY(a));
  }
  return k.joined();
}

export function crag(cap = winter ? 0xd5e5df : 0xcad957, stone = 0xbeb4bc) {
  const k = new Kit();
  for (const [x, z, r, h] of [
    [-0.27, 0, 0.84, 1.63],
    [0.54, 0.2, 0.59, 0.92],
    [0.2, -0.6, 0.44, 0.72],
    [-0.6, 0.74, 0.26, 0.32],
  ]) {
    const tilt = 0.18 + x * 0.3;
    const shard = (g: THREE.BufferGeometry, y: number) => g.translate(0, y, 0).rotateZ(tilt).rotateY(z).translate(x, 0, z);
    k.add(stone, shard(new THREE.DodecahedronGeometry(r).scale(1, (h / r) * 0.63, 1), h * 0.34));
    k.add(cap, shard(cyl(r * 0.42, r * 0.66, 0.19, 5), h * 0.93));
  }
  return k.joined();
}

// The orchard shares the same trunk height and felling pivot as a pine.
export function broadleaf(kind: number) {
  const k = new Kit();
  const colors = [
    [0x526831,0x70a54b,0x96bc50,0xcadc69],
    [0xb85352,0xe58172,0xffada0,0xffd4b8],
    [0xb46632,0xe68c36,0xffb748,0xffdc72],
    [0x315c47,0x4a9468,0x75b864,0xa8d979],
    [0x5f3341,0x9f4130,0xd65332,0xff9a38],
  ][kind];
  k.add(0x673b2b, cyl(.11,.23,2.66,7).translate(0,1.33,0));
  for (let j=0;j<7;j++) {
    const a = j*2.4, r = j===6 ? 0 : .73 + .12*Math.sin(j*5);
    const x = Math.cos(a)*r, z = Math.sin(a)*r, y = j===6 ? 3.12 : 1.96+j*.133;
    k.add(0x75422c, cyl(.055,.11,1.3,5).rotateZ(-.65).rotateY(-a).translate(x*.55,y-.68,z*.55));
    const crown = new THREE.DodecahedronGeometry(j===6 ? 1.06 : .88).rotateY(a).scale(1,.94,1);
    k.add(colors[j===6?3:1+j%2],crown.clone().translate(x,y,z));
    k.add(colors[j%2],crown.scale(.94,.73,.94).translate(x,y-.38,z));
    if (kind === 0 && j % 2 === 0) {
      k.add(0xf06035, new THREE.IcosahedronGeometry(.108)
        .translate(x+Math.cos(a)*.74,y+.07,z+Math.sin(a)*.74));
    }
  }
  return k.joined();
}
