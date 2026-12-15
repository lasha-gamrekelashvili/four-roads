import * as T from 'three';
import { roadPlots, type GatePlot } from './gate-plots.ts';
import { roadY } from './grade.ts';
import { SQUADS, soldiersLeft, type Squad, type SquadType } from './infantry.ts';
import { ball, box, cone, cyl, shape, GOLD, IRON, WOOD } from './kit.ts';
import { supplies } from './supplies.ts';

const ivory = 0xfff3cd, silver = 0xc7d9df, blueSteel = 0x6b8299, dark = 0x152535, boot = 0x513942;
const white = 0xffffff;
const prism = (r: number) => new T.OctahedronGeometry(r);
const smooth = (x: number, a: number, b: number) => T.MathUtils.smoothstep(x, a, b);
const pulse = (t: number, a: number, b: number, c: number) => smooth(t, a, b) * (1 - smooth(t, b, c));

// The portrait and the road use the same miniature. Each coloured mesh is a
// rigid part with its own pivot so that the feet, head and both hands can move
// independently without stretching the armour.
function soldier(type: SquadType, level: number) {
  const pike = type === 'pike', blade = type === 'blade';
  const cloth = SQUADS[type].color;
  const trim = level === 3 ? GOLD : silver;
  const key = 'road-' + type + level;
  const root = new T.Group();
  const body = shape(key + '-coat', k => {
    k.add(cloth, cyl(.19, .26, .33, 7).translate(0, .015, 0));
    k.add(IRON, cyl(.23, .24, .09).translate(0, .012, 0));
    k.add(GOLD, box(.12, .083, .04).translate(0, .012, .236));
    k.add(level > 1 ? silver : blueSteel, cyl(.243, .197, .26).translate(0, .18, 0));
    k.add(cloth, box(.16, .27, .08).translate(0, .18, .187),
      box(.4, .47, .12).rotateX(.33).translate(0, .064, -.206));
    k.add(trim, box(.4, .052, .124).rotateX(.33).translate(0, -.12, -.266));
    k.add(ivory, box(.105, .105, .02).rotateZ(.785).translate(0, .13, -.285));
    k.add(cloth, cyl(.265, .24, .105).translate(0, .292, 0));
    for (const side of [-1, 1]) {
      k.add(level > 1 ? trim : cloth, ball(.147).scale(1, .88, 1.13).translate(.24 * side, .209, 0));
      if (level > 1) k.add(blueSteel, cyl(.109, .14, .069, 6).translate(.25 * side, .129, 0));
    }
  });
  body.position.y = .48;
  root.add(body);
  const head = shape(key + '-helm', k => {
    // Deep visor, bright eyes and a coloured spine keep the silhouette clear
    // from either side of the lane, including under the elevated camera.
    k.add(blueSteel, cyl(.265, .271, .284).translate(0, .156, 0));
    k.add(dark, box(.395, .14, .19).translate(0, .149, .163));
    for (const side of [-1, 1]) {
      k.add(ivory, box(.062, .041, .024).translate(.093 * side, .152, .263));
      k.add(silver, box(.08, .164, .136).translate(.218 * side, .119, .173));
    }
    k.add(level === 1 ? silver : ivory, cyl(.183, .304, .173).translate(0, .326, 0));
    k.add(IRON, cyl(.304, .311, .047).translate(0, .247, 0));
    k.add(trim, cyl(.317, .321, .038).translate(0, .281, 0),
      box(.053, .184, .041).translate(0, .184, .274));
    k.add(cloth, box(.098, .055, .4).translate(0, .402, -.015));
    if (level > 1) {
      k.add(GOLD, cyl(.071, .098, .106, 6).translate(0, .439, 0));
      k.add(cloth, ball(.138).scale(.75, .92, 1.85).translate(0, .553, -.085),
        cone(.115, .284).rotateX(-2.18).translate(0, .476, -.304));
    }
    if (level === 3) for (const side of [-1, 1])
      k.add(GOLD, cone(.088, .32, 4).rotateZ(-.53 * side).translate(.265 * side, .372, -.05));
  });
  head.position.y = .33;
  body.add(head);
  const feet = [-1, 1].map(side => {
    const leg = shape('road-boot', k => {
      k.add(IRON, box(.145, .242, .145).translate(0, -.092, 0));
      k.add(boot, box(.183, .152, .253).translate(0, -.228, .039));
      k.add(blueSteel, box(.181, .069, .104).translate(0, -.227, .127));
    });
    leg.position.set(side * .136, .31, side * .052);
    root.add(leg);
    return leg;
  });

  function swordArm() {
    return shape(key + '-weapon', k => {
      k.add(IRON, ball(.125).translate(0, 0, .032));
      k.add(boot, ball(.112).translate(0, .014, .174));
      if (pike) {
        k.add(WOOD, cyl(.042, .048, 1.82, 6).translate(0, .389, .186));
        k.add(trim, cyl(.081, .071, .14, 6).translate(0, 1.244, .186));
        k.add(silver, prism(.121).scale(1, 1.98, .64).translate(0, 1.469, .186));
        k.add(cloth, box(.295, .147, .045).rotateZ(-.24).translate(-.156, 1.11, .184));
        k.add(ivory, box(.054, .154, .055).rotateZ(-.24).translate(-.18, 1.114, .184));
      } else {
        k.add(trim, box(.32, .081, .105).translate(0, .138, .169));
        k.add(silver, box(.13, .495, .077).translate(0, .426, .168));
        k.add(ivory, cone(.096, .22, 4).rotateY(.785).translate(0, .774, .168));
        k.add(ivory, box(.029, .49, .028).translate(.059, .428, .208));
        k.add(GOLD, ball(.064).translate(0, -.134, .17));
      }
    });
  }
  const main = swordArm();
  main.position.set(.295, .112, .055);
  main.rotation.set(pike ? .48 : .22, 0, -.24);
  const off = blade ? swordArm() : shape(key + '-shield', k => {
    k.add(IRON, ball(.139).translate(0, 0, .021));
    if (pike) {
      k.add(trim, cyl(.24, .24, .094).rotateX(Math.PI / 2).translate(0, 0, .191));
      k.add(cloth, cyl(.189, .189, .045).rotateX(Math.PI / 2).translate(0, 0, .244));
      k.add(GOLD, ball(.084).translate(0, 0, .277));
    } else {
      for (const [scale, z, color] of [[1, .168, trim], [.838, .202, cloth]]) {
        k.add(color, box(.581 * scale, .483 * scale, .118).translate(0, .052, z),
          box(.409 * scale, .409 * scale, .118).rotateZ(.785).translate(0, -.137 * scale, z));
      }
      k.add(ivory, box(.245, .245, .043).rotateZ(.785).translate(0, .024, .269));
      k.add(GOLD, prism(.117).scale(1, 1.31, .71).translate(0, .021, .289));
    }
  });
  off.position.set(blade ? -.295 : -.189, .108, blade ? .055 : .176);
  off.rotation.set(blade ? .29 : -.14, blade ? 0 : -.24, blade ? .26 : 0);
  body.add(main, off);
  if (level === 3) {
    const stone = shape('road-gem', k => k.glow(white, prism(.089).scale(1, 1.29, 1)));
    stone.name = 'enchantment';
    stone.position.set(0, .337, .302);
    head.add(stone);
    const charm = shape(key + '-charm', k => k.glow(white, pike
      ? prism(.11).scale(.88, 1.69, .67).translate(0, 1.47, .219)
      : box(.061, .446, .024).translate(0, .429, .213)));
    charm.name = 'enchantment';
    main.add(charm);
    if (blade) off.add(charm.clone());
  }
  return { root, body, feet, head, main, off };
}

export function squadModel(type: SquadType, level = 1): T.Group {
  return soldier(type, level).root;
}

type Rig = ReturnType<typeof soldier>;
type Preview = { plot: GatePlot; type: SquadType; level?: number };
type Formation = {
  level: number;
  rally: number;
  ready: number;
  side: number;
  men: { life: number; x: number }[];
};
const ranks = [0, -1, 1];

// A tapered ribbon for the sweep, facing forward along the miniature's +Z.
function crescent() {
  const points: number[] = [];
  const edge = (n: number, outer: boolean) => {
    const angle = (n / 14 - .5) * 2.34;
    const radius = outer ? 1 : 1 - .15 * Math.sin(n / 14 * Math.PI);
    points.push(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  };
  for (let n = 0; n < 14; n++) {
    edge(n, true); edge(n + 1, true); edge(n, false);
    edge(n, false); edge(n + 1, true); edge(n + 1, false);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  return new T.Mesh(geometry, new T.MeshBasicMaterial({
    side: T.DoubleSide, transparent: true, opacity: .77, depthWrite: false,
  }));
}

export class InfantryView {
  private scene: T.Scene;
  private time = 0;
  private formations = new Map<number, Formation>();
  private rigs = new Map<string, { rig: Rig; parts: T.Mesh[] }>();
  private batches = new Map<T.BufferGeometry, T.InstancedMesh>();
  private arc = crescent();
  private spark = new T.Mesh(prism(1), new T.MeshBasicMaterial());
  private pennant = shape('road-standard', k => {
    k.add(WOOD, cyl(.047, .056, 1.19, 6).translate(0, .6, 0));
    k.add(GOLD, prism(.091).translate(0, 1.23, 0));
    k.add(0x20796e, box(.51, .344, .056).translate(-.25, .922, 0));
    k.add(ivory, box(.168, .168, .067).rotateZ(.785).translate(-.25, .92, 0));
  });
  private tint = new T.Color();
  private ghost = new T.MeshLambertMaterial({
    vertexColors: true, flatShading: true, emissive: 0x45290f, transparent: true, opacity: .8,
  });
  private previews = new Map<string, T.Group>();

  constructor(scene: T.Scene) { this.scene = scene; }

  // One batch per moving part across the entire valley. A single reusable
  // skeleton supplies poses for all soldiers of a given class and level.
  private draw(part: T.Mesh, capacity = 3, color?: number) {
    let batch = this.batches.get(part.geometry);
    if (!batch) {
      batch = new T.InstancedMesh(part.geometry, part.material, Math.max(1, roadPlots.length) * capacity);
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.count = 0;
      batch.frustumCulled = false;
      batch.castShadow = part.castShadow;
      batch.receiveShadow = part.receiveShadow;
      this.batches.set(part.geometry, batch);
      this.scene.add(batch);
    }
    if (color !== undefined) batch.setColorAt(batch.count, this.tint.setHex(color));
    batch.setMatrixAt(batch.count++, part.matrixWorld);
  }

  private pose(rig: Rig, s: Squad, f: Formation, i: number, reduced: boolean) {
    const { root, body, head, feet, main, off } = rig;
    const { life, x } = f.men[i];
    const side = ranks[i], pike = s.type === 'pike', blade = s.type === 'blade';
    const t = this.time + 1.71 * s.id + i * 2.3;
    const ready = f.ready, calm = 1 - ready;
    const breath = reduced ? 0 : Math.sin(t * 3.2);
    // Wind up before the simulation's strike. Offset the flanking soldiers
    // slightly so the centre lands on the actual damage frame.
    const attack = reduced ? 1 : (s.contacts.length && s.cd < .24 ? -s.cd : s.strikeAge) - i * .029;
    const wind = pulse(attack, -.24, -.105, 0);
    const drive = pulse(attack, -.11, .014, .29);
    const follow = pulse(attack, -.061, .103, .39);
    const recoil = reduced ? 0 : pulse(s.clashAge - i * .017, 0, .066, .283);
    const brace = !reduced && s.contacts.length ? pulse(s.counter, 0, .084, .22) : 0;
    const rally = reduced ? 0 : pulse(f.rally - i * .035, 0, .137, .442);
    const retreat = 1 - life;
    const z = (side ? -.13 : .143) - .16 * wind + .19 * drive - .105 * recoil - .43 * retreat;
    const dx = Math.sin(s.turn), dz = Math.cos(s.turn);
    const wx = s.x + dz * x + dx * z, wz = s.z - dx * x + dz * z;
    const footY = roadY(wx, wz) + .07;
    root.position.set(wx, footY + rally * .096, wz);
    root.scale.setScalar(smooth(life, 0, .88) * (1.08 + .068 * rally));
    const aim = T.MathUtils.clamp((f.side - x) * .47, -.58, .58);
    root.rotation.y = s.turn + side * calm * .14 + ready * aim * .57;
    // The leading foot advances while the rear one stays planted.
    const shift = .134 * drive - .12 * wind;
    for (let j = 0; j < feet.length; j++) {
      const sign = j ? 1 : -1;
      const lift = sign > 0 ? wind + .6 * pulse(attack, .03, .19, .31) : recoil;
      feet[j].position.set(sign * (.137 + .03 * ready), .309 + .068 * lift,
        sign * (.053 + .061 * ready + shift) - shift * .3);
      feet[j].rotation.x = sign * (.14 * ready + shift) - lift * .34;
    }
    body.position.y = .48 + .016 * breath - .034 * ready - .062 * (wind + recoil) + .031 * drive;
    body.rotation.set(.078 * ready + .186 * drive - .115 * wind - .219 * recoil - retreat * .65,
      .37 * wind - .407 * follow, side * .035 * breath - .092 * recoil);
    head.rotation.set(-.037 - .13 * drive + .198 * recoil, .16 * calm * breath + .36 * ready * aim
      - body.rotation.y * .72, -.057 * recoil);
    main.position.set(.287 + .058 * wind, .124 + .04 * breath + .09 * ready + .1 * wind + .088 * drive,
      .088 + .147 * drive - .166 * wind);
    const pitch = pike ? .245 + 1.012 * ready - .193 * wind - .069 * drive
      : .237 + .228 * ready - .85 * wind + .722 * drive + .301 * follow;
    main.rotation.set(pitch + .062 * breath * calm,
      pike ? -.111 + .088 * ready : .29 * ready + .54 * wind - .64 * follow,
      -.24 + .165 * ready + .061 * breath - .048 * wind, 'YXZ');
    if (blade) {
      off.position.set(-.302, .108 + .074 * wind, .07 - .124 * wind + .179 * follow);
      off.rotation.set(.305 + .22 * ready - .61 * wind + 1.09 * follow, -.59 * wind + .61 * follow, .28, 'YXZ');
    } else {
      off.position.set(-.196 + .127 * ready, .106 + .034 * breath + .13 * brace + .071 * recoil,
        .17 + .093 * ready + .13 * brace - .11 * recoil);
      off.rotation.set(-.2 + .11 * ready + .122 * brace - .351 * recoil, -.29 + .25 * ready, -.159 * recoil);
    }
    root.updateMatrixWorld(true);
  }

  private impacts(s: Squad, color: number) {
    const { strikeAge, clashAge, turn } = s;
    if (strikeAge > .29 && clashAge > .29) return;
    const dx = Math.sin(turn), dz = Math.cos(turn);
    const reach = SQUADS[s.type].range;
    if (strikeAge < .166 && s.type !== 'pike') {
      const progress = strikeAge / .166;
      const size = (s.type === 'blade' ? 1.42 : .88) * (1 + .22 * progress);
      this.arc.position.set(s.x + .12 * dx, roadY(s.x, s.z) + .91, s.z + .12 * dz);
      this.arc.rotation.set(.23 - progress * .43, turn + .49 - progress, -.3, 'YXZ');
      this.arc.scale.set(size * (1 - .56 * progress), 1, size);
      this.arc.updateMatrixWorld();
      this.draw(this.arc, 1, color);
    }
    for (let j = 0; j < 2; j++) {
      const age = j ? clashAge : strikeAge;
      if (age >= .29) continue;
      const along = j ? .485 : reach - .32;
      const x = s.x + dx * along + dz * s.targetSide * .59;
      const z = s.z + dz * along - dx * s.targetSide * .59;
      const y = roadY(x, z) + .875;
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + s.id + j;
        const radius = age * (1.32 + (i % 3));
        const size = .062 * (1 - age / .29);
        this.spark.position.set(x + Math.cos(a) * radius, y + age * (3.8 + i % 3 - 18 * age),
          z + Math.sin(a) * radius);
        this.spark.rotation.set(.4 + 7 * age, -a, .138);
        this.spark.scale.set(size, size, size * 3.32);
        this.spark.updateMatrixWorld();
        this.draw(this.spark, 12, i % 2 ? 0xfff5ce : j ? GOLD : color);
      }
    }
  }

  private preview({ plot, type, level = 1 }: Preview) {
    const key = type + level;
    let formation = this.previews.get(key);
    if (!formation) {
      formation = new T.Group();
      for (const side of ranks) {
        const man = squadModel(type, level);
        man.scale.setScalar(1.08);
        man.position.set(side * .94, 0, side ? -.13 : .143);
        man.rotation.y = side * .14;
        formation.add(man);
      }
      formation.traverse(m => {
        if (!(m instanceof T.Mesh)) return;
        m.castShadow = m.receiveShadow = false;
        m.material = this.ghost;
      });
      this.previews.set(key, formation);
      this.scene.add(formation);
    }
    formation.position.set(plot.x, roadY(plot.x, plot.z) + .08, plot.z);
    formation.rotation.y = plot.turn;
    formation.visible = true;
  }

  update(squads: Squad[], dt: number, reduced: boolean, preview?: Preview) {
    this.time += dt;
    for (const group of this.previews.values()) group.visible = false;
    if (preview) this.preview(preview);
    for (const mesh of this.batches.values()) mesh.count = 0;
    const blend = reduced ? 1 : 1 - Math.exp(-dt * 13);
    for (const s of squads) {
      let f = this.formations.get(s.id);
      if (!f) {
        f = { level: s.level, rally: 0, ready: 0, side: 0, men: ranks.map(side => ({ life: 1, x: side * .94 })) };
        this.formations.set(s.id, f);
      }
      if (s.level !== f.level) {
        f.level = s.level;
        f.rally = 0;
      }
      f.rally += dt;
      f.ready += (s.ready - f.ready) * blend;
      f.side += (s.targetSide - f.side) * blend;
      const key = s.type + s.level;
      let template = this.rigs.get(key);
      if (!template) {
        const rig = soldier(s.type, s.level);
        const parts: T.Mesh[] = [];
        rig.root.traverse(node => { if (node instanceof T.Mesh) parts.push(node); });
        template = { rig, parts };
        this.rigs.set(key, template);
      }
      const color = s.material === undefined ? ivory : supplies[s.material].color;
      const count = soldiersLeft(s);
      for (let i = 0; i < 3; i++) {
        const man = f.men[i], alive = i < count;
        const x = count === 2 && alive ? (i ? -.5 : .5) : ranks[i] * .94;
        man.x += (x - man.x) * blend;
        man.life = reduced ? Number(alive) : T.MathUtils.clamp(man.life + (alive ? 4 : -3.15) * dt, 0, 1);
        if (!man.life) continue;
        this.pose(template.rig, s, f, i, reduced);
        for (const part of template.parts) this.draw(part, 6, part.name === 'enchantment' ? color : undefined);
      }
      if (!count) {
        const x = s.x + Math.cos(s.turn) * 1.21, z = s.z - Math.sin(s.turn) * 1.21;
        this.pennant.position.set(x, roadY(x, z) + .048, z);
        this.pennant.rotation.y = s.turn;
        this.pennant.updateMatrixWorld();
        this.draw(this.pennant, 1);
      }
      if (!reduced) this.impacts(s, color);
    }
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      // Reserve for a full road, but upload only the deployed figures.
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
        mesh.instanceColor.needsUpdate = true;
      }
    }
    if (this.formations.size !== squads.length)
      for (const id of this.formations.keys()) if (!squads.some(s => s.id === id)) this.formations.delete(id);
  }
}
