import * as T from 'three';
import { shape, box, cyl, cone, ball } from './kit.ts';
import { keepModel, stoneWallModel, palisadeModel, cornerModel } from './castle.ts';
import { centerX, centerZ, SITES } from './map.ts';
import { footingY, keepY } from './relief.ts';
import type { Footpaths } from './footpaths.ts';
import { district, townWalks, type Stop } from './streets.ts';
import { noise } from './world.ts';
import { STOCKHOUSE, type Structure } from './realm.ts';
import { walker, moveWorker, passWorkers, startHaul, type Walker, type Haul } from './workers.ts';
import { forestPlot, type ForestPlot } from './woodlot.ts';
import { farm, quarry, timberYard } from './industry.ts';
import { cottage, Chimneys } from './cottage.ts';
import type { Sim } from './sim.ts';
const ivory = 0xffeed9,
  roof = 0xdb6344,
  jade = 0x218584,
  gold = 0xffbe4e,
  wood = 0x96553c,
  slate = 0x84758c;
export function hall(tier: number) {
  const g = new T.Group();
  const keep = keepModel();
  keep.scale.setScalar(0.78 + 0.064 * tier);
  g.add(keep);
  if (tier > 1)
    g.add(
      shape('palace' + tier, (k) => {
        const turret = (x: number, z: number, h: number, r: number) => {
          k.add(ivory, cyl(r * 0.85, r, h, 10).translate(x, h / 2, z));
          for (const y of [0.28, h * 0.62, h - 0.18])
            k.add(tier >= 5 ? gold : slate, cyl(r + 0.04, r + 0.04, 0.17, 10).translate(x, y, z));
          for (let i = 0; i < 6; i++)
            k.add(
              0x4b4259,
              box(0.22, 0.67, 0.09)
                .translate(0, h - 0.88, r * 0.88)
                .rotateY((i * Math.PI) / 3)
                .translate(x, 0, z),
            );
          for (let i = 0; i < 3; i++)
            k.add(
              tier >= 4 ? jade : roof,
              cone(r * (1.38 - i * 0.34), r * (2.3 - i * 0.44), 10).translate(x, h + r * (1.04 + i * 0.36), z),
            );
          k.add(gold, cyl(0.035, 0.052, 1.3).translate(x, h + r * 2.42, z), ball(0.11).translate(x, h + r * 2.42 + 0.68, z));
          k.add(roof, box(0.77, 0.38, 0.05).translate(x + 0.4, h + r * 2.42 + 0.37, z));
        };
        for (const x of [-1, 1]) {
          turret(x * 2.45, -2.27, 3.25 + tier * 0.58, 0.83);
          if (tier >= 3) turret(x * 2.61, 2.15, 2.1 + tier * 0.48, 0.68);
          if (tier >= 5) k.add(ivory, box(1.2, 3.3, 4.4).translate(x * 2.42, 1.65, 0));
          if (tier >= 6) turret(3.26 * x, 0, 6.5, 0.6);
        }
        if (tier >= 4) turret(0, -0.61, 5 + tier * 0.72, 1.33);
        if (tier === 7)
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            k.glow(
              0x6af6ff,
              new T.OctahedronGeometry(0.37).scale(1, 2.1, 1).translate(Math.cos(a) * 3.5, 8.6, Math.sin(a) * 3.5),
            );
          }
      }),
    );
  return g;
}
export function workshop(kind: number, level: number) {
  if (kind === 0 && level > 1) return timberYard(level);
  if (kind === 1) return quarry(level);
  if (kind === 2) return farm(level);
  if (kind === 3) return cottage(level);
  return shape('craft-' + kind + '-' + level, (k) => {
    k.add(wood, box(2.46, 0.13, 2.35).translate(0, 0.08, 0));
    const h = 1 + level * 0.34;
    k.add(ivory, box(1.86, h, 1.58).translate(0, h / 2, -0.24));
    k.add(wood, box(0.48, 0.87, 0.12).translate(-0.31, 0.56, 0.57));
    k.add(0x764339, box(2.13, 0.14, 2.02).translate(0, h - 0.04, -0.24));
    for (const side of [-1, 1]) {
      for (const z of [-1, 0.53]) k.add(wood, box(0.12, h, 0.12).translate(side * 0.91, h / 2, z));
      k.add(wood, box(0.09, 0.63, 0.51).translate(side * 0.94, h - 0.51, -0.24));
      k.add(0xffc46a, box(0.1, 0.43, 0.32).translate(side * 0.96, h - 0.51, -0.24));
    }
    k.add(wood, box(0.5, 0.58, 0.09).translate(0.43, h - 0.49, 0.56), box(0.76, 0.12, 0.4).translate(-0.32, 1.02, 0.7));
    k.add(0xffc46a, box(0.34, 0.42, 0.12).translate(0.43, h - 0.49, 0.57));
    k.add(0xe7c6a7, box(0.73, 0.15, 0.6).translate(-0.31, 0.11, 0.91));
    k.add(
      kind === STOCKHOUSE ? 0x486786 : kind === 0 ? jade : roof,
      cone(1.68, 1.08, 4)
        .rotateY(Math.PI / 4)
        .translate(0, h + 0.51, -0.24),
    );
    k.add(slate, box(0.31, 0.78, 0.34).translate(-0.51, h + 0.54, -0.4));
    k.add(0xffe1c8, box(0.42, 0.12, 0.45).translate(-0.51, h + 0.97, -0.4));
    k.add(0x655366, box(0.23, 0.03, 0.24).translate(-0.51, h + 1.04, -0.4));
    if (kind === STOCKHOUSE) {
      // A wide loading door and a little stack of goods.
      k.add(wood, box(1.1, 1.06, .16).translate(-.27, .65, .6));
      for (const side of [-1, 1])
        k.add(0xd89e54, box(.1, 1.28, .06).rotateZ(side * .74).translate(-.27, .65, .71));
      for (const [x, y] of [[.47,.4],[.97,.4],[.72,.88]]) {
        k.add(0xc47c3c, box(.47,.46,.49).translate(x,y,.91));
        k.add(0xffcf7f, box(.095,.48,.5).translate(x,y,.91));
      }
    }
    if (level > 1) k.add(level === 3 ? gold : wood, box(1.96, .11, 1.73).translate(0, h - .27, -.24));
    if (kind === 0)
      for (let i = 0; i < 3; i++)
        k.add(
          0xdc9361,
          cyl(0.17, 0.17, 0.93)
            .rotateZ(1.57)
            .translate(0.61, 0.3 + i * 0.3, 0.96),
        );
  });
}
// The preview and completed building leave the same space for the front path.
export function placeWorkshop(model: T.Object3D, site: number) {
  const { x, z } = SITES[site];
  model.scale.set(.88, 1, .83);
  model.position.set(x, footingY(x, z), z - .43);
}

const smooth = T.MathUtils.smootherstep;
// Logging trails and delivery roads both start at the workshop. When they
// share a stretch, turn at the fork instead of doubling back on the same road.
function toMarket(trail: Stop[] | undefined, path: Stop[]) {
  if (!trail?.length) return path;
  let fork = 0;
  while (trail[fork + 1] && trail[fork + 1] === path[fork + 1]) fork++;
  if (fork === trail.length - 1 && trail.length === path.length) return path;
  return trail.slice(fork).reverse().concat(path.slice(fork + 1));
}

export class Village {
  root = new T.Group();
  readonly workshops: T.Object3D[] = [];
  private revision = -1;
  private people: Walker[] = [];
  private lastWalk = 0;
  private chimneys = new Chimneys();
  private trees: ForestPlot[] = [];
  private trails = new Map<number, Stop[]>();
  private pickups = new Map<number, Stop[]>();
  private hauls = new Map<Structure, Haul & { next?: Haul }>();
  private deliveries = new Map<number, Stop[]>();
  private routes = new Map<number, Stop[]>();
  private activeRoutes = new Map<number, Stop[]>();
  private growing = new Map<number, number>();
  grow(site: number, time: number) {
    this.growing.set(site, time);
  }
  deliveryRoute(site: number) {
    return this.activeRoutes.get(site) ?? this.routes.get(site) ?? this.paths.get(site);
  }
  private streets?: T.InstancedMesh;
  private footpaths = new T.Mesh(new T.BufferGeometry(), new T.MeshLambertMaterial({
    transparent: true, depthWrite: false,
  }));
  setRoads(roads: T.MeshLambertMaterial[]) {
    const material = this.footpaths.material;
    material.map = roads[0].map;
    // Share the live lane colours. The GPU interpolates where two paths
    // meet, so activating another road needs no geometry rebuild.
    const colors = roads.map(road => road.color);
    material.onBeforeCompile = shader => {
      shader.uniforms.roadColors = { value: colors };
      shader.vertexShader = `uniform vec3 roadColors[4];
        attribute vec2 paving;
        varying vec4 vPaving;
      ` + shader.vertexShader.replace('#include <color_vertex>',
        'vPaving = vec4(roadColors[int(paving.x)], paving.y);');
      shader.fragmentShader = 'varying vec4 vPaving;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor *= vPaving;');
    };
  }
  private layout = '';
  private walks = townWalks();
  private trace?: (site: number) => Stop[];
  private routeSite = -1;
  private route: Stop[] = [];
  preview(site: number) {
    if (this.routeSite !== site) {
      this.routeSite = site;
      this.route = this.trace?.(site) ?? [];
    }
    return this.route;
  }
  private paths = new Map<number, Stop[]>();
  private sites = new T.Group();
  private keep = new T.Group();
  private tier = 0;
  private born = 0;
  constructor() {
    this.footpaths.receiveShadow = true;
    this.root.add(this.sites, this.footpaths, this.chimneys.smoke);
  }
  update(sim: Sim, time: number, landscape: (edges: Set<number>, ground: Footpaths) => void,
    pine: (site: number, planted: boolean) => T.Mesh, preview: number | null, wall?: number[]) {
    const r = sim.realm!;
    // Hold the scene under the perk cards until the player makes a choice.
    if (sim.phase === 'draft' && this.revision >= 0) return;
    if (this.tier !== r.tier) {
      this.root.remove(this.keep);
      this.keep = hall(r.tier);
      this.keep.position.set(centerX, keepY, centerZ);
      this.root.add(this.keep);
      this.tier = r.tier;
      this.born = time;
    }
    this.keep.scale.y = time === 0 ? 1 : 0.66 + 0.34 * T.MathUtils.smootherstep(time - this.born, 0, 0.85);
    const plan =
      this.revision !== r.revision ? r.buildings.map(b => {
        const log = b.logging;
        const pickup = b.lastCut !== undefined && b.lastCut !== log?.tree ? 'p' + b.lastCut : '';
        return b.site + (log ? 't' + log.tree : '') + pickup;
      }).join(',') + '/' + r.stumps.map(s => s.site).join(',') + '/' + sim.towers.map(t => t.spot).join(',') : this.layout;
    if (this.layout !== plan) {
      this.layout = plan;
      const streets = district(sim);
      if (this.streets) {
        this.root.remove(this.streets);
        this.streets.dispose();
      }
      this.footpaths.geometry.dispose();
      this.footpaths.geometry = streets.pathsOnLand.geometry();
      landscape(streets.roadsides, streets.pathsOnLand);
      this.streets = streets.mesh;
      this.paths = streets.paths;
      this.deliveries = streets.deliveries;
      this.trails = streets.trails;
      this.pickups = streets.pickups;
      this.routes.clear();
      for (const [site, path] of this.deliveries) {
        this.routes.set(site, toMarket(this.trails.get(site), path));
      }
      this.trace = streets.preview;
      this.routeSite = -1;
      this.root.add(this.streets);
      this.revision = -1;
    }
    if (this.revision !== r.revision) {
      this.revision = r.revision;
      for (const yard of this.hauls.keys()) {
        if (!yard.workers || !r.buildings.includes(yard)) this.hauls.delete(yard);
      }
      this.sites.clear();
      this.chimneys.clear();
      this.workshops.length = 0;
      const previous = this.people;
      this.people = [];
      this.trees = [];
      const addTree = (site: number, age: number, yard?: Structure) => {
        const tree = forestPlot(site, pine(site, yard?.site === site), age, yard);
        this.trees.push(tree);
        this.sites.add(tree.root);
      };
      for (const stump of r.stumps) if (!sim.towerAt(stump.site)) addTree(stump.site, stump.age);
      const worker = (role: number, path: Stop[], offset: number, yard?: Structure, index = 0) => {
        if (this.people.length >= 48 || path.length < 2) return;
        const existing = previous.find(p => p.yard === yard && p.index === index);
        const model = existing?.model ?? walker(role, index);
        if (role === 1 || role === 2) model.scale.setScalar(.88);
        const trail = yard && this.trails.get(yard.site);
        this.people.push({ model, path, offset, role, yard, index, departure: existing?.departure, passing: existing?.passing,
          trail: trail?.slice().reverse() });
        this.sites.add(model);
      };
      for (const b of r.buildings) {
        const s = SITES[b.site];
        if (b.kind === 7) continue;
        const obj =
          b.kind === 4
            ? s.kind === 'corner'
              ? cornerModel()
              : r.tier > 1
              ? stoneWallModel(b.site % 3)
              : palisadeModel(b.site % 3)
            : workshop(b.kind, b.level);
        if (b.kind === 4) {
          obj.position.set(s.x, footingY(s.x, s.z), s.z);
          obj.rotation.y = s.out;
        } else {
          placeWorkshop(obj, b.site);
          if (b.kind === 3) this.chimneys.add(obj, b.site);
          const pick = { kind: 'site', i: b.site };
          obj.traverse(part => { part.userData.pick = pick; });
          this.workshops.push(obj);
        }
        this.sites.add(obj);
        if (b.logging) addTree(b.logging.tree, -1, b);
      }
      // Give every workshop its courier before spending the visual budget
      // on extra hands. Waiting loggers shelter indoors beyond the first pair.
      for (let j = 0; j < 4; j++) for (const b of r.buildings) {
        if (j >= b.workers || (j >= 2 && b.logging?.plantedAge !== undefined)) continue;
        const path = this.deliveries.get(b.site);
        if (path) worker(b.kind, path, noise(b.site, 0, 57) + j * .25, b, j);
      }
      const walks = [...this.walks, ...[...this.paths.values()].filter(path => path.length >= 5)];
      for (let n = 0; n < Math.min(walks.length, 8, r.available); n++) worker(3, walks[n], n * .37, undefined, n);
    }
    for (const [site, start] of this.growing) {
      const model = this.workshops.find(o => o.userData.pick.i === site);
      const age = time - start;
      if (model) {
        const lift = smooth(age, 0, .34), settle = smooth(age, .34, .62);
        model.scale.y = .76 + .32 * lift - .08 * settle;
      }
      if (!model || age >= .62) this.growing.delete(site);
    }
    const progress = time === 0 ? 0 : sim.workProgress;
    if (!time) this.hauls.clear();
    for (const [yard, haul] of this.hauls) {
      if (time < haul.finish) continue;
      if (haul.next && time < haul.next.finish) this.hauls.set(yard, haul.next);
      else this.hauls.delete(yard);
    }
    if (time && sim.events.some(e => e.t === 'haul')) {
      // Couriers on converging routes take turns at a shared doorway.
      const arrivals = new Map<Stop, number[]>();
      const trips: { yard: Structure; trip: Haul }[] = [];
      for (const haul of this.hauls.values()) {
        const dest = haul.outbound.at(-1)!;
        const booked = arrivals.get(dest) ?? [];
        booked.push(haul.arrive);
        arrivals.set(dest, booked);
      }
      for (const b of r.buildings) {
        if (!b.workers || b.kind >= 3 || (b.kind === 0 && b.lastCut === undefined)) continue;
        const path = this.deliveries.get(b.site);
        if (!path || path.length < 2) continue;
        const pickup = b.lastCut === b.site ? undefined : this.pickups.get(b.site) ?? this.trails.get(b.site);
        const outbound = toMarket(pickup, path);
        // Keep the current courier on the road. Combine any later harvests
        // into one waiting load so a remote hut never needs a second cart.
        trips.push({ yard: b, trip: startHaul(this.hauls.get(b)?.finish ?? time, outbound, this.routes.get(b.site)!) });
      }
      // Let the shortest trips arrive first, regardless of building order.
      for (const { yard, trip } of trips.sort((a, b) => a.trip.arrive - b.trip.arrive)) {
        const dest = trip.outbound.at(-1)!;
        const booked = arrivals.get(dest) ?? [];
        for (const at of booked.sort((a, b) => a - b)) {
          if (Math.abs(trip.arrive - at) >= 1.52) continue;
          const delay = at + 1.52 - trip.arrive;
          trip.start += delay;
          trip.arrive += delay;
          trip.finish += delay;
        }
        booked.push(trip.arrive);
        arrivals.set(dest, booked);
        const current = this.hauls.get(yard);
        if (current) current.next = trip;
        else this.hauls.set(yard, trip);
      }
    }
    this.activeRoutes.clear();
    for (const [yard, haul] of this.hauls) {
      if (time >= haul.start && time < haul.arrive) this.activeRoutes.set(yard.site, haul.outbound);
    }
    for (const m of this.workshops) m.userData.animate?.(time);
    this.chimneys.update(time);
    for (const tree of this.trees) {
      tree.root.visible = tree.site !== preview && !wall?.includes(tree.site);
      const trip = tree.yard && this.hauls.get(tree.yard);
      if (tree.root.visible) tree.update(tree.yard?.workers === 1 && trip && time >= trip.start ? 0 : time, progress);
    }
    for (const person of this.people) {
      const target = person.yard?.logging?.tree;
      person.model.visible = (person.role < 3 || sim.phase !== 'wave') && target !== preview &&
        (target === undefined || !wall?.includes(target));
      if (person.model.visible) moveWorker(person, time, progress, person.yard && this.hauls.get(person.yard));
    }
    passWorkers(this.people, time - this.lastWalk);
    this.lastWalk = time;
  }
}
