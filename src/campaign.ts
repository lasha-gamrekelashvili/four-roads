import { mark } from './marks.ts';
import { portrait } from './portraits.ts';
import { realmName, campaign } from './world.ts';
import type { Sim } from './sim.ts';
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const key = 'fourRoads.v7.';
const here = new URLSearchParams(location.search);
const newSlot = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const slot = here.get('slot') || newSlot();
const path = key + slot;
const runUrl = (id: string) => '?kingdom&slot=' + encodeURIComponent(id);
export function newKingdom() {
  location.href = '?kingdom';
}
export function menu() {
  location.href = location.pathname;
}
export function escapeText(v: string) {
  const t = document.createElement('span');
  t.textContent = v;
  return t.innerHTML;
}
type Save = { victory?: boolean; time: number; data: ReturnType<Sim['checkpoint']> };
export function saveGame(g: Sim) {
  if (blocked || !g.realm) return;
  if (g.phase === 'lost') {
    // Discard the start-of-wave checkpoint before showing the defeat screen.
    try {
      localStorage.removeItem(path);
      blocked = true;
    } catch {
      document.body.classList.add('no-save');
    }
    return;
  }
  if (g.phase === 'won') {
    try {
      const saved = localStorage.getItem(path);
      if (saved) {
        const checkpoint: Save = JSON.parse(saved);
        checkpoint.victory = true;
        localStorage.setItem(path, JSON.stringify(checkpoint));
      }
    } catch {
      document.body.classList.add('no-save');
    }
    return;
  }
  if (!['build', 'draft'].includes(g.phase)) return;
  const data = g.checkpoint();
  const text = JSON.stringify(data);
  if (text === previous) return;
  try {
    // A second tab must not recreate a run that ended in the first one.
    if (previous && localStorage.getItem(path) === null) {
      blocked = true;
      return;
    }
    localStorage.setItem(path, JSON.stringify({ time: Date.now(), data, victory }));
    previous = text;
  } catch {
    document.body.classList.add('no-save');
  }
}
let previous = '',
  blocked = false,
  victory = false;
export function restoreGame(g: Sim) {
  if (!campaign) return;
  if (location.search !== runUrl(slot)) history.replaceState(null, '', runUrl(slot));
  try {
    let text: string | null;
    try {
      text = localStorage.getItem(path);
    } catch {
      document.body.classList.add('no-save');
      return;
    }
    if (!text && here.get('slot')) {
      // Only a fresh New kingdom link creates a slot. Old run URLs expire.
      blocked = true;
      location.replace(location.pathname);
      return;
    }
    if (text) {
      const save: Save = JSON.parse(text);
      g.restore(save.data);
      victory = !!save.victory;
      previous = JSON.stringify(save.data);
    }
    addEventListener('storage', event => {
      if (event.key !== path || event.newValue !== null) return;
      blocked = true;
      location.replace(location.pathname);
    });
  } catch {
    // Never overwrite an incompatible or unreadable checkpoint.
    blocked = true;
    location.replace('?kingdom');
  }
}
export function dialog(html: string) {
  const panel = document.createElement('dialog');
  panel.className = 'folio ui';
  panel.innerHTML = html;
  document.body.append(panel);
  panel.addEventListener('close', () => panel.remove());
  panel.querySelector('.close')?.addEventListener('click', () => panel.close());
  panel.showModal();
  return panel;
}
export const closeButton = '<button type="button" class="close" aria-label="Close">&times;</button>';
export function addContinueButton() {
  const saves: (Save & { storageKey: string })[] = [];
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith(key)) {
        try {
          const v: Save = JSON.parse(localStorage.getItem(k)!);
          if (v.data.realm && Number.isFinite(v.time) && k.length > key.length)
            saves.push({ ...v, storageKey: k });
        } catch {
          /* skip unavailable slots */
        }
      }
  } catch {
    /* storage disabled */
  }
  saves.sort((a, b) => b.time - a.time);
  if (saves.length) {
    const load = document.createElement('button');
    load.innerHTML = mark('play') + 'Continue kingdom';
    load.onclick = () => {
      const d = dialog(
        `<header>${closeButton}<small>LOCAL SAVES</small><h1>Return to the valley</h1></header><section id="saves"></section>`,
      );
      for (const s of saves) {
        const b = document.createElement('button');
        const date = new Date(s.time).toLocaleString();
        const label = realmName + ' · Wave ' + Number(s.data.wave) + ' · ' + date;
        b.innerHTML =
          portrait('keep', Math.min(7, Math.max(1, Number(s.data.realm?.tier) || 1))) +
          '<strong>' +
          realmName +
          '</strong><small>' +
          (s.victory ? 'Victory · Replay wave 100' : 'Wave ' + Number(s.data.wave) + ' / 100') +
          '<br>' +
          date +
          '</small>';
        b.onclick = () => {
          d.close();
          location.href = runUrl(s.storageKey.slice(key.length));
        };
        const entry = document.createElement('div');
        const remove = document.createElement('button');
        remove.textContent = 'Delete';
        remove.setAttribute('aria-label', 'Delete ' + label);
        remove.onclick = () => {
          const confirm = dialog(
            '<header>' +
              closeButton +
              '<small>LOCAL SAVES</small><h1>Delete kingdom?</h1></header><section><p>The local save for <b>' +
              escapeText(label) +
              '</b> will be permanently deleted.</p><div class="pair"><button>Cancel</button><button class="main">Delete save</button></div></section>',
          );
          const [cancel, yes] = confirm.querySelectorAll<HTMLButtonElement>('section button');
          cancel.onclick = () => confirm.close();
          yes.onclick = () => {
            try {
              localStorage.removeItem(s.storageKey);
            } catch {
              yes.textContent = 'Could not delete';
              return;
            }
            confirm.close();
            entry.remove();
            if (!el('saves').children.length) {
              d.close();
              load.remove();
            }
          };
        };
        entry.className = 'pair';
        entry.append(b, remove);
        el('saves').append(entry);
      }
    };
    document.querySelector('.title footer .main')!.after(load);
  }
}
