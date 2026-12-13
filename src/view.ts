import { gatePlotAt, lanePlots, type GatePlot } from './gate-plots.ts';
import {REACH} from './realm.ts';
import { portraitRenderer } from './portraits.ts';
import { fingerOffset, type Pair } from './touch.ts';
import {campaign,survey,founded,deposit,distance as fromKeep,eastLimit,southLimit,noise} from './world.ts';
import {Village,SurveyMarker} from './village.ts';
import { coastLife } from './harbor.ts';
import {width,height,groundY,footingY,keepY,laneSurface,roadY,surfaceY,lowland,terraces,roadWorks} from './relief.ts';
import { palette } from './island-theme.ts';
import { pine, crag } from './forest.ts';
import { Ink } from './ink.ts';
import { SiteFocus } from './focus.ts';
import { island } from './island.ts';
import { gateway } from './portal.ts';
import { lights } from './lights.ts';
import { winter } from './season.ts';
// Draws the sim with Three.js and owns the camera.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { meadow, trail, wildflowers, snowfall } from './landscape.ts';
import { warmUp } from './assets.ts';
import { ENEMIES, ENEMY_ORDER, TOWERS } from './config.ts';
import type { EnemyId, TowerId } from './config.ts';
import {centerX,centerZ, GATES, LANES, MAP_H, MAP_W, RING, ROAD_W, SITES, TILE, WALL_H, distToRoad, mulberry32, siteAt } from './map.ts';
import { PLANKS, cornerModel, gateModel, keepModel, palisadeModel, stoneWallModel } from './castle.ts';
import { mat } from './kit.ts';
import { enemyGeometry, raiderMaterial, raiderShadow } from './raiders.ts';
import { towerModel, towerScale } from './models.ts';
import type { TowerModel } from './models.ts';
import type { Sim } from './sim.ts';

/** Frames the whole inner wall below the panels at the top of the screen. */
const HOME = { x: centerX+.9, z: centerZ+1.6 };
const YAW = Math.PI / 6;
const TILT = (46 * Math.PI) / 180;
const FOV = 38;
const MIN_DIST = 22;
const MAX_DIST = 175;
const MAX_ENEMIES = 256;

const ROAD_OPEN = new THREE.Color(0xffdcab);
const ROAD_SHUT = new THREE.Color(winter ? 0xb4adb8 : 0xd2bbad);


interface Boom { mesh: THREE.Mesh; t: number; life: number; r: number }
interface Zap { pts: THREE.Vector3[]; t: number }
interface Floater { x: number; y: number; z: number; text: string; color: string; t: number }

/** Something on the map you can click: a building site, a gate or a road tile. */
export interface Pick { kind: 'site' | 'gate' | 'road'; i: number }

export const samePick = (a: Pick | null, b: Pick | null): boolean => a?.kind === b?.kind && a?.i === b?.i;

export interface Highlight {
  hover: Pick | null;
  selected: Pick | null;
  /** Building type whose reach should be previewed on the selected site. */
  preview: TowerId | null;
}

/** Height a building stands at on this site. */
const siteY = (i:number) => footingY(SITES[i].x,SITES[i].z)+(SITES[i].kind === "ground"?0:WALL_H)+.04;

export class View {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 740);
  /** Where the camera is heading. The real position eases towards it. */
  readonly goal = { ...HOME, dist: 59, yaw: YAW };
  private at = { ...HOME, dist: 59, yaw: YAW };

  // The camera sits on the opposite end of the viewing direction.
  // Map north is -Z, and compass headings increase clockwise.
  get heading(): number { return -this.renderedYaw; }
  get focus(): Readonly<typeof this.at> { return this.at; }
  private renderedYaw = YAW;
  private autoFrame = true;
  private visitingDock = false;
  private ink = new Ink();
  private renderer: THREE.WebGLRenderer;
  private snow = winter ? snowfall() : null;
  private glow = lights();
  private portals: ReturnType<typeof gateway>[] = [];
  private scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight(winter ? 0xffe5c1 : 0xfff1e8, winter ? 2.65 : 3.06);
  private overlay: CanvasRenderingContext2D;
  private ray = new THREE.Raycaster();
  private time = 0;
  private march = 0;
  intro = true;
  private opening = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), 360);
  private particles: { x: number; y: number; z: number; vx: number; vz: number; age: number; color: number }[] = [];

  private roads: THREE.MeshLambertMaterial[] = [];
  /** Invisible shapes you can click. Open ground is worked out from the grid instead. */
  private hitBoxes: THREE.Mesh[] = [];
  private wallHits = new Map<number, THREE.Mesh>();
  private gridLines!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private hoverTile = new SiteFocus(false);
  private chosenTile = new SiteFocus(true);
  /** Trees and rocks by tile, so building there can clear them. */
  private plants = new Map<number, { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4 }[]>();
  private sections = new Map<number, { root: THREE.Object3D; stone: boolean }>();
  private gates: { root: THREE.Group; key: string }[] = [];
  private towers = new Map<number, { model: TowerModel; level: number; born: number; upgrade: boolean; shots: number; fired: number; hit: THREE.Mesh | null }>();
  private hordes = new Map<EnemyId, THREE.InstancedMesh>();
  private arrows: THREE.InstancedMesh;
  private balls: THREE.InstancedMesh;
  private ice: THREE.InstancedMesh;
  private bolts: THREE.InstancedMesh;
  private groundMeshes: THREE.Mesh[] = [];
  private roadHits: THREE.Mesh[] = [];
  private coast = coastLife();
  private village = founded?new Village():null;
  readonly marker = survey?new SurveyMarker(eastLimit,southLimit):null;
  private gateHits:THREE.Mesh[]=[];
  private lastRevision=-1;
  private previews = new Map<string, THREE.Group>();
  private pendingTower?: THREE.Group;

  private rangeOverlay = new THREE.Group();
  private selection = new THREE.Vector3();
  private booms: Boom[] = [];
  private zaps: Zap[] = [];
  private floaters: Floater[] = [];
  private shake = 0;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.overlay = overlay.getContext('2d')!;

    this.scene.fog = new THREE.Fog(0xa9e4ed, 70, 130);
    if (this.snow) this.scene.add(this.snow.flakes);
    this.scene.add(this.camera);
    this.scene.background = this.scene.fog.color;
    this.scene.add(new THREE.HemisphereLight(0xe1eaff, 0xe5bace, 1.76), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    // Keep the shadow texels fixed relative to the map during camera moves.
    this.sun.position.set(-64, 75, 39);
    Object.assign(this.sun.shadow.camera, { left: -90, right: 90, top: 76, bottom: -76, near: 1, far: 220 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;

    this.addInstanced(this.sparks);
    this.buildGround();
    this.buildRoads();
    this.scene.add(this.glow.points);
    this.buildScenery();
    this.buildSites();
    this.scene.add(this.marker?.root??this.village?.root??keepModel());

    for (const type of ENEMY_ORDER) {
      const m = new THREE.InstancedMesh(enemyGeometry(type), raiderMaterial(), MAX_ENEMIES);
      m.geometry.setAttribute('stride', new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENEMIES), 1));
      m.customDepthMaterial = raiderShadow();
      m.castShadow = true;
      this.hordes.set(type, this.addInstanced(m));
    }
    this.arrows = this.addInstanced(new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), mat(0xfff3d0, 0.5), 400));
    this.balls = this.addInstanced(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.36, 1), mat(0x23262d), 200));
    this.ice = this.addInstanced(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.34), mat(0x9fe6fb, 0.7), 200));
    this.bolts = this.addInstanced(new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 1), new THREE.MeshBasicMaterial({ color: 0xd9ceff }), 300));

    // Reuse the terrain for the range indicator so it hugs each terrace.
    const rangeMat = new THREE.ShaderMaterial({
      uniforms: { selection: {value: this.selection} },
      transparent:true, depthWrite:false,
      vertexShader:`varying vec2 world;
        void main(){
          world=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vec3(0.,.125,0.),1.);
        }`,
      fragmentShader:`varying vec2 world; uniform vec3 selection;
        void main(){
          float edge=selection.z-distance(world,selection.xy);
          if(edge<0.) discard;
          gl_FragColor=vec4(mix(vec3(1.,.97,.66),vec3(.04,.82,.71),smoothstep(.08,.2,edge)),mix(.98,.15,smoothstep(.12,.32,edge)));
        }`
    });
    for (const ground of this.groundMeshes) this.rangeOverlay.add(new THREE.Mesh(ground.geometry,rangeMat));
    this.scene.add(this.rangeOverlay);

    this.resize();
    if(survey){
      this.opening=0;
      this.at.dist=this.goal.dist=this.overviewDistance;
      this.at.yaw=this.goal.yaw=.17;
    }
    warmUp(this.renderer, this.scene, this.camera);
    portraitRenderer(this.renderer);
  }

  private addInstanced(m: THREE.InstancedMesh): THREE.InstancedMesh {
    m.count = 0;
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- static world

  private buildGround(): void {
    const {lawn,cliff,faces}=terraces(meadow());
    this.groundMeshes.push(lawn,faces);
    this.scene.add(lawn,faces,cliff,this.coast.root,island(),survey?new THREE.Group():roadWorks(),wildflowers());
  }

  private buildRoads(): void {
    const map = trail();
    LANES.forEach((lane, i) => {
      const m = new THREE.MeshLambertMaterial({ map, color: ROAD_SHUT.clone() });
      const geometry = founded ? laneSurface(i) : this.classicRoad(lane);
      const road = new THREE.Mesh(geometry, m);
      road.position.y = 0.03;
      road.receiveShadow = true;
      this.roads.push(m);
      if (!survey) {
        this.scene.add(road);
        // Hit the timber deck at the crossing height, not the stream bed.
        this.roadHits[i] = founded ? new THREE.Mesh(laneSurface(i, true), m) : road;
        this.groundMeshes.push(this.roadHits[i]);
      }

      const [ex, ez] = lane.pts[0];
      const portal = gateway(i);
      portal.root.position.set(ex,lowland,ez);
      portal.root.rotation.y = -i * Math.PI/2;
      this.portals.push(portal);
      this.scene.add(portal.root);
    });
  }

  private classicRoad(lane:typeof LANES[number]){
    const parts: THREE.BufferGeometry[] = [];
    for (let p = 1; p < lane.pts.length; p++) {
      const [ax, az] = lane.pts[p - 1];
      const [bx, bz] = lane.pts[p];
      const len = Math.hypot(bx - ax, bz - az);
      parts.push(new THREE.PlaneGeometry(ROAD_W, len,1,Math.round(len/.375)).rotateX(-Math.PI / 2).rotateY(Math.atan2(bx - ax, bz - az)).translate((ax + bx) / 2, 0, (az + bz) / 2));
      parts.push(new THREE.CircleGeometry(ROAD_W / 2, 16).rotateX(-Math.PI / 2).translate(bx, 0, bz));
    }
    const geometry = mergeGeometries(parts);
    const { position, uv } = geometry.attributes;
    for (let j = 0; j < position.count; j++) {
      const x=position.getX(j), z=position.getZ(j);
      // The chalk trail disappears underneath the timber deck.
      const onSpan = (Math.abs(Math.abs(x)-36)<=1.5 && Math.abs(z)<4.5) ||
        (Math.abs(Math.abs(z)-27)<=1.5 && Math.abs(x)<4.5);
      position.setY(j, roadY(x,z)-(onSpan ? 1.5 : 0));
      uv.setXY(j, (position.getX(j) + 2.77 + position.getZ(j) * .08) / 6, (position.getZ(j) + 3.18 - position.getX(j) * .06) / 6);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  private buildScenery(): void {
    const rand = mulberry32(21);
    interface Plant { site: number; m: THREE.Matrix4 }
    const trees: Plant[] = [];
    const rocks: Plant[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    SITES.forEach((t, site) => {
      if(campaign){
        if((founded&&fromKeep(t.x,t.z)<=6)||LANES.some(l=>Math.hypot(t.x-l.pts[0][0],t.z-l.pts[0][1])<5))return;
        const d=deposit(t.x,t.z);
        const tree=d==='wood';
        if(d!=='stone'&&!tree)return;
        const s=(.62+noise(t.x,t.z,11)*.62)*(!survey&&distToRoad(t.x,t.z)<=3?.68:1);
        const m=new THREE.Matrix4().compose(new THREE.Vector3(t.x,groundY(t.x,t.z),t.z),q.setFromAxisAngle(up,noise(t.x,t.z)*6),new THREE.Vector3(s,s,s));
        (d==='stone'?rocks:trees).push({site,m});return;
      }
      // Trees grow in clumps, and leave a clearing around the wall.
      const clump = Math.sin(t.x * 0.21 + 1) * Math.cos(t.z * 0.27) + rand() * 0.8;
      if (t.kind !== 'ground' || clump < 0.44 || LANES.some(l => Math.hypot(t.x-l.pts[0][0],t.z-l.pts[0][1]) < 4.35) || Math.max(Math.abs(t.x), Math.abs(t.z)) < RING + TILE * 1.6) return;
      const s = (0.65 + rand() * 0.5) * (distToRoad(t.x,t.z)<3.2 ? .72 : 1);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(t.x + (rand() - 0.5) * 1.1, groundY(t.x,t.z), t.z + (rand() - 0.5) * 1.1),
        q.setFromAxisAngle(up, rand() * 6), new THREE.Vector3(s, s * (0.9 + rand() * 0.4), s));
      (rand() < 0.16 ? rocks : trees).push({ site, m });
    });
    // Continue the treeline past the last playable tile. Keep the entrance
    // corridors clear and reuse the scenery instance batches.
    for (let side = 0; side < 4; side++) {
      const horizontal = side % 2 === 0;
      const edge = horizontal ? height / 2 : width / 2;
      const length = horizontal ? width : height;
      const [ex, ez] = LANES[side].pts[0];
      for (let u = -length / 2; u < length / 2; u += 2.1 + rand() * 1.8) {
        const d = (edge + 0.07 + rand() * 1.2) * (side === 0 || side === 3 ? -1 : 1);
        const x = horizontal ? u : d, z = horizontal ? d : u;
        if (Math.abs(horizontal ? x - ex : z - ez) < 6.7 || (!horizontal && Math.abs(z)<4) || (horizontal && Math.abs(x-23*Math.sign(z))<2)) continue;
        if (rand()<.24) continue;
        const s = 0.72 + rand() * 0.7;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, lowland, z),
          q.setFromAxisAngle(up, rand() * Math.PI), new THREE.Vector3(s, s * (0.8 + rand() * 0.45), s));
        (rand() < 0.14 ? rocks : trees).push({ site: -1, m });
      }
    }
    const foliage = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true });
    const plant = (geo: THREE.BufferGeometry, where: Plant[]) => {
      const im = new THREE.InstancedMesh(geo, foliage, where.length);
      where.forEach(({ site, m }, i) => {
        im.setMatrixAt(i, m);
        if (site >= 0) this.plants.set(site, [...(this.plants.get(site) ?? []), { mesh: im, i, m }]);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
    };
    for (let i = 0; i < 3; i++) plant(pine(i + 33), trees.filter((_, j) => j % 3 === i));
    plant(crag(), rocks);
  }

  private buildSites(): void {
    const lines: number[] = [];
    const h = TILE / 2 - 0.07;
    SITES.forEach((s, i) => {
      const y = siteY(i) + 0.03;
      const c = [[-h, -h], [h, -h], [h, h], [-h, h]];
      if (s.kind === 'ground') c.forEach(([x, z], k) => {
        const [nx, nz] = c[(k + 1) % 4];
        lines.push(s.x + x, y, s.z + z, s.x + nx, y, s.z + nz);
      });
      if (s.kind === 'ground') return;
      this.wallHits.set(i, this.addHit({ kind: 'site', i }, s.x, s.z, TILE, WALL_H + 0.5, TILE));
      if (s.kind === 'corner') {
        const c = cornerModel();
        c.position.set(s.x, 0, s.z);
        this.scene.add(c);
      }
    });
    GATES.forEach(([x, z], i) => {
      const wide = i%2===0;
      if(!campaign)this.addHit({ kind: 'gate', i }, x, z, wide ? TILE * 3 : TILE, 4.6, wide ? TILE : TILE * 3);
      this.gates.push({ root: new THREE.Group(), key: '' });
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.gridLines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: winter ? 0x37608b : 0xf3f0d8, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.gridLines, this.hoverTile.mesh, this.chosenTile.mesh);
  }

  private addHit(pick: Pick, x: number, z: number, w: number, h: number, d: number): THREE.Mesh {
    const corner = pick.kind === 'site' && SITES[pick.i].kind === 'corner';
    const hit = new THREE.Mesh(corner ? CORNER_HIT : HIT_GEO);
    if (corner) w = d = 4.52;
    hit.position.set(x, pick.kind==='gate'?roadY(x,z):footingY(x,z), z);
    hit.scale.set(w, h, d);
    hit.visible = false;
    hit.userData.pick = pick;
    this.hitBoxes.push(hit);
    this.scene.add(hit);
    return hit;
  }

  // Leave a recognisable resource at the centre of a roadside plot
  // without letting full-size crags and pines hide the footpath.
  private landscape(sim: Sim, edges: Set<number>): void {
    const r = sim.realm!;
    const occupied = new Set([...r.buildings.map(b => b.site), ...r.finds, ...sim.towers.map(t => t.spot)]);
    const trim = new THREE.Vector3(.46, .53, .46);
    for (const [site, plants] of this.plants) {
      for (const p of plants) {
        const m = occupied.has(site) ? GONE : edges.has(site) ? MTX.copy(p.m).scale(trim) : p.m;
        p.mesh.setMatrixAt(p.i, m);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private clearPlants(site: number): void {
    for (const p of this.plants.get(site) ?? []) {
      p.mesh.setMatrixAt(p.i, GONE);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Swaps wall sections and gates for the right model when something about them changes. */
  private drawWalls(sim: Sim): void {
    if(sim.realm && this.lastRevision!==sim.realm.revision){
      this.lastRevision=sim.realm.revision;
      for(const [i,hit] of this.wallHits){
        if(SITES[i].kind!=='ground')continue;
        this.scene.remove(hit);this.hitBoxes.splice(this.hitBoxes.indexOf(hit),1);this.wallHits.delete(i);
      }
      for (const b of sim.realm.buildings){
        if(b.kind===4&&!this.wallHits.has(b.site)){
          const s=SITES[b.site];this.wallHits.set(b.site,this.addHit({kind:'site',i:b.site},s.x,s.z,TILE,WALL_H+.5,TILE));
        }
      }
    }
    if(!campaign) SITES.forEach((s, i) => {
      if (s.kind !== 'wall') return;
      const stone = !!sim.towerAt(i);
      const old = this.sections.get(i);
      if (old?.stone === stone) return;
      if (old) this.scene.remove(old.root);
      const root = stone ? stoneWallModel(i % 3) : palisadeModel(i % 3);
      root.position.set(s.x, 0, s.z);
      root.rotation.y = s.out;
      this.scene.add(root);
      this.sections.set(i, { root, stone });
    });
    sim.gates.forEach((g, i) => {
      if (sim.realm && !sim.realm.gates[i]) return;
      const turn = gatePlotAt(g.x, g.z)?.turn ?? Math.atan2(g.x - centerX, g.z - centerZ);
      const y = roadY(g.x, g.z);
      if (sim.realm) {
        const hit = (this.gateHits[i] ??= this.addHit({ kind: 'gate', i }, g.x, g.z, TILE, 4.6, TILE));
        if (hit.userData.distance !== g.d) {
          hit.userData.distance = g.d;
          hit.position.set(g.x, y, g.z);
          hit.scale.set(g.compact ? TILE : TILE * 3, 4.6, g.compact ? 1.55 : TILE);
          hit.rotation.y = turn;
          this.glow.placeGate(i, g.x, y, g.z, turn, !!g.compact);
        }
      }
      const v = this.gates[i];
      const planks = Math.ceil((sim.gateHp(g) / sim.gateMax(g)) * PLANKS);
      const look = {
        road: !!sim.realm,
        compact: g.compact,
        level: g.level,
        planks,
        broken: g.broken,
        dropped: g.dropped,
        fitting: g.fitting,
      };
      const key = JSON.stringify(look);
      if (key !== v.key) {
        this.scene.remove(v.root);
        v.root = gateModel(look);
        v.key = key;
        this.scene.add(v.root);
      }
      const jolt = g.shake > 0 ? Math.sin(this.march * 60 + i) * 0.07 : 0;
      v.root.rotation.y = turn;
      v.root.position.set(g.x + jolt, y, g.z + jolt);
    });
  }

  // ---------------------------------------------------------------- camera and picking

  resize(): void {
    const w = innerWidth || 1, h = innerHeight || 1;
    const dpr = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.4 : 1.75);
    this.glow.uniforms.height.value = h * dpr;
    if (this.snow) this.snow.uniforms.pixels.value = h * dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.ink.resize(w, h, dpr);
    this.overlay.canvas.width = w * dpr;
    this.overlay.canvas.height = h * dpr;
    this.overlay.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if(survey && this.autoFrame) {
      this.goal.dist = this.overviewDistance;
    } else if(this.autoFrame) {
      this.goal.dist = this.homeDistance;
      if(this.intro) this.at.dist = this.goal.dist;
    }
  }

  skipOpening(): boolean {
    if (this.intro || this.opening === 0) return false;
    this.opening = 0;
    return true;
  }

  zoom(factor: number): void {
    this.skipOpening();
    this.autoFrame = false;
    this.goal.dist = THREE.MathUtils.clamp(this.goal.dist * factor, MIN_DIST, Math.max(MAX_DIST, this.overviewDistance));
  }

  // Anchor the zoom to the midpoint between the fingers. Use goal distance
  // for both calculations so closely spaced events do not accumulate drift.
  pinch(before: Pair, after: Pair): void {
    const from=fingerOffset(before,this.goal.dist,innerWidth,innerHeight,FOV,TILT);
    this.zoom(before.span/after.span);
    const to=fingerOffset(after,this.goal.dist,innerWidth,innerHeight,FOV,TILT);
    this.pan(from.x-to.x,from.y-to.y);
  }

  turn(radians: number): void {
    this.skipOpening();
    this.goal.yaw -= radians;
  }

  stepTurn(direction: -1 | 1): void {
    this.turn(direction * Math.PI / 4);
  }

  resetDirection(): void {
    this.skipOpening();
    // Choose the nearest equivalent of the starting angle after any number of orbits.
    const delta = YAW - this.at.yaw;
    this.goal.yaw = this.at.yaw + Math.atan2(Math.sin(delta), Math.cos(delta));
  }

  /** Move along the current screen axes, including while the camera turns. */
  pan(dx: number, dz: number): void {
    this.skipOpening();
    const forward = dz / Math.sin(TILT);
    const { yaw } = this.at;
    this.goal.x += dx * Math.cos(yaw) + forward * Math.sin(yaw);
    this.goal.z += forward * Math.cos(yaw) - dx * Math.sin(yaw);
    this.clampGoal();
  }

  lookAt(x: number, z: number, dock = false): void {
    this.visitingDock = dock;
    this.skipOpening();
    this.goal.x = x;
    this.goal.z = z;
    this.clampGoal();
  }

  private get homeDistance() { return Math.min(MAX_DIST, Math.max(59,60 / this.camera.aspect)); }

  home(refit = false): void {
    if (refit) {
      this.autoFrame = true;
      this.goal.dist = this.homeDistance;
    }
    this.lookAt(HOME.x, HOME.z);
    this.resetDirection();
  }

  /** World units covered by one screen pixel at the centre of the view. */
  get unitsPerPixel(): number {
    return (2 * this.at.dist * Math.tan((FOV * Math.PI) / 360)) / innerHeight;
  }

  private clampGoal(): void {
    const half = this.goal.dist * Math.tan((FOV * Math.PI) / 360);
    const mx = Math.max(MAP_W * .26, width / 2 + 10 - half * this.camera.aspect * 0.65);
    const mz = Math.max(MAP_H * .24, height / 2 + 15 - (half / Math.sin(TILT)) * 0.57);
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, -mx, mx);
    // The harbor is beyond the normal camera boundary, especially on tall screens.
    if (this.goal.z <= mz) this.visitingDock = false;
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -mz, this.visitingDock ? height / 2 + 15 : mz);
  }

  private get overviewDistance() {
    return Math.min(360, Math.max(192, 267 / this.camera.aspect))*(campaign?Math.max(width/147,height/94):1);
  }

  moveCamera(dt: number): void {
    this.time += dt;
    this.clampGoal();
    const k = 1 - Math.exp(-dt * 11);
    this.at.x += (this.goal.x - this.at.x) * k;
    this.at.z += (this.goal.z - this.at.z) * k;
    this.at.dist += (this.goal.dist - this.at.dist) * k;
    const remaining = this.goal.yaw - this.at.yaw;
    this.at.yaw += remaining * (this.reduced.matches || Math.abs(remaining) < .0001 ? 1 : 1 - Math.exp(-dt * 15));
    this.shake = this.reduced.matches ? 0 : Math.max(0, this.shake - dt * 2.5);
    const jx = Math.sin(this.time * 42) * this.shake * 0.13, jz = Math.cos(this.time * 53) * this.shake * 0.13;
    const { x, z, dist } = this.at;
    if (!this.intro) this.opening = this.reduced.matches ? 0 : Math.max(0, this.opening - dt / 3.4);
    const mix = THREE.MathUtils.smootherstep(this.opening, 0, 1);
    const yaw = this.at.yaw - .31 * mix, tilt = TILT - .18 * mix;
    this.renderedYaw = yaw;
    const overview = this.overviewDistance;
    const distance = THREE.MathUtils.lerp(dist, overview, mix);
    const seaBias = THREE.MathUtils.smoothstep(fromKeep(x,z), 14, 34);
    const y = THREE.MathUtils.lerp(THREE.MathUtils.lerp(keepY,lowland,seaBias), -2.8, mix);
    const tx = x + jx - centerX*mix, tz = z + jz + mix * (6-centerZ);
    this.camera.position.set(tx + Math.sin(yaw)*Math.cos(tilt)*distance, y + Math.sin(tilt)*distance, tz + Math.cos(yaw)*Math.cos(tilt)*distance);
    this.camera.lookAt(tx, y, tz);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = distance + 40;
    fog.far = distance + 180;
    this.camera.updateMatrixWorld();

  }

  private aimRay(px: number, py: number): void {
    this.ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
  }

  tile(px:number,py:number){
    this.aimRay(px,py);
    const p=this.ray.intersectObjects(this.groundMeshes,false)[0]?.point;
    return p?{x:Math.round(p.x/TILE)*TILE,z:Math.round(p.z/TILE)*TILE}:null;
  }

  pick(px: number, py: number): Pick | null {
    this.aimRay(px, py);
    // The highlighted lane remains selectable even behind the old gate.
    if (this.gatePlan) {
      const lane = this.gatePlan.lane;
      const point = this.ray.intersectObject(this.roadHits[lane], false)[0]?.point;
      const plot = point && gatePlotAt(point.x, point.z);
      if (plot?.lane === lane) return { kind: 'road', i: plot.index };
    }
    const hit = this.ray.intersectObjects(this.hitBoxes, false)[0];
    if (hit) return hit.object.userData.pick as Pick;
    const land = this.ray.intersectObjects(this.groundMeshes, false)[0];
    if (!land) return null;
    const g = land.point;
    if (founded) {
      const plot = gatePlotAt(g.x, g.z);
      if (plot && (land.object === this.roadHits[plot.lane] || land.object === this.groundMeshes[0]))
        return { kind: 'road', i: plot.index };
    }
    if (land.object !== this.groundMeshes[0]) return null;
    const i = siteAt(g.x, g.z);
    return i !== null && SITES[i].kind === 'ground' ? { kind: 'site', i } : null;
  }

  groundAt(px: number, py: number): { x: number; z: number } {
    this.aimRay(px, py);
    const { origin: o, direction: d } = this.ray.ray;
    const t = d.y < -0.01 ? (lowland-o.y) / d.y : 200;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y+surfaceY(x,z), z).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  // ---------------------------------------------------------------- per frame

  /** Forget everything tied to the previous run. */
  reset(): void {
    for (const id of this.towers.keys()) this.dropTower(id);
    for (const list of this.plants.values()) {
      for (const p of list) {
        p.mesh.setMatrixAt(p.i, p.m);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const b of this.booms) this.scene.remove(b.mesh);
    this.booms = [];
    this.zaps = [];
    this.floaters = [];
  }

  render(sim: Sim, dt: number, simDt: number, hl: Highlight): void {
    if (this.snow) {
      this.snow.flakes.visible = !this.reduced.matches;
      if (this.intro || simDt > 0) this.snow.uniforms.elapsed.value += dt;
    }
    this.march += simDt;

    this.readEvents(sim);
    this.drawWorldState(sim, hl);
    this.drawReach(sim);
    this.drawGatePreview();
    if(!survey)this.drawWalls(sim);
    if(sim.realm)this.village?.update(sim,this.reduced.matches?0:this.march,edges=>this.landscape(sim,edges));
    this.drawTowers(sim, dt);
    this.drawEnemies(sim);
    this.drawShots(sim);
    this.drawEffects(simDt);
    this.drawSparks(dt);
    this.ink.draw(this.renderer, this.scene, this.camera, this.reduced.matches ? 0 : this.march);
    if (!this.intro) this.drawOverlay(sim, dt, hl);
  }

  private burst(x: number, y: number, z: number, color: number): void {
    if (this.reduced.matches) return;
    for (let i = 0; i < 12 && this.particles.length < this.sparks.instanceMatrix.count; i++) {
      const a = i * 2.4, speed = 1 + Math.random() * 3;
      this.particles.push({ x, y, z, vx: Math.cos(a) * speed, vz: Math.sin(a) * speed, age: 0, color });
    }
  }

  private drawSparks(dt: number): void {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    let n = 0;
    for (const p of this.particles) {
      const t = p.age += dt;
      if (t >= 0.55) continue;
      const size = (0.55 - t) * 0.27;
      m.makeScale(size, size * 1.6, size).setPosition(p.x + p.vx * t, p.y + t * (6 - 12 * t), p.z + p.vz * t);
      this.sparks.setMatrixAt(n, m);
      this.sparks.setColorAt(n, c.setHex(p.color));
      this.particles[n++] = p;
    }
    this.particles.length = this.sparks.count = n;
    if (!n) return;
    this.sparks.instanceMatrix.needsUpdate = true;
    this.sparks.instanceColor!.needsUpdate = true;
  }

  private readEvents(sim: Sim): void {
    for (const e of sim.events) {
      if (e.t === 'boom') this.boom(e.x, e.z, e.r, e.kind === 'fire' ? 0xffa24d : 0xa5e9ff);
      else if (e.t === 'zap') {
        const from = sim.towers.find(t => t.x === e.pts[0][0] && t.z === e.pts[0][1]);
        const h = (from && this.towers.get(from.id)?.model.muzzle) ?? 3;
        this.zaps.push({ pts: e.pts.map(([x, z], i) => new THREE.Vector3(x, i === 0 ? h : roadY(x,z)+0.9, z)), t: 0 });
      } else if (e.t === 'kill') {
        this.burst(e.x, roadY(e.x,e.z)+0.7, e.z, 0xffdc62);
        this.floaters.push({ x: e.x, y: 1.5, z: e.z, text: `+${e.gold}`, color: '#ffda61', t: 0 });
        if (e.type === 'boss') this.boom(e.x, e.z, 5, 0xff6ad5);
      } else if (e.t === 'income') this.floaters.push({ x: e.x, y: 3, z: e.z, text: `+${e.gold}`, color: '#ffd75e', t: 0 });
      else if (e.t === 'leak') {
        this.shake = Math.min(1.5, this.shake + 0.35 + e.dmg * 0.1);
        this.floaters.push({ x: centerX, y: 5, z: centerZ, text: `-${e.dmg}`, color: '#ff7a66', t: 0 });
      } else if (e.t === 'gate') {
        const {x,z}=sim.gates[e.lane];
        this.shake = Math.min(1.5, this.shake + 0.8);
        this.boom(x, z, 3.4, 0xd8c6a0);
        // Starting below zero keeps the message up for longer.
        this.floaters.push({ x, y: 4.5, z, text: e.what === 'broken' ? 'Gate broken' : 'Portcullis down', color: e.what === 'broken' ? '#ff7a66' : '#fff9ec', t: -0.8 });
      }
    }
  }

  private boom(x: number, z: number, r: number, color: number): void {
    this.burst(x, 0.4, z, color);
    const mesh = new THREE.Mesh(BOOM_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    mesh.position.set(x, roadY(x,z)+0.3, z);
    this.scene.add(mesh);
    this.booms.push({ mesh, t: 0, life: 0.32, r });
  }

  private drawWorldState(sim: Sim, hl: Highlight): void {
    const time = this.reduced.matches ? 0 : this.intro ? this.time : this.march;
    this.coast.update(time,sim.realm?.trip!==undefined && sim.realm.trip>=0);
    this.glow.uniforms.time.value = time;
    LANES.forEach((_, i) => {
      const open = sim.plan.lanes.includes(i);
      this.roads[i].color.lerp(open ? ROAD_OPEN : ROAD_SHUT, 0.08);
      this.glow.uniforms.litLanes.value.setComponent(i, Number(open));
      const uniforms = this.portals[i].uniforms;
      uniforms.clock.value = time;
      uniforms.power.value = Number(open);
    });

    const used = new Set(sim.towers.map(t => t.spot));
    for (const [i, hit] of this.wallHits) hit.scale.y = WALL_H + (!used.has(i) ? 0.5 : SITES[i].kind === 'corner' ? 3.6 : 2);
    // The grid shows while you plan and fades back during a fight.
    this.gridLines.visible = !this.intro && !survey;
    const fade = sim.phase === 'build' ? (hl.hover ? 0.115 : 0.035) : 0.01;
    this.gridLines.material.opacity += (fade - this.gridLines.material.opacity) * 0.08;
    this.hoverTile.show(this.gatePlan || samePick(hl.selected, hl.hover) ? null : hl.hover);
    this.chosenTile.show(hl.selected);

    const target = hl.selected ?? hl.hover;
    const spot = target?.kind === 'site' ? target.i : null;
    let range = 0;
    if (spot !== null) {
      const t = sim.towerAt(spot);
      if (t) range = sim.range(t.type, t.level, spot);
      else if (hl.preview) range = sim.range(hl.preview, 1, spot);
    }
    if (this.pendingTower) this.pendingTower.visible = false;
    if (hl.selected && hl.preview && spot !== null && !sim.towerAt(spot)) {
      const s = SITES[spot], wall = s.kind === 'wall';
      const key = hl.preview + (wall ? '-wall' : '');
      let root = this.previews.get(key);
      if (!root) {
        const model = towerModel(hl.preview, 1, wall);
        root = model.root;
        // The game models share materials. Only tint the preview copies.
        const ghost = (source: THREE.Material) => {
          const m = source.clone();
          m.transparent = true;
          m.opacity = 0.8;
          m.onBeforeCompile = source.onBeforeCompile;
          if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial) {
            m.emissive.setHex(0x158a81);
          }
          if ('color' in m && m.color instanceof THREE.Color) m.color.lerp(new THREE.Color(0x73fff2), 0.45);
          return m;
        };
        root.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return;
          o.castShadow = false;
          o.receiveShadow = false;
          o.material = Array.isArray(o.material) ? o.material.map(ghost) : ghost(o.material);
        });
        this.previews.set(key, root);
        this.scene.add(root);
      }
      this.pendingTower = root;
      root.visible = true;
      root.position.set(s.x, siteY(spot), s.z);
      root.rotation.y = s.out;
    }
    this.rangeOverlay.visible = range > 0;
    if (range > 0 && spot !== null) this.selection.set(SITES[spot].x, SITES[spot].z, range);
  }

  private drawTowers(sim: Sim, dt: number): void {
    const alive = new Set<number>();
    for (const t of sim.towers) {
      alive.add(t.id);
      let v = this.towers.get(t.id);
      if (!v || v.level !== t.level) {
        if (v) this.scene.remove(v.model.root);
        const model = towerModel(t.type, t.level, SITES[t.spot].kind === 'wall');
        model.root.position.set(t.x, siteY(t.spot), t.z);
        model.muzzle += siteY(t.spot);
        if (model.outward) model.root.rotation.y = SITES[t.spot].out;
        if (model.pips) model.pips.rotation.y = -model.root.rotation.y;
        if (model.head) model.head.rotation.y = t.aim - model.root.rotation.y;
        this.scene.add(model.root);
        const ground = SITES[t.spot].kind === 'ground';
        const hit = v?.hit ?? (ground ? this.addHit({ kind: 'site', i: t.spot }, t.x, t.z, 2.4, 4, 2.4) : null);
        this.burst(t.x, siteY(t.spot), t.z, 0xfff3bc);
        if (v) this.burst(t.x, model.muzzle, t.z, TOWERS[t.type].color);
        v = { model, level: t.level, born: this.time, upgrade: !!v, shots: t.shots, fired: -1, hit };
        this.towers.set(t.id, v);
        this.clearPlants(t.spot);
      }
      const { root, head, idle } = v.model;
      const age = this.reduced.matches ? 1 : Math.min(1, (this.time - v.born) / 0.5);
      const full = towerScale(t.level);
      // Settle on the foundation, then lift the top into place.
      const rise = THREE.MathUtils.smoothstep(age, 0, 0.62);
      const settle = Math.sin(Math.PI * THREE.MathUtils.smoothstep(age, 0.45, 1));
      const width = v.upgrade ? 1 + 0.12 * Math.sin(Math.PI * age) : 0.68 + 0.32 * rise - 0.045 * settle;
      const height = v.upgrade ? 1 + 0.14 * settle : 0.1 + 0.9 * rise + 0.14 * settle;
      root.scale.set(width * full, height * full, width * full);
      if (t.shots !== v.shots) {
        v.fired = this.march;
        v.shots = t.shots;
      }
      const pulse = this.reduced.matches ? 0 : Math.max(0, 1 - (this.march - v.fired) / 0.28);
      if (head) {
        const left = t.aim - root.rotation.y - head.rotation.y;
        const turn = Math.atan2(Math.sin(left), Math.cos(left));
        head.rotation.y += turn * Math.min(1, dt * 18);
        // A short kick backwards after each shot.
        const kick = pulse * pulse * (t.type === 'cannon' ? 0.36 : 0.22);
        head.rotation.x = -kick * 0.44;
        head.position.x = -Math.sin(head.rotation.y) * kick;
        head.position.z = -Math.cos(head.rotation.y) * kick;
      }
      if (idle && !this.reduced.matches) {
        const beat = this.march * 2.4 + t.id * 1.7;
        idle.rotation.y = beat * 0.6;
        idle.position.y = idle.userData.baseY + Math.sin(beat) * 0.12 + pulse * 0.28;
        idle.children[0].rotation.y = -beat * 1.4;
        idle.children[0].rotation.z = Math.sin(beat) * 0.35;
      }
      if (v.model.pips && !this.reduced.matches) {
        v.model.pips.position.y = 0.09 + 0.07 * Math.sin(this.march * 3 + t.id);
      }
    }
    for (const id of this.towers.keys()) if (!alive.has(id)) this.dropTower(id);
  }

  private dropTower(id: number): void {
    const v = this.towers.get(id)!;
    this.scene.remove(v.model.root);
    if (v.hit) {
      this.scene.remove(v.hit);
      this.hitBoxes.splice(this.hitBoxes.indexOf(v.hit), 1);
    }
    this.towers.delete(id);
  }

  private drawEnemies(sim: Sim): void {
    const counts = new Map<EnemyId, number>();
    for (const e of sim.enemies) {
      const n = counts.get(e.type) ?? 0;
      if (e.dead || n >= MAX_ENEMIES) continue;
      counts.set(e.type, n + 1);
      const def = ENEMIES[e.type];
      const phase = this.march * (e.bash ? 9 : def.speed * 2.6) + e.id * 1.7;
      const stride = e.freeze > 0 || this.reduced.matches ? 0 : Math.sin(phase);
      const hop = Math.abs(stride) * (e.type === 'runner' ? 0.14 : 0.055) * def.size;
      // Enemies at a gate lunge at it.
      const lunge = e.bash ? Math.pow(Math.max(0, stride), 3) * 0.55 : 0;
      E_POS.set(e.x + Math.sin(e.heading) * lunge, roadY(e.x,e.z)+0.08 + hop, e.z + Math.cos(e.heading) * lunge);
      E_ROT.setFromAxisAngle(UP, e.heading + stride * 0.1);
      E_ROT.multiply(LEAN.setFromAxisAngle(ROLL, stride * (e.type === 'brute' ? 0.13 : 0.065)));
      E_SCALE.setScalar(def.size * 1.25);
      const mesh = this.hordes.get(e.type)!;
      mesh.geometry.attributes.stride.setX(n, stride);
      mesh.setMatrixAt(n, MTX.compose(E_POS, E_ROT, E_SCALE));
      COL.setScalar(0);
      if(sim.realm&&e.type==='boss'&&sim.wave%10===0){
        COL.setHex([0xff6b27,0x53cfff,0x3974e1,0x74cd68,0xffcc40,0xac85ff,0x6ceada,0xf74dac,0xff3734,0xffbf52][sim.wave/10-1]);
        COL.multiplyScalar(.26+.08*Math.sin(this.march*2));
      }
      if (e.flash > 0) COL.lerp(WHITE, 0.55);
      else {
        if (e.freeze > 0) COL.lerp(ICE, 0.85);
        else if (e.chill > 0) COL.lerp(ICE, 0.45);
        else if (e.burn > 0) COL.lerp(FIRE, 0.4 + Math.sin(this.time * 20 + e.id) * 0.2);
      }
      mesh.setColorAt(n, COL);
    }
    for (const [type, mesh] of this.hordes) {
      mesh.geometry.attributes.stride.needsUpdate = true;
      mesh.count = counts.get(type) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private drawShots(sim: Sim): void {
    const pools = { arrow: this.arrows, ball: this.balls, ice: this.ice };
    const n = { arrow: 0, ball: 0, ice: 0 };
    for (const s of sim.shots) {
      const pool = pools[s.kind];
      if (n[s.kind] >= pool.instanceMatrix.count) continue;
      const total = Math.hypot(s.tx - s.sx, s.tz - s.sz) || 1;
      const p = Math.min(1, Math.hypot(s.x - s.sx, s.z - s.sz) / total);
      const start = s.sx === s.from.x && s.sz === s.from.z ? (this.towers.get(s.from.id)?.model.muzzle ?? groundY(s.sx,s.sz)+2.5) : roadY(s.sx,s.sz)+0.8;
      const arc = s.kind === 'ball' ? total * 0.28 : 0;
      E_POS.set(s.x, start + (roadY(s.tx,s.tz)+0.8 - start) * p + Math.sin(p * Math.PI) * arc, s.z);
      E_ROT.setFromAxisAngle(UP, Math.atan2(s.tx - s.x, s.tz - s.z));
      E_SCALE.setScalar(1);
      pool.setMatrixAt(n[s.kind]++, MTX.compose(E_POS, E_ROT, E_SCALE));
    }
    for (const k of ['arrow', 'ball', 'ice'] as const) {
      pools[k].count = n[k];
      pools[k].instanceMatrix.needsUpdate = true;
    }
  }

  private drawEffects(dt: number): void {
    this.booms = this.booms.filter(b => {
      b.t += dt;
      const p = b.t / b.life;
      if (p >= 1) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        return false;
      }
      const r = b.r * (0.45 + 0.55 * Math.sqrt(p));
      b.mesh.scale.set(r, r * 0.6, r);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.62 * (1 - p);
      return true;
    });

    let n = 0;
    this.zaps = this.zaps.filter(z => (z.t += dt) < 0.14);
    for (const z of this.zaps) {
      for (let i = 1; i < z.pts.length; i++) {
        // Two crooked pieces per jump read as lightning.
        const a = z.pts[i - 1], b = z.pts[i];
        const mid = a.clone().lerp(b, 0.5);
        mid.x += Math.sin(this.time * 90 + i) * 0.7;
        mid.z += Math.cos(this.time * 70 + i) * 0.7;
        for (const [p, q] of [[a, mid], [mid, b]]) {
          if (n >= this.bolts.instanceMatrix.count) break;
          MTX.lookAt(q, p, UP);
          E_ROT.setFromRotationMatrix(MTX);
          E_SCALE.set(1, 1, p.distanceTo(q));
          this.bolts.setMatrixAt(n++, MTX.compose(E_POS.copy(p).lerp(q, 0.5), E_ROT, E_SCALE));
        }
      }
    }
    this.bolts.count = n;
    this.bolts.instanceMatrix.needsUpdate = true;
  }

  showReach=false;
  private lots?: THREE.InstancedMesh;
  private lotsKey='';
  private drawReach(sim:Sim){
    if(this.lots)this.lots.visible=this.showReach;
    const r=sim.realm;
    if(!this.showReach || !r)return;
    const key=r.revision+':'+sim.towers.length;
    if(this.lots && key===this.lotsKey)return;
    this.lotsKey=key;
    if(!this.lots){
      this.lots=new THREE.InstancedMesh(new THREE.PlaneGeometry(2.81,2.81).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({transparent:true,opacity:.31,depthWrite:false}),SITES.length);
      this.lots.frustumCulled=false;
      this.scene.add(this.lots);
    }
    const color=new THREE.Color();
    let n=0;
    for(let i=0;i<SITES.length;i++){
      if(r.reach(i)>REACH||r.reserved(i)||sim.towerAt(i))continue;
      const {x,z}=SITES[i];
      this.lots.setMatrixAt(n,MTX.makeTranslation(x,groundY(x,z)+.038,z));
      this.lots.setColorAt(n++,color.setHex(r.discoveryAt(i)>=0?0xbb80ff:0x4ce6cb));
    }
    this.lots.count=n;
    this.lots.instanceMatrix.needsUpdate=true;
    if(this.lots.instanceColor)this.lots.instanceColor.needsUpdate=true;
  }

  gatePlan: { lane: number; plot?: GatePlot; compact: boolean } | null = null;
  private gatePreviews = new Map<boolean, THREE.Group>();

  private drawGatePreview() {
    const plan = this.gatePlan;
    for (const model of this.gatePreviews.values()) model.visible = false;
    if (!plan?.plot) return;
    const { compact, plot } = plan;
    let model = this.gatePreviews.get(compact);
    if (!model) {
      model = gateModel({ road: true, compact, level: 1, planks: PLANKS, broken: false, dropped: false, fitting: null });
      const tint = new THREE.MeshLambertMaterial({ color: 0x31e5ce, transparent: true, opacity: 0.79 });
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.material = tint;
        }
      });
      this.scene.add(model);
      this.gatePreviews.set(compact, model);
    }
    model.visible = true;
    model.position.set(plot.x, roadY(plot.x, plot.z) + 0.06, plot.z);
    model.rotation.y = plot.turn;
  }

  private highlightRoad(c: CanvasRenderingContext2D) {
    const plan = this.gatePlan;
    if (!plan) return;
    c.save();
    c.lineJoin = 'round';
    const tile = (x: number, z: number, selected: boolean) => {
      c.lineWidth = selected ? 3 : 1.6;
      c.fillStyle = selected ? '#ffc63380' : '#00bba678';
      c.strokeStyle = selected ? '#fff5a9' : '#d4fff2';
      c.beginPath();
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = this.project(x + dx * 1.36, 0.12, z + dz * 1.36);
        c.lineTo(p.x, p.y);
      }
      c.closePath();
      c.fill();
      c.stroke();
    };
    for (const p of lanePlots[plan.lane].values()) {
      tile(Math.round(p.x / TILE) * TILE, Math.round(p.z / TILE) * TILE, p === plan.plot);
    }
    if (plan.plot && !plan.compact) {
      for (const i of plan.plot.wings) tile(SITES[i].x, SITES[i].z, true);
    }
    c.restore();
  }

  construction: { sites: number[]; ok: boolean; label: string } | null = null;

  private drawOverlay(sim: Sim, dt: number, hl: Highlight): void {
    const c = this.overlay;
    c.clearRect(0, 0, innerWidth, innerHeight);
    this.highlightRoad(c);
    const build = this.construction;
    // Show the actual street route, including joins with existing paths,
    // before the player spends any timber on this plot.
    if (this.showReach && sim.realm && this.village) {
      const site = hl.selected?.kind === 'site' ? hl.selected.i : build?.sites[0];
      if (site != null && sim.realm.reach(site) <= REACH && !sim.realm.reserved(site) && !sim.towerAt(site)) {
        const path = this.village.preview(site);
        c.save();
        c.beginPath();
        for (const { x, y, z } of path) {
          const p = this.project(x, .28 + y - surfaceY(x,z), z);
          c.lineTo(p.x, p.y);
        }
        c.lineCap = c.lineJoin = 'round';
        c.lineWidth = 6;
        c.strokeStyle = '#723e29ad';
        c.stroke();
        c.lineWidth = 3;
        c.setLineDash([5, 6]);
        c.strokeStyle = '#ffdf85';
        c.stroke();
        c.restore();
      }
    }
    if(build?.sites.length){
      c.save();

      c.lineWidth=2;
      for(const i of build.sites){
        const allowed=build.ok;
        c.fillStyle=allowed?'#4afbbd64':'#ff6f546e';
        c.strokeStyle=allowed?'#b2ffdd':'#ff896f';
        const s=SITES[i];
        c.beginPath();
        for(const [dx,dz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const p=this.project(s.x+dx*1.36,.11,s.z+dz*1.36);
          c.lineTo(p.x,p.y);
        }
        c.closePath();c.fill();c.stroke();
      }
      if(build.label){
        const s=SITES[build.sites.at(-1)!],p=this.project(s.x,2.5,s.z);
        c.font='400 16px "Lilita One", sans-serif';c.textAlign='center';
        const w=c.measureText(build.label).width+22;
        p.x=Math.max(w/2+6,Math.min(innerWidth-w/2-6,p.x));
        c.fillStyle=palette.ink;c.beginPath();c.roundRect(p.x-w/2,p.y-19,w,28,8);c.fill();
        c.fillStyle=build.ok?'#fff7dc':'#ffbe9f';c.fillText(build.label,p.x,p.y);
      }
      c.restore();
    }
    sim.gates.forEach((g, i) => {
      if(survey||sim.realm&&!sim.realm.gates[i])return;
      const full = sim.gateHp(g) / sim.gateMax(g);
      const lit = samePick({ kind: 'gate', i }, hl.hover) || samePick({ kind: 'gate', i }, hl.selected);
      if (full >= 1 && !lit) return;
      const p = this.project(g.x, 5.4, g.z);
      c.fillStyle = palette.ink;
      c.fillRect(p.x - 36, p.y - 2, 72, 10);
      c.fillStyle = full > 0.5 ? palette.keep : full > 0.25 ? '#f0b04c' : palette.coral;
      c.fillRect(p.x - 34, p.y, 68 * full, 6);
    });
    for (const e of sim.enemies) {
      if (e.dead || (e.hp >= e.maxHp && e.type !== 'boss')) continue;
      const size = ENEMIES[e.type].size;
      const p = this.project(e.x, size * (e.type === 'boss' ? 2.75 : 2.45) + 0.4, e.z);
      if (p.x < -50 || p.y < -50 || p.x > innerWidth + 50 || p.y > innerHeight + 50) continue;
      const w = e.type === 'boss' ? 84 : 16 + size * 12, h = e.type === 'boss' ? 8 : 4;
      c.fillStyle = palette.ink;
      c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2);
      c.fillStyle = e.chill > 0 ? '#8fdcf2' : palette.coral;
      c.fillRect(p.x - w / 2, p.y, w * Math.max(0, e.hp / e.maxHp), h);
    }
    c.textAlign = 'center';
    c.font = '400 18px "Lilita One", sans-serif';
    c.lineWidth = 3;
    c.strokeStyle = palette.ink;
    this.floaters = this.floaters.filter(f => (f.t += dt) < 0.9);
    for (const f of this.floaters) {
      const p = this.project(f.x, f.y + f.t * 1.8, f.z);
      c.globalAlpha = Math.min(1, (0.9 - f.t) * 3);
      c.strokeText(f.text, p.x, p.y);
      c.fillStyle = f.color;
      c.fillText(f.text, p.x, p.y);
    }
    c.globalAlpha = 1;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const CORNER_HIT = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0);
const HIT_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const LEAN = new THREE.Quaternion(), ROLL = new THREE.Vector3(0, 0, 1);
const WHITE = new THREE.Color(0xffffff);
const ICE = new THREE.Color(0x9fe6fb);
const FIRE = new THREE.Color(0xffb02e);
const BOOM_GEO = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const MTX = new THREE.Matrix4();
const E_POS = new THREE.Vector3();
const E_ROT = new THREE.Quaternion();
const E_SCALE = new THREE.Vector3();
const COL = new THREE.Color();
