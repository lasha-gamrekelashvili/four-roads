// Draws the sim with Three.js and owns the camera.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { warmUp } from './assets.ts';
import { ENEMIES, ENEMY_ORDER, TOWERS } from './config.ts';
import type { EnemyId, TowerId } from './config.ts';
import { Ground, tuftGeometry } from './ground.ts';
import { GATES, LANES, MAP_H, MAP_W, RING, SITES, TILE, WALL_H, distToRoad, mulberry32, siteAt } from './map.ts';
import {
  PLANKS, cornerModel, enemyGeometry, gateModel, keepModel, mat, palisadeModel, stoneWallModel, towerModel, towerScale,
} from './models.ts';
import type { TowerModel } from './models.ts';
import type { Sim } from './sim.ts';

/** Frames the whole inner wall below the panels at the top of the screen. */
const HOME = { x: 0, z: -0.4 };
const TILT = (55 * Math.PI) / 180;
const FOV = 38;
const MIN_DIST = 22;
const MAX_DIST = 64;
const MAX_ENEMIES = 256;


interface Boom { mesh: THREE.Mesh; t: number; life: number; r: number }
interface Zap { pts: THREE.Vector3[]; t: number }
interface Floater { x: number; y: number; z: number; text: string; color: string; t: number }

/** Something on the map you can click: a building site or a gate. */
export interface Pick { kind: 'site' | 'gate'; i: number }

export const samePick = (a: Pick | null, b: Pick | null): boolean => a?.kind === b?.kind && a?.i === b?.i;

export interface Highlight {
  hover: Pick | null;
  selected: Pick | null;
  /** Building type whose reach should be previewed on the selected site. */
  preview: TowerId | null;
}

/** Height a building stands at on this site. */
const siteY = (i: number) => (SITES[i].kind === 'ground' ? 0.04 : WALL_H + 0.04);

export class View {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  /** Where the camera is heading. The real position eases towards it. */
  readonly goal = { ...HOME, dist: 52 };
  private at = { ...HOME, dist: 52 };

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  private overlay: CanvasRenderingContext2D;
  private ray = new THREE.Raycaster();
  private time = 0;

  private ground = new Ground();
  /** Invisible shapes you can click. Open ground is worked out from the grid instead. */
  private hitBoxes: THREE.Mesh[] = [];
  private wallHits = new Map<number, THREE.Mesh>();
  private gridLines!: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private hoverTile!: THREE.Mesh;
  private chosenTile!: THREE.Mesh;
  /** Trees and rocks by tile, so building there can clear them. */
  private plants = new Map<number, { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4 }[]>();
  private sections = new Map<number, { root: THREE.Object3D; stone: boolean }>();
  private gates: { root: THREE.Group; key: string }[] = [];
  private towers = new Map<number, { model: TowerModel; level: number; born: number; hit: THREE.Mesh | null }>();
  private hordes = new Map<EnemyId, THREE.InstancedMesh>();
  private arrows: THREE.InstancedMesh;
  private balls: THREE.InstancedMesh;
  private ice: THREE.InstancedMesh;
  private bolts: THREE.InstancedMesh;
  private rangeRing: THREE.Mesh;
  private rangeDisc: THREE.Mesh;
  private booms: Boom[] = [];
  private zaps: Zap[] = [];
  private floaters: Floater[] = [];
  private shake = 0;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.overlay = overlay.getContext('2d')!;

    this.scene.background = new THREE.Color(0x232b2a);
    this.scene.fog = new THREE.Fog(0x232b2a, 70, 130);
    this.scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x55523f, 1.5), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 160 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;

    this.scene.add(this.ground.mesh);
    this.buildRoadPosts();
    this.buildScenery();
    this.buildSites();
    this.scene.add(keepModel());

    for (const type of ENEMY_ORDER) {
      const m = new THREE.InstancedMesh(enemyGeometry(type), new THREE.MeshLambertMaterial({ flatShading: true }), MAX_ENEMIES);
      m.castShadow = true;
      this.hordes.set(type, this.addInstanced(m));
    }
    this.arrows = this.addInstanced(new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), mat(0xfff3d0, 0.5), 400));
    this.balls = this.addInstanced(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.36, 1), mat(0x23262d), 200));
    this.ice = this.addInstanced(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.34), mat(0x9fe6fb, 0.7), 200));
    this.bolts = this.addInstanced(new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 1), new THREE.MeshBasicMaterial({ color: 0xd9ceff }), 300));

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.85, depthWrite: false });
    this.rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2), ringMat);
    this.rangeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.1, depthWrite: false }),
    );
    this.rangeRing.position.y = 0.16;
    this.rangeDisc.position.y = 0.14;
    this.scene.add(this.rangeRing, this.rangeDisc);

    this.resize();
    warmUp(this.renderer, this.scene, this.camera);
  }

  private addInstanced(m: THREE.InstancedMesh): THREE.InstancedMesh {
    m.count = 0;
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- static world

  private buildRoadPosts(): void {
    // Two posts mark where each road enters the map.
    for (const lane of LANES) {
      const [ex, ez] = lane.pts[0];
      const alongX = lane.pts[1][0] !== ex;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4, 5), mat(0x3a3440));
        post.position.set(ex + (alongX ? 0 : side * 2.8), 2, ez + (alongX ? side * 2.8 : 0));
        post.castShadow = true;
        this.scene.add(post);
      }
    }
  }

  private buildScenery(): void {
    const rand = mulberry32(21);
    interface Plant { site: number; m: THREE.Matrix4; color?: number }
    const trees: Plant[] = [];
    const rocks: Plant[] = [];
    const tufts: Plant[] = [];
    const blooms: Plant[] = [];
    const pebbles: Plant[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    SITES.forEach((t, site) => {
      // Trees grow in clumps, and leave a clearing around the wall.
      const clump = Math.sin(t.x * 0.21 + 1) * Math.cos(t.z * 0.27) + rand() * 0.8;
      if (t.kind !== 'ground' || clump < 0.75 || Math.max(Math.abs(t.x), Math.abs(t.z)) < RING + TILE * 2) return;
      const s = 0.7 + rand() * 0.45;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(t.x + (rand() - 0.5) * 1.1, 0, t.z + (rand() - 0.5) * 1.1),
        q.setFromAxisAngle(up, rand() * 6), new THREE.Vector3(s, s * (0.9 + rand() * 0.4), s));
      (rand() < 0.16 ? rocks : trees).push({ site, m });
    });
    // Small things that make the ground look alive: grass, flowers, and stones beside the roads.
    const small = (site: number, size: number, flat = 1): THREE.Matrix4 => new THREE.Matrix4().compose(
      new THREE.Vector3(SITES[site].x + (rand() - 0.5) * 2.8, 0, SITES[site].z + (rand() - 0.5) * 2.8),
      q.setFromAxisAngle(up, rand() * 6), new THREE.Vector3(size, size * flat, size));
    SITES.forEach((t, site) => {
      if (t.kind !== 'ground') return;
      const yard = Math.max(Math.abs(t.x), Math.abs(t.z)) < RING;
      const lush = Math.sin(t.x * 0.4) * Math.cos(t.z * 0.33 + 2) + rand();
      const n = Math.floor(rand() * (yard ? 1.4 : 2) + (lush > 0.95 ? 2 : 0));
      for (let i = 0; i < n; i++) tufts.push({ site, m: small(site, 0.7 + rand() * 0.6), color: [0x8a8f5c, 0x757b4d, 0x999a67][Math.floor(rand() * 3)] });
      if (!yard && lush > 1.25) {
        const color = [0xf4f1e6, 0xb9b4ea, 0xf2c6d8][Math.floor(rand() * 3)];
        for (let i = 0; i < 5; i++) blooms.push({ site, m: small(site, 0.8 + rand() * 0.5), color });
      }
      if (distToRoad(t.x, t.z) < TILE * 1.2) for (let i = Math.floor(rand() * 4); i > 0; i--) pebbles.push({ site, m: small(site, 0.1 + rand() ** 2 * 0.22, 0.7) });
    });
    const plant = (geo: THREE.BufferGeometry, color: number | THREE.Material, where: Plant[], shadow = true) => {
      const im = new THREE.InstancedMesh(geo, typeof color === 'number' ? mat(color) : color, where.length);
      where.forEach(({ site, m, color: own }, i) => {
        im.setMatrixAt(i, m);
        if (own !== undefined) im.setColorAt(i, new THREE.Color(own));
        this.plants.set(site, [...(this.plants.get(site) ?? []), { mesh: im, i, m }]);
      });
      im.castShadow = shadow;
      im.receiveShadow = true;
      this.scene.add(im);
    };
    plant(tuftGeometry(), new THREE.MeshLambertMaterial(), tufts, false);
    plant(new THREE.IcosahedronGeometry(0.11).translate(0, 0.3, 0), new THREE.MeshLambertMaterial({ flatShading: true }), blooms, false);
    plant(new THREE.DodecahedronGeometry(1).translate(0, 0.4, 0), 0xa09a8c, pebbles);
    plant(new THREE.CylinderGeometry(0.18, 0.25, 1, 5).translate(0, 0.5, 0), 0x5e4836, trees);
    plant(mergeGeometries([new THREE.ConeGeometry(1.15, 1.9, 6).translate(0, 1.7, 0), new THREE.ConeGeometry(0.8, 1.5, 6).translate(0, 2.7, 0)]), 0x4d7a3c, trees);
    plant(new THREE.DodecahedronGeometry(0.9).translate(0, 0.35, 0), 0x7f8482, rocks);
  }

  private buildSites(): void {
    const lines: number[] = [];
    const h = TILE / 2 - 0.07;
    SITES.forEach((s, i) => {
      const y = siteY(i) + 0.03;
      const c = [[-h, -h], [h, -h], [h, h], [-h, h]];
      c.forEach(([x, z], k) => {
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
      const wide = x === 0;
      this.addHit({ kind: 'gate', i }, x, z, wide ? TILE * 3 : TILE, 4.6, wide ? TILE : TILE * 3);
      this.gates.push({ root: new THREE.Group(), key: '' });
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.gridLines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf3f0d8, transparent: true, opacity: 0, depthWrite: false }));
    const tile = (opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(TILE - 0.1, 0.1, TILE - 0.1),
        new THREE.MeshBasicMaterial({ color: 0xffdf85, transparent: true, opacity, depthWrite: false }),
      );
      m.visible = false;
      return m;
    };
    this.hoverTile = tile(0.45);
    this.chosenTile = tile(0.75);
    this.scene.add(this.gridLines, this.hoverTile, this.chosenTile);
  }

  private addHit(pick: Pick, x: number, z: number, w: number, h: number, d: number): THREE.Mesh {
    const hit = new THREE.Mesh(HIT_GEO);
    hit.position.set(x, 0, z);
    hit.scale.set(w, h, d);
    hit.visible = false;
    hit.userData.pick = pick;
    this.hitBoxes.push(hit);
    this.scene.add(hit);
    return hit;
  }

  private clearPlants(site: number): void {
    for (const p of this.plants.get(site) ?? []) {
      p.mesh.setMatrixAt(p.i, GONE);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Swaps wall sections and gates for the right model when something about them changes. */
  private drawWalls(sim: Sim, hl: Highlight): void {
    SITES.forEach((s, i) => {
      if (s.kind !== 'wall') return;
      const stone = !!sim.towerAt(i);
      const old = this.sections.get(i);
      if (old?.stone === stone) return;
      if (old) this.scene.remove(old.root);
      const root = stone ? stoneWallModel() : palisadeModel();
      root.position.set(s.x, 0, s.z);
      root.rotation.y = s.out;
      this.scene.add(root);
      this.sections.set(i, { root, stone });
    });
    sim.gates.forEach((g, i) => {
      const v = this.gates[i];
      const planks = Math.ceil((sim.gateHp(g) / sim.gateMax(g)) * PLANKS);
      const look = { level: g.level, planks, broken: g.broken, dropped: g.dropped, fitting: g.fitting };
      const key = JSON.stringify(look);
      if (key !== v.key) {
        this.scene.remove(v.root);
        v.root = gateModel(look);
        v.root.rotation.y = Math.atan2(g.x, g.z);
        v.key = key;
        this.scene.add(v.root);
      }
      const jolt = g.shake > 0 ? Math.sin(this.time * 60 + i) * 0.07 : 0;
      v.root.position.set(g.x + jolt, 0, g.z + jolt);
      const me: Pick = { kind: 'gate', i };
      const lit = samePick(me, hl.hover) || samePick(me, hl.selected);
      v.root.scale.setScalar(lit ? 1.05 : 1);
    });
  }

  // ---------------------------------------------------------------- camera and picking

  resize(): void {
    const w = innerWidth || 1, h = innerHeight || 1;
    const dpr = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.overlay.canvas.width = w * dpr;
    this.overlay.canvas.height = h * dpr;
    this.overlay.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  zoom(factor: number): void {
    this.goal.dist = THREE.MathUtils.clamp(this.goal.dist * factor, MIN_DIST, MAX_DIST);
  }

  /** Moves the camera by a distance in world units. */
  pan(dx: number, dz: number): void {
    this.goal.x += dx;
    this.goal.z += dz;
    this.clampGoal();
  }

  lookAt(x: number, z: number): void {
    this.goal.x = x;
    this.goal.z = z;
    this.clampGoal();
  }

  home(): void {
    this.lookAt(HOME.x, HOME.z);
  }

  /** World units covered by one screen pixel at the centre of the view. */
  get unitsPerPixel(): number {
    return (2 * this.at.dist * Math.tan((FOV * Math.PI) / 360)) / innerHeight;
  }

  private clampGoal(): void {
    const half = this.goal.dist * Math.tan((FOV * Math.PI) / 360);
    const mx = Math.max(0, MAP_W / 2 + 4 - half * this.camera.aspect * 0.85);
    const mz = Math.max(0, MAP_H / 2 + 5 - (half / Math.sin(TILT)) * 0.85);
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, -mx, mx);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -mz, mz);
  }

  private moveCamera(dt: number): void {
    this.clampGoal();
    const k = 1 - Math.exp(-dt * 14);
    this.at.x += (this.goal.x - this.at.x) * k;
    this.at.z += (this.goal.z - this.at.z) * k;
    this.at.dist += (this.goal.dist - this.at.dist) * k;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const jx = Math.sin(this.time * 71) * this.shake * 0.4, jz = Math.cos(this.time * 83) * this.shake * 0.4;
    const { x, z, dist } = this.at;
    this.camera.position.set(x + jx, Math.sin(TILT) * dist, z + jz + Math.cos(TILT) * dist);
    this.camera.lookAt(x + jx, 0, z + jz);
    this.camera.updateMatrixWorld();
    this.sun.position.set(x - 28, 60, z + 18);
    this.sun.target.position.set(x, 0, z);
  }

  private aimRay(px: number, py: number): void {
    this.ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
  }

  pick(px: number, py: number): Pick | null {
    this.aimRay(px, py);
    const hit = this.ray.intersectObjects(this.hitBoxes, false)[0];
    if (hit) return hit.object.userData.pick as Pick;
    const g = this.groundAt(px, py);
    const i = siteAt(g.x, g.z);
    return i !== null && SITES[i].kind === 'ground' ? { kind: 'site', i } : null;
  }

  groundAt(px: number, py: number): { x: number; z: number } {
    this.aimRay(px, py);
    const { origin: o, direction: d } = this.ray.ray;
    const t = d.y < -0.01 ? -o.y / d.y : 200;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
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
    this.time += dt;
    this.moveCamera(dt);
    this.readEvents(sim);
    this.drawWorldState(sim, hl);
    this.drawWalls(sim, hl);
    this.drawTowers(sim, dt);
    this.drawEnemies(sim);
    this.drawShots(sim);
    this.drawEffects(simDt);
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(sim, dt, hl);
  }

  private readEvents(sim: Sim): void {
    for (const e of sim.events) {
      if (e.t === 'boom') this.boom(e.x, e.z, e.r, e.kind === 'fire' ? 0xffa24d : 0xa5e9ff);
      else if (e.t === 'zap') {
        const from = sim.towers.find(t => t.x === e.pts[0][0] && t.z === e.pts[0][1]);
        const h = (from && this.towers.get(from.id)?.model.muzzle) ?? 3;
        this.zaps.push({ pts: e.pts.map(([x, z], i) => new THREE.Vector3(x, i === 0 ? h : 0.9, z)), t: 0 });
      } else if (e.t === 'kill') {
        this.floaters.push({ x: e.x, y: 1.5, z: e.z, text: `+${e.gold}`, color: '#ffd75e', t: 0 });
        if (e.type === 'boss') this.boom(e.x, e.z, 5, 0xff6ad5);
      } else if (e.t === 'income') this.floaters.push({ x: e.x, y: 3, z: e.z, text: `+${e.gold}`, color: '#ffd75e', t: 0 });
      else if (e.t === 'leak') {
        this.shake = Math.min(1.5, this.shake + 0.35 + e.dmg * 0.1);
        this.floaters.push({ x: 0, y: 5, z: 0, text: `-${e.dmg}`, color: '#ff7a66', t: 0 });
      } else if (e.t === 'gate') {
        const [x, z] = GATES[e.lane];
        this.shake = Math.min(1.5, this.shake + 0.8);
        this.boom(x, z, 3.4, 0xd8c6a0);
        // Starting below zero keeps the message up for longer.
        this.floaters.push({ x, y: 4.5, z, text: e.what === 'broken' ? 'Gate broken' : 'Portcullis down', color: e.what === 'broken' ? '#ff7a66' : '#ece6d6', t: -0.8 });
      }
    }
  }

  private boom(x: number, z: number, r: number, color: number): void {
    const mesh = new THREE.Mesh(BOOM_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    mesh.position.set(x, 0.3, z);
    this.scene.add(mesh);
    this.booms.push({ mesh, t: 0, life: 0.32, r });
  }

  private drawWorldState(sim: Sim, hl: Highlight): void {
    this.ground.update(sim.plan.lanes);

    const used = new Set(sim.towers.map(t => t.spot));
    for (const [i, hit] of this.wallHits) hit.scale.y = WALL_H + (used.has(i) ? 3.6 : 0.5);
    // The grid shows while you plan and fades back during a fight.
    const fade = sim.phase === 'build' ? 0.3 : 0.06;
    this.gridLines.material.opacity += (fade - this.gridLines.material.opacity) * 0.08;
    for (const [mesh, p] of [[this.hoverTile, hl.hover], [this.chosenTile, hl.selected]] as const) {
      mesh.visible = p?.kind === 'site';
      if (p?.kind === 'site') mesh.position.set(SITES[p.i].x, siteY(p.i) + 0.06, SITES[p.i].z);
    }

    const target = hl.selected ?? hl.hover;
    const spot = target?.kind === 'site' ? target.i : null;
    let range = 0;
    if (spot !== null) {
      const t = sim.towerAt(spot);
      if (t) range = sim.range(t.type, t.level, spot);
      else if (hl.preview) range = sim.range(hl.preview, 1, spot);
    }
    this.rangeRing.visible = this.rangeDisc.visible = range > 0;
    if (range > 0 && spot !== null) {
      for (const m of [this.rangeRing, this.rangeDisc]) {
        m.position.x = SITES[spot].x;
        m.position.z = SITES[spot].z;
        m.scale.set(range, 1, range);
      }
    }
  }

  private drawTowers(sim: Sim, dt: number): void {
    const alive = new Set<number>();
    for (const t of sim.towers) {
      alive.add(t.id);
      let v = this.towers.get(t.id);
      if (!v || v.level !== t.level) {
        if (v) this.scene.remove(v.model.root);
        const model = towerModel(t.type, t.level);
        model.root.position.set(t.x, siteY(t.spot), t.z);
        model.muzzle += siteY(t.spot);
        if (TOWERS[t.type].place === 'wall') model.root.rotation.y = SITES[t.spot].out;
        if (model.head) model.head.rotation.y = t.aim;
        this.scene.add(model.root);
        const ground = SITES[t.spot].kind === 'ground';
        const hit = v?.hit ?? (ground ? this.addHit({ kind: 'site', i: t.spot }, t.x, t.z, 2.4, 4, 2.4) : null);
        v = { model, level: t.level, born: this.time, hit };
        this.towers.set(t.id, v);
        this.clearPlants(t.spot);
      }
      const { root, head, idle } = v.model;
      const age = Math.min(1, (this.time - v.born) / 0.28);
      const full = towerScale(t.level);
      root.scale.setScalar(full * (age < 1 ? 0.4 + 0.6 * age + Math.sin(age * Math.PI) * 0.25 : 1));
      if (head) {
        const turn = Math.atan2(Math.sin(t.aim - head.rotation.y), Math.cos(t.aim - head.rotation.y));
        head.rotation.y += turn * Math.min(1, dt * 18);
        // A short kick backwards after each shot.
        const kick = Math.max(0, t.cd * TOWERS[t.type].rate - 0.75) * 1.2;
        head.position.x = -Math.sin(head.rotation.y) * kick;
        head.position.z = -Math.cos(head.rotation.y) * kick;
      }
      if (idle) idle.rotation.y = this.time * 1.2;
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
      const phase = this.time * (e.bash ? 9 : def.speed * 2.6) + e.id * 1.7;
      const hop = e.freeze > 0 ? 0 : Math.abs(Math.sin(phase)) * 0.16 * def.size;
      // Enemies at a gate lunge at it.
      const lunge = e.bash && e.freeze <= 0 ? Math.max(0, Math.sin(phase)) * 0.5 : 0;
      E_POS.set(e.x + Math.sin(e.heading) * lunge, 0.05 + hop, e.z + Math.cos(e.heading) * lunge);
      E_ROT.setFromAxisAngle(UP, e.heading + (e.freeze > 0 ? 0 : Math.sin(phase) * 0.12));
      E_SCALE.setScalar(def.size * 1.25);
      const mesh = this.hordes.get(e.type)!;
      mesh.setMatrixAt(n, MTX.compose(E_POS, E_ROT, E_SCALE));
      COL.setHex(def.color);
      if (e.flash > 0) COL.lerp(WHITE, 0.55);
      else {
        if (e.freeze > 0) COL.lerp(ICE, 0.85);
        else if (e.chill > 0) COL.lerp(ICE, 0.45);
        else if (e.burn > 0) COL.lerp(FIRE, 0.4 + Math.sin(this.time * 20 + e.id) * 0.2);
      }
      mesh.setColorAt(n, COL);
    }
    for (const [type, mesh] of this.hordes) {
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
      const start = s.sx === s.from.x && s.sz === s.from.z ? (this.towers.get(s.from.id)?.model.muzzle ?? 2.5) : 0.8;
      const arc = s.kind === 'ball' ? total * 0.28 : 0;
      E_POS.set(s.x, start + (0.8 - start) * p + Math.sin(p * Math.PI) * arc, s.z);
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

  private drawOverlay(sim: Sim, dt: number, hl: Highlight): void {
    const c = this.overlay;
    c.clearRect(0, 0, innerWidth, innerHeight);
    sim.gates.forEach((g, i) => {
      const full = sim.gateHp(g) / sim.gateMax(g);
      const lit = samePick({ kind: 'gate', i }, hl.hover) || samePick({ kind: 'gate', i }, hl.selected);
      if (full >= 1 && !lit) return;
      const p = this.project(g.x, 5.4, g.z);
      c.fillStyle = 'rgba(12,14,18,.85)';
      c.fillRect(p.x - 36, p.y - 2, 72, 10);
      c.fillStyle = full > 0.5 ? '#7fcf8e' : full > 0.25 ? '#f0b04c' : '#f0604c';
      c.fillRect(p.x - 34, p.y, 68 * full, 6);
    });
    for (const e of sim.enemies) {
      if (e.dead || (e.hp >= e.maxHp && e.type !== 'boss')) continue;
      const size = ENEMIES[e.type].size;
      const p = this.project(e.x, size * 2.3 + 0.4, e.z);
      if (p.x < -50 || p.y < -50 || p.x > innerWidth + 50 || p.y > innerHeight + 50) continue;
      const w = e.type === 'boss' ? 84 : 16 + size * 12, h = e.type === 'boss' ? 8 : 4;
      c.fillStyle = 'rgba(12,14,18,.8)';
      c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, h + 2);
      c.fillStyle = e.chill > 0 ? '#8fdcf2' : '#f0604c';
      c.fillRect(p.x - w / 2, p.y, w * Math.max(0, e.hp / e.maxHp), h);
    }
    c.textAlign = 'center';
    c.font = '700 15px Bahnschrift, "DIN Alternate", "Roboto Condensed", sans-serif';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(12,14,18,.75)';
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
const HIT_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color(0xffffff);
const ICE = new THREE.Color(0x9fe6fb);
const FIRE = new THREE.Color(0xffb02e);
const BOOM_GEO = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const MTX = new THREE.Matrix4();
const E_POS = new THREE.Vector3();
const E_ROT = new THREE.Quaternion();
const E_SCALE = new THREE.Vector3();
const COL = new THREE.Color();
