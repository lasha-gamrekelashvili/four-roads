import * as THREE from 'three';
import { footingY, roadY } from './grade.ts';
import { SITES, siteAt, spanAt, TILE, WALL_H } from './map.ts';
import type { GatePlot } from './gate-plots.ts';
import { directions } from './world.ts';
import type { Sim } from './sim.ts';

type State = 'nearby' | 'hover' | 'selected' | 'blocked';

// A soft painted rim, projected onto the actual terrace. All four hints share one texture.
function decal(state: State, round = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const c = canvas.getContext('2d')!;
  const nearby = state === 'nearby';
  const colors = {
    nearby: ['#fff9d509', '#fff9d28c'],
    hover: ['#ffec9b46', '#fffbd8'],
    selected: ['#ffca4e45', '#ffdf72'],
    blocked: ['#fd754738', '#ff9976'],
  };
  const [fill, rim] = colors[state];
  c.beginPath();
  if (round) c.arc(96, 96, 85, 0, Math.PI * 2);
  else c.roundRect(9, 9, 174, 174, 22);
  c.fillStyle = fill;
  c.fill();
  // A narrow ochre edge keeps the light rim legible over grass and snow.
  c.strokeStyle = nearby ? '#7862324d' : '#855122aa';
  c.lineWidth = nearby ? 6 : state === 'selected' ? 15 : 11;
  c.stroke();
  c.strokeStyle = rim;
  c.lineWidth = nearby ? 3 : state === 'selected' ? 8 : 6;
  c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const plane = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
function marker(map: THREE.Texture) {
  const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}

export class SiteFocus {
  readonly root = new THREE.Group();
  private maps = {
    hover: [decal('hover'), decal('hover', true)],
    selected: [decal('selected'), decal('selected', true)],
    blocked: [decal('blocked'), decal('blocked', true)],
  };
  private active = marker(this.maps.hover[0]);
  private road = marker(this.maps.hover[0]);
  private roadIndex = -1;
  private hint = decal('nearby');
  private nearby = directions.map(() => marker(this.hint));
  private last = '';

  constructor() {
    this.road.geometry = new THREE.PlaneGeometry(TILE, TILE, 2, 8).rotateX(-Math.PI / 2);
    this.root.add(this.road, this.active, ...this.nearby);
  }

  // A ground decal is occluded by the soldiers' boots, even during a clash.
  // Follow each half of the slope separately where the road changes grade.
  showRoad(plot: GatePlot | null, state: Exclude<State,'nearby'>) {
    this.road.visible = !!plot;
    if (!plot) return;
    this.road.material.map = this.maps[state][0];
    if (plot.index === this.roadIndex) return;
    this.roadIndex = plot.index;
    const x = Math.round(plot.x / TILE) * TILE, z = Math.round(plot.z / TILE) * TILE;
    const dx = Math.round(Math.sin(plot.turn)), dz = Math.round(Math.cos(plot.turn));
    const width = spanAt(x,z) ? .69 : .94;
    this.road.position.set(x,0,z);
    this.road.rotation.y = plot.turn;
    this.road.scale.x = width;
    const pos = this.road.geometry.getAttribute('position');
    const height = (s: number) => roadY(x + dx * s, z + dz * s);
    for (let i = 0; i < pos.count; i++) {
      const s = pos.getZ(i);
      const top = Math.max(height(s), height(Math.max(-1.49,s-.375)), height(Math.min(1.49,s+.375)));
      pos.setY(i, top + .105);
    }
    pos.needsUpdate = true;
    this.road.geometry.computeBoundingSphere();
  }

  show(sim: Sim, site: number | null, state: Exclude<State, 'nearby'>) {
    const key = [site, state, sim.phase, sim.realm?.revision, sim.towers.length].join('/');
    if (this.last === key) return;
    this.last = key;
    for (const tile of this.nearby) tile.visible = false;
    const mesh = this.active;
    mesh.visible = site !== null;
    if (site === null) return;
    const { x, z, kind, out } = SITES[site];
    const corner = kind === 'corner', wall = kind === 'wall';
    const tower = sim.towerAt(site), occupied = tower || sim.realm?.at(site);
    mesh.material.map = this.maps[state][Number(corner || (!!tower && !wall))];
    mesh.rotation.y = wall ? out : 0;
    // Leave a visible rim beyond the eaves and around a mounted tower's plinth.
    const size = corner ? 3.6 : occupied ? 3.32 : TILE;
    mesh.scale.set(wall ? 2.68 : size, 1, wall ? 1.87 : size);
    mesh.position.set(x, footingY(x, z) + (wall || corner ? WALL_H + .09 : occupied ? .135 : .065), z);
    if (wall) mesh.translateZ(-.12);

    if (sim.phase !== 'build' || kind !== 'ground' || occupied || state !== 'hover') return;
    directions.forEach(([dx, dz], j) => {
      const i = siteAt(x + dx * TILE, z + dz * TILE);
      if (i === null || SITES[i].kind !== 'ground' || sim.towerAt(i) || sim.realm?.reserved(i)) return;
      const tile = this.nearby[j], s = SITES[i];
      tile.visible = true;
      tile.scale.set(TILE, 1, TILE);
      tile.position.set(s.x, footingY(s.x, s.z) + .055, s.z);
    });
  }
}
