import * as T from 'three';
import { caldera, mesas } from './valley.ts';
import { TILE, mulberry32 } from './map.ts';
import { lowland } from './grade.ts';

type Point = [number, number, number];
type Layer = [radius: number, height: number, color: number];

// Share the same vertices along every stratum. Molten faces get their own
// unlit batch so the pool and its spillways stay bright on the shaded side.
export function landmarks() {
  const root = new T.Group(), rand = mulberry32(517);
  const rock = { positions: [] as number[], colors: [] as number[] };
  const lava = { positions: [] as number[], colors: [] as number[] };
  const tint = new T.Color();
  function triangle(a: Point, b: Point, c: Point, color: number, molten = false) {
    const batch = molten ? lava : rock;
    batch.positions.push(...a,...b,...c);
    tint.setHex(color).multiplyScalar(.91 + rand()*.16);
    for (let i=0; i<3; i++) batch.colors.push(tint.r,tint.g,tint.b);
  }

  // The same profile makes broad buttes and smaller eroded columns. The
  // tilted bands stay parallel all the way around each formation.
  function stack(x: number, z: number, rx: number, rz: number, h: number, layers: Layer[], n: number) {
    const turn = rand()*Math.PI, tilt = (rand()-.5)*.14;
    const rim = Array.from({length:n}, (_,i) => {
      const angle = turn + (i+rand()*.2)*Math.PI*2/n, r = .84+rand()*.16;
      return [Math.cos(angle)*r,Math.sin(angle)*r];
    });
    let ring: Point[] = [];
    for (const [r,y,color] of layers) {
      const next = rim.map(([u,v]): Point => [x+rx*r*u,lowland+h*(y+u*r*tilt),z+rz*r*v]);
      ring.forEach((p,i) => {
        const j = (i+1)%n;
        triangle(p,next[i],ring[j],color);
        triangle(ring[j],next[i],next[j],color);
      });
      ring = next;
    }
    const cap = layers[layers.length-1][2];
    ring.forEach((p,i) => triangle(p,[x,lowland+h,z],ring[(i+1)%n],cap));
  }

  const sandstone: Layer[] = [
    [1,-.13,0], [.86,.46,0xad4e37], [.83,.52,0xffb165],
    [.69,.59,0xe88b48], [.66,.73,0x9e4635], [.65,.77,0xffcb85],
    [.62,.89,0xdd6841], [.69,.91,0x9e4333], [.67,.98,0xef9351], [.61,1,0xffce7d],
  ];
  for (const [i,j,w,d,h] of mesas) {
    const x=i*TILE, z=j*TILE, rx=w*TILE, rz=d*TILE;
    stack(x-rx*.18,z-rz*.09,rx*.78,rz*.72,h,sandstone,10);
    stack(x+rx*.5,z-rz*.14,rx*.31,rz*.35,h*.89,sandstone,7);
    stack(x+rx*.27,z+rz*.47,rx*.42,rz*.32,h*.69,sandstone,8);
    stack(x-rx*.63,z+rz*.44,rx*.19,rz*.2,h*.62,sandstone,6);
  }

  const [i,j,w,d,h] = caldera;
  const x=i*TILE, z=j*TILE, rx=w*TILE, rz=d*TILE;
  const basalt: Layer[] = [
    [1,-.1,0], [.92,.77,0x43384a], [.89,.95,0x695261], [.79,1,0x935d54],
  ];
  for (let k=0; k<17; k++) {
    const a = k*2.4, r = .09+.09*rand();
    stack(x+rx*.8*Math.cos(a),z+rz*.8*Math.sin(a),rx*r,rz*r,h*(.21+.31*rand()),basalt,6);
  }

  // Each group of three closely spaced ribs cuts a meandering spillway
  // into the rim. The narrow middle seam is hotter than the cooling edges.
  const profile: Layer[] = [
    [1,-.06,0], [.85,.31,0x493948], [.68,.48,0x68505b], [.65,.56,0x3e3347],
    [.58,.73,0x584354], [.49,.95,0x73494c], [.39,.94,0xa5533b],
    [.35,.82,0xa33424], [.26,.82,0xff5a13], [.15,.82,0xff9221],
  ];
  const ribs = Array.from({length:24}, (_,k) => {
    const stream = k%8;
    const offset = [.0,.12,.2,.31,.63,.99,1.33,1.72][stream];
    const angle = Math.floor(k/8)*Math.PI*2/3 + offset + .9;
    const jag = stream<4 ? 1 : .89 + rand()*.11;
    const rim = stream<4 ? -.12 : rand()*.09;
    return profile.map(([r,t],level): Point => {
      const a = angle + [.04,-.08,.09,.02,-.1,0,0,0,0,0][level];
      const rise = level===5 || level===6 ? rim : 0;
      return [x+rx*r*jag*Math.cos(a),lowland+h*(t+rise),z+rz*r*jag*Math.sin(a)];
    });
  });
  ribs.forEach((rib,k) => {
    const next = ribs[(k+1)%ribs.length];
    for (let level=1; level<rib.length; level++) {
      const spill = k%8<3 && level<=7 && (k<8 || level>1);
      const hot = spill || level>=8;
      const color = spill ? k%8===1 ? 0xffc136 : 0xff5015 : profile[level][2];
      triangle(rib[level-1],rib[level],next[level-1],color,hot);
      triangle(next[level-1],rib[level],next[level],color,hot);
    }
    triangle(rib[rib.length-1],[x,lowland+h*.82,z],next[next.length-1],0xffce49,true);
  });

  for (const batch of [rock,lava]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(batch.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(batch.colors,3));
    g.computeVertexNormals();
    const material = batch===rock
      ? new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
      : new T.MeshBasicMaterial({vertexColors:true});
    const mesh = new T.Mesh(g,material);
    mesh.receiveShadow = mesh.castShadow = batch===rock;
    root.add(mesh);
  }
  return root;
}
