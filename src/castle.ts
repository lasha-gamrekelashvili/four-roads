import * as THREE from 'three';
import { asset } from './assets.ts';
import { FITTINGS, type FittingId } from './config.ts';
import { type Kit, box, cyl, drumStones, fromFile, mat, merged, part, shape, stones } from './kit.ts';
import { TILE, WALL_H, mulberry32 } from './map.ts';
import { winter } from './season.ts';

const STONE = 0xf1ecf0,
  LIGHT = 0xfffbf8,
  LEDGE = 0xc2bdcb,
  FOOT = 0xa19bab;
const OAK = 0xf48c5d,
  IRON = 0x4d4240,
  SNOW = 0xe8f3ff;
const TAU = Math.PI * 2;

// Rounded openings with recessed glass and a projecting sill.
function windowArch(k: Kit, x: number, y: number, z: number, yaw: number, radius: number, width: number, height: number) {
  const at = (g: THREE.BufferGeometry, h: number, d: number) =>
    g
      .translate(0, h, radius + d)
      .rotateY(yaw)
      .translate(x, y, z);
  for (const [r, depth, color] of [
    [width * 0.68, 0.09, LIGHT],
    [width * 0.54, 0.13, 0x995937],
    [width * 0.43, 0.16, 0x3c2728],
  ]) {
    k.add(color, at(box(r * 2, height, depth), height / 2, 0), at(cyl(r, r, depth, 14).rotateX(Math.PI / 2), height, 0));
  }
  k.add(LEDGE, at(box(width * 1.55, 0.1, 0.28), 0, 0.04));
  k.glow(0xe89442, at(box(width * 0.51, height * 0.84, 0.036), height * 0.46, 0.083));
  k.add(IRON, at(box(0.035, height, 0.04), height * 0.5, 0.098));
}

function battlement(k: Kit, x: number, z: number, y: number, angle: number, width: number, h: number) {
  const at = (g: THREE.BufferGeometry, dy: number) => g.rotateY(angle).translate(x, y + dy, z);
  k.add(STONE, at(box(width, h, 0.34), h / 2));
  k.add(LIGHT, at(box(width + 0.06, 0.09, 0.4), h + 0.045));
  if (winter) k.add(SNOW, at(box(width + 0.03, 0.055, 0.38), h + 0.11));
}

function rampart(variant: number, built: boolean) {
  return shape('wall-' + variant + '-' + built, (k) => {
    k.add(STONE, box(TILE, 1.8, 2.17).translate(0, 0.94, 0));
    k.add(FOOT, box(TILE, 0.31, 2.52).translate(0, 0.155, 0));
    k.add(LEDGE, box(TILE, 0.13, 2.4).translate(0, 0.37, 0), box(TILE, 0.18, 2.5).translate(0, 1.74, 0));
    k.add(LIGHT, box(TILE, 0.17, 2.61).translate(0, WALL_H - 0.085, 0));
    for (let j = 0; j < 4; j++) {
      k.add([0xeae2e0, 0xe9dfe1, 0xf1e8e3][(j + variant) % 3], box(0.732, 0.04, 1.82).translate((j - 1.5) * 0.75, 1.997, 0));
    }
    for (const sign of [-1, 1]) {
      stones(k, {
        w: TILE,
        h: 1.2,
        y: 0.43,
        z: 1.08,
        turn: sign === 1 ? 0 : Math.PI,
        seed: 34 + variant + sign,
        share: 0.06,
      });
      k.add(STONE, box(TILE, 0.18, 0.37).translate(0, 2.09, sign * 1.12));
      for (let i = -1; i <= 1; i++) {
        if (sign === 1 || i !== 0) battlement(k, i, sign * 1.12, 2.18, 0, 0.57, built ? 0.19 : 0.32);
        k.add(LEDGE, box(0.24, 0.33, 0.22).translate(i, 1.56, sign * 1.12));
      }
    }
  });
}
export const palisadeModel = (variant = 0) => fromFile('wall-wood') ?? rampart(variant, false);
export const stoneWallModel = (variant = 0) => fromFile('wall-stone') ?? rampart(variant, true);

// A recessed oak platform. Chord lengths follow the inside of the parapet.
export function cornerModel(): THREE.Object3D {
  return (
    fromFile('corner') ??
    shape('watchtower', (k) => {
      k.add(FOOT, cyl(2.22, 2.33, 0.34, 20).translate(0, 0.17, 0));
      k.add(STONE, cyl(1.92, 2.14, 1.44, 20).translate(0, 1, 0));
      drumStones(k, { sides: 20, low: 2.11, high: 1.96, y: 0.48, h: 0.91, share: 0.075, seed: 52 });
      for (let i = 0; i < 4; i++) windowArch(k, 0, 0.55, 0, ((i + 0.5) * TAU) / 4, 2.03, 0.3, 0.62);
      k.add(LEDGE, cyl(2.27, 1.94, 0.32, 20).translate(0, 1.65, 0));
      k.add(LIGHT, cyl(2.28, 2.28, 0.24, 20).translate(0, 1.83, 0));
      k.add(
        LIGHT,
        new THREE.TorusGeometry(2.05, 0.225, 8, 36)
          .scale(1, 1, 0.43)
          .rotateX(TAU / 4)
          .translate(0, 2.46, 0),
      );
      k.add(LEDGE, cyl(2.28, 2.29, 0.13, 20).translate(0, 0.52, 0));
      k.add(IRON, cyl(1.81, 1.81, 0.04, 32).translate(0, 1.955, 0));
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.31,
          len = 2 * Math.sqrt(1.74 ** 2 - x * x);
        k.add([0xf38c5c, 0xffaf79, 0xe87b50][(i + 6) % 3], box(0.297, 0.058, len).translate(x, 1.99, 0).rotateY(0.38));
      }
      k.add(LEDGE, new THREE.TorusGeometry(1.78, 0.075, 6, 40).rotateX(Math.PI / 2).translate(0, 2.02, 0));
      for (let i = 0; i < 14; i++) {
        const a = (TAU * i) / 14;
        k.add(STONE, box(0.7, 0.46, 0.34).translate(0, 2.17, 2.066).rotateY(a));
      }
    })
  );
}

export const PLANKS = 6;

export interface GateLook {
  level: number;
  /** Campaign approaches may slope, turn or already have a timber bridge. */
  road?: boolean;
  compact?: boolean;
  /** How many door planks are left, 0 to PLANKS. */
  planks: number;
  broken: boolean;
  dropped: boolean;
  fitting: FittingId | null;
}

/** Height of the walkway above the doors. */
const BRIDGE = 3.75;

/** A gatehouse three tiles wide, across a road that runs along z. Outside is +z. */
export function gateModel(look: GateLook): THREE.Group {
  const g = new THREE.Group();
  const stone = look.level > 1;
  const files = !look.compact && !!asset('gatehouse');
  if (look.compact) {
    // One tile wide, including the piers. The roadway stays open when broken.
    g.scale.set(0.79, 1, 0.73);
    g.add(shape('road-arch-' + look.level, (k) => {
      for (const x of [-1.53, 1.53]) {
        k.add(FOOT, box(.61, .55, 1.54).translate(x, -.07, 0));
        k.add(STONE, box(.54, 3.8, 1.3).translate(x, 1.91, 0));
        k.add(LEDGE, box(.64, .18, 1.44).translate(x, .38, 0));
        k.add(stone ? 0xffc85c : OAK, box(.62, .18, 1.47).translate(x, 2.96, 0));
        k.add(LIGHT, box(.67, .62, 1.46).translate(x, 3.93, 0));
      }
    }));
  }
  // Keep the entrance deck in place when the gate breaks.
  if (!look.road) g.add(
    shape('causeway', (k) => {
      for (let j = 0; j < 13; j++) {
        const z = 0.5 + j * 0.42;
        k.add([0xf89a67, 0xf3a473, 0xe98c61, 0xf29964][j % 4], box(2.87, 0.073, 0.399).translate(0, 0.044, z));
      }
      for (const s of [-1, 1]) {
        k.add(0xb45b43, box(0.115, 0.14, 4.24).translate(s * 1.39, 0.39, 3.55));
        for (let j = 0; j < 4; j++) {
          const z = 1.53 + 1.34 * j;
          k.add(0xc06b52, box(0.19, 0.76, 0.19).translate(s * 1.39, 0.38, z));
          k.add(0xffce9c, box(0.21, 0.064, 0.21).translate(s * 1.39, 0.79, z));
        }
      }
    }),
  );
  if (!look.compact) for (const x of [-TILE, TILE]) {
    const tower = fromFile('gatehouse') ?? gateTower(stone);
    // Tie the towers into the straight curtain wall on their outer sides.
    if (!files) {
      const join = shape('gate-buttress', (k) => {
        k.add(STONE, box(0.81, 1.87, 2.16).translate(1.095, 0.94, 0));
        k.add(FOOT, box(0.81, 0.32, 2.53).translate(1.095, 0.16, 0));
        k.add(LIGHT, box(0.81, 0.2, 2.57).translate(1.095, 1.9, 0));
      });
      if (x < 0) join.rotation.y = Math.PI;
      tower.add(join);
    }
    tower.position.x = x;
    g.add(tower);
    if (!files) continue;
    // The model is slim, so it stands in a piece of wall that runs right up to the doors.
    const wall = stone ? stoneWallModel() : palisadeModel();
    wall.position.x = x;
    g.add(wall);
  }
  if (look.road && !look.compact && !look.broken) {
    const deck = stone ? 5.18 : 4.34;
    const poles = shape('gate-colours', k => {
      for (const sign of [-1,1]) {
        const x = sign * 3;
        k.add(0x754030, cyl(.048,.074,2.48,6).translate(x,1.22,0));
        k.add(0xffc357, cyl(.025,.155,.28,6).translate(x,2.55,0));
      }
    });
    poles.position.y = deck;
    g.add(poles);
    const flags = [-3,3].map(x => {
      const flag = shape('valley-standard', k => {
        for (let i=0;i<9;i++) {
          const y = .092*Math.sin(i*.92);
          k.add(i===1 ? 0xffce55 : 0xe5452e,box(.213,1-.077*i,.058).translate(.1+i*.2,y,.087*Math.sin(i*.83)));
        }
      });
      flag.position.set(x,deck+1.92,0);
      g.add(flag);
      return flag;
    });
    g.userData.flutter = (time: number, turn: number) => {
      flags.forEach((flag,i) => {
        const phase = time*2.75 + i*.84;
        flag.rotation.y = .22 - turn + .21*Math.sin(phase);
        flag.rotation.z = -.08 + .076*Math.cos(phase*1.31);
      });
    };
    g.add(shape('gate-lanterns', k => {
      for (const x of [-3,3]) for (const z of [-1.49,1.49]) {
        const u = x - Math.sign(x)*.87;
        k.add(0x5d3a2c,box(.35,.095,.35).translate(u,2.17,z),box(.33,.105,.33).translate(u,1.68,z));
        k.glow(0xffc950,box(.267,.41,.25).translate(u,1.92,z));
      }
    }));
  }
  if (look.broken) {
    const rubble = boardMat('#8a5226', '#ab7038', '#5a3413');
    for (const [x, z, a] of [
      [-1, 0.5, 0.4],
      [0.7, -0.4, 1.3],
      [0.1, 1.2, 2.2],
      [1.2, 0.9, 0.1],
    ]) {
      const plank = part(box(0.6, 0.14, 1.7), rubble, x, 0.12, z);
      plank.rotation.y = a;
      g.add(plank);
    }
    return g;
  }

  if (files) {
    // A bridge made of two small pieces of wall, so the walkway runs on above the doors.
    for (const x of [-1.03, 1.03]) {
      const bridge = stone ? stoneWallModel() : palisadeModel();
      bridge.scale.set(0.72, 0.5, 0.55);
      bridge.position.set(x, BRIDGE - WALL_H * 0.5, 0);
      g.add(bridge);
    }
  } else g.add(gateBridge(stone));

  const iron = mat(look.level === 3 ? 0x3c434f : 0x4d535e);
  const frame = boardMat('#453749', '#665265', '#1b1828');
  g.add(part(merged([-1.5, 1.5].map((x) => box(0.3, 2.9, 0.8).translate(x, 1.45, 0))), frame));
  if (look.dropped) {
    const bars: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) bars.push(box(0.15, 2.9, 0.15).translate((i - 2.5) * 0.48, 1.45, 0));
    for (const y of [0.5, 1.3, 2.1]) bars.push(box(2.8, 0.15, 0.2).translate(0, y, 0));
    g.add(part(merged(bars), iron));
  } else if (look.planks > 0) {
    g.add(...doors(look.level, look.planks, iron));
  }

  if (look.fitting) {
    const color = FITTINGS[look.fitting].color;
    if (look.fitting === 'oil') {
      g.add(
        part(cyl(0.65, 0.45, 0.7, 8), mat(0x2b2f37), 0, BRIDGE + 0.35),
        part(cyl(0.55, 0.55, 0.08, 8), mat(color, 0.9), 0, BRIDGE + 0.72),
      );
    } else if (look.fitting === 'ward') {
      const span = look.compact ? 1.53 : TILE;
      for (const x of [-span, span]) g.add(part(new THREE.OctahedronGeometry(look.compact ? 0.38 : 0.6), mat(color, 0.6), x, 2.5, look.compact ? 1 : 1.6));
    } else if (!look.dropped) {
      const teeth: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++)
        teeth.push(new THREE.ConeGeometry(0.15, 0.6, 4).rotateX(Math.PI).translate((i - 2.5) * 0.48, 2.5, 0.85));
      g.add(part(merged([...teeth, box(2.8, 0.3, 0.2).translate(0, 2.9, 0.85)]), iron));
    }
  }
  return g;
}

// The white keeps have a recessed plank deck with a raised coping.
function terrace(k: Kit, x: number, y: number, z: number, w: number, d: number) {
  k.add(LEDGE, box(w + 0.24, 0.18, d + 0.24).translate(x, y - 0.14, z));
  k.add(LIGHT, box(w + 0.32, 0.11, d + 0.32).translate(x, y - 0.04, z));
  const n = Math.ceil(w / 0.36);
  for (let i = 0; i < n; i++) {
    k.add(
      [0xf29561, 0xe8885a, 0xf7a36e][i % 3],
      box(w / n - 0.021, 0.12, d).translate(x + ((i + 0.5) * w) / n - w / 2, y + 0.06, z),
    );
  }
  for (const sign of [-1, 1]) {
    k.add(
      STONE,
      box(w + 0.31, 0.32, 0.18).translate(x, y + 0.15, z + sign * (d / 2 + 0.04)),
      box(0.18, 0.32, d).translate(x + sign * (w / 2 + 0.05), y + 0.15, z),
    );
    k.add(
      LIGHT,
      box(w + 0.4, 0.08, 0.25).translate(x, y + 0.34, z + sign * (d / 2 + 0.04)),
      box(0.25, 0.08, d).translate(x + sign * (w / 2 + 0.05), y + 0.34, z),
    );
  }
}

function gateTower(stone: boolean) {
  return shape('gate-' + stone, (k) => {
    const h = stone ? 5.18 : 4.34;
    k.add(FOOT, box(2.9, 0.35, 2.93).translate(0, 0.175, 0));
    k.add(STONE, box(2.71, h - 0.33, 2.73).translate(0, (h + 0.33) / 2, 0));
    for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const side = (g: THREE.BufferGeometry, x: number, y: number) => g.translate(x, y, 1.38).rotateY(turn);
      for (const x of [-1.16, 1.16]) {
        k.add(LIGHT, side(box(0.23, h - 0.4, 0.23), x, h / 2 + 0.2));
      }
      k.add(0x777d9b, side(box(0.22, 1.05, 0.04), 0, h - 1.2));
      k.add(LEDGE, side(box(0.45, 0.1, 0.23), 0, h - 1.75));
      if (stone) k.add(LIGHT, side(box(2.82, 0.2, 0.22), 0, 1.46));
    }
    terrace(k, 0, h, 0, 2.7, 2.7);
  });
}

function gateBridge(stone: boolean) {
  return shape('gate-arch-' + stone, (k) => {
    k.add(STONE, box(3.64, 0.81, 1.62).translate(0, BRIDGE - 0.4, 0));
    k.add(LEDGE, box(3.66, 0.16, 1.85).translate(0, BRIDGE - 0.09, 0));
    for (const s of [-1, 1]) {
      k.add(LEDGE, box(0.33, 3.2, 1.6).translate(s * 1.52, 1.6, 0));
      for (const i of [-1, 0, 1]) battlement(k, i, s * 0.74, BRIDGE, 0, 0.57, 0.34);
      for (let i = 0; i < 11; i++) {
        const angle = ((i - 5) * Math.PI) / 11;
        k.add(
          i === 5 ? LIGHT : STONE,
          box(0.386, i === 5 ? 0.54 : 0.39, 0.32)
            .translate(0, 1.4, 0)
            .rotateZ(angle)
            .translate(0, 1.61, s * 0.87),
        );
      }
    }
  });
}

/** Double doors of upright boards with iron bands. Boards fall off from the middle outwards. */
function doors(level: number, planks: number, iron: THREE.Material): THREE.Mesh[] {
  const boards: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const bands = level === 1 ? [0.45, 1.65] : [0.4, 1.1, 1.8];
  const thick = level === 1 ? 0.2 : 0.26;
  for (const slot of [0, 5, 1, 4, 2, 3].slice(0, planks)) {
    const x = (slot - 2.5) * 0.45;
    const board = box(0.43, 2.8, 0.26 + (slot % 2) * 0.06);
    // Every other board is mirrored, so they do not all have the same grain.
    if (slot % 2) {
      const uv = board.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
    }
    boards.push(board.translate(x, 1.4, 0));
    for (const y of bands) {
      metal.push(box(0.44, thick, 0.4).translate(x, y, 0));
      for (const z of [-0.2, 0.2]) metal.push(new THREE.OctahedronGeometry(0.09).translate(x, y, z));
    }
    // A ring to pull on each door.
    if (slot === 2 || slot === 3)
      for (const z of [-0.24, 0.24])
        metal.push(new THREE.TorusGeometry(0.13, 0.035, 5, 10).translate(x, level === 1 ? 1.1 : 1.45, z));
    if (level > 2 && slot !== 2 && slot !== 3)
      metal.push(new THREE.ConeGeometry(0.15, 0.55, 4).rotateX(Math.PI / 2).translate(x, 1.45, 0.4));
  }
  const wood = level === 3 ? boardMat('#929cab', '#bcc5d1', '#59616e') : boardMat('#804d35', '#bd8553', '#41291e');
  return [part(merged(boards), wood), part(merged(metal), iron)];
}

const painted = new Map<string, THREE.MeshLambertMaterial>();
/** A board with painted grain and worn edges, to sit next to the textured models. */
function boardMat(base: string, light: string, dark: string): THREE.MeshLambertMaterial {
  const old = painted.get(base);
  if (old) return old;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, 64, 256);
  const rand = mulberry32(31);
  for (let i = 0; i < 30; i++) {
    const x = rand() * 64,
      sway = (rand() - 0.5) * 12;
    c.globalAlpha = 0.15 + rand() * 0.25;
    c.strokeStyle = rand() < 0.5 ? light : dark;
    c.lineWidth = 1 + rand() * 4;
    c.beginPath();
    c.moveTo(x, -5);
    c.bezierCurveTo(x + sway, 80, x - sway, 170, x + sway / 2, 261);
    c.stroke();
  }
  const edge = (x: number, w: number, color: string, alpha: number) => {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, 0, w, 256);
  };
  edge(0, 5, dark, 0.8);
  edge(59, 5, dark, 0.8);
  edge(5, 5, light, 0.6);
  edge(54, 5, light, 0.35);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map });
  painted.set(base, m);
  return m;
}

function ivy(k: Kit, x: number, y: number, z: number, turn: number) {
  const rand = mulberry32(201);
  for (let j = 0; j < 5; j++) {
    const n = 3 + Math.floor(rand() * 7);
    for (let i = 0; i < n; i++) {
      const dy = i * 0.18;
      const leaf = new THREE.OctahedronGeometry(0.16 + rand() * 0.08)
        .scale(0.77, 1, 0.45)
        .rotateZ((rand() - 0.5) * 1.8)
        .translate(j * 0.225 + Math.sin(i + j) * 0.12, -dy, 0.12 + rand() * 0.07)
        .rotateY(turn)
        .translate(x, y, z);
      k.add(winter ? 0x96ac98 : [0x99ba43, 0xc6d75b, 0x809d3a][(j + i) % 3], leaf);
    }
  }
}

export function keepModel(): THREE.Object3D {
  return (
    fromFile('keep') ??
    shape('sun-keep', (k) => {
      k.add(FOOT, box(5.1, 0.46, 5.11).translate(0, 0.23, 0));
      k.add(STONE, box(4.8, 4.5, 4.8).translate(0, 2.57, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4;
        const face = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z).rotateY(a);
        for (const s of [-1, 1]) {
          k.add(LIGHT, face(box(0.29, 4.41, 0.24), s * 2.16, 2.62, 2.4));
          k.add(LEDGE, face(box(0.43, 0.32, 0.36), s * 2.16, 0.53, 2.4));
          if (i !== 0) windowArch(k, s * Math.cos(a), 1.26, -s * Math.sin(a), a, 2.4, 0.55, 1.32);
        }
        // Plank galleries wrap around the courtyard side of the keep.
        for (let j = 0; j < 13; j++) {
          k.add(j % 2 ? OAK : 0xe58b61, face(box(0.37, 0.15, 0.71), (j - 6) * 0.39, 0.41, 2.76));
        }
        k.add(LEDGE, face(box(4.91, 0.18, 0.21), 0, 4.14, 2.44));
      }
      terrace(k, 0, 4.84, 0, 4.8, 4.8);
      k.add(STONE, box(3.02, 2.68, 3.02).translate(0, 6.27, -0.28));
      terrace(k, 0, 7.62, -0.28, 3.09, 3.09);
      for (const x of [-1.45, 1.45])
        for (const z of [-1.45, 1.45]) {
          k.add(STONE, box(0.53, 0.67, 0.53).translate(x, 7.97, z - 0.28));
          k.add(LIGHT, box(0.61, 0.12, 0.61).translate(x, 8.32, z - 0.28));
        }
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4;
        for (const x of [-0.83, 0.83]) {
          const face = (g: THREE.BufferGeometry, y: number) => g.translate(x, y, 1.535).rotateY(a).translate(0, 0, -0.28);
          k.add(0x717894, face(box(0.36, 0.81, 0.07), 6.33));
          k.add(LIGHT, face(box(0.67, 0.12, 0.28), 5.91));
          k.add(STONE, face(box(0.68, 0.54, 0.37), 7.61));
        }
      }
      // Coral tiled hood and shadowed arch.
      k.add(
        0x6a474a,
        box(1.86, 1.89, 0.17).translate(0, 1.36, 2.47),
        cyl(0.93, 0.93, 0.17, 20)
          .rotateX(TAU / 4)
          .translate(0, 2.28, 2.47),
      );
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.19,
          h = 1.78 + Math.sqrt(0.86 ** 2 - x * x);
        k.add(0xa54d39, box(0.176, h, 0.12).translate(x, h / 2 + 0.46, 2.56));
      }
      for (const y of [0.94, 2]) k.add(IRON, box(1.7, 0.1, 0.11).translate(0, y, 2.64));
      for (const s of [-1, 1]) {
        k.add(LIGHT, box(0.34, 2.95, 0.39).translate(s * 1.13, 1.86, 2.6));
        for (let j = 0; j < 5; j++) {
          k.add(
            [0xd8524c, 0xe56859, 0xe97862][j % 3],
            box(1.72, 0.14, 0.32)
              .rotateZ(-s * 0.41)
              .translate(s * 0.76, 3.56, 2.53 + j * 0.29),
          );
        }
      }
      for (let i = 0; i < 6; i++)
        k.add(
          i % 2 ? OAK : 0xf6a374,
          box(2.04, 0.13, 0.285)
            .rotateX(0.249)
            .translate(0, 0.48 - i * 0.076, 3.19 + i * 0.28),
        );
      ivy(k, 1.25, 4.64, 2.43, 0);
      ivy(k, 2.43, 4.64, -0.21, TAU / 4);
      ivy(k, -2.43, 4.64, -1.68, -TAU / 4);
    })
  );
}
