import * as THREE from 'three';
import atlasUrl from './assets/kingdom.webp';

// Top row: masonry and glazed tile. Bottom row: oak and hammered steel.
export type Surface = 'stone' | 'tile' | 'oak' | 'steel';
export const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export async function loadPaint() {
  try {
    const atlas = await new THREE.TextureLoader().loadAsync(atlasUrl);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    paint.map = atlas;
    paint.needsUpdate = true;
  } catch {
    console.warn('Kingdom texture unavailable. Using solid model colours.');
  }
}

// Negative U leaves details such as windows and gilding unpainted. Keep
// everything in one material so the merged models still take one draw each.
paint.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '');
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    #ifdef USE_MAP
      vec3 texel = texture2D(map, vMapUv).rgb;
      if (vMapUv.x < -1.5) {
        totalEmissiveRadiance += diffuseColor.rgb;
        diffuseColor.rgb *= .16;
      }
      if (vMapUv.x >= 0.0) {
        bool right = vMapUv.x > 0.5;
        bool top = vMapUv.y > 0.5;
        float weight = top ? (right ? 0.65 : 0.56) : (right ? 0.48 : 0.40);
        diffuseColor.rgb = mix(diffuseColor.rgb, texel * (0.42 + diffuseColor.rgb), weight);
      }
    #endif
  `);
};

export function mapSurface(g: THREE.BufferGeometry, source: THREE.BufferGeometry, surface?: Surface) {
  const uv = g.getAttribute('uv');
  if (!surface) {
    for (let i = 0; i < uv.count; i++) uv.setXY(i, -1, 0);
    return;
  }
  const x = surface === 'tile' || surface === 'steel' ? 0.5 : 0;
  const y = surface === 'stone' || surface === 'tile' ? 0.5 : 0;
  const drum = source instanceof THREE.CylinderGeometry ? source.parameters : null;
  const block = source instanceof THREE.BoxGeometry ? source.parameters : null;
  const height = drum?.height ?? block?.height ?? 1;
  const upright = drum || (block && block.height > block.width);
  const pos = g.getAttribute('position');
  // Pick a board by position, so adjacent logs do not repeat the same knots.
  const board = Math.abs(Math.round(pos.getX(0) * 13 + pos.getZ(0) * 17)) % 6;
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i), v = uv.getY(i);
    const side = drum && i < 6 * drum.radialSegments;
    if (surface === 'tile' && side) {
      // Each sloped face gets a course of shingles, tapering toward the peak.
      const face = Math.floor(i / 6);
      const across = u * drum.radialSegments - face;
      const taper = THREE.MathUtils.lerp(1, drum.radiusTop / drum.radiusBottom, v);
      u = 0.5 + (across - 0.5) * taper * Math.min(1, drum.radiusBottom * 0.58);
      v = 0.04 + v * 0.28;
    } else if (surface === 'oak') {
      if (upright) [u, v] = [v, u];
      if (drum || (block && Math.min(block.width, block.height) < 0.55)) {
        v = (board + 0.1 + v * 0.8) / 6;
      }
    } else if (surface === 'stone') {
      if (side) {
        const repeats = drum.radiusBottom > 1.4 ? 4 : 2;
        u = u * repeats - Math.floor(Math.floor(i / 6) * repeats / drum.radialSegments);
      }
      if (side || block) v *= Math.min(1, height / 3);
    }
    // Inset the samples to keep neighbouring swatches out of the mipmaps.
    uv.setXY(i, x + 0.012 + THREE.MathUtils.clamp(u, 0, 1) * 0.476,
      y + 0.012 + THREE.MathUtils.clamp(v, 0, 1) * 0.476);
  }
}
