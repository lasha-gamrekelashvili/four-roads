import {campaign} from './world.ts';
import {Council} from './council.ts';
import {restoreGame} from './campaign.ts';
import art from './assets/island.webp';
import logo from './assets/island-logo.webp';
import { loadTerrain } from './landscape.ts';
import { loadPaint } from './materials.ts';
import { Sound } from './sound.ts';
import './style.css';
import './kingdom.css';
import './guidance.css';
import './interface.css';
import './mobile.css';
import './game-menus.css';
import './tower-menu.css';
import './council.css';
import './council-build.css';
import './council-people.css';
import { BoardTouch } from './touch.ts';
import { loadAssets } from './assets.ts';
import { Sim } from './sim.ts';
import { Ui } from './ui.ts';
import { View, samePick } from './view.ts';

const STEP = 1 / 60;
const EDGE = 32;
const PAN_SPEED = 33;

const meter = document.querySelector<HTMLElement>('#loading .channel')!;
const message = document.getElementById('load-status')!;
function progress(value:number, status?:string) {
  meter.style.setProperty('--loaded', value + '%');
  meter.setAttribute('aria-valuenow', String(value));
  if(status) message.textContent = status;
}
function picture(url:string) {
  const img = new Image();
  img.src = url;
  return img.decode();
}
// Yield before the two synchronous 3D setup steps so the browser can paint progress.
const paintFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
progress(10);
let ready = 0;
await Promise.all([loadAssets(), loadPaint(), loadTerrain(), picture(art), picture(logo)]
  .map(task => task.then(() => progress(10 + 11 * ++ready))));
progress(65, 'Building the island...');
await paintFrame();

const canvas = document.getElementById('world') as HTMLCanvasElement;
const view = new View(canvas, document.getElementById('overlay') as HTMLCanvasElement);
progress(88, 'Opening the gates...');
await paintFrame();
const sim = new Sim(crypto.getRandomValues(new Uint32Array(1))[0]);
restoreGame(sim);
let ended = false;

const sound = new Sound(document.getElementById('sound') as HTMLButtonElement);
const ui = new Ui(view, {
  fullscreen: () => {
    if (!document.fullscreenEnabled) return;
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => ui.toast('Full screen unavailable'));
  },
});
ui.attach(sim);
const council=campaign?new Council(sim,view,ui):null;
if(campaign){
  view.intro=false;
  addEventListener('pointerdown',()=>sound.begin(),{once:true});
}

// ---------------------------------------------------------------- input

// Back/forward navigation can restore a title or a game from before a defeat.
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

const keys = new Set<string>();
const mouse = { x: 0, y: 0, inside: false, overUi: false, onMap: false };
let drag: { x: number; y: number; rotate: boolean } | null = null;
let press: { x: number; y: number } | null = null;

const fingers = new BoardTouch();
function cancelPointer() { drag = null; press = null; fingers.clear(); }
addEventListener('resize', () => { cancelPointer(); view.resize(); });
function selectAt(x:number, y:number, touch=false) {
  const pick = view.pick(x, y);
  if (!council?.click(pick,x,y,touch)) ui.select(samePick(pick,ui.hl.selected) ? null : pick);
}
function orbit(dx:number) { view.turn(dx * Math.PI / Math.max(360, innerWidth * .48)); }
addEventListener('blur', () => { keys.clear(); cancelPointer(); });
function release(e: PointerEvent) {
  if (e.pointerType === 'touch') fingers.end(e.pointerId, e.clientX, e.clientY);
  else cancelPointer();
}
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);
document.addEventListener('mouseleave', () => { mouse.inside = false; });
addEventListener('contextmenu', e => e.preventDefault());

addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') {
    const gesture = fingers.move(e.pointerId, e.clientX, e.clientY);
    if (gesture?.before) view.pinch(gesture.before,gesture.after);
    else if (gesture?.turn) orbit(gesture.turn);
    return;
  }
  if (!e.isPrimary) return;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.inside = true;
  mouse.overUi = !!(e.target as HTMLElement).closest?.('.ui');
  // A tap still selects a tile. Only commit to an orbit once the pointer
  // leaves the click tolerance, even when the gesture ends where it started.
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 8) {
    drag = { ...press, rotate: true };
    press = null;
  }
  if (drag) {
    const dx = drag.x - e.clientX;
    if (drag.rotate) {
      orbit(dx);
    } else {
      const u = view.unitsPerPixel;
      view.pan(dx * u, (drag.y - e.clientY) * u);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  mouse.onMap = e.target === canvas;
});

addEventListener('pointerdown', e => { if(e.target !== canvas) view.skipOpening(); }, true);
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') {
    mouse.inside = false;
    canvas.setPointerCapture(e.pointerId);
    fingers.begin(e.pointerId, e.clientX, e.clientY,view.skipOpening());
    return;
  }
  if (!e.isPrimary) return;
  const skipped = view.skipOpening();
  const rotate = e.button === 1 || (e.button === 0 && e.shiftKey);
  canvas.setPointerCapture(e.pointerId);
  // A click can dismiss the opening without selecting a tile. A drag still turns.
  if (e.button === 0 && !rotate && !skipped) press = { x: e.clientX, y: e.clientY };
  else {
    e.preventDefault();
    drag = { x: e.clientX, y: e.clientY, rotate: rotate || e.button === 0 };
  }
});
addEventListener('pointerup', e => {
  if (e.pointerType === 'touch') {
    if (fingers.end(e.pointerId, e.clientX, e.clientY)) selectAt(e.clientX,e.clientY,true);
    return;
  }
  if (!e.isPrimary) return;
  if (press && e.button === 0 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) {
    selectAt(e.clientX,e.clientY);
  }
  press = null;
  drag = null;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  view.zoom(Math.exp(e.deltaY * 0.001));
}, { passive: false });

// A clicked button keeps focus, and Space would press it again instead of moving the view.
addEventListener('click', e => { if (e.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });

addEventListener('keydown', e => {
  if(document.querySelector('dialog[open]'))return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if(k===' ' && (e.target as HTMLElement).closest('button'))return;
  keys.add(k);
  if (!campaign || ended || e.repeat) return;
  view.skipOpening();
  if (k === ' ') { e.preventDefault(); view.home(); }
  else if (k === 'q' || k === 'e') view.stepTurn(k === 'q' ? -1 : 1);
  else if (k === 'escape'){council?.cancel();ui.select(null);}
  else if (k === 'p') ui.togglePause();
  else if (k === 'f') document.getElementById('full')!.click();
  else if (k === 'u') ui.upgradeSelected();
  else if (k === 'r') ui.repairAll();
  else if (k >= '1' && k <= '9') ui.digit(Number(k));
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

function panFromInput(dt: number): void {
  let dx = 0, dz = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx--;
  if (keys.has('d') || keys.has('arrowright')) dx++;
  if (keys.has('w') || keys.has('arrowup')) dz--;
  if (keys.has('s') || keys.has('arrowdown')) dz++;
  if (mouse.inside && !mouse.overUi && !press && !drag && campaign && !ended) {
    const ramp = (distance: number) => Math.max(0, 1 - distance / EDGE) ** 2;
    dx += ramp(innerWidth - mouse.x) - ramp(mouse.x);
    dz += ramp(innerHeight - mouse.y) - ramp(mouse.y);
  }
  if (dx || dz) {
    const n = Math.max(1, Math.hypot(dx, dz));
    const s = (PAN_SPEED * dt * view.goal.dist) / 42 / n;
    view.pan(dx * s, dz * s);
  }
}

// ---------------------------------------------------------------- loop

let last = performance.now();
let bank = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (campaign && !ended) panFromInput(dt);
  view.moveCamera(dt);
  // Checked every frame, because the map can move under a still mouse.
  const pointer = fingers.pending ?? (mouse.inside && mouse.onMap && !drag ? mouse : null);
  ui.hl.hover = pointer ? view.pick(pointer.x,pointer.y) : null;
  canvas.style.cursor = drag ? 'grabbing' : ui.hl.hover ? 'pointer' : 'default';

  const running = campaign && !ended && !ui.paused;
  const simDt = running ? dt * ui.speed : 0;
  bank += simDt;
  while (bank >= STEP) {
    sim.step(STEP);
    bank -= STEP;
  }
  council?.preview(ui.hl.hover);
  view.render(sim, dt, simDt, ui.hl);
  if (campaign) ui.update();
  council?.update(now);
  sound.update(sim);
  sim.events.length = 0;
  if (!ended && (sim.phase === 'won' || sim.phase === 'lost')) {
    ended = true;
    ui.select(null);
    ui.showEnd();
  }
  if (campaign) requestAnimationFrame(frame);
}
// The title screen only needs one frame behind the painting.
frame(last);
progress(100);

// Lets you poke at a running game from the browser console while developing.
if (import.meta.env.DEV) {
  Object.assign(window, { game: { get sim() { return sim; }, view, ui } });
}
