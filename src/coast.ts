import * as THREE from 'three';
import { Kit, box, cyl, cone } from './kit.ts';
import { mulberry32, springX, streamBridgeX } from './map.ts';
import { lowland, seaLevel, width, height } from './relief.ts';
import { weatherStone } from './climate.ts';
import { campaign } from './world.ts';
import { winter } from './season.ts';

const turf = winter ? 0xe1f3ff : 0xc0d556;
const timber = [0xf39a66, 0xe78b5e, 0xffaa74];

const stone = [0xb8aab7, 0x9b93a8, 0xcec0bf];

function assembled(k: Kit) {
  const m = new THREE.Mesh(k.joined(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  m.receiveShadow = m.castShadow = true;
  return m;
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

// Small offshore silhouettes echo the terrain on their own side of the
// island. All the stone and vegetation share the coast's static mesh.
function offshore(k: Kit) {
  const rand = mulberry32(1401);
  const shelf = (x: number,z: number,r: number,h: number,color: number,cap: number) => {
    const turn = rand()*Math.PI;
    const at = (g: THREE.BufferGeometry,y: number) => g.scale(1,1,.81).rotateY(turn).translate(x,seaLevel+y,z);
    k.add(color,at(cyl(r*.75,r,h+.7,7),(h-.7)/2));
    k.add(cap,at(cyl(r*.66,r*.78,.24,7),h+.09));
  };
  // Eroded sandstone arch off the south-west headland.
  const arch = (g: THREE.BufferGeometry,x: number,y: number,z: number) =>
    g.translate(x,y,z).rotateY(.38).translate(-62,seaLevel,87);
  for (const s of [-1,1]) {
    k.add(0xffdaa2,arch(cyl(3.5,4,.6,8),s*5,-.06,0));
    k.add(0xb6593e,arch(cyl(2,3.1,4.3,7),s*5,1.9,0));
    k.add(0xe9884e,arch(cyl(3.1,2.35,2.65,7),s*4.45,4.7,0));
    k.add(0xd57547,arch(cyl(1.2,1.72,2.8+s,6),s*7.1,1.15+s*.5,.64));
  }
  k.add(0xb95339,arch(cyl(6.88,5.3,1.6,9).scale(1,1,.39),-.1,6.21,0));
  k.add(0xef9256,arch(cyl(6.43,6.9,1.1,9).scale(1,1,.39),-.1,7.54,0));
  k.add(0xffc676,arch(cyl(5.48,6.5,.45,9).scale(1,1,.39),-.1,8.25,0));
  shelf(-66,91,1.14,.95,0xc67949,0xffcf7d);

  // The green islets have a steep stone foot and a small grove on top.
  for (const [x,z,r] of [[-109,15,5.4],[-105,-41,3.8],[57,76,4.2]]) {
    const h=r*.71;
    shelf(x,z,r,h,0x8b8194,0x97cc52);
    shelf(x-r*.61,z+r*.46,r*.52,h*.47,0xa597a5,0xb1d867);
    for (let j=0;j<3;j++) {
      const u=x+Math.sin(j*2.3)*r*.33, v=z+Math.cos(j*2.3)*r*.32, size=r*(.29+.13*rand());
      k.add(0x673926,cyl(.12,.24,size*1.72,6).translate(u,seaLevel+h+size*.78,v));
      k.add(j===0?0x90c85b:0x489e61,new THREE.DodecahedronGeometry(size)
        .scale(.93,1.18,.95).translate(u,seaLevel+h+size*1.87,v));
    }
  }
  for (const [x,z] of [[109,-16],[94,56]]) {
    for (let i=0;i<8;i++) {
      const a=i*2.4, r=i===0 ? 0 : 1.7+rand()*2.4;
      shelf(x+Math.cos(a)*r,z+Math.sin(a)*r,2.64-r*.36,7.3-r*1.4+rand(),0x4d3e53,0x986050);
    }
  }
  for (const [x,z,r] of [[-15,-80,5.5],[-7,-81,2.2],[49,-83,4.4],[55,-84,2.2],[43,-86,1.2]]) {
    shelf(x,z,r,.38,0x6ec8e6,0xf1fcff);
    if (r>4) {
      k.add(0x9fdbf3,cyl(.64,r*.55,4,5).rotateZ(.12).translate(x,seaLevel+2,z));
      k.add(0xdffbff,cyl(.23,r*.32,2,5).rotateZ(.12).translate(x-.23,seaLevel+3.58,z));
    }
  }
}

// Water, falls and birds along the island coast.
export function coastLife() {
  const root = new THREE.Group(),
    k = new Kit(),
    rand = mulberry32(448);
  const clock = { value: 0 };
  const foam: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const edge = width / 2;
  for (const s of [-1, 1]) {
    // A spring at the top of a cleft on each wing of the island.
    const local = (g: THREE.BufferGeometry, x: number, y: number, z: number) =>
      g.translate(x, y, z).rotateY(s < 0 ? Math.PI : 0);
    // The eastern spring drains the volcanic shelf into the sea.
    const molten = campaign && s > 0;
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
    k.add(molten ? 0xff8121 : 0x62dced, local(box(2.48, 0.19, 2.76), springX - 1.14, lowland + 3.79, 0));
    for (let i = 0; i < 2; i++) {
      const x = i ? lip : springX,
        top = i ? streamY : lowland + 3.83,
        bottom = i ? seaLevel : streamY;
      // A shallow lip, an accelerating sheet and broken white water below.
      for (let j = -4; j <= 4; j++) {
        const z = j * 0.312;
        const h = top - bottom + 0.14;
        water.push(local(box(0.6, h, 0.33), x + rand() * 0.18, bottom + h / 2, z));
        k.add(molten ? 0xffce43 : 0xbafffa, local(box(0.64, 0.11, 0.33), x + 0.05, top + 0.05, z));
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
    k.add(molten ? 0xff5416 : 0x48c9da, local(box(lip - springX + 4, 0.22, 2.98), (lip + springX - 4) / 2, streamY - 0.11, 0));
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
      k.add(molten ? stone[(j + 6) % 3] : timber[(j + 6) % 3], local(box(2.35, 0.19, 0.45).rotateX(0.082 * z), streamBridgeX, y, z));
      for (const x of [streamBridgeX - 1, streamBridgeX + 1]) {
        if (j % 3 === 0) k.add(molten ? 0x473549 : 0x974e39, local(box(0.16, 0.91, 0.16), x, y + 0.37, z));
        k.add(molten ? 0x786273 : 0xd07246, local(box(0.12, 0.13, 0.49).rotateX(0.082 * z), x, y + 0.78, z));
      }
    }
    // Wind-carved hills and short shelves behind the portals.
    if (!campaign) for (const sign of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const x = springX + 1 + rand() * 6,
          z = sign * (20 + rand() * 7);
        const r = 2 + rand() * 2.5,
          h = 2.35 + 4 * Math.max(0, 1 - Math.hypot(x - springX - 3, Math.abs(z) - 23) / 7);
        k.add(stone[i % 3], local(cyl(r * 0.62, r, h + 0.32, 6).rotateY(i), x, lowland + h / 2 - 0.2, z));
        k.add(turf, local(cyl(r * 0.5, r * 0.66, 0.29, 6).rotateY(i), x, lowland + h + 0.07, z));
      }
    }
    if (!campaign) for (const [cx, cz, r] of [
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
  if (campaign) {
    offshore(k);
    // The western lake sits beneath a hanging valley. Split its cascade
    // across a mossy intermediate shelf before it reaches the lake.
    const pillar = (x: number, z: number, r: number, h: number) => {
      const a = rand()*3;
      k.add(stone[Math.floor(rand()*3)],cyl(r*.8,r,h+1,6).rotateY(a).translate(x,lowland+(h-1)/2,z));
      k.add(0x97bb57,cyl(r*.75,r*.82,.2,6).rotateY(a).translate(x,lowland+h,z));
      if (Math.abs(x+36)>2.85) {
        const scale = .7 + rand()*.58;
        k.add(0x633a2e,cyl(.085,.12,.85,5).translate(x,lowland+h+.38,z));
        for (let n=0; n<3; n++) {
          const crown = cone(scale*(.8-.13*n),1.45*scale,7).rotateY(a+n*.47);
          k.add([0x286657,0x428453,0x92b853][n],crown.translate(x,lowland+h+(.99+n*.5)*scale,z));
        }
      }
      for (let n=0; n<3; n++) {
        const size = r*(.34+rand()*.4);
        k.add(stone[n],new THREE.DodecahedronGeometry(size).scale(1,1.3,1)
          .translate(x+Math.sin(a+n)*r,lowland-.13,z+Math.cos(a+n)*r));
      }
    };
    for (const side of [-1,1]) {
      for (let i=0; i<6; i++) {
        const t = i/5;
        pillar(-36 + side*(2.2+rand()*2.4),-30+9*t,1.1+rand(),12*(1-t)+rand()*3);
      }
    }
    for (const [x,z,w,top,floor] of [[-36,-26,3.2,11.2,4.6],[-35.7,-22.6,4.4,4.6,-.52]]) {
      pillar(x,z-2,w*.6,top-.43);
      k.add(0x52cddb,cyl(w*.55,w*.58,.23,10).translate(x,lowland+top-.11,z-1.7));
      for (let j=0; j<13; j++) {
        const u = x + (j-6)*w/13, v = z + rand()*.28 - Math.abs(j-6)*.064;
        const h = top-floor+.12;
        water.push(box(w/12,h,.68).rotateX(-.09).translate(u,lowland+top-h/2,v));
        k.add(0x97f3f1,box(w/12,.14,1.44).translate(u,lowland+top,v-h*.045-.49));
        k.add(0xe1fffd,box(w/12,.14,.32).translate(u,lowland+top+.025,v-h*.045+.15));
        for (let b=0; b<2; b++) foam.push(new THREE.IcosahedronGeometry(.32+rand()*.49)
          .scale(1,.62,1.2).translate(u,lowland+floor+.13,v+h*.045+b*.52+.2));
      }
    }
  }
  const falls = new Kit(),
    suds = new Kit();
  falls.add(0x70dff4, ...water);
  for (const g of foam) {
    const east = campaign && g.attributes.position.getX(0)>0;
    suds.add(east ? 0xff8a23 : 0xe2fffc,g);
  }
  const flow = assembled(falls),
    spray = assembled(suds);
  // Moving bands follow the fall down the world Y axis.
  flow.material.onBeforeCompile = (shader) => {
    shader.uniforms.elapsed = clock;
    shader.uniforms.volcanic = {value:campaign};
    shader.fragmentShader =
      'uniform float elapsed; uniform bool volcanic; varying vec3 fallPoint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float band=fract(fallPoint.y*.45+elapsed*1.6+floor((fallPoint.x+fallPoint.z)*4.)*.643);
      if (volcanic && fallPoint.x>0.) {
        diffuseColor.rgb=mix(vec3(1.,.09,.005),vec3(1.,.57,.045),smoothstep(.2,.96,band));
        totalEmissiveRadiance+=vec3(.43,.065,.005);
      } else {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,1.,1.),.64*smoothstep(.71,.97,band));
      }`,
      );
    shader.vertexShader =
      'varying vec3 fallPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfallPoint=position;');
  };
  const banks = assembled(k);
  if (campaign) weatherStone(banks.geometry);
  root.add(ocean(clock), banks, flow, spray);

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
  function update(t: number) {
    clock.value = t;
    spray.position.y = 0.065 * Math.sin(t * 5);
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
