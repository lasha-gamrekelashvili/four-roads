import * as T from 'three';
import { shape, cyl, box } from './kit.ts';
import { SITES } from './map.ts';
import { footingY } from './grade.ts';
import { CUT_WAVES, REGROW_WAVES, type Structure } from './realm.ts';

const smooth = T.MathUtils.smootherstep;
export const stroke = (time: number) => {
  const t = time % 1.16;
  return smooth(t, .35, .56) - smooth(t, .69, 1.14);
};

// Keep the tree and the crew on the same clock for the fall itself.
// Work before and after the fall loops independently of the spawn schedule.
export function felling(yard: Structure, progress: number) {
  return yard.workers && yard.logging?.elapsed === CUT_WAVES - 1 ? smooth(progress, .77, .93) : 0;
}

export function treeBase(site: number, planted = false) {
  const { x, z } = SITES[site];
  return { x: x + (planted ? 1.25 : 0), y: footingY(x,z), z: z + (planted ? .46 : 0) };
}

// Each live pine keeps its original mesh. Rotate around the base of the
// trunk, then leave a cut face and grow back in stages at harvest boundaries.
export function forestPlot(site: number, pine: T.Mesh, age: number, yard?: Structure) {
  const root = new T.Group();
  const base = treeBase(site, yard?.site === site);
  root.position.set(base.x, base.y, base.z);
  const pivot = new T.Group();
  pivot.add(pine);
  const stump = shape('pine-stump', k => {
    k.add(0x81492b, cyl(.22,.28,.35,8).translate(0,.18,0));
    k.add(0xffd18d, cyl(.2,.2,.025,8).translate(0,.367,0));
    k.add(0xc17b46, cyl(.104,.104,.03,8).translate(0,.369,0));
  });
  const notch = shape('pine-notch', k => {
    k.add(0xffc574, cyl(.143,.183,.061,7).translate(0,.37,0));
  });
  notch.visible = false;
  const pile = shape('fresh-cut', k => {
    for (const [x,y] of [[-.17,.18],[.17,.18],[0,.45]]) {
      k.add(0xa56038, cyl(.155,.155,1.28,8).rotateX(Math.PI/2).translate(x,y,-.76));
      k.add(0xffd89a, cyl(.13,.13,.032,8).rotateX(Math.PI/2).translate(x,y,-.11));
    }
  });
  const chips = shape('wood-chips', k => {
    for (let j=0; j<6; j++) k.add(0xf8c070,
      box(.13,.053,.08).rotateY(j).translate(.47*Math.sin(j), .04, .44*Math.cos(j)));
  });
  root.add(pivot,stump,pile,chips,notch);
  const job = yard?.logging;
  const scale = pine.scale.x;
  const growth = job?.plantedAge ?? age;
  if (growth >= 0) {
    stump.visible = age === 0;
    pivot.visible = !stump.visible;
    pivot.scale.setScalar(.15 + .85 * growth / REGROW_WAVES);
    pile.visible = chips.visible = false;
  }
  const update = (time: number, progress: number) => {
    if (!job || !yard || growth >= 0) return;
    // Leave a bundle beside the stump until the perk is chosen.
    const t = felling(yard, progress);
    const fall = smooth(t, .07, .74);
    notch.visible = job.elapsed > 0 && t < .25;
    notch.scale.set(scale, job.elapsed, scale);
    const knock = yard.workers && time && !fall ? stroke(time) : 0;
    pivot.visible = t < 1;
    pivot.rotation.x = -1.52 * fall - knock * .031;
    pivot.rotation.z = fall * .72 + knock * .021;
    pivot.scale.setScalar(1 - smooth(t, .67, 1));
    stump.visible = t > .25;
    stump.scale.setScalar(Math.max(.72, scale));
    chips.visible = job.elapsed > 0 || t > 0;
    chips.scale.setScalar(.85 + .24 * job.elapsed);
    pile.visible = t > .69;
    pile.scale.setScalar(smooth(t, .69, .97));
  };
  return { site, root, update, yard };
}
export type ForestPlot = ReturnType<typeof forestPlot>;
