import { gatePlotAt, lanePlots, roadPlots, type GatePlot } from './gate-plots.ts';
import { squadStats, type Squad, type SquadType } from './infantry.ts';
import { InfantryView } from './infantry-view.ts';
import { craftName, goods, STOCKHOUSE, villageKinds } from './realm.ts';
import { portraitRenderer } from './portraits.ts';
import { fingerOffset, type Pair } from './touch.ts';
import {campaign,deposit,distance as fromKeep,noise} from './world.ts';
import {Village,workshop,placeWorkshop} from './village.ts';
import { rimStone } from './rim-stone.ts';
import { rimGroves } from './rim-groves.ts';
import { landmarks } from './landmarks.ts';
import { portalWeather } from './portal-weather.ts';
import { highlands } from './highlands.ts';
import { valleyLife } from './valley-life.ts';
import { coastLife } from './coast.ts';
import {width,height,groundY,footingY,keepY,laneSurface,roadY,surfaceY,lowland,terraces,roadWorks} from './relief.ts';
import { palette } from './island-theme.ts';
import { supplies, supplyAt } from './supplies.ts';
import { climates } from './climate.ts';
import { pine, crag, broadleaf, palm } from './forest.ts';
import { Ink } from './ink.ts';
import { SiteFocus } from './focus.ts';
import { RouteGuide } from './route-guide.ts';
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
import { isBoss } from './invasions.ts';
import { pulseTime, shieldCapacity } from './traits.ts';
import {centerX,centerZ, GATES, LANES, MAP_H, MAP_W, OUTER, RING, ROAD_W, SITES, TILE, WALL_H, distToRoad, mulberry32, siteAt } from './map.ts';
import { PLANKS, cornerModel, gateModel, keepModel, palisadeModel, stoneWallModel } from './castle.ts';
import { Projectiles } from './projectiles.ts';
import { TowerMotion } from './tower-motion.ts';
import { enemyGeometry, poseRaider, raiderMaterial, raiderShadow } from './raiders.ts';
import { CLASH_PERIOD } from './infantry.ts';
import { towerModel, towerScale } from './models.ts';
import type { TowerModel } from './models.ts';
import type { Enemy, Sim, Tower } from './sim.ts';

/** Frames the whole inner wall below the panels at the top of the screen. */
const HOME = { x: centerX + (campaign ? 2 : .9), z: centerZ + (campaign ? 3.5 : 1.6) };
const YAW = Math.PI / 6;
const TILT = (46 * Math.PI) / 180;
const FOV = 38;
const MIN_DIST = 22;
const MAX_DIST = 175;
const MAX_ENEMIES = 256;

const ROAD_OPEN = new THREE.Color(0xffdcab);
const ROAD_SHUT = new THREE.Color(winter ? 0xb4adb8 : 0xd2bbad);


interface Floater { x: number; y: number; z: number; text: string; color: string; t: number }

/** Something on the map you can click: a building site, a gate or a road tile. */
export interface Pick { kind: 'site' | 'gate' | 'road'; i: number }

export const samePick = (a: Pick | null, b: Pick | null): boolean => a?.kind === b?.kind && a?.i === b?.i;

export interface Highlight {
  hover: Pick | null;
  selected: Pick | null;
  /** Tower ID or village craft index to preview without spending. */
  preview: TowerId | number | null;
  squad?: SquadType;
  move?: { unit: Tower | Squad; target: Pick | null; error: string };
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
  private ink = new Ink();
  private renderer: THREE.WebGLRenderer;
  private weather = campaign ? portalWeather() : winter ? snowfall() : null;
  private glow = lights();
  private portals: ReturnType<typeof gateway>[] = [];
  private scene = new THREE.Scene();
  private infantry = new InfantryView(this.scene);
  private squadHits = new Map<number, THREE.Mesh>();
  private sun = new THREE.DirectionalLight(winter ? 0xffe5c1 : 0xfff1e8, winter ? 2.65 : 3.06);
  private overlay: CanvasRenderingContext2D;
  private ray = new THREE.Raycaster();
  private time = 0;
  private march = 0;
  private villageTime = 0;
  intro = true;
  private opening = 1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), 360);
  private trails = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial(), MAX_ENEMIES * 5);
  private particles: { x: number; y: number; z: number; vx: number; vz: number; age: number; color: number }[] = [];

  private roads: THREE.MeshLambertMaterial[] = [];
  /** Invisible shapes you can click. Open ground is worked out from the grid instead. */
  private hitBoxes: THREE.Mesh[] = [];
  private wallHits = new Map<number, THREE.Mesh>();
  private focusTiles = new SiteFocus();
  private routeGuide = new RouteGuide();
  inspectedSite: number | null = null;
  get inspectedRoute() {
    return this.inspectedSite === null ? undefined : this.village?.deliveryRoute(this.inspectedSite);
  }
  /** Trees and rocks by tile, so building there can clear them. */
  private plants = new Map<number, { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4 }[]>();
  private pineTemplate!: THREE.InstancedMesh;
  private pruned = new Map<THREE.InstancedMesh, THREE.BufferGeometry>();
  private sections = new Map<number, { root: THREE.Object3D; stone: boolean }>();
  private gates: { root: THREE.Group; key: string }[] = [];
  private towers = new Map<number, { model: TowerModel; spot: number; level: number; born: number; upgrade: boolean; motion: TowerMotion; hit: THREE.Mesh | null }>();
  private hordes = new Map<EnemyId, THREE.InstancedMesh>();
  private projectiles = new Projectiles(this.scene);
  private groundMeshes: THREE.Mesh[] = [];
  private flowers = wildflowers();
  private roadHits: THREE.Mesh[] = [];
  private coast = coastLife();
  private countryside = campaign ? valleyLife() : null;
  private village = campaign?new Village():null;

  private gateHits:THREE.Mesh[]=[];
  private lastRevision=-1;
  private previews = new Map<string, THREE.Object3D>();
  private pendingModel?: THREE.Object3D;
  private previewSite: number | null = null;
  private wallFootprint?: number[];
  private roadsides = new Set<number>();
  private coveredPlants: {mesh: THREE.InstancedMesh; i: number; before: THREE.Matrix4}[] = [];

  private rangeOverlay = new THREE.Group();
  private selection = new THREE.Vector3();
  private floaters: Floater[] = [];
  private shake = 0;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.overlay = overlay.getContext('2d')!;

    this.scene.fog = new THREE.Fog(0xa9e4ed, 70, 130);
    if (this.weather) this.scene.add(this.weather.points);
    this.scene.add(this.camera);
    this.scene.background = this.scene.fog.color;
    this.scene.add(new THREE.HemisphereLight(0xe1eaff, 0xe5bace, 1.76), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    // Keep the shadow texels fixed relative to the map during camera moves.
    this.sun.position.set(-64, 75, 39);
    Object.assign(this.sun.shadow.camera, { left: -116, right: 116, top: 96, bottom: -96, near: 1, far: 232 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;

    this.addInstanced(this.sparks);
    this.addInstanced(this.trails);
    this.buildGround();
    this.buildRoads();
    this.scene.add(this.glow.points);
    this.buildScenery();
    if (this.countryside) this.scene.add(this.countryside.root);
    this.buildSites();
    this.scene.add(this.village?.root??keepModel());

    for (const type of ENEMY_ORDER) {
      const m = new THREE.InstancedMesh(enemyGeometry(type), raiderMaterial(), MAX_ENEMIES);
      m.geometry.setAttribute('motion', new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENEMIES * 4), 4));
      m.customDepthMaterial = raiderShadow();
      m.castShadow = true;
      this.hordes.set(type, this.addInstanced(m));
    }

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
          float edge = selection.z - distance(world, selection.xy);
          float px = edge / max(fwidth(edge), .001);
          if (px < -2.) discard;
          float rim = 1. - smoothstep(.48, 1.32, abs(px));
          float outline = 1. - smoothstep(1., 2., abs(px));
          vec3 ink = mix(vec3(.38,.27,.12), vec3(1.,.94,.65), rim);
          gl_FragColor = vec4(mix(vec3(.31,.78,.68), ink, outline),
                             mix(.11 * step(0., px), .46 + .5 * rim, outline));
        }`
    });
    for (const ground of this.groundMeshes) this.rangeOverlay.add(new THREE.Mesh(ground.geometry,rangeMat));
    this.scene.add(this.rangeOverlay);

    this.resize();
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
    const grass = meadow();
    const {lawn,cliff,faces}=terraces(grass);
    this.groundMeshes.push(lawn,faces);
    if (campaign) this.scene.add(highlands(),landmarks(),rimGroves(),rimStone());
    this.scene.add(lawn,faces,cliff,this.coast.root,island(grass),roadWorks(),this.flowers.mesh);
  }

  private buildRoads(): void {
    const map = trail();
    LANES.forEach((lane, i) => {
      const m = new THREE.MeshLambertMaterial({ map, color: ROAD_SHUT.clone() });
      const geometry = campaign ? laneSurface(i) : this.classicRoad(lane);
      const road = new THREE.Mesh(geometry, m);
      road.position.y = 0.03;
      road.receiveShadow = true;
      this.roads.push(m);
      this.scene.add(road);
      // Hit the timber deck at the crossing height, not the stream bed.
      this.roadHits[i] = campaign ? new THREE.Mesh(laneSurface(i, true), m) : road;
      this.groundMeshes.push(this.roadHits[i]);

      const [ex, ez] = lane.pts[0];
      const portal = gateway(i);
      portal.root.position.set(ex,lowland,ez);
      portal.root.rotation.y = -i * Math.PI/2;
      this.portals.push(portal);
      this.scene.add(portal.root);
    });
    this.village?.setRoads(this.roads);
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
    const localStone: Plant[][] = climates.map(() => []);
    const orchard: Plant[][] = [[],[],[],[],[]];
    const snowy: Plant[] = [], palms: Plant[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    SITES.forEach((t, site) => {
      if(campaign){
        if((campaign&&fromKeep(t.x,t.z)<=6)||LANES.some(l=>Math.hypot(t.x-l.pts[0][0],t.z-l.pts[0][1])<5))return;
        const d=deposit(t.x,t.z);
        const tree=d==='wood';
        if(d!=='stone'&&!tree)return;
        const radius = fromKeep(t.x, t.z);
        const size = radius === RING - TILE ? .5 : radius < RING ? .65 : distToRoad(t.x,t.z) <= TILE ? .68 : 1;
        const s = (.62 + noise(t.x,t.z,11) * .62) * size;
        const m=new THREE.Matrix4().compose(new THREE.Vector3(t.x,groundY(t.x,t.z),t.z),q.setFromAxisAngle(up,noise(t.x,t.z)*6),new THREE.Vector3(s,s,s));
        const source = supplyAt(site);
        const side = source === null ? -1 : supplies[source].region;
        if (!tree) (side >= 0 ? localStone[side] : rocks).push({site,m});
        else if (side >= 0) {
          if (side===0) snowy.push({site,m});
          if (side===1) orchard[4].push({site,m});
          if (side===2) palms.push({site,m});
          if (side===3) orchard[noise(t.x,t.z,25)<.17 ? 1 : noise(t.x,t.z,27)<.6 ? 3 : 0].push({site,m});
        }
        else if (noise(t.x,t.z,25) < .48) {
          const kind = t.z < -18 ? 3 : t.x < -30 ? 0
            : noise(t.x,t.z,32) < .2 ? (t.z > 23 ? 2 : 1) : 0;
          orchard[kind].push({site,m});
        } else trees.push({site,m});
        return;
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
    if (!campaign) for (let side = 0; side < 4; side++) {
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
      return im;
    };
    for (let i = 0; i < 3; i++) {
      this.pineTemplate = plant(pine(i + 33), trees.filter((_, j) => j % 3 === i));
      if (campaign) this.pruned.set(this.pineTemplate, pine(i + 33, true));
    }
    if (snowy.length) this.pruned.set(plant(pine(57,false,true),snowy),pine(57,true,true));
    if (palms.length) plant(palm(),palms);
    orchard.forEach((where, i) => { if (where.length) plant(broadleaf(i), where); });
    plant(crag(), rocks);
    localStone.forEach((where,i) => {
      if (where.length) plant(crag(climates[i].ledge, climates[i].stone.clone().lerp(new THREE.Color(0xe9daf0),.26).getHex()),where);
    });
  }

  // Lift just the working tree out of its instance batch. Keep its original
  // crown and orientation, clearing just enough room to see the workers.
  private workingPine(site: number, planted: boolean) {
    const original = !planted ? this.plants.get(site)?.[0] : undefined;
    const source = original?.mesh ?? this.pineTemplate;
    const tree = new THREE.Mesh(this.pruned.get(source) ?? source.geometry, source.material);
    if (original) original.m.decompose(tree.position, tree.quaternion, tree.scale);
    else tree.scale.setScalar(.55);
    tree.scale.y = Math.max(.82, tree.scale.y);
    tree.position.set(0, 0, 0);
    tree.castShadow = tree.receiveShadow = true;
    return tree;
  }

  private buildSites(): void {
    SITES.forEach((s, i) => {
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

    this.scene.add(this.focusTiles.root);
  }

  private addHit(pick: Pick, x: number, z: number, w: number, h: number, d: number): THREE.Mesh {
    const corner = pick.kind === 'site' && SITES[pick.i].kind === 'corner';
    const hit = new THREE.Mesh(corner ? CORNER_HIT : HIT_GEO);
    if (corner) w = d = 4.52;
    hit.position.set(x, pick.kind==='site'?footingY(x,z):roadY(x,z), z);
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
    const occupied = new Set([...r.buildings.map(b => b.site), ...sim.towers.map(t => t.spot)]);
    for (const b of r.buildings) if (b.logging) occupied.add(b.logging.tree);
    for (const s of r.stumps) occupied.add(s.site);
    this.roadsides = edges;
    for (const i of this.wallFootprint ?? []) occupied.add(i);
    // Trim foliage beside structures so their fronts and paths remain visible.
    // Keep these resources usable, including when a side is dismantled.
    const margins = new Set(edges);
    const border = [...r.buildings.filter(b => b.outer || villageKinds.includes(b.kind)).map(b => b.site),
      ...sim.towers.map(t => t.spot), ...this.wallFootprint ?? []];
    for (const site of border) {
      const {x, z} = SITES[site];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const near = siteAt(x + i*TILE, z + j*TILE);
        if (near !== null) margins.add(near);
      }
    }
    this.countryside?.clear(occupied, margins);
    for (const [site, plants] of this.plants) {
      for (const p of plants) {
        const m = occupied.has(site) ? GONE : margins.has(site) ? MTX.copy(p.m).scale(TRIM) : p.m;
        p.mesh.setMatrixAt(p.i, m);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // A rebuild changes the scale we need to restore when the preview closes.
    const preview = this.previewSite;
    this.previewSite = null;
    this.coveredPlants.length = 0;
    if (preview !== null) this.coverPlants(preview);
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
      if (sim.realm && !sim.realm.gates[g.lane]) return;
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
      const v = this.gates[i] ??= {root: new THREE.Group(), key: ''};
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
      v.root.userData.flutter?.(this.reduced.matches ? 0 : this.march, turn);
      v.root.position.set(g.x + jolt, y, g.z + jolt);
    });
  }

  // ---------------------------------------------------------------- camera and picking

  resize(): void {
    const w = innerWidth || 1, h = innerHeight || 1;
    const dpr = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.4 : 1.75);
    this.glow.uniforms.height.value = h * dpr;
    if (this.weather) this.weather.uniforms.pixels.value = h * dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.ink.resize(w, h, dpr);
    this.overlay.canvas.width = w * dpr;
    this.overlay.canvas.height = h * dpr;
    this.overlay.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if(this.autoFrame) {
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

  lookAt(x: number, z: number): void {
    this.skipOpening();
    this.goal.x = x;
    this.goal.z = z;
    this.clampGoal();
  }

  /** Keep a selected plot in the uncovered area, even during zoom or orbit easing. */
  framePlot(x: number, z: number, screenX: number, screenY: number) {
    const p = fingerOffset({ x: screenX, y: screenY }, this.goal.dist, innerWidth, innerHeight, FOV, TILT);
    const forward = p.y / Math.sin(TILT), yaw = this.goal.yaw;
    this.lookAt(x - p.x * Math.cos(yaw) - forward * Math.sin(yaw),
      z - forward * Math.cos(yaw) + p.x * Math.sin(yaw));
  }

  frameWall(plot: GatePlot) {
    this.autoFrame = false;
    this.goal.dist = Math.min(this.overviewDistance, Math.max(107, 99 / this.camera.aspect));
    this.framePlot(plot.x, plot.z, innerWidth / 2, innerHeight * .46);
  }

  private get homeDistance() { return Math.min(MAX_DIST, Math.max(59,60 / this.camera.aspect) * (campaign ? 1.37 : 1)); }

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
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -mz, mz);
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
    const hits = this.ray.intersectObjects(this.hitBoxes, false);
    // Moving parts such as mill sails also belong to the workshop.
    if (this.village?.workshops.length) this.ray.intersectObjects(this.village.workshops, true, hits);
    if (hits.length) return hits[0].object.userData.pick as Pick;
    const land = this.ray.intersectObjects(this.groundMeshes, false)[0];
    if (!land) return null;
    const g = land.point;
    if (campaign) {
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

  /** Screen-space bearing to an offscreen road entrance or its leading enemy. */
  roadDirection(x: number, z: number, entrance: boolean) {
    const y = entrance ? lowland + 1.5 : roadY(x, z) + .7;
    // Before the perspective divide the bearing stays continuous even as
    // a target passes behind the camera. Dividing by negative w reverses it.
    const clip = new THREE.Vector4(x, y, z, 1)
      .applyMatrix4(this.camera.matrixWorldInverse)
      .applyMatrix4(this.camera.projectionMatrix);
    if (Math.abs(clip.x) <= clip.w && Math.abs(clip.y) <= clip.w) return null;
    const dx = clip.x * innerWidth, dy = -clip.y * innerHeight;
    const length = Math.hypot(dx, dy);
    return length ? { dx: dx / length, dy: dy / length } : null;
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y+surfaceY(x,z), z).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  // ---------------------------------------------------------------- per frame

  /** Forget everything tied to the previous run. */
  reset(): void {
    this.coverPlants(null);
    for (const id of this.towers.keys()) this.dropTower(id);
    for (const list of this.plants.values()) {
      for (const p of list) {
        p.mesh.setMatrixAt(p.i, p.m);
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.projectiles.reset();
    this.particles.length = 0;
    this.floaters = [];
  }

  render(sim: Sim, dt: number, simDt: number, hl: Highlight): void {
    if (this.weather) {
      this.weather.points.visible = !this.reduced.matches;
      if (this.intro || simDt > 0) this.weather.uniforms.elapsed.value += dt;
    }
    this.march += simDt;
    // The village is frozen under the perk cards. Don't skip a stretch
    // of the road when a long delivery resumes after the player chooses.
    if (sim.phase !== 'draft') this.villageTime += simDt;

    this.projectiles.begin(this.march, this.reduced.matches);
    this.readEvents(sim);
    this.drawWorldState(sim, hl);
    const footprint = this.gatePlan?.wall?.missing;
    if (this.wallFootprint !== footprint) {
      this.wallFootprint = footprint;
      this.landscape(sim, this.roadsides);
    }
    this.drawGatePreview();
    this.drawWalls(sim);
    if (sim.realm) this.village?.update(sim, this.reduced.matches ? 0 : this.villageTime,
      (edges, paths) => {
        this.landscape(sim, edges);
        this.flowers.trim((x,z) => paths.covers(x,z));
      }, (i, planted) => this.workingPine(i, planted), this.previewSite, this.wallFootprint);
    this.countryside?.update(this.reduced.matches ? 0 : this.villageTime, this.previewSite);
    this.drawTowers(sim, simDt);
    this.drawSquads(sim, simDt, hl);
    this.drawEnemies(sim);
    this.projectiles.draw(sim, this.towers);
    this.drawSparks(dt);
    this.ink.draw(this.renderer, this.scene, this.camera, this.reduced.matches ? 0 : this.march);
    if (!this.intro) this.drawOverlay(sim, dt, hl);
  }

  private drawSquads(sim: Sim, dt: number, hl: Highlight) {
    for (const [plot, mesh] of this.squadHits) {
      if (sim.squadAt(plot)) continue;
      this.scene.remove(mesh);
      this.hitBoxes.splice(this.hitBoxes.indexOf(mesh), 1);
      this.squadHits.delete(plot);
    }
    for (const s of sim.squads) {
      if (this.squadHits.has(s.plot)) continue;
      this.squadHits.set(s.plot, this.addHit({kind:'road', i:s.plot}, s.x, s.z, 2.65, 1.52, 2.65));
    }
    const target = hl.move?.target ?? hl.selected;
    const plot = target?.kind === 'road' ? roadPlots[target.i] : null;
    const moving = hl.move && 'plot' in hl.move.unit && !hl.move.error ? hl.move.unit : null;
    const type = moving?.type ?? hl.squad;
    this.infantry.update(sim.squads, dt, this.reduced.matches,
      plot && type && !sim.squadError(plot.index) ? { plot, type, level: moving?.level } : undefined);
  }

  upgradeVillage(site: number, level: number) {
    if (!this.village || this.reduced.matches) return;
    const { x, z } = SITES[site];
    this.village.grow(site, this.villageTime);
    this.burst(x, footingY(x, z) + 1.5, z, 0xffcf68);
    this.floaters.push({ x, z, y: 3.1, text: 'Level ' + level, color: '#ffe294', t: 0 });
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
      if (e.t === 'boom' || e.t === 'arrowHit') {
        const rgb = e.from?.material === undefined ? undefined : supplies[e.from.material].color;
        const h = roadY(e.x,e.z);
        if (e.t === 'arrowHit') this.projectiles.blast('arrow', e.x, h+.88, e.z, .82, rgb ?? 0xffbd57);
        else this.projectiles.blast(e.kind, e.x, h+.19, e.z, e.r, rgb ?? (e.kind === 'fire' ? 0xffa24d : 0xa5e9ff));
      } else if (e.t === 'zap') {
        const from = sim.towers.find(t => t.x === e.pts[0][0] && t.z === e.pts[0][1]);
        const h = from && this.towers.get(from.id)?.model.muzzle;
        this.projectiles.zap(e.pts.map(([x,z],i) =>
          new THREE.Vector3(x, i === 0 && h !== undefined ? h : roadY(x,z)+.9, z)), from);
      } else if (e.t === 'kill') {
        this.burst(e.x, roadY(e.x,e.z)+0.7, e.z, e.gold > 0 ? 0xffdc62 : ENEMIES[e.type].color);
        if (e.gold > 0) this.floaters.push({ x: e.x, y: 1.5, z: e.z, text: `+${e.gold}`, color: '#ffda61', t: 0 });
        if (isBoss(e.type)) this.projectiles.blast('stone', e.x, roadY(e.x,e.z)+.28, e.z, 5, ENEMIES[e.type].color);
      } else if (e.t === 'income') this.floaters.push({ x: e.x, y: 3, z: e.z, text: `+${e.gold}`, color: '#ffd75e', t: 0 });
      else if (e.t === 'leak') {
        this.shake = Math.min(1.5, this.shake + 0.35 + e.dmg * 0.1);
        this.floaters.push({ x: centerX, y: 5, z: centerZ, text: `-${e.dmg}`, color: '#ff7a66', t: 0 });
      } else if (e.t === 'gate') {
        const {x,z}=e.gate;
        this.shake = Math.min(1.5, this.shake + 0.8);
        this.projectiles.blast('stone', x, roadY(x,z)+.32, z, 3.4, 0xd8c6a0);
        // Starting below zero keeps the message up for longer.
        this.floaters.push({ x, y: 4.5, z, text: e.what === 'broken' ? 'Gate broken' : 'Portcullis down', color: e.what === 'broken' ? '#ff7a66' : '#fff9ec', t: -0.8 });
      }
    }
  }


  private drawWorldState(sim: Sim, hl: Highlight): void {
    const time = this.reduced.matches ? 0 : this.intro ? this.time : this.march;
    this.coast.update(time);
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
    const build = this.construction;
    const target = hl.move?.target ?? hl.selected ?? hl.hover;
    const moving = hl.move && 'spot' in hl.move.unit ? hl.move.unit : null;
    const spot = this.inspectedSite ?? (target?.kind === 'site' ? target.i : null);
    const site = build?.sites.at(-1) ?? spot;
    const building = site !== null ? sim.realm?.at(site) : undefined;
    const tower = site !== null ? sim.towerAt(site) : null;
    const blocked = !!hl.move?.error || build?.ok === false || (!build && !tower && !this.showStreetPreview &&
      hl.selected?.kind === 'site' && SITES[hl.selected.i].nearPortal);
    const hidden = this.intro || this.gatePlan || sim.phase === 'draft' ||
      (site !== null && !build && !building && sim.realm?.reserved(site));
    this.focusTiles.show(sim, hidden ? null : site,
      blocked ? 'blocked' : hl.selected || hl.move || build || this.inspectedSite !== null ? 'selected' : 'hover');
    const road = !hidden && !build && this.inspectedSite === null && target?.kind === 'road' &&
      (sim.phase === 'build' || (sim.phase === 'wave' && sim.squadAt(target.i))) ? roadPlots[target.i] : null;
    const noSquad = road && !sim.squadAt(road.index) && sim.squadError(road.index);
    this.focusTiles.showRoad(road, noSquad || blocked ? 'blocked' : hl.selected || hl.move ? 'selected' : 'hover');

    let range = 0;
    const preview = moving ? moving.type : build ? build.craft : hl.selected ? hl.preview : null;
    const level = moving?.level ?? 1;
    if (spot !== null && !build && !blocked) {
      if (tower) range = sim.range(tower.type, tower.level, spot);
      else if (typeof preview === 'string') range = sim.range(preview, level, spot);
    }
    if (this.pendingModel) this.pendingModel.visible = false;
    if (site !== null && preview != null && !blocked && !hidden && !tower &&
        (typeof preview === 'string' || (sim.phase === 'build' && !sim.realm?.reserved(site)))) {
      this.coverPlants(site);
      const s = SITES[site], wall = s.kind === 'wall';
      const accent = moving?.material === undefined ? undefined : supplies[moving.material].color;
      const key = typeof preview === 'number' ? 'craft-' + preview : [preview, level, wall, accent].join('-');
      let root = this.previews.get(key);
      if (!root) {
        root = typeof preview === 'number' ? workshop(preview, 1) : towerModel(preview, level, wall, accent).root;
        this.preparePreview(root);
        this.previews.set(key, root);
        this.scene.add(root);
      }
      this.pendingModel = root;
      root.visible = true;
      if (typeof preview === 'number') placeWorkshop(root, site);
      else {
        root.position.set(s.x, siteY(site), s.z);
        root.scale.setScalar(towerScale(level));
        root.rotation.y = s.out;
      }
    } else this.coverPlants(null);
    this.rangeOverlay.visible = range > 0;
    if (range > 0 && spot !== null) this.selection.set(SITES[spot].x, SITES[spot].z, range);
  }

  private drawTowers(sim: Sim, dt: number): void {
    const alive = new Set<number>();
    for (const t of sim.towers) {
      alive.add(t.id);
      let v = this.towers.get(t.id);
      if (v && v.spot !== t.spot) {
        // A move can change both the mount and the clickable volume.
        this.dropTower(t.id);
        v = undefined;
      }
      if (!v || v.level !== t.level) {
        if (v) this.scene.remove(v.model.root);
        const accent = t.material === undefined ? undefined : supplies[t.material].color;
        const model = towerModel(t.type, t.level, SITES[t.spot].kind === 'wall', accent);
        model.root.position.set(t.x, siteY(t.spot), t.z);
        model.muzzle += siteY(t.spot);
        if (model.outward) model.root.rotation.y = SITES[t.spot].out;
        if (model.pips) model.pips.rotation.y = -model.root.rotation.y;
        if (model.head) model.head.rotation.y = t.aim - model.root.rotation.y;
        this.scene.add(model.root);
        const ground = SITES[t.spot].kind === 'ground';
        const hit = v?.hit ?? (ground ? this.addHit({ kind: 'site', i: t.spot }, t.x, t.z, 2.4, 4, 2.4) : null);
        this.burst(t.x, siteY(t.spot), t.z, 0xfff3bc);
        if (v) this.burst(t.x, model.muzzle, t.z, accent ?? TOWERS[t.type].color);
        v = { model, spot: t.spot, level: t.level, born: this.time, upgrade: !!v, motion: new TowerMotion(t), hit };
        this.towers.set(t.id, v);
        this.clearPlants(t.spot);
      }
      const { root } = v.model;
      const age = this.reduced.matches ? 1 : Math.min(1, (this.time - v.born) / 0.5);
      const full = towerScale(t.level);
      // Settle on the foundation, then lift the top into place.
      const rise = THREE.MathUtils.smoothstep(age, 0, 0.62);
      const settle = Math.sin(Math.PI * THREE.MathUtils.smoothstep(age, 0.45, 1));
      const width = v.upgrade ? 1 + 0.12 * Math.sin(Math.PI * age) : 0.68 + 0.32 * rise - 0.045 * settle;
      const height = v.upgrade ? 1 + 0.14 * settle : 0.1 + 0.9 * rise + 0.14 * settle;
      root.scale.set(width * full, height * full, width * full);
      v.motion.update(sim, t, v.model, this.projectiles, dt);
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

  // Keep these in world space so a gate or a hill can hide them. Burrowing
  // beetles leave a moving mound in place of the model, even in reduced motion.
  private enemyTrail(e: Enemy, y: number, dust: boolean) {
    const m = this.trails, count = dust ? 5 : 2;
    if (m.count + count > m.instanceMatrix.count) return;
    const dx = Math.sin(e.heading), dz = Math.cos(e.heading);
    const size = ENEMIES[e.type].size;
    E_ROT.setFromAxisAngle(UP, e.heading);
    for (let i = 0; i < count; i++) {
      const t = (i / count + (this.reduced.matches ? 0 : e.d * .55)) % 1;
      const side = (i % 2 ? 1 : -1) * (dust ? .19 : .45) * size;
      const back = (dust ? t * 1.6 - .3 : .66 + t) * size;
      E_POS.set(e.x + dz * side - dx * back, y + (dust ? .18 : .45) * size, e.z - dx * side - dz * back);
      if (dust) {
        E_SCALE.set(.48, .38, .5).multiplyScalar(1 - .65 * t);
        COL.setHex(i % 2 ? 0xe1a869 : 0xa96b43);
      } else {
        E_SCALE.set(.075, .09, .46).multiplyScalar(size * (1 - .65 * t));
        COL.setHex(0xffed95);
      }
      m.setMatrixAt(m.count, MTX.compose(E_POS, E_ROT, E_SCALE));
      m.setColorAt(m.count, COL);
      m.count++;
    }
  }

  private drawEnemies(sim: Sim): void {
    const counts = new Map<EnemyId, number>();
    this.trails.count = 0;
    for (const e of sim.enemies) {
      const n = counts.get(e.type) ?? 0;
      if (e.dead || n >= MAX_ENEMIES) continue;
      const y = roadY(e.x, e.z) + .08, t = e.traits;
      if (t.burrow > 0) {
        this.enemyTrail(e, y, true);
        continue;
      }
      if (e.pace > 1 && !e.bash && !e.engaged && !this.reduced.matches) this.enemyTrail(e, y, false);
      counts.set(e.type, n + 1);
      const def = ENEMIES[e.type];
      // The lead attacker lands on the same beat as the defender's shield.
      // Offset the following ranks slightly to avoid synchronized lunges.
      const squad = e.engaged ? sim.squads.find(s => s.contacts.includes(e.id)) : undefined;
      const clash = squad ? (squad.counter > CLASH_PERIOD/2 ? CLASH_PERIOD : 0)
        - squad.counter - squad.contacts.indexOf(e.id)*.064 : undefined;
      const soldier = e.type === 'pikeman' || e.type === 'shieldbearer';
      const scale = def.size * (soldier ? 1.03 : 1.25);
      const mesh = this.hordes.get(e.type)!;
      const { yaw, roll, lunge } = poseRaider(mesh, n, e, this.march, clash, scale, this.reduced.matches);
      const pulse = t.pulse / pulseTime;
      let facing = e.heading;
      if (t.aim) {
        const angle = Math.atan2(t.aim.x - e.x, t.aim.z - e.z) - e.heading;
        const turn = t.casts === 0 ? THREE.MathUtils.smoothstep(t.charge,0,.28)
          : t.casts === 2 ? THREE.MathUtils.smoothstep(pulse,0,.93) : 1;
        facing += Math.atan2(Math.sin(angle),Math.cos(angle)) * turn;
      }
      const turning = e.freeze > 0 || this.reduced.matches || squad || e.bash ? 0 : e.lean;
      E_POS.set(e.x + Math.sin(facing) * lunge, y, e.z + Math.cos(facing) * lunge);
      E_ROT.setFromAxisAngle(UP, facing + yaw + turning);
      E_ROT.multiply(LEAN.setFromAxisAngle(ROLL, roll));
      E_SCALE.setScalar(scale);
      mesh.setMatrixAt(n, MTX.compose(E_POS, E_ROT, E_SCALE));
      COL.setScalar(0);
      if (t.shield > 0) COL.lerp(ICE, .13);
      if (t.haste > 0) COL.lerp(FIRE, .13);
      if (t.charge || pulse) COL.lerp(traitColor(e), Math.max(.35 * t.charge, .68 * pulse));
      if (e.flash > 0) COL.lerp(WHITE, 0.55);
      else {
        if (e.freeze > 0) COL.lerp(ICE, 0.54);
        else if (e.chill > 0) COL.lerp(ICE, 0.24);
        else if (e.burn > 0) COL.lerp(FIRE, 0.21 + Math.sin(this.time * 12 + e.id) * 0.09);
      }
      mesh.setColorAt(n, COL);
    }
    if (this.trails.count) {
      this.trails.instanceMatrix.needsUpdate = true;
      this.trails.instanceColor!.needsUpdate = true;
    }
    for (const [type, mesh] of this.hordes) {
      mesh.count = counts.get(type) ?? 0;
      if (!mesh.count) continue;
      mesh.geometry.attributes.motion.needsUpdate = true;
      mesh.geometry.attributes.gait.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }


  showStreetPreview = false;

  // Only the temporary model gets translucent materials. The original
  // meshes and the portrait renderer keep their shared paints.
  private preparePreview(root: THREE.Object3D) {
    const ghost = (source: THREE.Material) => {
      const m = source.clone();
      m.transparent = true;
      m.opacity = .82;
      m.onBeforeCompile = source.onBeforeCompile;
      if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial)
        m.emissive.setHex(0x45290f);
      return m;
    };
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = false;
      o.material = Array.isArray(o.material) ? o.material.map(ghost) : ghost(o.material);
    });
  }

  // A tree or rock would poke through the preview. Remember its actual
  // roadside scale and put it back as soon as the preview moves or closes.
  private coverPlants(site: number | null) {
    if (this.previewSite === site) return;
    for (const p of this.coveredPlants) {
      p.mesh.setMatrixAt(p.i, p.before);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
    this.coveredPlants.length = 0;
    this.previewSite = site;
    if (site === null) return;
    const {x,z} = SITES[site];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const near = siteAt(x + dx*TILE, z + dz*TILE);
      if (near === null) continue;
      for (const {mesh, i, m} of this.plants.get(near) ?? []) {
        const before = new THREE.Matrix4();
        mesh.getMatrixAt(i, before);
        // The instances rotate about Y. Leave already pruned or hidden neighbours alone.
        if (near !== site && before.elements[5] < .75 * m.elements[5]) continue;
        this.coveredPlants.push({mesh, i, before});
        mesh.setMatrixAt(i, near === site ? GONE : MTX.copy(m).scale(TRIM));
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  gatePlan: { lane: number; plot?: GatePlot; compact: boolean; maxOffset?: number;
    wall?: { missing: number[]; blocked: number[] } } | null = null;
  private wallPreviews = new Map<number, THREE.Object3D>();
  private gatePreviews = new Map<boolean, THREE.Group>();

  private drawGatePreview() {
    const plan = this.gatePlan;
    for (const model of this.gatePreviews.values()) model.visible = false;
    for (const model of this.wallPreviews.values()) model.visible = false;
    if (plan?.wall) {
      for (const i of plan.wall.missing) {
        if (plan.wall.blocked.includes(i)) continue;
        let model = this.wallPreviews.get(i);
        if (!model) {
          const {x,z} = SITES[i];
          const corner = Math.abs(x) === OUTER && Math.abs(z) === OUTER;
          model = corner ? cornerModel() : palisadeModel(i % 3);
          this.preparePreview(model);
          model.rotation.y = Math.abs(x) === OUTER ? Math.PI / 2 : 0;
          model.position.set(x, footingY(x,z) + .06, z);
          this.wallPreviews.set(i, model);
          this.scene.add(model);
        }
        model.visible = true;
      }
      if (plan.plot?.wings.some(i => plan.wall!.blocked.includes(i))) return;
    }
    if (!plan?.plot) return;
    const { compact, plot } = plan;
    let model = this.gatePreviews.get(compact);
    if (!model) {
      model = gateModel({ road: true, compact, level: 1, planks: PLANKS, broken: false, dropped: false, fitting: null });
      this.preparePreview(model);
      this.scene.add(model);
      this.gatePreviews.set(compact, model);
    }
    model.visible = true;
    model.position.set(plot.x, roadY(plot.x, plot.z) + 0.06, plot.z);
    model.rotation.y = plot.turn;
    model.userData.flutter?.(this.reduced.matches ? 0 : this.march, plot.turn);
  }

  private highlightRoad(c: CanvasRenderingContext2D) {
    const plan = this.gatePlan;
    if (!plan) return;
    c.save();
    if (plan.wall) {
      for (const i of plan.wall.blocked) this.plotLabel(i, 'Occupied', 4, false);
      c.restore();
      return;
    }
    c.lineJoin = 'round';
    // Trace the route lightly. Only the pending gate gets a model.
    c.beginPath();
    for (const plot of lanePlots[plan.lane].values()) {
      if (plan.maxOffset && plot.offset > plan.maxOffset) break;
      const p = this.project(plot.x, .18, plot.z);
      c.lineTo(p.x, p.y);
    }
    c.lineCap = 'round';
    c.setLineDash([3, 8]);
    c.lineWidth = 4;
    c.strokeStyle = '#775029ac';
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = '#ffe39a';
    c.stroke();
    c.restore();
  }

  private plotLabel(site: number, text: string, height: number, ok: boolean) {
    const c = this.overlay, s = SITES[site];
    const p = this.project(s.x, height, s.z);
    c.save();
    c.font = '400 16px "Lilita One", sans-serif';
    c.textAlign = 'center';
    const w = Math.min(innerWidth - 12, c.measureText(text).width + 22);
    p.y = Math.max(24, Math.min(innerHeight - 12, p.y));
    p.x = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, p.x));
    c.fillStyle = palette.ink;
    c.beginPath();
    c.roundRect(p.x - w / 2, p.y - 19, w, 28, 8);
    c.fill();
    c.fillStyle = ok ? '#fff7dc' : '#ffbe9f';
    c.fillText(text, p.x, p.y, w - 22);
    c.restore();
  }

  construction: { sites: number[]; craft?: number; ok: boolean; label: string } | null = null;

  private drawOverlay(sim: Sim, dt: number, hl: Highlight): void {
    const c = this.overlay;
    c.clearRect(0, 0, innerWidth, innerHeight);
    this.highlightRoad(c);
    const build = this.construction;
    // An inspected workshop keeps its route while the pointer is on the ledger.
    const site = hl.selected?.kind === 'site' ? hl.selected.i : build?.sites[0];
    const canPreview = this.showStreetPreview && build?.ok !== false && sim.realm && site != null &&
      !sim.realm.reserved(site) && !sim.towerAt(site);
    const hovered = this.inspectedSite === null && !build && !hl.move && !hl.selected && !this.gatePlan && sim.phase === 'build' && hl.hover?.kind === 'site'
      ? hl.hover.i : null;
    const inspect = this.inspectedSite ?? hovered;
    if (canPreview && this.village) {
      this.routeGuide.draw(c, this.camera, this.village.preview(site), 'preview', 0);
    } else if (inspect !== null && sim.realm && this.village) {
      const b = sim.realm.at(inspect);
      const path = b && this.village.deliveryRoute(inspect);
      if (b && path?.length) {
        const end = b.kind >= 3 ? 'street' : sim.realm.delivery(inspect).destination === null ? 'keep' : 'stockhouse';
        const moving = b.workers && b.logging?.plantedAge === undefined && !this.reduced.matches;
        this.routeGuide.draw(c, this.camera, path, end, moving ? this.march : 0);
      }
    }
    if (hl.move?.target?.kind === 'site') {
      const { unit, target, error } = hl.move;
      const spot = target.i, height = SITES[spot].kind === 'ground' ? 0 : WALL_H;
      if (error) this.plotLabel(spot, error, height + 3.5, false);
      else if ('spot' in unit) {
        const resource = supplyAt(spot);
        const range = sim.range(unit.type, unit.level, spot);
        const label = resource !== null ? 'Covers ' + supplies[resource].name
          : range ? 'Range · ' + Number((range / TILE).toFixed(1)) + ' tiles' : '';
        if (label) this.plotLabel(spot, label, height + 5.7, resource === null);
      }
    } else if(build?.sites.length){
      c.save();

      c.lineWidth=2;
      for(const i of build.sites.slice(0, -1)){
        const allowed=build.ok;
        c.fillStyle=allowed?'#ffcc604a':'#ff6f546e';
        c.strokeStyle=allowed?'#ffe49f':'#ff896f';
        const s=SITES[i];
        c.beginPath();
        for(const [dx,dz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const p=this.project(s.x+dx*1.36,.11,s.z+dz*1.36);
          c.lineTo(p.x,p.y);
        }
        c.closePath();c.fill();c.stroke();
      }
      if (build.label) this.plotLabel(build.sites.at(-1)!, build.label, build.craft != null && build.ok ? 4.4 : 2.5, build.ok);
      c.restore();
    } else if (sim.realm && hovered !== null) {
      const b = sim.realm.at(hovered);
      if (b && villageKinds.includes(b.kind)) {
        let detail = 'No workers';
        if (b.kind === STOCKHOUSE) detail = 'Serving ' + sim.realm.servedBy(b.site);
        else if (b.kind === 3) detail = 4 * b.level + ' beds';
        else if (b.logging?.plantedAge !== undefined) detail = 'Waiting for trees · Build near a forest';
        else if (b.workers) {
          const { percent, destination } = sim.realm.delivery(b.site);
          detail = '+' + sim.realm.output(b) + ' ' + goods[b.kind].toLowerCase() + '/wave · ' +
            (destination === null ? 'Keep' : 'Stockhouse') + ' ' + percent + '%';
          const id = sim.realm.supplyFor(sim, b);
          if (id !== null) detail += ' · +' + b.workers + ' ' + supplies[id].name;
        }
        this.plotLabel(b.site, craftName(b.kind, b.level) + ' · ' + detail, b.kind === 2 && b.level === 1 ? 2.8 : 4.6, true);
      } else if (!sim.towerAt(hovered)) {
        const id = b ? null : supplyAt(hovered);
        if (id !== null) {
          const {name, kind} = supplies[id];
          const growing = sim.realm.stumps.some(s => s.site === hovered);
          const hint = growing ? 'Regrowing' : kind === 0 ? 'Place woodcutters within 2 tiles' : 'Place a quarry within 2 tiles';
          this.plotLabel(hovered, name + ' · ' + hint, kind === 0 ? 4.6 : 2.4, true);
        } else if (SITES[hovered].nearPortal && (!b || b.kind === 4)) {
          this.plotLabel(hovered, 'Too close to a portal for towers', 2.5, false);
        }
      }
    }
    this.barCount = 0;
    sim.gates.forEach((g, i) => {
      if(sim.realm&&!sim.realm.gates[g.lane])return;
      const full = sim.gateHp(g) / sim.gateMax(g);
      const lit = samePick({ kind: 'gate', i }, hl.hover) || samePick({ kind: 'gate', i }, hl.selected);
      if (full >= 1 && !lit) return;
      const p = this.project(g.x, 5.4, g.z);
      p.y = this.reserveBar(p.x, p.y - 2, 72, 10) + 2;
      c.fillStyle = palette.ink;
      c.fillRect(p.x - 36, p.y - 2, 72, 10);
      c.fillStyle = full > 0.5 ? palette.keep : full > 0.25 ? '#f0b04c' : palette.coral;
      c.fillRect(p.x - 34, p.y, 68 * full, 6);
    });
    const health = (x: number, z: number, y: number, fraction: number) => {
      const p = this.project(x, y, z);
      p.y = this.reserveBar(p.x, p.y - 1, 36, 6) + 1;
      c.fillStyle = palette.ink;
      c.fillRect(p.x - 18, p.y - 1, 36, 6);
      c.fillStyle = fraction > .3 ? palette.keep : '#ffc664';
      c.fillRect(p.x - 17, p.y, fraction * 34, 4);
    };
    for (const t of sim.towers) {
      if (t.damage > 0) health(t.x, t.z, 4.8 + (SITES[t.spot].kind === 'ground' ? 0 : WALL_H), sim.towerHp(t) / sim.towerMax(t));
    }
    for (const s of sim.squads) {
      const max = squadStats(s.type, s.level).hp;
      if (s.hp > 0 && s.hp < max) health(s.x, s.z, 2.25, s.hp / max);
    }
    const barWidth = .74 / this.unitsPerPixel;
    for (const e of sim.enemies) {
      const { shield, charge, burrow } = e.traits;
      if (e.dead || burrow) continue;
      const boss = isBoss(e.type), showHp = boss || e.hp < e.maxHp;
      if (!showHp && !shield && !charge) continue;
      const size = ENEMIES[e.type].size;
      const p = this.project(e.x, size * (boss ? 2.8 : e.type === 'shieldbearer' ? 2.05 : 2.5) + .4, e.z);
      if (p.x < -50 || p.y < -50 || p.x > innerWidth + 50 || p.y > innerHeight + 50) continue;
      const w = boss ? 76 : Math.round(Math.min(16 + size * 10, Math.max(10, barWidth * size)));
      const h = boss ? 7 : w < 18 ? 3 : 4;
      // A full-health unit needs just the thin status strip. Keep the
      // health bar in the same spot when a shield breaks or a spell fires.
      const bars = (showHp ? h + 1 : 0) + (shield ? 4 : 0) + (charge ? 3 : 0);
      const x = Math.round(p.x - w / 2);
      const y = this.reserveBar(p.x, p.y + h - bars, w + 2, bars + 1) + bars;
      c.fillStyle = palette.ink;
      c.fillRect(x - 1, y - bars, w + 2, bars + 1);
      if (showHp) {
        c.fillStyle = e.freeze > 0 ? '#d3fcff' : e.chill > 0 ? '#8fdcf2' : e.exposed ? '#49dfb8' : e.burn > 0 ? '#ff9c43' : palette.coral;
        c.fillRect(x, y - h, w * Math.max(0, e.hp / e.maxHp), h);
      }
      if (shield) {
        c.fillStyle = '#71e9ff';
        c.fillRect(x, y - (showHp ? h + 1 : 0) - 3, w * shield / shieldCapacity(e), 3);
      }
      if (charge) {
        c.fillStyle = '#ffca58';
        c.fillRect(x, y - bars + 1, w * charge, 2);
      }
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

  // Reserve friendly bars first. Stack a few pixels up in a crowded melee,
  // but never let a long queue push the bar far from its owner.
  private bars: {x: number; top: number; bottom: number; half: number}[] = [];
  private barCount = 0;
  private reserveBar(x: number, top: number, width: number, height: number) {
    let y = Math.round(top);
    for (let pass = 0; pass < 3; pass++) {
      let above = y;
      for (let i = 0; i < this.barCount; i++) {
        const box = this.bars[i];
        if (Math.abs(x - box.x) >= width / 2 + box.half + 1 || y >= box.bottom + 1 || y + height < box.top) continue;
        above = Math.min(above, box.top - height - 1);
      }
      if (above === y || top - above > 18) break;
      y = above;
    }
    const box = this.bars[this.barCount++] ??= {x: 0, top: 0, bottom: 0, half: 0};
    box.x = x;
    box.top = y;
    box.bottom = y + height;
    box.half = width / 2;
    return y;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const CORNER_HIT = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0);
const HIT_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const TRIM = new THREE.Vector3(.46, .53, .46);
const LEAN = new THREE.Quaternion(), ROLL = new THREE.Vector3(0, 0, 1);
const WHITE = new THREE.Color(0xffffff);
const ICE = new THREE.Color(0x9fe6fb);
const FIRE = new THREE.Color(0xffb02e);
const HEAL = new THREE.Color(0x7dff9a);
const MIRAGE = new THREE.Color(0xdba6ff);
function traitColor(e: Enemy) {
  if (e.traits.healLock > 0 || e.type === 'shaman' || e.type === 'treant') return HEAL;
  if (e.type === 'rider' || e.type === 'pharaoh') return MIRAGE;
  if (e.type === 'walker' || e.type === 'golem' || e.type === 'frostKing') return ICE;
  return FIRE;
}
const MTX = new THREE.Matrix4();
const E_POS = new THREE.Vector3();
const E_ROT = new THREE.Quaternion();
const E_SCALE = new THREE.Vector3();
const COL = new THREE.Color();
