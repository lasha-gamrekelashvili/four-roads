import { mark } from './marks.ts';
import { portrait } from './portraits.ts';
import { realmName, seed, campaign, founded, expedition, terrain, size } from './world.ts';
import { SITES } from './map.ts';
import type { Sim } from './sim.ts';
import { winter } from './season.ts';
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const key = 'fourRoads.v1.';
const here = new URLSearchParams(location.search);
const newSlot = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const slot = here.get('slot') || newSlot();
const path = key + slot;
const randomSeed = () => String(Math.floor(1e6 + Math.random() * 9e6));
export const titleUrl = '?season=' + (winter ? 'winter' : 'summer');
export function menu() {
  location.href = titleUrl;
}
export function escapeText(v: string) {
  const t = document.createElement('span');
  t.textContent = v;
  return t.innerHTML;
}
type Save = { victory?: boolean; name: string; search: string; time: number; data: ReturnType<Sim['checkpoint']> };
export function saveGame(g: Sim) {
  if (!blocked && g.realm && g.phase === 'won') {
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
  if (blocked || !g.realm || !['build', 'draft'].includes(g.phase)) return;
  const data = g.checkpoint();
  const text = JSON.stringify(data);
  if (text === previous) return;
  try {
    localStorage.setItem(
      path,
      JSON.stringify({ name: realmName, search: location.search, time: Date.now(), data, victory }),
    );
    previous = text;
  } catch {
    document.body.classList.add('no-save');
  }
}
let previous = '',
  blocked = false,
  victory = false;
export function restoreGame(g: Sim) {
  if (!founded) return;
  if (!here.get('slot')) {
    here.set('slot', slot);
    history.replaceState(null, '', '?' + here);
  }
  try {
    let text: string | null;
    try {
      text = localStorage.getItem(path);
    } catch {
      document.body.classList.add('no-save');
      return;
    }
    if (text) {
      const save: Save = JSON.parse(text);
      if (save.search !== location.search) throw Error();
      // Early playtest saves used the rune index for gate wings.
      for (let i = 0; i < 4; i++)
        if (save.data.realm?.gates[i]) {
          const gate = save.data.gates[i];
          for (const building of save.data.realm.buildings) {
            if (building.kind !== 6) continue;
            const tile = SITES[building.site];
            if (Math.hypot(tile.x - gate.x, tile.z - gate.z) === 3 && (i % 2 === 0 ? tile.z === gate.z : tile.x === gate.x))
              building.kind = 7;
          }
        }
      g.restore(save.data);
      victory = !!save.victory;
      previous = JSON.stringify(save.data);
    }
  } catch {
    // Never overwrite an incompatible or unreadable checkpoint.
    blocked = true;
    here.set('slot', newSlot());
    location.replace('?' + here);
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
export const partyNames = ['Pioneers', 'Settlers', 'Builders', 'Merchants', 'Scholars', 'Royal court'];
const partyDetail = [
  'Six settlers, 250 gold, 150 timber, 80 stone and 60 food',
  'Three extra settlers with beds and 50 more food',
  '100 extra timber and 60 more stone',
  '120 extra gold and faster voyages',
  'Start with Runecraft and a second freeze',
  'Start at tier II with a Stronghold',
];
export function setup() {
  const select = (name: string, label: string, options: string[]) =>
    '<label>' +
    label +
    '<select name="' +
    name +
    '">' +
    options.map((s) => '<option value="' + s.toLowerCase().split(' ')[0] + '">' + s + '</option>').join('') +
    '</select></label>';
  const panel = dialog(`<form id="charter">
  <header>${closeButton}<small>FOUR ROADS &nbsp; / &nbsp; CAMPAIGN</small><h1>Found a kingdom</h1><p>Choose a crew and scout your island before settling.</p></header>
  <section>
    <label>Kingdom name<input name="name" maxlength="24" required></label>
    <label>Island seed<span class="pair"><input name="kingdom" maxlength="28" required><button id="roll" type="button" aria-label="Random seed" title="Random seed">⟳</button></span></label>
    ${select('size', 'Island size', ['Medium', 'Small', 'Large'])}
    ${select('terrain', 'Terrain', ['Balanced', 'Ridge country', 'Plain'])}
    ${select('forest', 'Woodland', ['Normal', 'Light', 'Dense'])}
    ${select('rivers', 'Streams', ['One', 'Dry interior', 'Many'])}
    ${select('resources', 'Resources', ['Normal', 'Rich', 'Scarce'])}
    ${select('season', 'Season', ['Summer', 'Winter'])}
    ${select('difficulty', 'Difficulty', ['Standard', 'Easy', 'Hard'])}
    ${select('party', 'Expedition', partyNames)}
    <p id="bonus"></p>
    <button class="main" type="submit">${mark('explore')} Survey island &nbsp; →</button>
  </section></form>`);
  const form = el<HTMLFormElement>('charter');
  const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  field('name').value = realmName;
  field('kingdom').value = campaign ? seed : randomSeed();
  field('season').value = winter ? 'winter' : 'summer';
  for (const n of ['party', 'forest', 'size', 'terrain', 'resources', 'difficulty', 'rivers']) {
    if (here.has(n)) field(n).value = here.get(n)!;
    if (!field(n).value) (field(n) as unknown as HTMLSelectElement).selectedIndex = 0;
  }
  const bonus = () => {
    const i = el<HTMLSelectElement>('charter-party').selectedIndex;
    const art = () =>
      i === 3
        ? portrait('ship')
        : i === 5
        ? portrait('keep', 2)
        : i === 4
        ? portrait('craft', 1, 6)
        : i === 2
        ? portrait('craft')
        : portrait('worker');
    el('bonus').innerHTML = art() + '<span><b>' + partyNames[i] + '</b><br>' + partyDetail[i] + '</span>';
  };
  field('party').id = 'charter-party';
  field('party').onchange = bonus;
  bonus();
  el('roll').onclick = () => (field('kingdom').value = randomSeed());
  form.onsubmit = (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    new FormData(form).forEach((v, k) => p.set(k, String(v).trim()));
    panel.close();
    location.href = '?' + p;
  };
}
export function reroll() {
  here.set('kingdom', randomSeed());
  location.replace('?' + here);
}
export function settle(x: number, z: number) {
  here.set('x', String(x));
  here.set('z', String(z));
  here.set('slot', newSlot());
  location.href = '?' + here;
}
export function titleButtons() {
  const saves: (Save & { storageKey: string })[] = [];
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith(key)) {
        try {
          const v: Save = JSON.parse(localStorage.getItem(k)!);
          if (
            v.search.startsWith('?') &&
            v.data.realm &&
            typeof v.name === 'string' &&
            k === key + new URLSearchParams(v.search).get('slot')
          )
            saves.push({ ...v, storageKey: k });
        } catch {
          /* skip unavailable slots */
        }
      }
  } catch {
    /* storage disabled */
  }
  saves.sort((a, b) => b.time - a.time);
  const footer = document.querySelector('.title footer')!;
  const btn = document.createElement('button');
  btn.className = 'main';
  btn.innerHTML = mark('town') + 'New kingdom';
  btn.onclick = setup;
  footer.prepend(btn);
  if (saves.length) {
    const load = document.createElement('button');
    load.innerHTML = mark('ship') + 'Continue kingdom';
    load.onclick = () => {
      const d = dialog(
        `<header>${closeButton}<small>LOCAL SAVES</small><h1>Return to your island</h1></header><section id="saves"></section>`,
      );
      for (const s of saves) {
        const b = document.createElement('button');
        b.innerHTML =
          portrait('keep', Math.min(7, Math.max(1, Number(s.data.realm?.tier) || 1))) +
          '<strong>' +
          escapeText(s.name) +
          '</strong><small>' +
          (s.victory ? 'Victory · Replay wave 100' : 'Wave ' + Number(s.data.wave) + ' / 100') +
          '<br>' +
          new Date(s.time).toLocaleString() +
          '</small>';
        b.onclick = () => {
          d.close();
          location.href = s.search;
        };
        const entry = document.createElement('div');
        const remove = document.createElement('button');
        remove.textContent = 'Delete';
        remove.setAttribute('aria-label', 'Delete ' + s.name);
        remove.onclick = () => {
          const confirm = dialog(
            '<header>' +
              closeButton +
              '<small>LOCAL SAVES</small><h1>Delete kingdom?</h1></header><section><p>The local save for <b>' +
              escapeText(s.name) +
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
    btn.after(load);
  }
}
export const details = [size || 'medium', terrain || 'balanced', expedition || 'pioneers'].join(' · ');
