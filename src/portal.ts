import * as THREE from 'three';
import { box, cyl, shape } from './kit.ts';
import { winter } from './season.ts';
import { mulberry32 } from './map.ts';

// Local +Z points down the lane. The far face of the southern entrance
// reclines further so the portal is visible over its own lintel.
export function gateway(side: number) {
  const lean = [0.12, 0.89, 1.08, 0.31][side];
  const h = side === 2 ? 2.92 : 4.1;
  const run = h * Math.tan(lean);
  const rise = (g: THREE.BufferGeometry, x: number, y: number, z: number) =>
    g.translate(x, y / Math.cos(lean), z).rotateX(-lean);
  const root = shape('pass-' + side, (k) => {
    const rand = mulberry32(611 + side);
    const rock = [0x878098, 0x9e91a1, 0xafa8ad, 0x7e7991];
    const turf = winter ? [0xebf5ff, 0xd6e2f5] : [0xcad955, 0xb6cc48];
    function bluff(x: number, y: number, z: number, r: number, d: number, i: number) {
      const tilt = (rand() - 0.5) * 0.19;
      const at = (g: THREE.BufferGeometry, dy: number) =>
        g
          .scale(r, 1, d)
          .rotateZ(tilt)
          .rotateY(rand() * 0.08)
          .translate(x, dy, z);
      k.add(rock[i % 4], at(cyl(0.82, 1.1, y + 0.46, 7), y / 2 - 0.23));
      k.add(turf[i % 2], at(cyl(0.72, 0.84, 0.24, 7), y + 0.09));
      k.add(turf[(i + 1) % 2], at(cyl(0.54, 0.72, 0.16, 7), y + 0.28));
      if (i % 2) k.add(turf[0], at(cyl(0.9, 0.94, 0.12, 7), y * 0.64));
    }
    // A continuous mountain behind the doorway, flanked by staggered outcrops.
    bluff(0, h + 0.83, -run - 2.72, 3.45, 2.38, 0);
    bluff(-0.75, h + 1.55, -run - 3.55, 2.55, 2.45, 1);
    for (const s of [-1, 1]) {
      bluff(s * 3.24, h + 0.47, -run - 1.82, 1.72, 2.18, 2);
      bluff(s * 3.62, h * 0.77, -run * 0.54 - 1.25, 1.55, 1.74, 1);
      bluff(s * 4.81, h * 0.5, -1.94, 1.44, 1.92, 3);
      for (let i = 0; i < 5; i++) {
        const r = 0.4 + rand() * 0.68;
        k.add(
          i % 2 ? 0xd5cad0 : 0xb3abb6,
          new THREE.DodecahedronGeometry(r)
            .scale(1, 1.32, 0.84)
            .rotateY(rand() * 6)
            .translate(s * (2.7 + rand() * 3), 0.32, -0.38 - rand() * 1.28),
        );
      }
      for (let i = 0; i < 3; i++) {
        const x = s * (1.13 + i * 0.48),
          size = i === 1 ? 1.3 : 0.84;
        const at = (g: THREE.BufferGeometry, y: number) =>
          g
            .translate(0, y, 0)
            .rotateZ(-s * (i - 0.65) * 0.43)
            .translate(x, h + 1.09, -run - 2.05);
        k.add(0x75bff7, at(cyl(0.26, 0.18, size, 5), size * 0.5));
        k.add(0xb5eaff, at(cyl(0.005, 0.26, 0.38, 5), size + 0.19));
      }
    }
    // Stone reveal and projecting lintel. The road itself stays unobstructed.
    k.add(0x514969, rise(box(5.2, h / Math.cos(lean) + 0.4, 1.55), 0, h * 0.5, -0.83));
    for (const s of [-1, 1]) {
      k.add(0x9996b9, rise(box(0.62, h / Math.cos(lean), 0.63), s * 1.99, h / 2, 0.18));
      k.add(0xeae5ef, rise(box(0.15, h / Math.cos(lean), 0.15), s * 1.73, h / 2, 0.5));
      for (const y of [0.17, h - 0.16]) k.add(0xcac5d8, rise(box(0.9, 0.37, 0.93), s * 2, y, 0.16));
      k.add(0xfef5ec, cyl(0.1, 0.15, 2, 8).translate(s * 2.04, 1, 2.26));
      k.add(
        0xaaa4be,
        cyl(0.26, 0.29, 0.26, 8).translate(s * 2.04, 0.15, 2.26),
        cyl(0.24, 0.17, 0.23, 8).translate(s * 2.04, 2, 2.26),
      );
      k.glow(0xbceaff, new THREE.OctahedronGeometry(0.2).translate(s * 2.04, 2.32, 2.26));
    }
    k.add(0xbcb5cf, rise(box(5.25, 0.52, 1.15), 0, h + 0.11, 0.1));
    k.add(0xebe6ec, rise(box(5.51, 0.17, 1.26), 0, h + 0.4, 0.1));
    k.add(turf[0], rise(box(5.24, 0.23, 1.24), 0, h + 0.59, -0.1));
    for (let i = 0; i < 5; i++) k.add(0xdad8ea, box(3.4, 0.26 - i * 0.039, 0.6).translate(0, 0.021, 0.28 + i * 0.64));
  });

  const uniforms = { clock: { value: 0 }, power: { value: 0 } };
  const door = new THREE.Mesh(
    rise(new THREE.PlaneGeometry(3.42, h / Math.cos(lean)), 0, h / 2, 0.08),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v; uniform float clock,power;
        void main(){
          float t=clock*.84;
          vec2 p=v-.5;
          float edge=smoothstep(.0,.23,min(.5-abs(p.x),.5-abs(p.y)));
          float ripples=sin(25.*p.x+sin(7.*p.y-t)+t)*.06+sin(p.x*11.-t)*.07;
          float light=clamp(.28+edge*.59+ripples-p.y*.54,.0,1.);
          vec3 color=mix(vec3(.105,.076,.55),vec3(.56,.91,1.),light);
          color+=power*(.06+.08*sin(t*3.)+.18*edge);
          gl_FragColor=vec4(mix(vec3(.06,.047,.18),color,.68+.32*power),1.);
        }`,
    }),
  );
  root.add(door);
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 5.1).rotateX(-Math.PI / 2).translate(0, 0.166, 2.5),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: door.material.vertexShader,
      fragmentShader: `varying vec2 v;uniform float clock,power;
        void main(){float a=(1.-smoothstep(.05,1.,length(vec2(2.*v.x-1.,1.-v.y))));
        gl_FragColor=vec4(.2,.45,1.,a*a*(.4+power*.56+.1*sin(clock*2.)));}`,
    }),
  );
  root.add(spill);
  return { root, uniforms };
}
