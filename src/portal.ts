import * as THREE from 'three';
import { box, cyl, shape } from './kit.ts';
import { winter } from './season.ts';
import { mulberry32 } from './map.ts';
import { campaign } from './world.ts';
import { climates } from './climate.ts';

// Local +Z points down the lane. The far face of the southern entrance
// reclines further so the portal is visible over its own lintel.
export function gateway(side: number) {
  const climate = campaign ? climates[side] : null;
  const lean = [0.12, 0.89, 1.08, 0.31][side];
  const h = side === 2 ? 2.92 : 4.1;
  const run = h * Math.tan(lean);
  const rise = (g: THREE.BufferGeometry, x: number, y: number, z: number) =>
    g.translate(x, y / Math.cos(lean), z).rotateX(-lean);
  const root = shape('pass-' + side, (k) => {
    const rand = mulberry32(611 + side);
    const rock = climate ? [.79,1,1.2,.64].map(v => climate.stone.clone().multiplyScalar(v).getHex())
      : [0x878098, 0x9e91a1, 0xafa8ad, 0x7e7991];
    const turf = climate ? [climate.ledge,climate.soil] : winter ? [0xebf5ff, 0xd6e2f5] : [0xcad955, 0xb6cc48];
    const trim = climate?.light ?? 0xeae5ef;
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
          climate ? rock[i%4] : i % 2 ? 0xd5cad0 : 0xb3abb6,
          new THREE.DodecahedronGeometry(r)
            .scale(1, 1.32, 0.84)
            .rotateY(rand() * 6)
            .translate(s * (2.7 + rand() * 3), 0.32, -0.38 - rand() * 1.28),
        );
      }
      const x0 = s*3.51, z0 = -run-1.58;
      if (climate && side === 1) {
        // Fractured basalt columns with bright seams just below the rim.
        for (let i=0; i<3; i++) {
          const x=x0+s*(i-1)*.79, z=z0+i*.56, y=h+[1.45,2.65,1.06][i];
          k.add(rock[3], cyl(.52,.76,y,6).translate(x,y/2,z));
          k.glow(climate.crystal,cyl(.54,.56,.24,6).translate(x,y-.63,z));
          k.add(rock[1],cyl(.51,.54,.39,6).translate(x,y,z));
        }
      } else if (climate && side === 2) {
        // Twin sandstone obelisks and gilt tips.
        const y=h+2.24;
        const shaft=(a:number,b:number,height:number,base:number) =>
          cyl(a,b,height,4).rotateY(Math.PI/4).translate(x0,base+height/2,z0);
        k.add(0xf4ab61,shaft(.6,1.06,y,0));
        k.add(0x983c2e,shaft(.7,.7,.19,y-.37));
        k.add(climate.crystal,shaft(.78,.78,.26,y),shaft(0,.78,1.1,y+.26));
      } else if (climate && side === 3) {
        // A leafy canopy framing the opening, with hanging strands of ivy.
        const y=h+(s>0 ? 1.35 : 1.92);
        k.add(0x724532,cyl(.39,.81,y,7).translate(x0,y/2,z0));
        for (let i=0; i<4; i++) {
          const bough = new THREE.DodecahedronGeometry(1.42).scale(1,.82,1);
          k.add([0x217460,0x45a34d,0x73c051,0xaad356][i],bough.translate(x0+s*(i-1.5)*.84,y+Math.sin(i),z0+i*.33));
        }
        for (let i=0; i<7; i++) {
          k.add(i%2 ? 0x69b74a : 0x38834d,new THREE.OctahedronGeometry(.31)
            .scale(.93,1.47,1).translate(s*(2.51+.17*Math.sin(i)),h+.74-i*.33,-run+.97));
        }
      } else for (let i = 0; i < 3; i++) {
        const x = s * (1.13 + i * 0.48),
          size = (i === 1 ? 1.3 : 0.84) * (climate ? 1.85 : 1);
        const at = (g: THREE.BufferGeometry, y: number) =>
          g
            .translate(0, y, 0)
            .rotateZ(-s * (i - 0.65) * 0.43)
            .translate(x, h + 1.09, -run - 2.05);
        const r = climate ? .47 : .26;
        k.add(climate?.crystal ?? 0x75bff7, at(cyl(r, r*.7, size, 5), size * 0.5));
        k.add(climate?.light ?? 0xb5eaff, at(cyl(0.005, r, r*1.5, 5), size + r*.75));
      }
    }
    // Stone reveal and projecting lintel. The road itself stays unobstructed.
    k.add(climate ? rock[3] : 0x514969, rise(box(5.2, h / Math.cos(lean) + 0.4, 1.55), 0, h * 0.5, -0.83));
    for (const s of [-1, 1]) {
      k.add(climate ? rock[2] : 0x9996b9, rise(box(0.62, h / Math.cos(lean), 0.63), s * 1.99, h / 2, 0.18));
      k.add(trim, rise(box(0.15, h / Math.cos(lean), 0.15), s * 1.73, h / 2, 0.5));
      for (const y of [0.17, h - 0.16]) k.add(climate?.ledge ?? 0xcac5d8, rise(box(0.9, 0.37, 0.93), s * 2, y, 0.16));
      k.add(0xfef5ec, cyl(0.1, 0.15, 2, 8).translate(s * 2.04, 1, 2.26));
      k.add(
        climate?.rock ?? 0xaaa4be,
        cyl(0.26, 0.29, 0.26, 8).translate(s * 2.04, 0.15, 2.26),
        cyl(0.24, 0.17, 0.23, 8).translate(s * 2.04, 2, 2.26),
      );
      k.glow(climate?.crystal ?? 0xbceaff, new THREE.OctahedronGeometry(0.2).translate(s * 2.04, 2.32, 2.26));
    }
    k.add(climate?.rock ?? 0xbcb5cf, rise(box(5.25, 0.52, 1.15), 0, h + 0.11, 0.1));
    k.add(climate?.crystal ?? 0xebe6ec, rise(box(5.51, 0.17, 1.26), 0, h + 0.4, 0.1));
    k.add(turf[0], rise(box(5.24, 0.23, 1.24), 0, h + 0.59, -0.1));
    if (climate && side === 2) {
      k.add(climate.crystal,rise(cyl(.77,.77,.2,12).rotateX(Math.PI/2),0,h+.2,.85));
      k.glow(climate.light,rise(cyl(.53,.53,.2,12).rotateX(Math.PI/2),0,h+.2,.97));
    }
    for (let i = 0; i < 5; i++) k.add(climate?.ledge ?? 0xdad8ea, box(3.4, 0.26 - i * 0.039, 0.6).translate(0, 0.021, 0.28 + i * 0.64));
  });

  const uniforms = {
    clock: { value: 0 }, power: { value: 0 },
    shade: { value: climate ? new THREE.Color(climate.shadow) : new THREE.Color(.105,.076,.55) },
    gleam: { value: climate ? new THREE.Color(climate.light) : new THREE.Color(.56,.91,1.) },
    spillColor: { value: climate ? new THREE.Color(climate.crystal) : new THREE.Color(.2,.45,1.) },
  };
  const door = new THREE.Mesh(
    rise(new THREE.PlaneGeometry(3.42, h / Math.cos(lean)), 0, h / 2, 0.08),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v; uniform float clock,power;
        uniform vec3 shade,gleam;
        void main(){
          float t=clock*.84;
          vec2 p=v-.5;
          float edge=smoothstep(.0,.23,min(.5-abs(p.x),.5-abs(p.y)));
          float ripples=sin(25.*p.x+sin(7.*p.y-t)+t)*.06+sin(p.x*11.-t)*.07;
          float light=clamp(.28+edge*.59+ripples-p.y*.54,.0,1.);
          vec3 color=mix(shade,gleam,light);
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
        uniform vec3 spillColor;
        void main(){float a=(1.-smoothstep(.05,1.,length(vec2(2.*v.x-1.,1.-v.y))));
        gl_FragColor=vec4(spillColor,a*a*(.4+power*.56+.1*sin(clock*2.)));}`,
    }),
  );
  root.add(spill);
  return { root, uniforms };
}
