import {lowland} from './relief.ts';
import * as THREE from 'three';
import { GATES, LANES, centerX,centerZ } from './map.ts';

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
      add(gx + (gx!==centerX ? Math.sign(gx-centerX) * 1.5 : side * 1.38), 0.8, gz + (gz!==centerZ ? Math.sign(gz-centerZ) * 1.5 : side * 1.38));
    }
    const [x, z] = LANES[i].pts[0];
    add(x, lowland+1.95, z, i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('lane', new THREE.Float32BufferAttribute(lanes, 1));
  const uniforms = { time: { value: 0 }, height: { value: 1 }, litLanes: { value: new THREE.Vector4() } };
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
      varying float glow;
      varying vec3 tint;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float pulse = sin(time * 1.74 + position.x + position.z);
        float lit = lane < 0. ? 0. : litLanes[int(max(lane, 0.))];
        glow = lane < 0. ? 0.36 + 0.07 * pulse : lit * (0.8 + 0.2 * sin(time * 4.));
        tint = lane >= 0. ? vec3(.12, .39, 1.) : vec3(1., .48, .09);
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
  return { points, uniforms };
}
