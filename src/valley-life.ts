import * as T from 'three';
import { Kit, ball, box, cyl, shape } from './kit.ts';
import { distToRoad, mulberry32, siteAt, TILE } from './map.ts';
import { groundY, lowland } from './grade.ts';
import { deposit, wet } from './world.ts';
import { valleyCols, valleyRows } from './valley.ts';

const wood = 0x895035, honey = 0xd59150, cream = 0xffedc2, ink = 0x463038;
const waterY = lowland - .52;
const tau = 2 * Math.PI;

function fence(k: Kit) {
  for (const x of [-1.19,0,1.19]) {
    k.add(wood, box(.13,.78,.14).translate(x,.39,-1.16));
    k.add(honey, box(.15,.09,.16).translate(x,.79,-1.16));
  }
  for (const y of [.25,.56]) k.add(0xc1804d, box(2.52,.13,.09).translate(0,y,-1.08));
}

function bench(k: Kit) {
  for (const x of [-.61,.61]) k.add(wood, box(.15,.44,.46).translate(x,.22,0), box(.13,.74,.12).translate(x,.55,-.2));
  for (const y of [.69,.9]) k.add(honey, box(1.58,.17,.1).translate(0,y,-.15));
  k.add(0xe69c5e, box(1.62,.11,.57).translate(0,.42,0));
  k.add(ink, box(.09,1.65,.09).translate(1, .82,-.27), box(.36,.09,.36).translate(1,1.52,-.27));
  k.glow(0xffc449, box(.28,.41,.28).translate(1,1.75,-.27));
  k.add(0x217073, cyl(.06,.32,.28,4).rotateY(.785).translate(1,2.06,-.27));
}

// Small fruit barrow with a scalloped canvas awning.
function barrow(k: Kit) {
  k.add(wood,box(1.8,.4,.86).translate(0,.66,0));
  for (const s of [-1,1]) {
    k.add(ink,cyl(.37,.37,.13,10).rotateZ(Math.PI/2).translate(s*.92,.39,0));
    k.add(honey,cyl(.17,.17,.15,8).rotateZ(Math.PI/2).translate(s*.95,.39,0));
    k.add(wood,box(.1,1.5,.1).translate(s*.8,1.24,-.22));
  }
  for (let i=-3;i<=3;i++) {
    const col = i%2 ? 0xe65437 : cream;
    k.add(col,box(.3,.1,1.22).rotateX(.2).translate(i*.295,1.94,0),
      cyl(.15,.15,.09,8).rotateX(Math.PI/2).translate(i*.295,1.8,.59));
    for (let j=0;j<3;j++) k.add([0xf0442c,0xffb122,0x9ac42d][j],ball(.125).translate(i*.238,.94,(j-1)*.24));
  }
  k.add(honey,box(1.85,.11,.96).translate(0,.81,0));
}

function cactus(k: Kit) {
  for (const [x,y,h] of [[0,0,1.94],[-.44,.63,.7],[.43,.99,.68]]) {
    k.add(0x35886b,cyl(.145,.175,h,7).translate(x,y+h/2,0));
    k.add(0x79b85b,ball(.15).translate(x,y+h,0));
    if (x) k.add(0x35886b,cyl(.15,.15,.5,7).rotateZ(Math.PI/2).translate(x/2,y+.05,0));
  }
  k.add(0xef6448,ball(.11).translate(.03,2.1,0));
  k.add(0xce8851,ball(.38).scale(1,.6,.7).translate(-.39,.15,0));
}

function vent(k: Kit) {
  for (let j=0;j<6;j++) {
    const a=j*tau/6, h=.41+.38*Math.cos(a+.7);
    k.add(j%2 ? 0x493e4c : 0x644455,cyl(.35,.5,h+.25,6).translate(.68*Math.cos(a),h/2,.68*Math.sin(a)));
  }
  k.glow(0xff7120,cyl(.61,.68,.15,8).translate(0,.065,0));
  k.glow(0xffc445,cyl(.32,.4,.04,7).translate(0,.16,0));
}

function bale(k: Kit) {
  fence(k);
  for (const [x,y,z] of [[-.56,.42,.21],[.42,.42,.14],[-.06,1.05,.16]]) {
    k.add(0xffbf46,cyl(.45,.45,1,10).rotateX(Math.PI/2).translate(x,y,z));
    k.add(0xe78e26,cyl(.28,.28,1.03,9).rotateX(Math.PI/2).translate(x,y,z));
    for (const s of [-.29,.29]) k.add(wood,cyl(.467,.467,.058,10).rotateX(Math.PI/2).translate(x,y,z+s));
  }
}

// Keep decorative scenes on individual vacant plots, so roads, upgrades
// and placement previews can clear them without taking land away.
export function valleyLife() {
  const root = new T.Group();
  const plots = new Map<number,T.Group>();
  const plot = (i: number, j: number) => {
    const site = siteAt(i*TILE,j*TILE);
    if (site == null || deposit(i*TILE,j*TILE) !== 'food') return;
    const group = new T.Group();
    group.position.set(i*TILE,groundY(i*TILE,j*TILE),j*TILE);
    plots.set(site,group);
    root.add(group);
    return group;
  };
  const motifs = {bench, fence, barrow, bale, cactus, vent};
  const place = (kind: keyof typeof motifs, i: number, j: number, angle = 0) => {
    const patch = plot(i,j);
    if (!patch) return;
    patch.add(shape('valley-' + kind, motifs[kind]));
    patch.rotation.y = angle;
  };
  place('barrow',-2,1,.43);
  place('bench',1,-2,-.85);
  for (const [i,j,a] of [[-7,2,.12],[4,7,-1.55],[5,14,.06],[6,14,0]])
    place('fence',i,j,a);
  for (const [i,j] of [[6,13],[-4,-13],[-12,9]]) place('bale',i,j,.12);
  for (const [i,j] of [[-14,21],[-8,22],[-9,18],[-7,19],[-13,17],[-1,20],[3,20],[-4,13],[-19,16]])
    place('cactus',i,j,Math.sin(i+j));
  for (const [i,j] of [[24,2],[25,2],[29,-3],[27,6],[18,2],[24,-10]]) place('vent',i,j,i);
  const lake = waterside();
  root.add(lake.root);
  let hidden = new Set<number>(), preview: number | null = null;
  function clear(occupied: Set<number>, edges: Set<number>) {
    hidden = new Set([...occupied,...edges]);
    for (const [site,model] of plots) model.visible = !hidden.has(site) && site !== preview;
  }
  function update(time: number, site: number | null) {
    if (site !== preview) {
      if (preview != null && plots.has(preview)) plots.get(preview)!.visible = !hidden.has(preview);
      preview = site;
      if (site != null && plots.has(site)) plots.get(site)!.visible = false;
    }
    lake.update(time);
  }
  return {root,clear,update};
}

function waterside() {
  const root = new T.Group();
  const rand = mulberry32(91);
  const plants = new Kit();
  const ripples: T.Matrix4[] = [];
  for (let i=-(valleyCols-1)/2;i<valleyCols/2;i++) for (let j=-(valleyRows-1)/2;j<valleyRows/2;j++) {
    const x=i*TILE,z=j*TILE;
    if (!wet(x,z) || distToRoad(x,z) < 2) continue;
    for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]) {
      if (wet(x+3*dx,z+3*dz) || rand() > .23) continue;
      const u=x+dx*1.12, v=z+dz*1.12;
      for (let m=0;m<5;m++) {
        const a=rand()*tau, h=.41+rand()*.8;
        const px=u+Math.cos(a)*.35, pz=v+Math.sin(a)*.35;
        plants.add(m%2 ? 0x729f36 : 0xaaca55,cyl(.018,.08,h,4).rotateX(.24*Math.cos(a)).translate(px,waterY+h*.45,pz));
        if (m%3 === 0) plants.add(0x9c5831,cyl(.053,.057,.32,6).translate(px,waterY+h-.06,pz));
      }
      for (let m=0;m<2;m++) {
        const px=u-dx*(.5+rand())+dz*(rand()-.5), pz=v-dz*(.5+rand())+dx*(rand()-.5);
        const r=.15+.16*rand();
        plants.add(m%2 ? 0x70b857 : 0x98d163,cyl(r,r,.043,8).translate(px,waterY+.01+m*.011,pz));
      }
    }
    ripples.push(new T.Matrix4().makeTranslation(x+rand()*1.6-.8,waterY+.04,z+rand()*1.6-.8));
  }
  const rushes = new T.Mesh(plants.joined(),new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
  rushes.receiveShadow = true;
  const flecks = new T.InstancedMesh(box(1,.015,.072), new T.MeshBasicMaterial({color:0xd7fff8}), ripples.length);
  root.add(rushes,flecks);
  const m = new T.Matrix4();
  function update(t:number) {
    ripples.forEach((p,i) => {
      const pulse = Math.sin(2*t + i*6.97);
      m.makeScale(.36+.35*pulse,1,.9+.7*pulse).setPosition(p.elements[12]+.3*Math.cos(t+i),waterY+.04,p.elements[14]);
      flecks.setMatrixAt(i,m);
    });
    flecks.instanceMatrix.needsUpdate = true;
  }
  return {root,update};
}
