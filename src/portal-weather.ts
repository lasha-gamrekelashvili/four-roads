import * as T from 'three';
import { climate } from './climate.ts';
import { groundY, lowland } from './grade.ts';
import { mulberry32, TILE } from './map.ts';
import { caldera, valleyLand, valleyRoads } from './valley.ts';

// World-space seeds keep each breeze over its own pass as the camera turns.
// The four climates share a single point batch and a pause-aware clock.
export function portalWeather() {
  const rand = mulberry32(5971);
  const positions: number[] = [], seeds: number[] = [];
  function patch(side: number, count: number, cx: number, cz: number, rx: number, rz: number, y?: number) {
    for (let i=0; i<count; i++) {
      const a = rand()*Math.PI*2, r = Math.sqrt(rand());
      const x = cx + rx*r*Math.cos(a), z = cz + rz*r*Math.sin(a);
      const zone = climate(x,z);
      if (zone.side !== side || !valleyLand(Math.round(x/TILE),Math.round(z/TILE))) continue;
      const strength = zone.amount * (1 - T.MathUtils.smoothstep(r,.7,1));
      if (strength < .05) continue;
      positions.push(x, y ?? groundY(x,z), z);
      seeds.push(side, rand(), rand(), strength);
    }
  }
  const [north,east,south,west] = valleyRoads.map(p=>p[0]);
  patch(0,460,north[0]-9,north[1]+12,42,18);
  patch(1,65,east[0]-7,east[1],12,8);
  patch(1,44,caldera[0]*TILE,caldera[1]*TILE,2.6,2.6,lowland+caldera[4]-.5);
  patch(2,112,south[0]+8,south[1]-12,32,14);
  patch(3,142,west[0]+14,west[1]+3,21,27);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds,4));
  const uniforms = { elapsed: {value:0}, pixels: {value:1} };
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      uniform float elapsed, pixels;
      attribute vec4 seed;
      varying vec4 tint;
      varying vec3 shape;
      void main() {
        float speed = seed.x < .5 ? .105 : seed.x < 1.5 ? .33 : seed.x < 2.5 ? .24 : .115;
        float u = fract(seed.y + elapsed*speed*(.8+.55*seed.z));
        float phase = seed.y*31.4 + elapsed*1.7;
        float size = .13 + .12*seed.z;
        vec3 p = position;
        float angle = 0.;
        float aspect = 1.;
        if (seed.x < .5) {
          p.y += 15.*(1.-u);
          p.xz += vec2(5.*(u-.5) + .55*sin(phase), .45*cos(phase*.8));
          tint = vec4(1.,1.,1.,.92);
        } else if (seed.x < 1.5) {
          p.y += .2 + u*7.;
          p.xz += vec2(-1.6*u + .35*sin(phase*2.), .52*cos(phase));
          tint = vec4(1.,.2+.46*seed.z,.035,.94);
          aspect = 1.55;
        } else if (seed.x < 2.5) {
          p.x += 14.*(u-.5);
          p.y += .25 + 1.5*seed.z + .22*sin(phase);
          p.z += .36*cos(phase);
          vec3 wind = mat3(viewMatrix)*vec3(1.,0.,0.);
          angle = atan(-wind.y,wind.x) + .08*sin(phase);
          aspect = .16;
          size *= 5.;
          tint = vec4(1.,.82,.43,.34);
        } else {
          p.y += 6.*(1.-u) + .55*sin(phase);
          p.xz += vec2(5.*(u-.5) + .84*sin(phase), .82*cos(phase));
          angle = phase;
          aspect = .48 + .25*cos(phase);
          size *= 1.6;
          tint = seed.z < .48 ? vec4(.76,1.,.18,.83) : vec4(1.,.62,.58,.85);
        }
        vec4 eye = modelViewMatrix * vec4(p,1.);
        float d = max(1.,-eye.z);
        tint.a *= seed.w * smoothstep(.0,.14,u) * (1.-smoothstep(.72,1.,u))
                * smoothstep(3.,12.,d) * (1.-smoothstep(115.,245.,d));
        shape = vec3(cos(angle),sin(angle),aspect);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(pixels*size/d,1.6,24.);
      }`,
    fragmentShader: `
      varying vec4 tint;
      varying vec3 shape;
      void main() {
        vec2 p = gl_PointCoord-.5;
        vec2 q = vec2(dot(p,shape.xy),dot(p,vec2(-shape.y,shape.x))/shape.z);
        gl_FragColor = vec4(tint.rgb,tint.a*(1.-smoothstep(.16,.5,length(q))));
      }`,
  });
  const points = new T.Points(geometry,material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return {points,uniforms};
}
