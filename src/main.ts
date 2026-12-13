import './style.css';
import { loadAssets } from './assets.ts';
import { Sim } from './sim.ts';
import { Ui } from './ui.ts';
import { View, samePick } from './view.ts';

const STEP = 1 / 60;
const EDGE = 22;
const PAN_SPEED = 42;

await loadAssets();

const canvas = document.getElementById('world') as HTMLCanvasElement;
const view = new View(canvas, document.getElementById('overlay') as HTMLCanvasElement);
document.getElementById('loading')?.remove();
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

let sim = new Sim(newSeed());
let started = false;
let ended = false;

const ui = new Ui(view, {
  begin: () => { started = true; },
  restart: () => {
    sim = new Sim(newSeed());
    view.reset();
    view.home();
    ui.attach(sim);
    ended = false;
  },
  fullscreen: () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  },
});
ui.attach(sim);

// ---------------------------------------------------------------- input

const keys = new Set<string>();
const mouse = { x: 0, y: 0, inside: false, overUi: false, onMap: false };
let drag: { x: number; y: number } | null = null;
let press: { x: number; y: number } | null = null;

addEventListener('resize', () => view.resize());
addEventListener('blur', () => { keys.clear(); drag = null; });
document.addEventListener('mouseleave', () => { mouse.inside = false; });
addEventListener('contextmenu', e => e.preventDefault());

addEventListener('pointermove', e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.inside = true;
  mouse.overUi = !!(e.target as HTMLElement).closest?.('.ui');
  if (drag) {
    const u = view.unitsPerPixel;
    view.pan((drag.x - e.clientX) * u, ((drag.y - e.clientY) * u) / Math.sin((55 * Math.PI) / 180));
    drag = { x: e.clientX, y: e.clientY };
  }
  mouse.onMap = e.target === canvas;
});

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  if (e.button === 0) press = { x: e.clientX, y: e.clientY };
  else drag = { x: e.clientX, y: e.clientY };
});
addEventListener('pointerup', e => {
  if (press && e.button === 0 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) {
    const p = view.pick(e.clientX, e.clientY);
    ui.select(samePick(p, ui.hl.selected) ? null : p);
  }
  press = null;
  drag = null;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  view.zoom(Math.exp(e.deltaY * 0.001));
}, { passive: false });

// A clicked button keeps focus, and Space would press it again instead of moving the view.
addEventListener('click', e => { if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur(); });

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (!started || ended || e.repeat) return;
  if (k === ' ') { e.preventDefault(); view.home(); }
  else if (k === 'escape') ui.select(null);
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
  if (mouse.inside && !mouse.overUi && !drag && started && !ended) {
    if (mouse.x < EDGE) dx--;
    if (mouse.x > innerWidth - EDGE) dx++;
    if (mouse.y < EDGE) dz--;
    if (mouse.y > innerHeight - EDGE) dz++;
  }
  if (dx || dz) {
    const n = Math.hypot(dx, dz);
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
  panFromInput(dt);
  // Checked every frame, because the map can move under a still mouse.
  ui.hl.hover = mouse.inside && mouse.onMap && !drag ? view.pick(mouse.x, mouse.y) : null;
  canvas.style.cursor = drag ? 'grabbing' : ui.hl.hover ? 'pointer' : 'default';

  const running = started && !ended && !ui.paused;
  const simDt = running ? dt * ui.speed : 0;
  bank += simDt;
  while (bank >= STEP) {
    sim.step(STEP);
    bank -= STEP;
  }
  view.render(sim, dt, simDt, ui.hl);
  ui.update();
  sim.events.length = 0;
  if (!ended && (sim.phase === 'won' || sim.phase === 'lost')) {
    ended = true;
    ui.select(null);
    ui.showEnd();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Lets you poke at a running game from the browser console while developing.
if (import.meta.env.DEV) {
  Object.assign(window, { game: { get sim() { return sim; }, view, ui } });
}
