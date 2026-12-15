import * as T from 'three';
import { valleyRoads } from './valley.ts';

// In lane order. The climate centres follow their portals inland. Vary the
// reach with the contours so neighbouring climates meet in sheltered grass.
export const climates = [
  { soil: 0xd6f1ff, ledge: 0xf2fbff, rock: 0x96b3cd, crystal: 0x65bbfc, light: 0xc4fbff, shadow: 0x3550bf },
  { soil: 0x935048, ledge: 0xbb5840, rock: 0x513f51, crystal: 0xff5230, light: 0xffba48, shadow: 0x981d27 },
  { soil: 0xf4c171, ledge: 0xffd080, rock: 0xce7650, crystal: 0xffad36, light: 0xffef96, shadow: 0xb05822 },
  { soil: 0x63be76, ledge: 0x87ca60, rock: 0x789487, crystal: 0x16be83, light: 0xb5ff87, shadow: 0x15655b },
].map(p => ({...p, ground: new T.Color(p.soil), cap: new T.Color(p.ledge), stone: new T.Color(p.rock)}));

const [[northX,northZ],[eastX,eastZ],[southX,southZ],[westX,westZ]] = valleyRoads.map(p => p[0]);
export function climate(x: number, z: number) {
  const n = 1 - ((x-northX+14)/73)**2 - ((z-northZ-6)/42)**2;
  const e = 1 - ((x-eastX+9)/44)**2 - ((z-eastZ+9)/58)**2;
  const s = 1 - ((x-southX-12)/68)**2 - ((z-southZ+6)/39)**2;
  const w = 1 - ((x-westX-10)/48)**2 - ((z-westZ-6)/59)**2;
  const weight = Math.max(n,e,s,w);
  const side = weight===n ? 0 : weight===e ? 1 : weight===s ? 2 : 3;
  const edge = .07*Math.sin(x*.23+z*.12) + .04*Math.cos(z*.47-x*.19) + .027*Math.sin(x*.82+z*.53);
  const amount = T.MathUtils.smoothstep(weight + edge, 0, .66);
  return { side, amount };
}

// Bake colour once, before the grain and painted meadow detail. The dune
// ridges, streaks of ash and windblown snow follow the same irregular edge.
export function paintClimates(c: CanvasRenderingContext2D, width: number, height: number) {
  const layer = document.createElement('canvas');
  layer.width = width*4;
  layer.height = height*4;
  const brush = layer.getContext('2d')!;
  const pixels = brush.createImageData(layer.width,layer.height);
  for (let j=0; j<layer.height; j++) for (let i=0; i<layer.width; i++) {
    const x = (i+.5)/4-width/2, z = (j+.5)/4-height/2;
    const {side,amount} = climate(x,z);
    if (!amount) continue;
    const k = (i+j*layer.width)*4, rgb = climates[side].soil;
    const drift = Math.sin(.37*x+.19*z) + Math.cos(.36*z-.08*x);
    const crest = Math.sin(z*1.62 + .59*x + 2*Math.sin(.22*x + z*.23));
    const light = side===2 ? 6*drift + 14*Math.max(0,crest)**6 :
      side===1 ? 14*drift + 5*crest : side===0 ? 5*drift + 4*crest : 9*drift;
    pixels.data[k] = (rgb >> 16) + light;
    pixels.data[k+1] = ((rgb >> 8)&255) + light*.9;
    pixels.data[k+2] = (rgb&255) + light*.73;
    pixels.data[k+3] = 255*amount;
  }
  brush.putImageData(pixels,0,0);
  c.drawImage(layer,-width/2,-height/2,width,height);
}

// Match the turf lips and exposed stone to the ground. Preserve material
// variation and the white summit facets on the original low-poly meshes.
export function weatherStone(g: T.BufferGeometry) {
  const {position, color} = g.attributes;
  const tint = new T.Color(), cache = new Map<number,ReturnType<typeof climate>>();
  for (let i=0; i<position.count; i++) {
    const x = Math.round(position.getX(i)), z = Math.round(position.getZ(i));
    const key = x+z*256;
    let region = cache.get(key);
    if (!region) cache.set(key,region=climate(x,z));
    if (!region.amount) continue;
    const {side,amount} = region;
    tint.fromBufferAttribute(color,i);
    const cap = tint.g > tint.b*1.35 && tint.g >= tint.r*.94;
    if (!cap && (tint.r > tint.b*1.75 || tint.b > tint.r*1.7 || tint.b>.77 || tint.g>.81)) continue;
    const base = cap ? climates[side].cap : climates[side].stone;
    const light = .73 + .58*tint.g;
    tint.lerp(base, amount * (cap ? .98 : .88)).multiplyScalar(1 + (light-1)*amount);
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
}
