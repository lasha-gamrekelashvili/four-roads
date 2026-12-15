import * as T from 'three';
import { groundY, roadUV } from './grade.ts';
import { gatePlotAt } from './gate-plots.ts';
import type { Stop } from './streets.ts';

// Only sample ground touched by paths. Overlapping strokes share vertices
// so a fork, a bend and a doorstep all have one uninterrupted surface.
const resolution = 8;
const pitch = 4096;
const smooth = T.MathUtils.smoothstep;
type Sample = { i: number; j: number; y: number; depth: number; fade: number; lane: number; index: number };

export class Footpaths {
  private samples = new Map<number, Sample>();
  private lanes = new Map<Stop, number>();

  covers(x: number, z: number) {
    const key = Math.round(x*resolution) + Math.round(z*resolution)*pitch;
    return (this.samples.get(key)?.depth ?? -1) > -.11;
  }

  door(p: Stop) {
    // A small worn landing across the front of the house.
    this.stroke(p, p.x - .62, p.z, p.x + .62, p.z, .51);
  }

  constructor(stretches: [Stop, Stop][]) {
    const links = new Map<Stop, Stop[]>();
    const link = (a: Stop, b: Stop) => {
      const neighbors = links.get(a);
      if (neighbors) neighbors.push(b);
      else links.set(a, [b]);
    };
    for (const [a, b] of stretches) {
      link(a, b);
      link(b, a);
    }
    // Spread each entrance's lane along the paths, including across steps
    // and bridges. An unrelated road can be closer across a field.
    for (const p of links.keys()) {
      if (!p.road) continue;
      const plot = gatePlotAt(p.x, p.z);
      if (plot) this.lanes.set(p, plot.lane);
    }
    // Map iteration visits newly added stops in breadth-first order.
    for (const [p, lane] of this.lanes) {
      for (const q of links.get(p)!) if (!this.lanes.has(q)) this.lanes.set(q, lane);
    }
    for (const [p, adjacent] of links) {
      if (p.road || p.water) continue;
      const neighbors = adjacent.filter(q => !q.water && Math.abs(p.y - q.y) <= .12);
      // Cut gently across bends between the two half-segments. Leave
      // forks and road entrances centered on their actual junction.
      const [a, b] = neighbors;
      if (neighbors.length === 2 && !a.road && !b.road) {
        this.stroke(p, (a.x+p.x)/2, (a.z+p.z)/2, (b.x+p.x)/2, (b.z+p.z)/2, .425);
      } else {
        for (const q of neighbors) {
          if (q.road) this.stroke(p, p.x, p.z, q.x, q.z, .425, q);
          else this.stroke(p, p.x, p.z, (p.x+q.x)/2, (p.z+q.z)/2, .425);
        }
      }
    }
  }

  private stroke(stop: Stop, x: number, z: number, u: number, v: number, radius: number, road?: Stop) {
    const y = stop.y, lane = this.lanes.get(road ?? stop) ?? 0;
    const margin = road ? 1.15 : .75;
    const x0 = Math.floor((Math.min(x,u)-margin)*resolution), x1 = Math.ceil((Math.max(x,u)+margin)*resolution);
    const z0 = Math.floor((Math.min(z,v)-margin)*resolution), z1 = Math.ceil((Math.max(z,v)+margin)*resolution);
    const dx = u-x, dz = v-z, lengthSq = dx*dx + dz*dz;
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const px = i / resolution, pz = j / resolution;
      const t = T.MathUtils.clamp(((px-x)*dx + (pz-z)*dz) / lengthSq, 0, 1);
      let depth = radius - Math.hypot(px-x-t*dx, pz-z-t*dz);
      let fade = 1;
      if (road) {
        // A stop is half a unit inside the highway. Bell the mouth out
        // towards its edge and feather it into the existing road colour.
        const inset = (px-u)*(x-u) + (pz-v)*(z-v) - .5;
        if (inset < -.25) continue;
        depth += .49 * Math.pow(1 - smooth(inset, -.08, .85), 2);
        fade = smooth(inset,-.19,0);
      }
      if (depth < -.24) continue;
      if (Math.abs(groundY(px,pz) - y) > .12) continue;
      const key = i + j * pitch;
      const prev = this.samples.get(key);
      if (!prev) {
        this.samples.set(key, { i, j, y, depth, fade, lane, index: -1 });
      } else {
        // Ease inside corners where the worn edges of two lanes meet.
        const overlap = Math.max(0, .26 - Math.abs(depth - prev.depth));
        if (depth > prev.depth || road) prev.lane = lane;
        prev.depth = Math.max(depth, prev.depth) + overlap*overlap / 1.04;
        prev.fade = Math.min(fade, prev.fade);
      }
    }
  }

  geometry() {
    const positions: number[] = [], paving: number[] = [], uv: number[] = [], indices: number[] = [];
    for (const p of this.samples.values()) {
      const x = p.i / resolution, z = p.j / resolution;
      p.index = positions.length / 3;
      positions.push(x, p.y + .035, z);
      paving.push(p.lane, smooth(p.depth, -.09, .015) * p.fade);
      roadUV(uv, x, z);
    }
    for (const [key, a] of this.samples) {
      const b = this.samples.get(key+1), c = this.samples.get(key+pitch), d = this.samples.get(key+pitch+1);
      if (!b || !c || !d || b.y !== a.y || c.y !== a.y || d.y !== a.y) continue;
      indices.push(a.index,c.index,b.index,b.index,c.index,d.index);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('paving', new T.Float32BufferAttribute(paving, 2));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}
