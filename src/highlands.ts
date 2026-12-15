import { weatherStone } from './climate.ts';
import * as T from 'three';
import { peaks } from './valley.ts';
import { mulberry32, TILE } from './map.ts';
import { lowland } from './grade.ts';

type Point = [number, number, number];

// Fold each ridge along the same radiating spines from the scree to the
// summit. The snow line dips into the gullies between the exposed ribs.
export function highlands() {
  const random = mulberry32(864);
  const pos: number[] = [], rgb: number[] = [];
  const tint = new T.Color();
  function face(a: Point, b: Point, c: Point, color: number) {
    pos.push(...a,...b,...c);
    tint.setHex(color).multiplyScalar(.91 + random() * .13);
    for (let k=0; k<3; k++) rgb.push(tint.r,tint.g,tint.b);
  }

  const slate = [0x837f96,0x9b95a4,0xb3aab1,0x726e85,0x9a8e9c];
  const snow = [0xe0eff8,0xfff8ec,0xf9fcff,0xcee1ee];
  const moss = [0x749257,0x92b34f,0xb4ca65,0x699064];
  function ridge(x: number, z: number, rx: number, rz: number, h: number, count: number) {
    const lean = random()*1.8-1, turn = random()*Math.PI;
    const cap = h >= 15;
    const ribs = Array.from({length:count},(_,i) => ({
      a: turn + (i + random()*.39) * Math.PI*2/count,
      fold: (i%2 ? .86 : 1) - random()*.085,
      shoulder: .36 + random()*.16,
      snowLine: (i%2 ? .58 : .71) + random()*.12,
      rock: slate[Math.floor(random()*slate.length)],
    }));
    const tip: Point = [x+lean*rx*.34, lowland+h, z-rz*.12];
    const sections = ribs.map(({a,fold,shoulder,snowLine}) => {
      const v = (t: number, radius: number): Point => [
        x + rx*(Math.cos(a)*fold*radius + lean*.34*t),
        lowland + h*t,
        z + rz*(Math.sin(a)*fold*radius - .12*t),
      ];
      return [
        v(-.09,1.04), v(.16+random()*.1,.97),
        v(shoulder-.035,.83), v(shoulder,.63+random()*.14),
        v(snowLine,1.13-snowLine), v(.86+random()*.09,.13+random()*.12), tip,
      ];
    });
    for (let i=0; i<count; i++) {
      const a = sections[i], b = sections[(i+1)%count];
      for (let j=0; j<a.length-1; j++) {
        const color = cap && j >= 4 ? snow[i%4] : j === 2 ? moss[i%4] : ribs[i].rock;
        face(a[j],a[j+1],b[j],color);
        if (j === a.length-2) continue;
        const accent = cap && j===3 && i%4===0 ? snow[3] :
          j===1 && i%3===0 ? moss[(i+1)%4] : color;
        face(a[j+1],b[j+1],b[j],accent);
      }
    }
  }
  for (const [i,j,w,d,h] of peaks) {
    const x = i*TILE, z = j*TILE, rx = w*TILE, rz = d*TILE;
    ridge(x,z,rx,rz,h,16);
    // Interlocking secondary summits avoid a row of isolated cones.
    for (let k=0; k<5; k++) {
      const a = k*1.257 + random()*.45;
      const size = .3+random()*.16;
      ridge(x + Math.cos(a)*rx*.58,z + Math.sin(a)*rz*.58,
        rx*size,rz*size,h*(.46+random()*.37),10);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  weatherStone(g);
  const cliffs = new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
  cliffs.castShadow = cliffs.receiveShadow = true;
  return cliffs;
}
