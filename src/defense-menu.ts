import { MAX_LEVEL, TOWERS, type TowerId } from './config.ts';
import type { GatePlot } from './gate-plots.ts';
import { SQUAD_ORDER, SQUADS, soldiersLeft, squadDamage, squadStats, type Squad, type SquadType } from './infantry.ts';
import { LANES } from './map.ts';
import { amount, coin, mark } from './marks.ts';
import { portrait } from './portraits.ts';
import type { Sim, Tower } from './sim.ts';
import { SUPPLY_COST, supplies, supplyIcon } from './supplies.ts';

export function moveButton(g: Sim) {
  return g.realm && g.phase === 'build'
    ? `<button data-act="move" title="Move for free and keep all upgrades">${mark('pin')} Move</button>`
    : '';
}

export function basicBill(g: Sim, type: TowerId | SquadType, level: number) {
  const [wood, stone] = g.basicCost(type, level);
  if (!wood || !g.realm) return '';
  return `<small class="defense-cost">${amount(0, wood, g.realm.stock[0] < wood)} ${amount(1, stone, g.realm.stock[1] < stone)}</small>`;
}

export function upgradeButton(g: Sim, unit: Tower | Squad, selected?: number) {
  const cost = g.upgradeCost(unit);
  if (cost === null) return '';
  const locked = ('plot' in unit ? g.phase !== 'build' : !g.towerHp(unit)) ||
    g.gold < cost || !g.hasMaterials(unit.type, unit.level + 1, selected);
  return `<button class="buy" data-act="upgrade" aria-label="Upgrade for ${cost} gold" ${locked ? 'disabled' : ''}>
    <span>${coin}${cost}</span><small>Upgrade <kbd>U</kbd></small>
  </button>`;
}

// Selecting a material only previews it. Spending always takes a separate Upgrade action.
export function enchantmentMenu(g: Sim, unit: Tower | Squad, selected?: number) {
  const r = g.realm;
  if (!r || unit.level < 2) return '';
  const passive = 'spot' in unit && !TOWERS[unit.type].rate;
  const pulse = passive ? ' Sends a pulse every 2s within 3 tiles.' : '';
  if (unit.level === MAX_LEVEL) {
    if (unit.material === undefined) return '';
    const item = supplies[unit.material];
    return `<p class="imbued">${supplyIcon(unit.material)}<span><b>${item.name} · ${item.effect}</b> ${item.detail}${pulse}</span></p>`;
  }
  const items = supplies.map(({name, effect, detail}, id) => {
    const ready = r.supplies[id] >= SUPPLY_COST;
    return `<button data-act="material" data-id="${id}" aria-pressed="${id === selected}"
      title="${name} · ${detail}" class="${ready ? 'ready' : ''}">${supplyIcon(id)}<b>${effect}</b>
      <strong>${ready ? mark('check') : r.supplies[id] + '/' + SUPPLY_COST}</strong><small>${name}</small></button>`;
  }).join('');
  const chosen = selected === undefined ? null : supplies[selected];
  const info = chosen && selected !== undefined ? `<div><span>${chosen.detail}${pulse}</span>
    <button data-act="find" data-id="${selected}">${mark('pin')} Find ${chosen.name} · ${r.supplies[selected]} held</button></div>`
    : '<div>Pick an effect above to see what it does and where to gather its material.</div>';
  return `<section class="material-bill" aria-label="Level 3 effect">
    <div class="tower-label"><b>Choose an effect</b><span>Use ${SUPPLY_COST} of one material</span></div>
    ${items}
  </section><div class="imbue-choice">${info}${upgradeButton(g, unit, selected)}</div>`;
}

export function infantryMenu(g: Sim, plot: GatePlot, squad: Squad | undefined, selected?: number) {
  const header = `<header><h2>${squad ? SQUADS[squad.type].name : 'Infantry'} <small>· ${LANES[plot.lane].name} road</small></h2>
    ${squad ? moveButton(g) : ''}
    <button class="x" data-act="close" aria-label="Close">&times;</button></header>`;
  if (!squad) {
    const warning = g.squadError(plot.index);
    const gate = g.phase === 'build' ? `<button data-act="road-gate">${mark('gate')} Move gate here</button>` : '';
    const choices = warning ? `<div class="try resource-warning">${mark('pin')}${warning}</div>` :
      '<div class="try">' + mark('people') + 'Squads of three regroup after each wave.</div>' +
      SQUAD_ORDER.map((type, i) => {
        const {name, blurb, hp, dmg, block} = SQUADS[type];
        const cost = g.squadCost(type);
        return `<div class="row build" data-preview="${type}">
          <button class="inspect" data-act="preview" data-id="${type}" aria-label="Preview ${name}" aria-pressed="false">
            ${portrait('squad', 1, i)}<span class="what"><b>${name}</b><small>${blurb}</small>${basicBill(g, type, 1)}</span>
            <span class="facts"><span>Health <b>${hp}</b></span><span>Damage <b>${Math.round(dmg * g.squadPower)}</b></span><span>Holds <b>${block}</b></span></span>
          </button>
          <button class="buy" data-act="deploy" data-id="${type}" aria-label="Deploy ${name} for ${cost} gold"
            ${g.gold < cost || !g.hasMaterials(type, 1) ? 'disabled' : ''}>
            <span>${coin}${cost}</span><small>Deploy <kbd>${i+1}</kbd></small></button></div>`;
      }).join('');
    return header + choices + gate;
  }

  const {type, level} = squad, stats = squadStats(type, level);
  const next = level < MAX_LEVEL && g.phase === 'build' ? squadStats(type, level + 1) : null;
  const gain = (n?: number) => n ? `<b class="up"> → ${n}</b>` : '';
  const inBattle = g.phase === 'wave';
  const detail = inBattle ? (squad.hp > 0 ? soldiersLeft(squad) + ' standing · ' + Math.ceil(squad.hp) + '/' + stats.hp + ' HP' : 'Regrouping after this wave')
    : SQUADS[type].blurb;
  return header + `<div class="row build tower-level">
    <div class="inspect">${portrait('squad', level, SQUAD_ORDER.indexOf(type))}
      <span class="what"><b>Level ${level}${next ? ' <span>→ Level ' + (level + 1) + '</span>' : level === MAX_LEVEL ? ' · Fully upgraded' : ''}</b>
      <small>${detail}</small>${basicBill(g, type, level + 1)}</span>
    </div>${level === 1 ? upgradeButton(g, squad) : ''}
    <div class="facts"><span>Health <b>${stats.hp}</b>${gain(next?.hp)}</span>
      <span>Damage <b>${Math.round(squadDamage(squad) * g.squadPower)}</b>${gain(next ? Math.round(next.dmg * g.squadPower) : undefined)}</span><span>Holds <b>${squad.hp ? stats.block : 0}</b></span></div>
  </div>
  ${inBattle && level < MAX_LEVEL ? '<p class="hint">Upgrade or dismiss between waves.</p>' : enchantmentMenu(g, squad, selected)}
  <div class="tower-actions"><small>Damage dealt <b>${Math.round(squad.dealt)}</b></small>
    <button data-act="sell" ${inBattle ? 'disabled' : ''}>Dismiss ${coin}${g.sellValue(squad)}</button>
  </div>`;
}
