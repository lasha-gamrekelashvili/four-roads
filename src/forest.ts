import { Kit, cyl } from './kit.ts';
import { winter } from './season.ts';
import { mulberry32 } from './map.ts';
import * as THREE from 'three';

// Broken fans of needles, with alternating long tips and recessed notches.
// The lighter upper layer follows the same branches as the dark silhouette.
export function pine(seed: number) {
  const k = new Kit(),
    rand = mulberry32(seed);
  k.add(0x311f25, cyl(0.07, 0.19, 3.1, 5).translate(0, 1.55, 0));
  const light = winter ? [0x80b4c0, 0xb6dadd, 0xd7edeb, 0xf3f5de] : [0x94a530, 0xadc63d, 0xc9dc54, 0xd9e96a];
  const shadow = winter ? [0x0d2836, 0x123749, 0x124557, 0x175565] : [0x678231, 0x829539, 0x9bb53c, 0xb3cf4c];
  for (let tier = 0; tier < 4; tier++) {
    const n = 18 - tier * 2;
    const radius = 1.55 - tier * 0.233;
    const base = 0.57 + tier * 0.72;
    const height = tier === 3 ? 1.65 : 1.96;
    const angle = rand() * 6;
    const tips = Array.from({ length: n }, (_, i) => ({
      r: radius * (i % 2 ? 0.65 + rand() * 0.14 : 0.91 + rand() * 0.21),
      y: (i % 2 ? 0.53 : -0.09) + rand() * 0.19,
      a: angle + ((i + rand() * 0.3) * Math.PI * 2) / n,
    }));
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
  if (seed % 2 && !winter) {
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

export function crag() {
  const k = new Kit();
  for (const [x, z, r, h] of [
    [-0.27, 0, 0.84, 1.63],
    [0.54, 0.2, 0.59, 0.92],
    [0.2, -0.6, 0.44, 0.72],
    [-0.6, 0.74, 0.26, 0.32],
  ]) {
    const tilt = 0.18 + x * 0.3;
    const shard = (g: THREE.BufferGeometry, y: number) => g.translate(0, y, 0).rotateZ(tilt).rotateY(z).translate(x, 0, z);
    k.add(0xbeb4bc, shard(new THREE.DodecahedronGeometry(r).scale(1, (h / r) * 0.63, 1), h * 0.34));
    k.add(winter ? 0xd5e5df : 0xcad957, shard(cyl(r * 0.42, r * 0.66, 0.19, 5), h * 0.93));
  }
  return k.joined();
}
