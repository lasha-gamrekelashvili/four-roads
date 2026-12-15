import * as T from 'three';
import { climate } from './climate.ts';
import { lowland } from './grade.ts';
import { Kit, ball, cyl } from './kit.ts';
import { mulberry32 } from './map.ts';
import { rimPoints } from './rim.ts';

// The coast has room for a few groups of eroded pillars. Favor the wider
// shelves, then leave stretches of open shoreline between their silhouettes.
export function rimStone() {
  const root = new T.Group(), k = new Kit(), rand = mulberry32(437);
  const rim = rimPoints().filter(p => p.side === 1 || p.side === 2);
  const candidates = rim.map(p => ({...p, score: p.width*(.6+rand())}));
  const anchors: typeof rim = [];
  for (const p of candidates.sort((a,b) => b.score-a.score)) {
    if (anchors.every(q => Math.hypot(q.x-p.x,q.z-p.z) > 11+rand()*4)) anchors.push(p);
  }

  function sandstone(x: number, z: number, radius: number, h: number) {
    const turn = rand()*Math.PI, lean = .1*(rand()-.5);
    const layer = (bottom: number, top: number, y: number, end: number, tint: number) => {
      const g = cyl(top*radius,bottom*radius,h*(end-y),7)
        .scale(1,1,.78).translate(0,h*(y+end)/2,0).rotateZ(lean).rotateY(turn);
      k.add(tint,g.translate(x,0,z));
    };
    layer(1,.76,-.14,.28,0xb75436);
    layer(.76,.7,.28,.36,0xf6a256);
    layer(.7,.52,.36,.64,0xca613a);
    layer(.52,.62,.64,.75,0xa64b38);
    layer(.8,.76,.75,.94,0xe88347);
    layer(.76,.67,.94,1,0xffca7a);
  }

  function basalt(x: number, z: number, r: number, height: number) {
    const angle = rand()*Math.PI;
    const column = (u: number, v: number, size: number, h: number, hot: boolean) => {
      const at = (top: number, base: number, y: number, end: number) =>
        cyl(top*size,base*size,(end-y)*h,6).rotateY(angle).translate(u,(y+end)*h/2,v);
      k.add(rand()<.5 ? 0x47394b : 0x514054,at(.93,1,-.13,.75));
      k.add(hot ? 0xff691c : 0x674e5c,at(.89,.89,.75,.79));
      k.add(0x443449,at(.91,.94,.79,.92));
      k.add(0x885855,at(.78,.91,.92,1));
    };
    column(x,z,r*.45,height,false);
    const count = 3+Math.floor(rand()*3);
    for (let i=0; i<count; i++) {
      const a = angle + i*Math.PI/3;
      column(x+Math.sin(a)*r*.63,z+Math.cos(a)*r*.63,r*(.29+rand()*.08),
        height*(.22+rand()*.57),i===1);
    }
  }

  function cactus(x: number, z: number, scale: number) {
    const turn = (rand()-.5)*1.6;
    const at = (g: T.BufferGeometry) => g.scale(scale,scale,scale).rotateY(turn).translate(x,0,z);
    for (const [u,y,h] of [[0,-.06,2.04],[-.44,.63,.88],[.44,.45,.66]]) {
      k.add(0x34856b,at(cyl(.14,.17,h,7).translate(u,y+h/2,0)));
      k.add(0x74ad56,at(ball(.14).translate(u,y+h,0)));
      if (u) k.add(0x34856b,at(cyl(.14,.14,.49,7).rotateZ(Math.PI/2).translate(u/2,y+.04,0)));
    }
  }

  for (const p of rim) {
    const east = p.side === 1, r = Math.min(p.width,1.8);
    const distance = Math.min(...anchors.map(q => Math.hypot(p.x-q.x,p.z-q.z)));
    if (climate(p.x,p.z).amount < .3) {
      if (distance<3.8) {
        for (const s of [-1,1]) {
          const radius = r*(s<0 ? .6 : .39);
          k.add(s<0 ? 0x69ac52 : 0x97cc66, new T.DodecahedronGeometry(radius)
            .translate(p.x+s*.36*r,radius*.6,p.z+s*.18*r));
        }
      }
      continue;
    }
    if (distance === 0) {
      if (east) basalt(p.x,p.z,r,r*(1.55+rand()*1.2));
      else if (rand()<.33) cactus(p.x,p.z,Math.min(r,1.18));
      else sandstone(p.x,p.z,r*.9,r*(1.06+rand()*.91));
      continue;
    }
    if (distance > 4.8 || rand()<.25) continue;
    if (!east && rand()<.36) cactus(p.x,p.z,Math.min(r, .71+rand()*.47));
    else if (east && rand()<.45) basalt(p.x,p.z,r*.82,r*(.66+rand()*.7));
    else for (const side of [-1,1]) {
      const size = (.29+rand()*.31)*r;
      const rock = new T.DodecahedronGeometry(size).rotateY(rand()*6).scale(1,.63,.74);
      k.add(east ? 0x624b56 : side<0 ? 0xc47845 : 0xf2ae63,rock.translate(p.x+side*r*.39,size*.24,p.z));
    }
  }
  if (!anchors.length) return root;
  const mesh = new T.Mesh(k.joined(),new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
  mesh.castShadow = mesh.receiveShadow = true;
  root.position.y = lowland;
  root.add(mesh);
  return root;
}
