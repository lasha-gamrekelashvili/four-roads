// Real 3D models. Put a .glb file in src/assets and the game uses it in place of the
// grey-box shape with the same name. Anything without a file keeps its grey-box shape.
//
//   arrow.glb       the Arrow tower, without its crossbow
//   arrow-top.glb   the crossbow, which turns to aim
//   keep.glb        the castle in the middle
//   wall-wood.glb   one wall tile with nothing on it yet
//   wall-stone.glb  one wall tile that has been built on
//   corner.glb      the round corner of the wall
//   gatehouse.glb   one of the two towers beside each gate

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TILE, WALL_H } from './map.ts';

interface Turn {
  /** Turns the model so that its front faces +z, in quarter turns. */
  quarters?: number;
}
/** Scaled evenly until it just fits in this much room, in world units. A tile is 3 wide. */
interface Inside extends Turn {
  wide: number;
  tall: number;
  /** Makes a model that came out too thin this many times wider. */
  fatter?: number;
}
/** Stretched to exactly this footprint, with its walkway at exactly this height, so pieces join up. */
interface Exact extends Turn { x: number; z: number; deck: number }
type Fit = Inside | Exact;

const FITS: Record<string, Fit> = {
  'arrow': { wide: 2.5, tall: 3.6 },
  'arrow-top': { wide: 2.7, tall: 1.8, quarters: 1 },
  'keep': { wide: 7.4, tall: 7.4 },
  // A hair wider than a tile, so no gap shows between neighbours.
  'wall-wood': { x: TILE + 0.04, z: 2.6, deck: WALL_H },
  'wall-stone': { x: TILE + 0.04, z: 2.7, deck: WALL_H },
  'corner': { x: 4.4, z: 4.4, deck: WALL_H },
  'gatehouse': { wide: 2.4, tall: 6.2, fatter: 1.3 },
};

export interface Asset {
  /** Stands on y = 0, centred on its foot, and already the right size. */
  model: THREE.Object3D;
  height: number;
  /** Height of the surface in the middle, where a turning part can stand. Battlements are higher. */
  deck: number;
}

const urls = import.meta.glob<string>('./assets/*.glb', { eager: true, query: '?url', import: 'default' });
const loaded = new Map<string, Asset>();

/** Loads every model file. A broken file is reported and skipped, so the game still starts. */
export async function loadAssets(): Promise<void> {
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(urls).map(async ([path, url]) => {
    const name = path.slice('./assets/'.length, -'.glb'.length);
    const fit = FITS[name];
    if (!fit) return console.warn(`No size is set for ${name}.glb in src/assets.ts, so it is not used`);
    try {
      loaded.set(name, prepare((await loader.loadAsync(url)).scene, fit));
    } catch (e) {
      console.error(`Could not load ${name}.glb`, e);
    }
  }));
}

/** Sends every model to the graphics card now, so the first tower of its kind does not make the game stutter. */
export function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const all = new THREE.Group();
  for (const a of loaded.values()) all.add(a.model.clone());
  all.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.frustumCulled = false;
    for (const m of [o.material].flat()) if (m.map) renderer.initTexture(m.map);
  });
  scene.add(all);
  renderer.render(scene, camera);
  scene.remove(all);
}

/** A fresh copy of a model, or null if there is no file for it. Copies share their shape and texture. */
export function asset(name: string): Asset | null {
  const a = loaded.get(name);
  return a ? { ...a, model: a.model.clone() } : null;
}

/** Generated models come in any size and position, so bring them all to the same footing. */
function prepare(scene: THREE.Object3D, fit: Fit): Asset {
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    // The same simple lighting as everything else on the map.
    const plain = (m: THREE.Material) => {
      const s = m as THREE.MeshStandardMaterial;
      // Keeps textures sharp on surfaces seen at a slant.
      if (s.map) s.map.anisotropy = 4;
      return new THREE.MeshLambertMaterial({ map: s.map ?? null, color: s.color, vertexColors: s.vertexColors, flatShading: s.flatShading });
    };
    o.material = Array.isArray(o.material) ? o.material.map(plain) : plain(o.material);
  });
  const turned = new THREE.Group();
  turned.add(scene);
  turned.rotation.y = ((fit.quarters ?? 0) * Math.PI) / 2;
  const from = new THREE.Box3().setFromObject(turned);
  const size = from.getSize(new THREE.Vector3());
  // Pieces that join up are lined up by their ends, and everything else by where it stands.
  const mid = 'deck' in fit ? from.getCenter(new THREE.Vector3()) : footCentre(turned, from.min.y + size.y * 0.08);
  turned.position.set(-mid.x, -from.min.y, -mid.z);
  const model = new THREE.Group();
  model.add(turned);
  const outer = new THREE.Group();
  outer.add(model);
  outer.updateMatrixWorld(true);
  const down = new THREE.Raycaster(new THREE.Vector3(0, size.y + 1, 0), new THREE.Vector3(0, -1, 0));
  const deck = down.intersectObject(outer)[0]?.point.y ?? size.y;
  if ('deck' in fit) model.scale.set(fit.x / size.x, fit.deck / deck, fit.z / size.z);
  else {
    const f = fit.fatter ?? 1;
    const k = Math.min(fit.wide / (Math.max(size.x, size.z) * f), fit.tall / size.y);
    model.scale.set(k * f, k, k * f);
  }
  return { model: outer, height: size.y * model.scale.y, deck: deck * model.scale.y };
}

/** Middle of everything below a height. A crossbow has to turn around its post, not around its widest parts. */
function footCentre(root: THREE.Object3D, below: number): THREE.Vector3 {
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (p.y <= below) box.expandByPoint(p);
    }
  });
  return box.getCenter(p);
}
