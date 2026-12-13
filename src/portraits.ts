// A tiny studio for the illustrated menus. Use the same models, materials and
// renderer as the board. Each view is photographed once, even across UI redraws.
import * as T from 'three';
import { towerModel } from './models.ts';
import { gateModel, PLANKS, stoneWallModel, palisadeModel } from './castle.ts';
import { skiff } from './harbor.ts';
import { hall, workshop, walker } from './village.ts';
import { enemyGeometry } from './raiders.ts';
import { ENEMIES, type EnemyId, type TowerId } from './config.ts';

type Subject = TowerId | EnemyId | 'gate' | 'keep' | 'ship' | 'worker' | 'craft';
const ready = new Set<string>();
let photograph: (id: Subject, level: number, kind: number) => string;

export function portraitRenderer(renderer: T.WebGLRenderer) {
  const size = 128;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 200);
  const sun = new T.DirectionalLight(0xfff0d5, 2.68);
  sun.position.set(-5, 8, 4);
  scene.add(sun, new T.HemisphereLight(0xf6f5ff, 0xe0bdd7, 1.64));
  const target = new T.WebGLRenderTarget(size, size, { colorSpace: T.SRGBColorSpace, samples: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const frame = ctx.createImageData(size, size);
  const pixels = new Uint8Array(frame.data.length);
  const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  photograph = (id, level, kind) => {
    const foe = id in ENEMIES ? enemyGeometry(id as EnemyId) : null;
    const model = foe
      ? new T.Mesh(foe, material)
      : id === 'worker'
      ? walker(0)
      : id === 'ship'
      ? skiff()
      : id === 'keep'
      ? hall(level)
      : id === 'gate'
      ? gateModel({ level, planks: PLANKS, broken: false, dropped: false, fitting: null })
      : id === 'craft'
      ? kind === 4
        ? level > 1
          ? stoneWallModel(0)
          : palisadeModel(0)
        : workshop(kind, level)
      : towerModel(id as TowerId, level, ['archers', 'spikes', 'masons'].includes(id)).root;
    if (id === 'worker') {
      model.children[1].position.y = model.children[2].position.y = 0.3;
      model.children[3].visible = false;
    }
    scene.add(model);
    const prev = renderer.getRenderTarget(),
      color = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha();
    try {
      camera.position.set(id === 'ship' ? -8 : 4, foe ? 2.4 : 4.8, 8).multiplyScalar(5);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      // Measure the projected vertices so flags and tall spires fit the same frame.
      const bounds = new T.Box3(),
        p = new T.Vector3(),
        mv = new T.Matrix4();
      model.updateMatrixWorld();
      model.traverseVisible((node) => {
        if (!(node instanceof T.Mesh)) return;
        const pos = node.geometry.attributes.position;
        mv.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld);
        for (let i = 0; i < pos.count; i++) bounds.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(mv));
      });
      const center = bounds.getCenter(new T.Vector3()),
        span = bounds.getSize(new T.Vector3());
      const half = Math.max(span.x, span.y) * 0.53;
      camera.left = center.x - half;
      camera.right = center.x + half;
      camera.top = center.y + half;
      camera.bottom = center.y - half;
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      const stride = size * 4;
      for (let y = 0; y < size; y++) frame.data.set(pixels.subarray(y * stride, (y + 1) * stride), (size - 1 - y) * stride);
      ctx.putImageData(frame, 0, 0);
      return canvas.toDataURL();
    } finally {
      renderer.setRenderTarget(prev);
      renderer.setClearColor(color, alpha);
      scene.remove(model);
      foe?.dispose();
    }
  };
}

export function portrait(id: Subject, level = 1, kind = 0) {
  const key = '--figure-' + id + '-' + level + '-' + kind;
  if (!ready.has(key) && photograph) {
    document.documentElement.style.setProperty(key, 'url("' + photograph(id, level, kind) + '")');
    ready.add(key);
  }
  return '<span class="figure" aria-hidden="true" style="--picture:var(' + key + ')"></span>';
}
