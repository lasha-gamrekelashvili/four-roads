import * as T from 'three';
import { shape, box, cyl, cone, ball } from './kit.ts';
import { keepModel, stoneWallModel, palisadeModel, cornerModel } from './castle.ts';
import { centerX, centerZ, SITES } from './map.ts';
import { groundY, footingY, keepY } from './relief.ts';
import { district, townWalks, type Stop } from './streets.ts';
import { noise, routes, validSite } from './world.ts';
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
  return shape('craft-' + kind + '-' + level, (k) => {
    if (kind === 6) {
      k.add(slate, cyl(0.93, 1.1, 0.25, 8).translate(0, 0.13, 0));
      for (let i = 0; i < 4; i++)
        k.glow(
          0x5dfffb,
          box(0.11, 0.08, 1.75)
            .rotateY((i * Math.PI) / 4)
            .translate(0, 0.29, 0),
        );
      k.glow(0x51faff, new T.OctahedronGeometry(0.43).scale(1, 1.75, 1).translate(0, 1.1, 0));
      return;
    }
    k.add(wood, box(2.46, 0.13, 2.35).translate(0, 0.08, 0));
    if (kind === 2) {
      k.add(0x995339, box(2.34, 0.18, 2.28).translate(0, 0.18, 0));
      for (const side of [-1, 1]) {
        for (const z of [-1, 0, 1]) k.add(wood, box(0.11, 0.54, 0.11).translate(side * 1.16, 0.38, z));
        k.add(0xe59759, box(0.09, 0.11, 2.12).translate(side * 1.16, 0.5, 0));
      }
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const h = 0.34 + 0.13 * Math.cos(i + j);
          k.add((i + j) % 2 ? 0xebbe48 : 0xb7ce45, cyl(0.16, 0.09, h, 5).translate(i * 0.45, 0.28 + h / 2, j * 0.45));
        }
      k.add(wood, cyl(0.05, 0.07, 1.34).translate(-1, 0.77, -1));
      k.add(roof, box(0.57, 0.32, 0.04).translate(-0.76, 1.32, -1));
      if (level > 1)
        k.add(ivory, cyl(0.34, 0.43, 1.3, 7).translate(0.7, 0.86, -0.6), cone(0.48, 0.65, 7).translate(0.7, 1.8, -0.6));
      return;
    }
    if (kind === 1) {
      for (let i = 0; i < 7; i++)
        k.add(
          i % 2 ? slate : 0xcabdc9,
          new T.DodecahedronGeometry(0.55).translate(Math.sin(i) * 0.7, 0.45 + noise(i, 1) * 0.38, Math.cos(i) * 0.66),
        );
      k.add(wood, box(0.2, 2.4, 0.2).translate(-0.92, 1.2, -0.2), box(2.2, 0.17, 0.17).translate(0.02, 2.31, -0.2));
      k.add(slate, box(0.055, 1, 0.055).translate(0.85, 1.84, -0.2), box(0.48, 0.44, 0.48).translate(0.85, 1.36, -0.2));
      return;
    }
    const h = kind === 5 ? 2.8 : 1 + level * 0.34;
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
    if (kind === 3) {
      k.add(wood, box(0.69, 0.25, 0.29).translate(0.51, 0.32, 0.77));
      for (const x of [0.31, 0.51, 0.71]) {
        k.add(0x6fa243, ball(0.16).translate(x, 0.5, 0.78));
        k.add(x === 0.51 ? gold : 0xee6a56, ball(0.095).translate(x, 0.63, 0.79));
      }
    }
    k.add(
      kind === 0 ? jade : roof,
      cone(1.68, 1.08, 4)
        .rotateY(Math.PI / 4)
        .translate(0, h + 0.51, -0.24),
    );
    k.add(slate, box(0.31, 0.78, 0.34).translate(-0.51, h + 0.54, -0.4));
    k.add(0xffe1c8, box(0.42, 0.12, 0.45).translate(-0.51, h + 0.97, -0.4));
    k.add(0x655366, box(0.23, 0.03, 0.24).translate(-0.51, h + 1.04, -0.4));
    if (kind === 0)
      for (let i = 0; i < 3; i++)
        k.add(
          0xdc9361,
          cyl(0.17, 0.17, 0.93)
            .rotateZ(1.57)
            .translate(0.61, 0.3 + i * 0.3, 0.96),
        );
    if (kind === 5) k.glow(0x79ffee, new T.OctahedronGeometry(0.35).translate(0, h + 1.4, -0.24));
  });
}
export function walker(role: number) {
  const g = new T.Group();
  g.add(
    shape('walker' + role, (k) => {
      k.add([jade, 0x4867ac, 0xe1993d, roof][role], cyl(0.136, 0.22, 0.38, 7).translate(0, 0.41, 0));
      k.add(0xe8ad79, ball(0.18).translate(0, 0.7, 0));
      k.add(role === 2 ? gold : wood, cyl(0.15, 0.24, 0.17, 8).translate(0, 0.84, 0));
      for (const s of [-1, 1]) k.add(0x523634, ball(0.025).translate(0.064 * s, 0.72, 0.146));
    }),
  );
  for (const s of [-1, 1])
    g.add(shape('worker-leg' + s, (k) => k.add(0x574055, box(0.119, 0.27, 0.14).translate(0.092 * s, -0.103, 0))));
  g.add(
    shape('load' + role, (k) => {
      if (role === 0)
        for (let j = 0; j < 3; j++)
          k.add(
            0xc4804b,
            cyl(0.078, 0.078, 0.61)
              .rotateZ(1.57)
              .translate(0, 0.35 + j * 0.14, 0.228),
          );
      else k.add(role === 1 ? 0xcbbcc7 : gold, ball(0.182).translate(0, 0.44, 0.24));
    }),
  );
  return g;
}

function landmark(kind: number, restored: boolean) {
  return shape('landmark-' + kind + '-' + restored, (k) => {
    const light = restored ? 0x63ffcc : 0xe2a6ff;
    k.add(slate, cyl(1.24, 1.35, 0.27, 8).translate(0, 0.13, 0));
    k.add(restored ? 0xbedd89 : 0xd9cbbd, cyl(1.18, 1.23, 0.09, 8).translate(0, 0.31, 0));
    if (kind === 0) {
      for (const x of [-0.72, 0.72]) k.add(ivory, cyl(0.17, 0.26, 1.9, 7).translate(x, 1.22, 0));
      k.add(roof, box(2.25, 0.23, 0.7).translate(0, 2.19, 0), cone(1.15, 0.56, 4).scale(1, 1, 0.52).translate(0, 2.56, 0));
      k.glow(light, new T.OctahedronGeometry(0.49).scale(1, 1.42, 1).translate(0, 1.24, 0));
    } else if (kind === 1) {
      for (let i = 0; i < 5; i++) {
        const h = 1.3 + Math.sin(i * 2.1) * 0.86,
          x = Math.sin(i * 1.25) * 0.76,
          z = Math.cos(i * 1.25) * 0.76;
        k.add(i % 2 ? 0xc2b8c3 : 0xa89fae, cyl(0.32, 0.47, h, 6).translate(x, h / 2 + 0.34, z));
        k.add(ivory, cyl(0.41, 0.4, 0.14, 6).translate(x, h + 0.36, z));
      }
      k.glow(light, cone(0.4, 1.6, 5).translate(0, 1.2, 0));
    } else if (kind === 2) {
      for (const x of [-0.52, 0.56]) {
        const h = x < 0 ? 1.76 : 1.31;
        k.add(wood, cyl(0.09, 0.15, h, 6).translate(x, h / 2 + 0.3, 0));
        k.add(x < 0 ? 0x809341 : 0xbacd54, ball(0.77).translate(x, h + 0.3, 0));
        for (let i = 0; i < 6; i++)
          k.add(
            i % 2 ? 0xe65237 : gold,
            ball(0.16).translate(x + 0.6 * Math.sin(i), h + 0.21 + 0.27 * Math.sin(i * 2), 0.57 * Math.cos(i)),
          );
      }
    } else if (kind === 3) {
      k.add(ivory, cyl(0.58, 0.9, 2.18, 9).translate(0, 1.38, 0));
      k.add(roof, cone(0.84, 1.11, 9).translate(0, 2.9, 0));
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI * 0.14 + (i * Math.PI) / 2;
        k.add(wood, box(0.1, 1.45, 0.12).translate(0, 0.72, 0).rotateZ(angle).translate(0, 2.14, 0.88));
        k.add(0xffe8b1, box(0.32, 0.95, 0.1).translate(0.16, 0.97, 0).rotateZ(angle).translate(0, 2.14, 0.88));
      }
      k.add(gold, ball(0.2).translate(0, 2.14, 0.97));
    } else if (kind === 4) {
      for (const x of [-0.52, 0.51]) {
        k.add(ivory, box(0.85, 1.14, 0.9).translate(x, 0.9, x * 0.52));
        k.add(
          x < 0 ? roof : jade,
          cone(0.86, 0.83, 4)
            .rotateY(0.785)
            .translate(x, 1.84, x * 0.52),
        );
        k.add(wood, box(0.24, 0.59, 0.1).translate(x, 0.64, x * 0.52 + 0.45));
      }
    } else {
      k.add(0x425a81, cyl(0.78, 0.99, 1.4, 10).translate(0, 1, 0));
      k.add(gold, cyl(0.98, 0.88, 0.15, 10).translate(0, 1.74, 0));
      for (const a of [-0.7, 0.7])
        k.add(
          gold,
          new T.TorusGeometry(0.83, 0.056, 5, 16)
            .rotateY(a)
            .rotateZ(a * 0.6)
            .translate(0, 2.47, 0),
        );
      k.glow(light, ball(0.44).translate(0, 2.47, 0));
    }
    if (restored) {
      k.add(wood, cyl(0.05, 0.075, 3.5, 6).translate(-1, 1.76, -0.56));
      k.add(roof, box(0.9, 0.55, 0.07).translate(-0.55, 3.23, -0.56));
      k.add(gold, ball(0.12).translate(-1, 3.62, -0.56));
    }
  });
}
export class Village {
  root = new T.Group();
  private revision = -1;
  private people: { model: T.Group; path: Stop[] }[] = [];
  private streets?: T.InstancedMesh;
  private layout = '';
  private towerCount = -1;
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
  private scouts: { model: T.Object3D; x: number }[] = [];
  private keep = new T.Group();
  private tier = 0;
  private born = 0;
  constructor() {
    this.root.add(this.sites);
  }
  update(sim: Sim, time: number, landscape: (edges: Set<number>) => void) {
    const r = sim.realm!;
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
      this.revision !== r.revision ? r.buildings.map((b) => b.site).join(',') + ':' + r.scouted.join(',') : this.layout;
    if (this.layout !== plan || this.towerCount !== sim.towers.length) {
      this.layout = plan;
      this.towerCount = sim.towers.length;
      const streets = district(sim);
      if (this.streets) {
        this.root.remove(this.streets);
        this.streets.dispose();
      }
      landscape(streets.roadsides);
      this.streets = streets.mesh;
      this.paths = streets.paths;
      this.trace = streets.preview;
      this.routeSite = -1;
      this.root.add(this.streets);
      this.revision = -1;
    }
    if (this.revision !== r.revision) {
      this.revision = r.revision;
      this.sites.clear();
      this.people = [];
      this.scouts = [];
      const worker = (role: number, path: Stop[]) => {
        if (this.people.length >= 48) return;
        const model = walker(role);
        this.people.push({ model, path });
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
        obj.position.set(s.x, footingY(s.x, s.z), s.z);
        if (b.kind === 4) obj.rotation.y = s.out;
        else if (b.kind < 4) {
          // Leave a shared strip of pavement in front of each door.
          obj.scale.set(0.88, 1, 0.83);
          obj.position.z -= 0.43;
        }
        this.sites.add(obj);
        const path = this.paths.get(b.site);
        if (path) for (let j = 0; j < b.workers; j++) worker(b.kind, path);
      }
      const walks = [...this.paths.values(), ...this.walks];
      for (let n = 0; n < Math.min(8, r.available); n++) worker(3, walks[n % walks.length]);
      r.finds.forEach((site) => {
        const s = SITES[site];
        const ruin = landmark(r.finds.indexOf(site), r.scouted.includes(site));
        ruin.position.set(s.x, groundY(s.x, s.z), s.z);
        this.sites.add(ruin);
        if (!r.scouted.includes(site)) {
          const veil = mist();
          veil.position.copy(ruin.position);
          this.sites.add(veil);
          this.scouts.push({ model: veil, x: s.x });
        }
      });
    }
    this.scouts.forEach(({ model, x }, i) => (model.position.x = x + Math.sin(time * 0.36 + i) * 0.45));
    this.people.forEach(({ model, path }, i) => {
      model.visible = sim.phase !== 'wave';
      const length = path.length - 1;
      if (length <= 0) {
        model.visible = false;
        return;
      }
      const phase = (time * 1.52 + i * 3.71) % (2 * length + 1.4),
        returning = phase > length + 0.7;
      const d = returning ? Math.max(0, 2 * length + 0.7 - phase) : Math.min(length, phase);
      const j = Math.min(length - 1, Math.floor(d)),
        a = path[j],
        b = path[j + 1],
        u = d - j;
      const stride = returning ? -1 : 1,
        dx = b.x - a.x,
        dz = b.z - a.z;
      const walking = d > 0 && d < length;
      const beat = walking ? Math.sin(time * 9 + i) : 0;
      const rise = Math.abs(a.y - b.y) > 1.8 ? T.MathUtils.clamp(u * 2 - (a.y > b.y ? 1 : 0), 0, 1) : u;
      model.position.set(
        a.x + u * dx + stride * 0.125 * dz,
        a.y + (b.y - a.y) * rise + 0.105 + 0.043 * Math.abs(beat),
        a.z + u * dz - stride * 0.125 * dx,
      );
      model.rotation.y = Math.atan2(dx * stride, dz * stride);
      for (let leg = 1; leg <= 2; leg++) {
        model.children[leg].position.y = 0.3;
        model.children[leg].rotation.x = (leg === 1 ? 1 : -1) * beat * 0.64;
      }
      model.children[3].visible = !returning;
    });
  }
}
const haze = new T.MeshBasicMaterial({ color: 0xe9ffff, transparent: true, opacity: 0.27, depthWrite: false });
const cloud = new T.IcosahedronGeometry(1, 1);
function mist() {
  const m = new T.Group();
  for (let j = 0; j < 5; j++) {
    const p = new T.Mesh(cloud, haze);
    p.position.set(Math.cos(j * 3) * 2, 1, Math.sin(j * 3) * 2);
    p.scale.set(3.3, 1.5, 2.6);
    m.add(p);
  }
  return m;
}

export class SurveyMarker {
  root = new T.Group();
  private ghost = hall(1);
  private routes: T.Mesh[] = [];
  private bounds = new T.Group();
  constructor(x: number, z: number) {
    this.root.add(this.ghost, this.bounds);
    const pathMat = new T.MeshBasicMaterial({
      color: 0xfff5ca,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const pathGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const strip = new T.Mesh(pathGeo, pathMat);
      strip.renderOrder = 9;
      this.routes.push(strip);
      this.root.add(strip);
    }
    const border = new T.Line(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: 0x9fffd3, transparent: true, depthTest: false }),
    );
    border.geometry.setFromPoints(
      [
        [-x, -z],
        [x, -z],
        [x, z],
        [-x, z],
        [-x, -z],
      ].map(([u, v]) => new T.Vector3(u, -1, v)),
    );
    border.renderOrder = 8;
    this.bounds.add(border);
    // The shared castle material has a custom shader. Cloning it loses its texture mapping.
    const ring = new T.Mesh(
      new T.RingGeometry(4.4, 4.92, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xffc152, transparent: true, depthTest: false, depthWrite: false }),
    );
    ring.renderOrder = 11;
    this.ghost.add(ring);
    this.ghost.scale.setScalar(1);
    this.move(0, 0);
  }
  move(x: number, z: number) {
    const ok = validSite(x, z);
    this.ghost.visible = ok;
    this.ghost.position.set(x, groundY(x, z), z);
    this.routes.forEach((l) => (l.visible = false));
    if (!ok) return;
    routes(x, z).forEach((pts, i) => {
      for (let j = 1; j < pts.length; j++) {
        const [a, b] = pts[j - 1],
          [u, v] = pts[j],
          l = this.routes[i * 3 + j - 1];
        l.visible = true;
        l.scale.set(Math.abs(a - u) + 0.54, 1, Math.abs(b - v) + 0.54);
        l.position.set((a + u) / 2, this.ghost.position.y, (b + v) / 2);
      }
    });
  }
}
