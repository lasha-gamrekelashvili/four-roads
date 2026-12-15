import { campaign } from './world.ts';
import { climates } from './climate.ts';
import { lowland } from './relief.ts';
import * as THREE from 'three';
import { GATES, LANES, centerX, centerZ } from './map.ts';

// One batch of soft, depth-tested glows for windows, lanterns and road crystals.
export function lights() {
  const positions: number[] = [],
    lanes: number[] = [];
  function add(x: number, y: number, z: number, lane = -1) {
    positions.push(x, y, z);
    lanes.push(lane);
  }
  for (let i = 0; i < 4; i++) {
    const [gx, gz] = GATES[i];
    for (const side of [-1, 1]) {
      add(
        gx + (gx !== centerX ? Math.sign(gx - centerX) * 1.5 : side * 1.38),
        campaign ? -100 : 0.8,
        gz + (gz !== centerZ ? Math.sign(gz - centerZ) * 1.5 : side * 1.38),
      );
    }
    const [x, z] = LANES[i].pts[0];
    add(x, lowland + 1.95, z, i);
  }

  // Two lamps per outer gate, appended after the portals.
  if (campaign) for (let i = 0; i < 8; i++) add(0, -100, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 1));
  const uniforms = {
    time: { value: 0 }, height: { value: 1 }, litLanes: { value: new THREE.Vector4() },
    portalTint: { value: climates.map(c => campaign ? new THREE.Color(c.crystal) : new THREE.Color(.12,.39,1.)) },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      attribute float lane;
      uniform float time, height;
      uniform vec4 litLanes;
      uniform vec3 portalTint[4];
      varying float glow;
      varying vec3 tint;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float pulse = sin(time * 1.74 + position.x + position.z);
        float lit = lane < 0. ? 0. : litLanes[int(max(lane, 0.))];
        glow = lane < 0. ? 0.36 + 0.07 * pulse : lit * (0.8 + 0.2 * sin(time * 4.));
        tint = lane >= 0. ? portalTint[int(max(0.,lane))] : vec3(1., .48, .09);
        float size = 2.2;
        gl_PointSize = clamp(height * (size + 6.8 * lit) / max(1., -eye.z), 1., 160.);
      }
    `,
      fragmentShader: `
      varying float glow;
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(tint, glow * pow(max(0., 1. - 2. * r), 2.8));
      }
    `,
    }),
  );
  function placeGate(i: number, x: number, y: number, z: number, turn: number, compact: boolean) {
    const pos = geo.attributes.position;
    const dx = Math.sin(turn),
      dz = Math.cos(turn);
    for (const side of [-1, 1]) {
      const across = side * (compact ? 1.17 : 1.38),
        along = compact ? 0.76 : 1.5;
      pos.setXYZ((i < 4 ? i * 3 : 12 + (i - 4) * 2) + Number(side > 0), x + dx * along + dz * across, y + 0.8, z + dz * along - dx * across);
    }
    pos.needsUpdate = true;
    geo.boundingSphere = null;
  }
  return { points, uniforms, placeGate };
}
