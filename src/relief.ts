import { climate, weatherStone } from './climate.ts';
import { valleyLand } from './valley.ts';
import { campaign, distance } from './world.ts';
import * as THREE from 'three';
import { TILE, spanAt, streamAt, LANES, distToRoad, mulberry32 } from './map.ts';
import { Kit, box, cyl } from './kit.ts';
import { winter } from './season.ts';

import { groundY, roadY, lowland, height, width, mid, sizeX, sizeZ, half, profile, tileKey } from './grade.ts';
export { groundY, footingY, roadY, keepY, surfaceY, lowland, seaLevel, width, height, laneSurface } from './grade.ts';

// A run of cliffs shares its endpoints with the lawn. Each cross section
// varies in width, break height and slope, much like the outer shoreline.
type Point = [number, number, number];
const turf = winter ? 0xe2effb : 0xcadd65;
const stone = [0xa99bae, 0xb9aeb7, 0x9f95aa, 0xb2a7b6, 0xc8bcc4];
// Every top, bank and water surface shares the same displaced corners.
// Bow the banks at turns without moving a tile centre, wall or road edge.
function contours() {
  const offsets = new Map<number, [number,number]>();
  function at(x: number, z: number): [number,number] {
    const key = Math.round(x/3 + .5) + 64 * Math.round(z/3 + .5);
    const cached = offsets.get(key);
    if (cached) return cached;
    let dx = 0, dz = 0;
    if (campaign && Math.abs(x) < width/2 && Math.abs(z) < height/2 &&
        Math.max(Math.abs(x),Math.abs(z)) > 25.5 && distToRoad(x,z) > 2.15) {
      const cells = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j]) => ({
        i, j, y: groundY(x+i*half,z+j*half),
      }));
      if (cells.some(c => !valleyLand((x+c.i*half)/TILE,(z+c.j*half)/TILE))) return [x,z];
      for (const {i,j,y} of cells) {
        if (cells.filter(c => c.y === y).length !== 1) continue;
        const pull = y < lowland ? .68 : .36;
        dx += pull*i; dz += pull*j;
      }
      dx += .16*Math.sin(x*3.11+z*1.52);
      dz += .16*Math.cos(x*1.31-z*2.16);
    }
    const p: [number,number] = [x+dx,z+dz];
    offsets.set(key,p);
    return p;
  }
  return at;
}

function escarpments(rock: Kit, atCorner: ReturnType<typeof contours>) {
  const positions: number[] = [],
    colors: number[] = [],
    color = new THREE.Color();
  const rand = mulberry32(248);
  function tri(a: Point, b: Point, c: Point, tint: number) {
    positions.push(...a, ...b, ...c);
    color.setHex(tint).multiplyScalar(0.94 + rand() * 0.1);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  function edge(x: number, z: number, dx: number, dz: number, top: number, bottom: number, clear: boolean) {
    const h = top - bottom,
      angle = Math.atan2(dx, dz);
    const [ax,az] = atCorner(x+(dx-dz)*half,z+(dz+dx)*half);
    const [bx,bz] = atCorner(x+(dx+dz)*half,z+(dz-dx)*half);
    const point = (along: number, depth: number, y: number): Point => [
      ax + (bx-ax) * (along/3 + .5) + dx * depth,
      y,
      az + (bz-az) * (along/3 + .5) + dz * depth,
    ];
    // Endpoints meet on the tile boundary. Where a trail runs along the
    // foot of the cliff, keep the verge free of rocks and overhangs.
    const rough = clear ? 0.16 : 1;
    const shelfStart = rand() < 0.52 ? Math.floor(rand() * 3) : -1;
    const split = rand() * 0.9 - 0.45;
    const broken = rand() < 0.58;
    const stops = broken ? [-half, split - 0.46, split + 0.36, half] : [-half, split, half];
    let previous: Point[] | undefined;
    const baseColor = stone[Math.floor(rand() * stone.length)];
    for (const u of stops) {
      const end = Math.abs(u) === half;
      const width = end ? 0 : rough * (0.14 + rand() * 0.25);
      const lip = 0.09 + rand() * 0.18;
      const ledge = h * (0.26 + rand() * 0.47);
      const section = [
        point(u, 0, top),
        point(u, width, top - 0.025),
        point(u, width * 0.92, top - lip),
        point(u, width * (0.44 + rand() * 0.49), bottom + ledge),
        point(u, width * (1.18 + rand() * 0.68), bottom + ledge - 0.05),
        point(u, width * 1.72, bottom - 0.06),
      ];
      if (previous) {
        const shelf = stops.indexOf(u) === shelfStart + 1 && shelfStart >= 0;
        const shades = [turf, turf, baseColor, shelf ? turf : 0xb3a7b5, stone[Math.floor(rand() * stone.length)]];
        for (let j = 0; j < shades.length; j++) {
          tri(previous[j], previous[j + 1], section[j + 1], shades[j]);
          tri(previous[j], section[j + 1], section[j], shades[j]);
        }
      }
      previous = section;
    }
    if (clear) return;
    const at = (g: THREE.BufferGeometry, u: number, d: number, y: number) => g.rotateY(angle).translate(...point(u, d, y));
    const offset = rand() * 1.6 - 0.8;
    // Partial buttresses and loose scree leave stretches of bare rock between clusters.
    if (rand() < 0.46) {
      const r = 0.64 + rand() * 0.6,
        height = h * (0.31 + 0.59 * rand()),
        depth = 0.38 + 0.23 * rand();
      const turn = rand() * Math.PI;
      const pillar = (rt: number, rb: number, dy: number) => cyl(rt, rb, dy, 5).rotateY(turn).scale(r, 1, depth);
      rock.add(
        rand() < 0.5 ? 0xb2a7b6 : 0xc8bcc4,
        at(pillar(0.71, 1.22, height + 0.13), offset, 0.13, bottom + height * 0.5 - 0.065),
      );
      if (rand() < 0.58) rock.add(turf, at(pillar(0.61, 0.77, 0.14), offset, 0.13, bottom + height + 0.04));
    }
    if (rand() < 0.64) {
      const count = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < count; i++) {
        const r = (0.54 + 0.43 * rand()) * (i ? 0.64 : 1);
        const g = new THREE.DodecahedronGeometry(r)
          .rotateX(rand())
          .rotateY(rand() * 5)
          .scale(1, 0.63 + rand() * 0.66, 0.62);
        rock.add(i ? 0xb9abb8 : 0xddd3d1, at(g, -offset + i * 0.35, 0.32 + rand() * 0.12, bottom + r * 0.32));
      }
    }
  }
  // Break up the square outer corners of a shelf where three lower lawns meet.
  // Keep the mass near the tile junction so all the foundations stay clear.
  function corner(x: number, z: number, dx: number, dz: number, top: number) {
    const [u,v] = atCorner(x + half * dx,z + half * dz);
    const foot = groundY(x + TILE * dx, z + TILE * dz);
    if (foot >= top || groundY(x + TILE * dx, z) !== foot || groundY(x, z + TILE * dz) !== foot) return;
    if (distToRoad(u, v) < 2.7 || rand() < 0.19) return;
    const h = (top - foot) * (0.38 + 0.52 * rand());
    const angle = rand() * Math.PI,
      r = 0.7 + rand() * 0.45;
    const pillar = (a: number, b: number, dy: number, y: number) =>
      cyl(a * r, b * r, dy, 6)
        .rotateY(angle)
        .translate(u, y, v);
    rock.add(stone[Math.floor(rand() * stone.length)], pillar(0.66, 0.98, h + 0.1, foot + h / 2 - 0.05));
    if (rand() < 0.64) rock.add(turf, pillar(0.58, 0.71, 0.13, foot + h + 0.035));
    const side = rand() > 0.5 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const size = i === 0 ? 0.58 + rand() * 0.26 : 0.28 + rand() * 0.23;
      const offset = side * (i === 0 ? 0.45 : i === 1 ? -0.13 : 0.82);
      const shape = new THREE.DodecahedronGeometry(size)
        .rotateY(i + angle)
        .rotateZ(i * 0.4)
        .scale(1, 0.88, 0.64)
        .rotateY(Math.atan2(dx, dz));
      rock.add(
        i === 0 ? 0xe0d4cf : 0xc3b5c0,
        shape.translate(u + dx * (0.57 + offset), foot + size * 0.36, v + dz * (0.57 - offset)),
      );
    }
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  return { edge, corner, geometry };
}

export function terraces(map: THREE.Texture) {
  const pos: number[] = [],
    uv: number[] = [],
    rock = new Kit(),
    atCorner = contours(),
    facesBuilder = escarpments(rock,atCorner);
  const lakePos: number[] = [], lakeColors: number[] = [];
  const ice = new THREE.Color(0x9cdeff);
  const lakeColor = new THREE.Color(), shallows = new THREE.Color(winter ? 0xbfeafa : 0x50d4cd);
  function waterVertex(x: number, z: number) {
    lakePos.push(x,lowland-.52,z);
    const depth = Math.min(1, Math.hypot(x+41,z+11)/13, Math.hypot(x-32,z-43)/9, Math.hypot(x-48,z-2)/7);
    lakeColor.setHex(winter ? 0x8adaed : 0x1a90b4).lerp(shallows,depth);
    const {side,amount} = climate(x,z);
    if (side===0) lakeColor.lerp(ice,amount*.9);
    lakeColors.push(lakeColor.r,lakeColor.g,lakeColor.b);
  }
  const bed = (x: number, z: number) => {
    const t = profile.get(tileKey(x, z));
    // The paving already sits above the terrain. A recessed tile creates
    // tiny grass-topped cliffs along otherwise level road edges.
    if (t && !t.bridge) return Math.min(t.y, t.start, t.end);
    return groundY(x, z);
  };
  for (let j = -sizeZ; j <= sizeZ; j++)
    for (let i = -sizeX; i <= sizeX; i++) {
      if (campaign && !valleyLand(i,j)) continue;
      const x = i * TILE,
        z = j * TILE,
        y = groundY(x, z);
      const road = distToRoad(x, z) < half;
      const bridge = road && spanAt(x, z);
      const ramp = !campaign && road && [18, 30].includes(distance(x, z));
      const floor = !campaign && bridge ? y - 1.95 : bed(x, z);
      for (const [dx, dz] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ]) {
        const [u,v] = atCorner(x + dx*half,z + dz*half);
        if (campaign && streamAt(x,z)) waterVertex(u,v);
        pos.push(u, ramp ? roadY(u, v) - 0.08 : floor, v);
        uv.push(0.5 + u / width, 0.5 - v / height);
      }
      if (!campaign && streamAt(x, z)) {
        rock.add(winter ? 0x8bdaee : 0x52ced7, box(3, 0.1, 3).translate(x, lowland - 0.57, z));
      } else if (!campaign && bridge) {
        rock.add(0x50cad9, box(3, 0.09, 3).translate(x, floor + 1.29, z));
      }
      for (let n = 0; n < 4; n++) {
        const turn = (n * Math.PI) / 2,
          dx = Math.round(Math.sin(turn)),
          dz = Math.round(Math.cos(turn));
        const nx = x + dx * TILE,
          nz = z + dz * TILE;
        const pit = !campaign && spanAt(nx, nz);
        const bottom = bed(nx, nz) - (pit ? 1.95 : 0);
        if (floor <= bottom || Math.abs(nx) > width / 2 || Math.abs(nz) > height / 2) continue;
        facesBuilder.edge(x, z, dx, dz, floor, bottom, road || distToRoad(nx, nz) < half);
        if (!road) facesBuilder.corner(x, z, dx + dz, dz - dx, floor);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const lawn = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map }));
  lawn.receiveShadow = true;
  if (lakePos.length) {
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.Float32BufferAttribute(lakePos,3));
    surface.setAttribute('color', new THREE.Float32BufferAttribute(lakeColors,3));
    surface.computeVertexNormals();
    const water = new THREE.Mesh(surface,new THREE.MeshLambertMaterial({vertexColors:true}));
    water.receiveShadow = true;
    lawn.add(water);
  }
  const cliff = new THREE.Mesh(rock.joined(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  cliff.receiveShadow = cliff.castShadow = true;
  const faces = new THREE.Mesh(facesBuilder.geometry(), cliff.material);
  faces.receiveShadow = faces.castShadow = true;
  if (campaign) [cliff.geometry, faces.geometry].forEach(weatherStone);
  return { lawn, cliff, faces };
}

export function roadWorks() {
  const k = new Kit();
  let used = false;
  for (const lane of LANES) {
    for (let i = 1; i < lane.pts.length; i++) {
      const [x, z] = lane.pts[i - 1],
        [bx, bz] = lane.pts[i];
      const len = Math.hypot(bx - x, bz - z),
        dx = (bx - x) / len,
        dz = (bz - z) / len;
      const turn = Math.atan2(dx, dz);
      for (let j = 0; j < len; j += 0.375) {
        const u = x + dx * (j + 0.1875),
          v = z + dz * (j + 0.1875);
        const y0 = roadY(u - dx * 0.1875, v - dz * 0.1875),
          y1 = roadY(u + dx * 0.1875, v + dz * 0.1875);
        const at = (g: THREE.BufferGeometry, y: number) => g.rotateY(turn).translate(u, y, v);
        if (y1 > y0 + 0.01 || (campaign && y0 > y1 + 0.01)) {
          used = true;
          const top = Math.max(y0, y1),
            base = campaign ? lowland - 0.15 : y1 > mid ? mid : lowland;
          k.add(j % 0.75 ? 0xe0c8b7 : 0xf6e3cd, at(box(3, top - base + 0.15, 0.375), (top + base) / 2 - 0.055));
          for (const s of [-1, 1]) k.add(0xfff2e2, at(box(0.19, 0.57, 0.375).translate(s * 1.41, 0, 0), top - 0.19));
        }
        const crossing = Math.abs(u) === 36 ? Math.abs(v) : Math.abs(v) === 27 ? Math.abs(u) : Infinity;
        if (campaign ? spanAt(Math.round(u / TILE) * TILE, Math.round(v / TILE) * TILE) : crossing < 4.5) {
          used = true;
          k.add(j % 0.75 ? 0xf09a65 : 0xe68758, at(box(2.16, 0.24, 0.353), y0 - 0.05));
          for (const s of [-1, 1]) {
            k.add(0xae563c, at(box(0.11, 0.13, 0.375).translate(s * 1.02, 0, 0), y0 + 0.54));
            if (j % 1.5 === 0) {
              const depth = campaign ? y0 - lowland : 0;
              k.add(0xad593f, at(box(0.19, 2.83 + depth, 0.19).translate(s * 1.02, 0, 0), y0 - 0.59 - depth / 2));
            }
          }
        }
      }
    }
  }
  if (!used) return new THREE.Group();
  const mesh = new THREE.Mesh(k.joined(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
