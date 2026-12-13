import {campaign,survey} from './world.ts';
import { groundY, lowland } from './relief.ts';
import terrainUrl from './assets/highlands.webp';
import { winter } from './season.ts';
import * as THREE from 'three';
import { shoreWidth, shoreHeight } from './island.ts';
import { centerX,centerZ, LANES, RING, SITES, mulberry32 } from './map.ts';

const terrain = new Image();
export async function loadTerrain() {
  terrain.src = terrainUrl;
  try { await terrain.decode(); } catch { console.warn('Using procedural terrain.'); }
}

export const landscapeWidth = shoreWidth;
export const landscapeHeight = shoreHeight;

// Bake the meadow, worn verges and contact shadows once in map coordinates.
export function meadow() {
  const w = landscapeWidth, h = landscapeHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w * 16;
  canvas.height = h * 16;
  const c = canvas.getContext('2d')!;
  const rand = mulberry32(135);
  c.scale(16, 16);
  c.translate(w / 2, h / 2);
  c.fillStyle = winter ? '#c3d7eb' : '#c6d969';
  c.fillRect(-w / 2, -h / 2, w, h);
  for (const size of [5, 1.4, 0.32, 0.09]) {
    for (let i = 0; i < 4500 / size; i++) {
      const x = (rand() - 0.5) * w, z = (rand() - 0.5) * h;
      c.fillStyle = winter ? (rand() < 0.5 ? '#729ac414' : '#ffffff5a') : (rand() < 0.5 ? '#214f481d' : '#ffdf631d');
      c.beginPath();
      c.ellipse(x, z, size * rand(), size * 0.55, rand() * 3, 0, 2 * Math.PI);
      c.fill();
    }
  }
  if (terrain.naturalWidth) {
    // Overlap irregular brush patches rather than repeating a visible grid.
    c.save();
    c.globalAlpha = winter ? 0.15 : 0.032;
    const half = terrain.naturalWidth / 2;
    const sx = winter ? half : 0, sy = winter ? 0 : half;
    for (let z = -h / 2; z < h / 2 + 10; z += 10) {
      for (let x = -w / 2; x < w / 2 + 10; x += 10) {
        c.save();
        c.translate(x + rand() * 4, z + rand() * 4);
        c.rotate((rand() - .5) * .56);
        c.beginPath();
        c.ellipse(0, 0, 10, 8, 0, 0, Math.PI * 2);
        c.clip();
        c.drawImage(terrain, sx + 3, sy + 3, half - 6, half - 6, -10, -8, 20, 16);
        c.restore();
      }
    }
    c.restore();
  }
  c.lineJoin = 'round';
  for (const lane of survey?[]:LANES) {
    c.beginPath();
    for (const [x, z] of lane.pts) c.lineTo(x, z);
    for (const width of [4.4, 3.94, 3.52, 3.22]) {
      c.strokeStyle = winter ? '#28456172' : '#7f684632';
      c.lineWidth = width;
      c.stroke();
    }
  }
  if (winter) {
    // Windblown snow and banks along the roads.
    for (let i = 0; i < 2800; i++) {
      const x = (rand() - 0.5) * w, z = (rand() - 0.5) * h;
      c.fillStyle = '#ffffff80';
      c.beginPath();
      c.ellipse(x, z, 0.12 + rand() * 1.2, 0.06 + rand() * 0.09, -0.25, 0, Math.PI * 2);
      c.fill();
    }
    for (const lane of survey?[]:LANES) {
      lane.pts.slice(1).forEach(([bx, bz], i) => {
        const [ax, az] = lane.pts[i];
        const length = Math.hypot(bx - ax, bz - az);
        for (let j = 0; j < length * 4; j++) {
          const t = rand(), side = (rand() > 0.5 ? 1 : -1) * (1.72 + rand() * 0.38);
          const x = ax + t * (bx - ax) + (az - bz) * side / length;
          const z = az + t * (bz - az) + (bx - ax) * side / length;
          c.fillStyle = '#f4fcffbe';
          c.beginPath();
          c.ellipse(x, z, 0.27 + rand() * 0.39, 0.08 + rand() * 0.16, Math.atan2(bz - az, bx - ax), 0, Math.PI * 2);
          c.fill();
        }
      });
    }
  }
  c.translate(centerX,centerZ);
  for (let i = 1; !survey && i <= 12; i++) {
    c.strokeStyle = winter ? '#30487217' : '#4d294118';
    c.lineWidth = 2 + i * 0.24;
    if(!campaign)c.strokeRect(-RING, -RING, 2 * RING, 2 * RING);
    c.fillStyle = winter ? '#30487219' : '#17292618';
    c.beginPath();
    c.arc(0, 0, 2.4 + i * 0.15, 0, 2 * Math.PI);
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Small clusters of blades and wildflowers in a single draw call.
export function wildflowers() {
  const rand = mulberry32(130);
  const pos: number[] = [], colors: number[] = [];
  const tint = new THREE.Color();
  for (const s of SITES) {
    if (s.kind !== 'ground') continue;
    // Keep every vertex in the tuft on the same shelf, even beside a cliff.
    const base = groundY(s.x, s.z);
    for (let j = 0; j < (winter ? 1 : 6); j++) {
      const x = s.x + (rand() - 0.5) * 2.8, z = s.z + (rand() - 0.5) * 2.8;
      const flower = rand() < 0.17;
      for (let i = -1; i <= 1; i++) {
        const a = x + i * 0.08, h = 0.09 + rand() * 0.18;
        pos.push(a - 0.055, base, z, a + 0.055, base, z, a + i * 0.1, base + h, z - 0.06);
        tint.set(winter ? 0x849daf : i ? 0x608535 : 0xc2ce56);
        for (let k = 0; k < 3; k++) colors.push(tint.r, tint.g, tint.b);
        if (flower) {
          pos.push(a - 0.06, base + h, z, a + 0.06, base + h, z, a, base + h + 0.07, z - 0.12);
          tint.set(winter ? 0xffffff : i ? 0xffdf64 : 0xfffbe1);
          for (let k = 0; k < 3; k++) colors.push(tint.r, tint.g, tint.b);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function trail() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!, rand = mulberry32(36);
  c.fillStyle = '#f9f6ef';
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2300; i++) {
    const r = i < 250 ? 3 + rand() * 6 : 1.5;
    c.fillStyle = rand() < 0.6 ? '#98653840' : '#ffffff';
    c.beginPath();
    c.ellipse(rand() * 512, rand() * 512, r, r * 0.6, rand() * 3, 0, 2 * Math.PI);
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (terrain.naturalWidth) {
    const half = terrain.naturalWidth / 2;
    c.globalAlpha = 0.22;
    c.drawImage(terrain, 3, 3, half - 6, half - 6, 0, 0, 512, 512);
  }
  map.anisotropy = 4;
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  return map;
}

// Flakes wrap around the camera in world space so panning and zooming
// preserve depth. All particles use one static buffer and one draw call.
export function snowfall() {
  const rand = mulberry32(404);
  const geo = new THREE.BufferGeometry();
  const seeds = new Float32Array(3600 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const uniforms = { elapsed: { value: 0 }, pixels: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      uniform float elapsed, pixels;
      varying float alpha;
      void main() {
        float t = elapsed;
        float seed = position.z * 72.0;
        vec3 p = position * vec3(102., 27., 92.);
        p.y = mod(p.y - t * (1.2 + position.x * 1.7), 27.) + ${lowland};
        p.x += t * 0.83 + sin(seed + t * 1.1) * 0.6;
        p.z += cos(seed + t * 0.83) * 0.7;
        p.xz = mod(p.xz - cameraPosition.xz, vec2(102.,92.)) - vec2(51.,62.) + cameraPosition.xz;
        vec4 view = viewMatrix * vec4(p, 1.);
        float d = -view.z;
        alpha = smoothstep(1., 7., d) * (1. - smoothstep(42., 72., d)) * smoothstep(0., 1., p.y - (${lowland}));
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(pixels * (0.06 + position.y * 0.13) / max(1.,d), 1.3, 8.);
      }
    `,
    fragmentShader: `
      varying float alpha;
      void main() {
        float a = 1. - smoothstep(0.12, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(1., 1., 1., a * alpha * 0.84);
      }
    `,
  });
  const flakes = new THREE.Points(geo, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 5;
  return { flakes, uniforms };
}
