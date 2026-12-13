import * as T from 'three';
import { shape, box, cyl, cone, ball } from './kit.ts';
import { keepModel, stoneWallModel, palisadeModel, cornerModel } from './castle.ts';
import { centerX, centerZ, SITES } from './map.ts';
import { groundY } from './relief.ts';
import { nearResource } from './realm.ts';
import { deposit, noise, routes, validSite } from './world.ts';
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
    for (let j = 0; j < 4; j++)
      k.add(
        0xffb445,
        box(0.34, 0.42, 0.12)
          .translate(0.44, h - 0.35, 0.57)
          .rotateY((j * Math.PI) / 2)
          .translate(0, 0, -0.02),
      );
    k.add(
      kind === 0 ? jade : roof,
      cone(1.68, 1.08, 4)
        .rotateY(Math.PI / 4)
        .translate(0, h + 0.51, -0.24),
    );
    k.add(slate, box(0.31, 0.78, 0.34).translate(-0.51, h + 0.54, -0.4));
    if (kind === 0)
      for (let i = 0; i < 3; i++)
        k.add(
          0xdc9361,
          cyl(0.17, 0.17, 1.65)
            .rotateZ(1.57)
            .translate(0.3, 0.3 + i * 0.3, 1),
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
export class Village {
  root = new T.Group();
  private revision = -1;
  private people: { model: T.Group; home: number; to: number }[] = [];
  private sites = new T.Group();
  private scouts: { model: T.Object3D; x: number }[] = [];
  private keep = new T.Group();
  private tier = 0;
  private born = 0;
  constructor() {
    this.root.add(this.sites);
  }
  update(sim: Sim, time: number, clear: (i: number) => void) {
    const r = sim.realm!;
    if (this.tier !== r.tier) {
      this.root.remove(this.keep);
      this.keep = hall(r.tier);
      this.keep.position.set(centerX, 0, centerZ);
      this.root.add(this.keep);
      this.tier = r.tier;
      this.born = time;
    }
    this.keep.scale.y = time === 0 ? 1 : 0.66 + 0.34 * T.MathUtils.smootherstep(time - this.born, 0, 0.85);
    if (this.revision !== r.revision) {
      this.revision = r.revision;
      this.sites.clear();
      this.people = [];
      this.scouts = [];
      const worker = (role: number, home: number, to: number) => {
        if (this.people.length >= 48) return;
        const model = walker(role);
        this.people.push({ model, home, to });
        this.sites.add(model);
      };
      for (const b of r.buildings) {
        const s = SITES[b.site];
        clear(b.site);
        if (b.kind === 7) continue;
        const obj =
          b.kind === 4
            ? s.kind === 'corner'
              ? cornerModel()
              : r.tier > 1
              ? stoneWallModel(b.site % 3)
              : palisadeModel(b.site % 3)
            : workshop(b.kind, b.level);
        obj.position.set(s.x, groundY(s.x, s.z), s.z);
        if (b.kind === 4) obj.rotation.y = s.out;
        this.sites.add(obj);
        for (let j = 0; j < b.workers; j++) {
          const target = nearResource(b.site, b.kind);
          worker(b.kind, b.site, target ?? -1);
        }
      }
      const nearby = SITES.map((s, i) => ({ i, d: Math.hypot(s.x - centerX, s.z - centerZ) }))
        .filter(({ d, i }) => d >= 6 && d <= 15 && !r.reserved(i))
        .sort((a, b) => a.d - b.d);
      for (let n = 0; n < Math.min(12, r.available); n++) {
        const pick = nearby.find(({ i }) => deposit(SITES[i].x, SITES[i].z) === ['wood', 'stone', 'food'][n % 3]);
        if (nearby.length) worker(n % 3, -1, n < 3 && pick ? pick.i : nearby[n % nearby.length].i);
      }
      r.finds.forEach((site) => {
        const s = SITES[site];
        clear(site);
        const ruin = shape('shrine' + (r.scouted.includes(site) ? 1 : 0), (k) => {
          k.add(slate, cyl(1.22, 1.32, 0.34, 8).translate(0, 0.17, 0));
          for (const x of [-0.85, 0.85]) k.add(ivory, cyl(0.19, 0.28, 1.78, 7).translate(x, 1.1, 0));
          k.glow(
            r.scouted.includes(site) ? 0x96ecc1 : 0xffbe50,
            new T.OctahedronGeometry(0.57).scale(1, 1.85, 1).translate(0, 1.65, 0),
          );
        });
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
    this.people.forEach(({ model, home, to }, i) => {
      const origin = home < 0 ? { x: centerX, z: centerZ } : SITES[home],
        end = to < 0 ? { x: centerX, z: centerZ } : SITES[to];
      // Workers stay at their workshop if the source is on another terrace.
      if (home >= 0 && (to < 0 || groundY(end.x, end.z) !== groundY(origin.x, origin.z))) {
        const beat = Math.sin(time * 2 + i);
        model.position.set(
          origin.x + 1.22 * Math.sin(i * 2.4 + time * 0.7),
          groundY(origin.x, origin.z) + 0.04 * beat,
          origin.z + 1.21,
        );
        model.rotation.y = beat > 0 ? 1.57 : -1.57;
        model.children[3].visible = beat > 0;
        model.visible = sim.phase !== 'wave';
        return;
      }
      const dx = end.x - origin.x,
        dz = end.z - origin.z,
        len = Math.hypot(dx, dz) || 1;
      const a = home < 0 ? 3.25 : 1.17,
        b = Math.max(a + 0.4, len - (to < 0 ? 3 : 1));
      const phase = (time * 1.43 + i * 1.84) % (2 * (b - a + 1)),
        back = phase > b - a + 1;
      const d = a + Math.min(b - a, back ? 2 * (b - a + 1) - phase : phase);
      const shift = ((i % 3) - 1) * 0.35;
      const x = origin.x + (dx * d + dz * shift) / len,
        z = origin.z + (dz * d - dx * shift) / len;
      model.visible = sim.phase !== 'wave';
      model.position.set(x, groundY(x, z) + 0.04 * Math.abs(Math.sin(phase * 6)), z);
      model.rotation.y = Math.atan2(dx, dz) + (back ? Math.PI : 0);
      for (let j = 1; j < 3; j++) {
        model.children[j].position.y = 0.3;
        model.children[j].rotation.x = (j === 1 ? 1 : -1) * Math.sin(phase * 6) * 0.68;
      }
      model.children[3].visible = back;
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
    this.ghost.scale.setScalar(1.14);
    this.move(0, 0);
  }
  move(x: number, z: number) {
    const ok = validSite(x, z);
    this.ghost.visible = ok;
    this.ghost.position.set(x, groundY(x, z) + 0.25, z);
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
