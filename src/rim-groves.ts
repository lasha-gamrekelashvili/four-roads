import * as T from 'three';
import { climate } from './climate.ts';
import { broadleaf, pine } from './forest.ts';
import { lowland } from './grade.ts';
import { Kit, cyl } from './kit.ts';
import { mulberry32 } from './map.ts';
import { rimPoints } from './rim.ts';

// The ice grows in tilted fans above a little bank of windblown snow.
function iceFan() {
  const k = new Kit();
  for (const [x,z,r,h,lean] of [
    [-.12,-.17,.48,2.84,.1], [.41,.09,.32,1.72,-.28], [-.48,.24,.28,1.15,.38],
  ]) {
    const at = (g: T.BufferGeometry, y: number) => g.translate(0,y,0).rotateZ(lean).translate(x,-.15,z);
    k.add(0x6eb9de,at(cyl(r*.78,r,h,5),h*.5));
    k.add(0xc8f2ff,at(cyl(0,r*.78,.82*r,5),h+r*.41));
  }
  k.add(0xe6f8ff,new T.DodecahedronGeometry(.96).scale(1,.45,.78).translate(0,.07,0));
  return k.joined();
}

export function rimGroves() {
  const group = new T.Group(), rand = mulberry32(8043);
  const stands = { fir: [] as T.Matrix4[], ice: [] as T.Matrix4[], oak: [] as T.Matrix4[], lime: [] as T.Matrix4[] };
  const material = new T.MeshLambertMaterial({ vertexColors:true, flatShading:true });
  for (const {x,z,width,side} of rimPoints()) {
    if (side !== 0 && side !== 3) continue;
    // Taper the canopy at the ends of each little grove. The gaps are
    // longer than one span of branches so the coast stays visible.
    const cover = Math.cos((side===0 ? x-6 : z)*.31) + .47*Math.sin(x*.48+z*.45);
    if (cover + rand()*.42 < .12) continue;
    const snow = side===0 && climate(x,z).amount>.3;
    const ice = snow && rand()<.26;
    const kind = snow ? (ice ? 'ice' : 'fir') : rand()<.63 ? 'oak' : 'lime';
    const size = Math.min(.62 + rand()*.4 + cover*.22, width*(ice ? .96 : 1.16));
    const angle = rand()*Math.PI*2;
    const offset = Math.min(.48,width-size*(ice ? .96 : .24))*rand();
    stands[kind].push(new T.Matrix4().makeRotationY(rand()*Math.PI*2)
      .scale(new T.Vector3(size,size*(.88+.37*rand()),size))
      .setPosition(x+offset*Math.cos(angle),lowland,z+offset*Math.sin(angle)));
  }
  function batch(where: T.Matrix4[], model: () => T.BufferGeometry) {
    if (!where.length) return;
    const mesh = new T.InstancedMesh(model(),material,where.length);
    where.forEach((m,i) => mesh.setMatrixAt(i,m));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  batch(stands.fir,() => pine(82,false,true));
  batch(stands.ice,iceFan);
  batch(stands.oak,() => broadleaf(3));
  batch(stands.lime,() => broadleaf(0));
  return group;
}
