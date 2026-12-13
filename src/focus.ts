import {footingY} from './relief.ts';
import * as THREE from 'three';
import { SITES, WALL_H } from './map.ts';
import type { Pick } from './view.ts';

// Surface decals share the depth buffer with the castle. Raised posts,
// battlements and built towers naturally occlude the markings behind them.
function decal(round: boolean, selected: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.translate(128, 128);
  const color = selected ? '#ffcf61' : '#75ffdf';
  c.beginPath();
  if (round) c.arc(0, 0, 108, 0, Math.PI * 2);
  else c.roundRect(-112, -112, 224, 224, 9);
  c.fillStyle = selected ? '#ffb34024' : '#50ffdc1d';
  c.fill();
  c.strokeStyle = '#07172da0';
  c.lineWidth = 5;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.stroke();
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.beginPath();
    if (round) c.arc(0, 0, 109, -0.52, 0.52);
    else {
      c.moveTo(-110, -55);
      c.lineTo(-110, -97);
      c.lineTo(-97, -110);
      c.lineTo(-55, -110);
    }
    c.strokeStyle = '#0c2337';
    c.lineWidth = 19;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = 11;
    c.stroke();
    c.fillStyle = '#fff6d9';
    c.beginPath();
    c.moveTo(0, -124);
    c.lineTo(9, -110);
    c.lineTo(0, -96);
    c.lineTo(-9, -110);
    c.closePath();
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export class SiteFocus {
  private square: THREE.CanvasTexture;
  private round: THREE.CanvasTexture;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(selected: boolean) {
    this.square = decal(false, selected);
    this.round = decal(true, selected);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: this.square, transparent: true, depthWrite: false }));
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  show(p: Pick | null) {
    const mesh = this.mesh;
    mesh.visible = p?.kind === 'site';
    if (p?.kind !== 'site') return;
    const s = SITES[p.i];
    const corner = s.kind === 'corner', wall = s.kind === 'wall';
    mesh.material.map = corner ? this.round : this.square;
    mesh.rotation.y = wall ? s.out : 0;
    mesh.scale.set(corner ? 3.5 : wall ? 2.44 : 3, 1, corner ? 3.5 : wall ? 1.64 : 3);
    mesh.position.set(s.x, footingY(s.x,s.z)+(corner ? WALL_H + 0.085 : wall ? WALL_H + 0.045 : 0.055), s.z);
    if (wall) mesh.translateZ(-0.12);
  }
}
