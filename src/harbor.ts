import * as THREE from 'three';
import { Kit, box, cyl } from './kit.ts';
import { mulberry32, springX, streamBridgeX } from './map.ts';
import { lowland, seaLevel, width, height } from './relief.ts';
import { winter } from './season.ts';

export const landing = { x: 23, z: height / 2 + 13 };
const turf = winter ? 0xe1f3ff : 0xc0d556;
const timber = [0xf39a66, 0xe78b5e, 0xffaa74];

const stone = [0xb8aab7, 0x9b93a8, 0xcec0bf];

function assembled(k: Kit) {
  const m = new THREE.Mesh(k.joined(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  m.receiveShadow = m.castShadow = true;
  return m;
}

// A little clinker hull, three seats, a bowed canvas sail and a pennant.
export function skiff() {
  const k = new Kit();
  const hull = (rt: number, rb: number, h: number, y: number) => cyl(rt, rb, h, 10).scale(1, 1, 2.14).translate(0, y, 0);
  k.add(0x98523e, hull(0.94, 0.56, 0.64, 0.17));
  k.add(0xf4ae72, hull(0.98, 0.98, 0.12, 0.52));
  k.add(0x99503a, hull(0.82, 0.82, 0.035, 0.59));
  for (const z of [-1, 0, 1]) k.add(0xf8b475, box(z ? 1.35 : 1.75, 0.09, 0.34).translate(0, 0.63, z));
  k.add(0xa25e48, cyl(0.055, 0.09, 3.44).translate(0, 2.28, 0));
  // Bend a single piece of canvas so both sides remain smooth at close zoom.
  const sail = new THREE.BoxGeometry(1, 1, 0.052, 1, 8, 1);
  const pos = sail.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5;
    pos.setXYZ(i, pos.getX(i) * (2.3 - 0.86 * t), 1.07 + t * 2.55, pos.getZ(i) + 0.36 * Math.sin(t * Math.PI));
  }
  sail.computeVertexNormals();
  k.add(0xfff1cf, sail);
  k.add(0xf5784c, box(1.5, 0.12, 0.077).translate(0, 3.64, 0));
  k.add(0xd85439, box(0.84, 0.32, 0.035).translate(0.4, 3.83, 0));
  return assembled(k);
}

function ocean(clock: THREE.IUniform<number>) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { clock },
    vertexShader: `varying vec2 p;
    void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p; uniform float clock;
    float noise(vec2 cell){return fract(sin(dot(cell,vec2(42.1,73.41)))*7381.2);}
    void main(){
      vec2 q=vec2(.865*p.x-.5*p.y,.5*p.x+.865*p.y);
      vec2 cell=q*vec2(.39,1.08);
      cell.x+=floor(cell.y)*.43;
      float seed=noise(floor(cell));
      float phase=sin(clock*1.55+seed*14.+q.y*.45);
      float d=length(p/vec2(78.,49.));
      vec3 c=mix(vec3(.08,.73,.76),vec3(.37,.82,.91),smoothstep(.84,1.62,d));
      c+=.018*phase;
      vec2 v=abs(fract(cell)-.5);
      float sparkle=1.-smoothstep(.32,.38,v.x+v.y*3.);
      c+=sparkle*smoothstep(.92,1.,phase)*.52;
      gl_FragColor=vec4(c,1.);
    }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1250, 1250).rotateX(-Math.PI / 2), mat);
  sea.position.y = seaLevel;
  return sea;
}

export function coastLife() {
  const root = new THREE.Group(),
    k = new Kit(),
    rand = mulberry32(448);
  const clock = { value: 0 };
  const boats: THREE.Mesh[] = [];
  const foam: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const edge = width / 2;
  for (const s of [-1, 1]) {
    // A spring at the top of a cleft on each wing of the island.
    const local = (g: THREE.BufferGeometry, x: number, y: number, z: number) =>
      g.translate(x, y, z).rotateY(s < 0 ? Math.PI : 0);
    const streamY = lowland - 0.5;
    const lip = edge + 4;
    for (let j = 0; j < 11; j++) {
      const a = (j / 10 - 0.5) * Math.PI;
      const x = springX - Math.cos(a) * 2.4,
        z = Math.sin(a) * 3.27,
        h = 3.6 + rand() * 1.4;
      k.add(stone[j % 3], local(cyl(1, 1.62, h, 6), x, lowland + h / 2 - 0.32, z));
      k.add(turf, local(cyl(0.83, 1.09, 0.28, 6), x, lowland + h - 0.22, z));
    }
    k.add(stone[0], local(box(2.48, 4.12, 3.42), springX - 1.38, lowland + 1.69, 0));
    k.add(0x62dced, local(box(2.48, 0.19, 2.76), springX - 1.14, lowland + 3.79, 0));
    for (let i = 0; i < 2; i++) {
      const x = i ? lip : springX,
        top = i ? streamY : lowland + 3.83,
        bottom = i ? seaLevel : streamY;
      // A shallow lip, an accelerating sheet and broken white water below.
      for (let j = -4; j <= 4; j++) {
        const z = j * 0.312;
        const h = top - bottom + 0.14;
        water.push(local(box(0.6, h, 0.33), x + rand() * 0.18, bottom + h / 2, z));
        k.add(0xbafffa, local(box(0.64, 0.11, 0.33), x + 0.05, top + 0.05, z));
        for (let b = 0; b < 2; b++) {
          foam.push(
            local(
              new THREE.IcosahedronGeometry(0.32 + rand() * 0.3).scale(1, 0.49, 1),
              x + 0.45 + b * 0.41,
              bottom + 0.09,
              z + rand() * 0.32,
            ),
          );
        }
      }
    }
    k.add(0x48c9da, local(box(lip - springX + 4, 0.22, 2.98), (lip + springX - 4) / 2, streamY - 0.11, 0));
    for (const side of [-1, 1])
      for (let j = 0; j < 17; j++) {
        const r = 0.52 + rand() * 0.58;
        k.add(
          stone[j % 3],
          local(new THREE.DodecahedronGeometry(r), springX - 3 + j * 1.06, lowland - 0.04, side * (2 + rand() * 0.56)),
        );
      }
    // Narrow arched footbridge over the stream.
    for (let j = -6; j <= 6; j++) {
      const z = j * 0.47,
        y = lowland + 0.43 - 0.041 * z * z;
      k.add(timber[(j + 6) % 3], local(box(2.35, 0.19, 0.45).rotateX(0.082 * z), streamBridgeX, y, z));
      for (const x of [streamBridgeX - 1, streamBridgeX + 1]) {
        if (j % 3 === 0) k.add(0x974e39, local(box(0.16, 0.91, 0.16), x, y + 0.37, z));
        k.add(0xd07246, local(box(0.12, 0.13, 0.49).rotateX(0.082 * z), x, y + 0.78, z));
      }
    }
    // Wind-carved hills and short shelves behind the portals.
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const x = springX + 1 + rand() * 6,
          z = sign * (20 + rand() * 7);
        const r = 2 + rand() * 2.5,
          h = 2.35 + 4 * Math.max(0, 1 - Math.hypot(x - springX - 3, Math.abs(z) - 23) / 7);
        k.add(stone[i % 3], local(cyl(r * 0.62, r, h + 0.32, 6).rotateY(i), x, lowland + h / 2 - 0.2, z));
        k.add(turf, local(cyl(r * 0.5, r * 0.66, 0.29, 6).rotateY(i), x, lowland + h + 0.07, z));
      }
    }
    // Boardwalk down to a sheltered landing.
    const dockX = landing.x,
      start = height / 2 + 1.9;
    for (let i = 0; i < 28; i++) {
      const y = lowland + 0.25 - Math.min(4.94, Math.max(0, i - 7) * 0.34);
      k.add(timber[i % 3], local(box(i < 24 ? 2.57 : 5.6, 0.21, 0.455), dockX, y, start + i * 0.48));
      if (i % 3 === 0)
        for (const dx of [-1.11, 1.11]) {
          const h = y - seaLevel + 1;
          k.add(0x9f5944, local(cyl(0.14, 0.17, h, 7), dockX + dx, seaLevel + h / 2 - 0.34, start + i * 0.48));
        }
    }
    const boat = skiff();
    boat.position.set(s * 20, seaLevel, s * (height / 2 + 17.5));
    boats.push(boat);
    root.add(boat);
    for (const [cx, cz, r] of [
      [-47, height / 2 + 14, 4.9],
      [55, height / 2 + 12, 3.6],
      [edge + 12, -16, 4.3],
      [33, height / 2 + 22, 2.45],
    ]) {
      k.add(0xffdfae, local(cyl(r, r * 1.17, 0.48, 10), cx, seaLevel + 0.08, cz));
      for (let j = 0; j < 7; j++) {
        const x = cx + Math.sin(j) * r * 0.48,
          z = cz + Math.cos(j) * r * 0.42,
          h = 1 + rand() * 2;
        k.add(stone[j % 3], local(cyl(r * 0.3, r * 0.5, h, 6), x, seaLevel + h / 2 + 0.15, z));
        if (j % 2) k.add(turf, local(cyl(r * 0.26, r * 0.315, 0.21, 6), x, seaLevel + h + 0.18, z));
      }
    }
  }
  const falls = new Kit(),
    suds = new Kit();
  falls.add(0x70dff4, ...water);
  suds.add(0xe2fffc, ...foam);
  const flow = assembled(falls),
    spray = assembled(suds);
  // Moving bands follow the fall down the world Y axis.
  flow.material.onBeforeCompile = (shader) => {
    shader.uniforms.elapsed = clock;
    shader.fragmentShader =
      'uniform float elapsed; varying vec3 fallPoint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float band=fract(fallPoint.y*.45+elapsed*1.6+floor(fallPoint.z*4.)*.643);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,1.,1.),.64*smoothstep(.71,.97,band));`,
      );
    shader.vertexShader =
      'varying vec3 fallPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfallPoint=position;');
  };
  root.add(ocean(clock), assembled(k), flow, spray);

  const birds = Array.from({ length: 5 }, () => {
    const bird = new THREE.Group();
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(
        box(0.57, 0.06, 0.2).translate(s * 0.284, 0, 0),
        new THREE.MeshBasicMaterial({ color: 0xfff9eb }),
      );
      bird.add(wing);
    }
    root.add(bird);
    return bird;
  });
  let voyage=0,last=0;
  function update(t: number,away=false) {
    voyage=THREE.MathUtils.damp(voyage,away?1:0,.42,Math.max(0,t-last));last=t;
    boats[1].position.z=height/2+17.5+voyage*72;
    boats[1].position.x=20+voyage*20;
    clock.value = t;
    spray.position.y = 0.065 * Math.sin(t * 5);
    boats.forEach((boat, i) => {
      boat.position.y = seaLevel + 0.13 * Math.sin(t * 1.35 + i);
      boat.rotation.set(0.045 * Math.sin(t + i), 0.46 + Math.PI * i + 0.045 * Math.sin(t * 0.53), 0.064 * Math.sin(t * 1.7));
    });
    birds.forEach((b, i) => {
      const a = t * 0.071 + i * 0.044,
        r = 38 + Math.abs(i - 2) * 1.65;
      b.position.set(1.4 * r * Math.cos(a), 8 + Math.sin(a * 4 + i), r * Math.sin(a));
      b.rotation.y = -a;
      const flap = 0.18 + 0.53 * Math.sin(t * 4.1 + i);
      b.children[0].rotation.z = -flap;
      b.children[1].rotation.z = flap;
    });
  }
  update(0);
  return { root, update };
}
