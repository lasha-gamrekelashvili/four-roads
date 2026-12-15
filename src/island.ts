import { weatherStone } from './climate.ts';
import { campaign, scenerySeed } from './world.ts';
import * as THREE from 'three';
import { Kit, cyl } from './kit.ts';
import { width, height, lowland } from './relief.ts';
import { coastalRings } from './rim.ts';
import { LANES, mulberry32 } from './map.ts';
import { winter } from './season.ts';

export const shoreWidth = width;
export const shoreHeight = height;

// Connect concentric, irregular contours to make a continuous grassy lip,
// a fractured cliff face and a low sand shelf. No change to buildable land.
export function island(meadow: THREE.Texture) {
  const rand = mulberry32(campaign?scenerySeed:212),
    group = new THREE.Group();
  const pos: number[] = [],
    colors: number[] = [];
  type P = [number, number, number];
  const color = new THREE.Color();
  function tri(a: P, b: P, c: P, col: number) {
    pos.push(...a, ...c, ...b);
    color.setHex(col).multiplyScalar(0.92 + rand() * 0.13);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  const grass: number[] = [], uv: number[] = [];
  const rings: P[][] = [];
  if (!campaign) for (let side = 0; side < 4; side++) {
    const [ex, ez] = LANES[side].pts[0];
    const sx = shoreWidth / 2,
      sz = shoreHeight / 2;
    const corners = [
      [-sx, -sz],
      [sx, -sz],
      [sx, sz],
      [-sx, sz],
    ];
    const [x, z] = corners[side],
      [bx, bz] = corners[(side + 1) % 4];
    const n = side % 2 ? height / 1.5 : Math.ceil(Math.hypot(bx - x, bz - z) / 1.9);
    for (let j = 0; j < n; j++) {
      const t = j / n,
        u = x + (bx - x) * t,
        v = z + (bz - z) * t;
      const near = Math.hypot(u - ex, v - ez);
      const outlet = side % 2 === 1 && Math.abs(v) <= 1.51;
      const depth = outlet
        ? 3.55
        : 1.7 * (1 + Math.sin(u * 0.18 - v * 0.24)) +
          2.9 +
          rand() * 1.4 +
          1.3 * Math.sin(u * 0.41 + v * 0.36) +
          Math.max(0, 1 - (near / 10) ** 2) * (side === 0 || side === 3 ? 5 : 9);
      // Ease broad beaches back at the corners to avoid pointed sand spits.
      const corner = THREE.MathUtils.smoothstep(Math.min(Math.abs(u) / sx, Math.abs(v) / sz), 0.81, 1);
      const pt = (depth: number, y: number): P => {
        const d = depth * (1 - 0.55 * corner);
        return [u * (1 + d / sx), y, v * (1 + d / sz)];
      };
      const r = outlet ? 3 : depth + rand() * 0.8;
      const foot = outlet ? 3.05 : r + 0.5 + rand() * 1.66;
      const beach = outlet ? 3.25 : r + 3.5 + rand() * 2;
      rings.push([
        pt(0, outlet ? -1.25 : 0),
        pt(depth, outlet ? -1.25 : 0),
        pt(depth + 0.14, outlet ? -1.4 : -0.35),
        pt(r, -1.85 - rand()),
        pt(r + 0.13, -2.87),
        pt(foot, -5.18),
        pt(foot + (beach - foot) * 0.79, -5.32),
        pt(beach, -5.305),
        pt(beach + 0.28 + rand() * 0.56, -5.35),
      ]);
    }
  }
  if (campaign) rings.push(...coastalRings());
  const top = winter ? 0xe4eff9 : 0xcadd65;
  const palette = [top, top, 0x9d92a4, 0xbab1b1, 0xbdaaaf, 0xffe2b3, 0xffefca, 0xdafffa];
  const shore = new Kit();
  rings.forEach((points, i) => {
    // Stepped stone outcrops break up the vertical shoreline.
    const [u, , v] = points[0];
    if (rand() < 0.62 && !(Math.abs(u) >= shoreWidth / 2 && Math.abs(v) < 3.2) && Math.abs(u - 23 * Math.sign(v)) > 3.8) {
      const [x, , z] = points[3],
        r = 1.15 + rand() * 1.58;
      const h = 2 + rand() * 3.3;
      const at = (g: THREE.BufferGeometry, y: number) => g.rotateY(i * 2.61).translate(x, y, z);
      shore.add(i % 2 ? 0xb2a7b6 : 0xc8bcc4, at(cyl(r * 0.62, r, h, 5), h * 0.5 - 5.3));
      if (i % 3) shore.add(top, at(cyl(r * 0.49, r * 0.64, 0.21, 5), h - 5.2));
      shore.add(0xddd3d1, at(new THREE.DodecahedronGeometry(r * 0.71).translate(Math.sin(i) * 1.83, 0, 1.6), -4.67));
    }
    const next = rings[(i + 1) % rings.length];
    for (let j = 0; j < palette.length; j++) {
      if (campaign && j === 0) {
        // Carry the meadow texture over the lip without a tile-shaped seam.
        for (const [x,y,z] of [points[0],next[0],points[1],points[1],next[0],next[1]]) {
          grass.push(x,y,z);
          uv.push(.5 + x/width,.5 - z/height);
        }
        continue;
      }
      const c = j === 3 && rand() < 0.44 ? top : palette[j];
      tri(points[j], points[j + 1], next[j], c);
      tri(points[j + 1], next[j + 1], next[j], c);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }),
  );
  land.receiveShadow = land.castShadow = true;
  const stone = new THREE.Mesh(shore.joined(), land.material);
  stone.receiveShadow = stone.castShadow = true;
  if (campaign) [land.geometry, stone.geometry].forEach(weatherStone);
  group.add(land, stone);
  if (grass.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(grass,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    const fringe = new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:meadow,side:THREE.DoubleSide}));
    fringe.receiveShadow = true;
    group.add(fringe);
  }
  group.position.y = lowland;
  return group;
}
