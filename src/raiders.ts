import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ENEMIES } from './config.ts';
import type { EnemyId } from './config.ts';
import { Kit, ball, box, cone, cyl } from './kit.ts';

const ink = 0x201b30, steel = 0x555471, gold = 0xffb634, ivory = 0xffedc2;
const gem = (r: number) => new THREE.OctahedronGeometry(r);
const sides = [-1, 1];

// Large blocks of faction colour stay visible from overhead, even from behind.
export function enemyGeometry(type: EnemyId): THREE.BufferGeometry {
  const k = new Kit();
  // Store a hinge and signed swing angle for each articulated piece.
  const moving: THREE.BufferGeometry[] = [];
  function limb(y: number, z: number, angle: number, color: number, ...parts: THREE.BufferGeometry[]) {
    const group = new Kit();
    group.add(color, ...parts);
    const geo = group.joined();
    const joint = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    for (let i = 0; i < joint.count; i++) joint.setXYZ(i, y, z, angle);
    geo.setAttribute('joint', joint);
    moving.push(geo);
  }
  const cloth = ENEMIES[type].color;
  if (type === 'swarm') {
    // Jewel beetle with a split shell, little feet and luminous antennae.
    k.add(ink, ball(0.56).scale(1, 0.8, 1.25).translate(0, 0.46, 0),
      ball(0.36).translate(0, 0.46, 0.55));
    for (const s of sides) {
      k.add(cloth, ball(0.43).scale(0.78, 1, 1.48).translate(s * 0.26, 0.67, -0.08));
      k.add(0xffabcf, gem(0.16).translate(s * 0.28, 1.02, -0.03));
      k.add(ivory, ball(0.105).translate(s * 0.15, 0.56, 0.82));
      k.add(ink, cone(0.09, 0.48, 4).rotateZ(-s * 0.6).translate(s * 0.28, 0.89, 0.54));
      for (const z of [-0.36, 0, 0.36]) {
        limb(0.49, z, (z ? 0.55 : -0.55) * s, 0x53234a, box(0.14, 0.58, 0.15).rotateZ(s * 0.72).translate(s * 0.54, 0.28, z));
      }
    }
  } else if (type === 'runner') {
    // Fox with a swept tail, dark stockings and a red scarf.
    k.add(cloth, ball(0.46).scale(0.82, 0.88, 1.6).translate(0, 0.6, 0),
      ball(0.49).translate(0, 0.96, 0.54));
    limb(0.56, -0.39, 0.21, cloth,
      cyl(0.32, 0.09, 0.96, 6).rotateX(-0.89).translate(0, 0.83, -0.76));
    limb(0.56, -0.39, 0.21, ivory, cone(0.32, 0.48).rotateX(-0.89).translate(0, 1.283, -1.319));
    k.add(ivory,
      ball(0.29).scale(1.25, 0.7, 1).translate(0, 0.79, 0.87));
    k.add(ink, ball(0.12).translate(0, 0.87, 1.11));
    k.add(0xb92138, cyl(0.45, 0.42, 0.21).translate(0, 0.75, 0.32),
      box(0.24, 0.08, 0.94).rotateX(0.22).translate(0.14, 1.02, -0.2));
    for (const s of sides) {
      k.add(ink, cone(0.22, 0.58, 4).rotateZ(-s * 0.38).translate(s * 0.32, 1.35, 0.44),
        box(0.1, 0.13, 0.1).translate(s * 0.19, 1.05, 0.94));
      for (const z of [-0.38, 0.38]) limb(0.48, z, (z > 0 ? 0.87 : -0.87) * s, ink, cyl(0.12, 0.1, 0.46, 5).translate(s * 0.21, 0.25, z));
    }
  } else {
    const lord = type === 'boss', heavy = type !== 'grunt';
    const rim = lord ? gold : heavy ? 0xb0a4a0 : 0xff9a52;
    const width = heavy ? 0.55 : 0.38;
    const hood = lord ? 0x952694 : heavy ? 0xb22e50 : 0xf04430;
    k.add(ink, cyl(width, width * 0.91, 0.76).translate(0, 0.74, 0));
    k.add(cloth, cyl(width * 0.86, width * 1.23, 0.43).translate(0, 0.52, 0),
      box(width * 1.93, 0.92, 0.13).rotateX(0.36).translate(0, 0.72, -width));
    k.add(0x482438, cyl(width * 1.07, width * 1.1, 0.13).translate(0, 0.67, 0));
    k.add(gold, gem(0.14).translate(0, 0.69, width));
    k.add(hood, cyl(0.35, 0.46, 0.55).translate(0, 1.29, 0),
      cyl(0.18, 0.36, 0.14).translate(0, 1.63, 0));
    k.add(ink, box(0.56, 0.34, 0.21).translate(0, 1.27, 0.33));
    k.add(rim, cyl(0.39, 0.41, 0.085).translate(0, 1.47, 0));
    for (const s of sides) {
      limb(0.4, 0, s * 0.69, ink, box(0.26, 0.38, 0.36).translate(s * width * 0.55, 0.19, 0.05));
      limb(1, 0, -s * 0.64, ink,
        cyl(0.17, 0.15, 0.5, 6).translate(s * (width + 0.08), 0.74, 0.06));
      k.add(0xffed74, box(0.137, 0.075, 0.05).rotateZ(0.19 * s).translate(s * 0.135, 1.29, 0.44));
      k.add(heavy ? steel : cloth, ball(heavy ? 0.34 : 0.23).translate(s * width, 1, 0));
      limb(1, 0, -s * 0.64, rim, ball(heavy ? 0.23 : 0.16).translate(s * (width + 0.09), 0.62, 0.21));
      if (heavy) {
        k.add(ivory, cone(0.135, 0.56, 5).rotateZ(-s * 0.76).translate(s * 0.46, 1.62, 0));
        k.add(rim, gem(0.14).translate(s * 0.61, 1.25, 0.05));
      }
    }
    if (lord) {
      for (let i = 0; i < 6; i++) k.add(gold, cone(0.14, 0.47, 4).translate(0, 1.78, 0.31).rotateY(i * Math.PI / 3));
      k.add(0xff69c2, gem(0.19).translate(0, 1.81, 0));
    } else if (!heavy) {
      k.add(0x9c1d33, cone(0.24, 0.66, 5).rotateX(-1.17).translate(0, 1.59, -0.35));
    }
  }
  const body = k.joined();
  body.setAttribute('joint', new THREE.BufferAttribute(new Float32Array(body.attributes.position.count * 3), 3));
  return mergeGeometries([body, ...moving]);
}

function animate(vertex: string) {
  return 'attribute vec3 joint; attribute float stride;\n' + vertex.replace('#include <begin_vertex>', `
    vec3 transformed = position;
    float a = joint.z * stride;
    mat2 rotation = mat2(cos(a), sin(a), -sin(a), cos(a));
    transformed.yz = joint.xy + rotation * (position.yz - joint.xy);
  `);
}

export function raiderShadow() {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = shader => { shader.vertexShader = animate(shader.vertexShader); };
  return depth;
}

// Use instance colour as a status overlay so even dark armour flashes on hit.
export function raiderMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = animate(shader.vertexShader).replace('#include <color_vertex>', `
      vColor = vec4(color.rgb, 1.0);
      #ifdef USE_INSTANCING_COLOR
        float strength = max(instanceColor.r, max(instanceColor.g, instanceColor.b));
        vColor.rgb = color.rgb * (1.0 - strength) + instanceColor;
      #endif
    `);
  };
  return mat;
}
