// The HUD for Emberkeep: hearts, hunger, the day clock, the fire gauge, the six
// inventory slots and the crafting menu — all DOM, so the text stays crisp when a
// screenshot is shrunk to a thumbnail.

import { SLOT_DEFS } from './items.js';
import { recipeView } from './craft.js';
import { isNight, skyLabel, phaseTime, DAY_LENGTH, NIGHT_LENGTH } from './weather.js';

let els = null;

/** Grab the HUD elements once, and build the inventory slots and craft cards. */
export function initHud() {
  els = {
    hearts: document.getElementById('hearts'),
    hungerFill: document.getElementById('hungerFill'),
    hungerText: document.getElementById('hungerText'),
    dayLabel: document.getElementById('dayLabel'),
    skyLabel: document.getElementById('skyLabel'),
    timeDot: document.getElementById('timeDot'),
    fuelFill: document.getElementById('fuelFill'),
    fuelText: document.getElementById('fuelText'),
    invBar: document.getElementById('invBar'),
    prompt: document.getElementById('prompt'),
    toasts: document.getElementById('toasts'),
    craftMenu: document.getElementById('craftMenu'),
    craftCards: document.getElementById('craftCards'),
    titleScreen: document.getElementById('titleScreen'),
    deathScreen: document.getElementById('deathScreen'),
    deathStats: document.getElementById('deathStats'),
  };
  els.invBar.innerHTML = SLOT_DEFS.map(
    (s) => `<div class="slot" data-slot="${s.key}"><span class="slot-icon">${s.icon}</span><span class="slot-name">${s.name}</span><span class="slot-count">0</span></div>`,
  ).join('');
}

/** Refresh every readout from the live state. Call once a frame. */
export function updateHud(state) {
  if (!els) return;
  const { player, weather, fire, inv } = state;

  let hearts = '';
  for (let i = 0; i < player.maxHp; i++) {
    hearts += i < player.hp ? '<span class="heart full">♥</span>' : '<span class="heart empty">♡</span>';
  }
  els.hearts.innerHTML = hearts;
  els.hungerFill.style.width = `${Math.max(0, player.hunger).toFixed(0)}%`;
  els.hungerFill.classList.toggle('low', player.hunger < 30);
  els.hungerText.textContent = `饥饿 ${Math.max(0, Math.round(player.hunger))}`;

  const night = isNight(weather);
  els.dayLabel.textContent = night ? `第 ${state.day} 夜` : `第 ${state.day} 天`;
  els.skyLabel.textContent = skyLabel(weather);
  const frac = night ? phaseTime(weather) / NIGHT_LENGTH : weather.cycleTime / DAY_LENGTH;
  els.timeDot.style.left = `${4 + frac * 92}%`;
  els.timeDot.textContent = night ? '🌙' : '☀️';
  els.timeDot.classList.toggle('night', night);

  els.fuelFill.style.width = `${(fire.fuel / fire.maxFuel) * 100}%`;
  els.fuelFill.classList.toggle('low', fire.fuel < 25);
  els.fuelText.textContent = fire.out ? '火灭了！' : `篝火 ${fire.level} 级 · 燃料 ${Math.round(fire.fuel)}`;

  for (const slot of SLOT_DEFS) {
    const el = els.invBar.querySelector(`[data-slot="${slot.key}"]`);
    if (!el) continue;
    const count = inv[slot.key] ?? 0;
    el.querySelector('.slot-count').textContent = count;
    el.classList.toggle('has', count > 0);
    el.classList.toggle('active', state.placing === 'fence' && slot.key === 'fence');
  }

  if (state.craftOpen) renderCraftMenu(state);
  els.craftMenu.classList.toggle('hidden', !state.craftOpen);
}

/** Rebuild the four recipe cards with live costs and affordability. */
export function renderCraftMenu(state) {
  if (!els) return;
  const rows = recipeView(state.inv, state.fire);
  els.craftCards.innerHTML = rows
    .map(
      (r) => `<button class="card ${r.afford ? '' : 'cant'}" data-recipe="${r.id}">
        <span class="card-key">${r.key}</span>
        <span class="card-icon">${r.icon}</span>
        <span class="card-name">${r.name}</span>
        <span class="card-desc">${r.maxed ? '已升到顶级' : r.desc}</span>
        <span class="card-cost">${r.maxed ? '—' : r.costText}</span>
      </button>`,
    )
    .join('');
}

/** The one-line hint above the inventory bar ("按 E 采集" and friends). */
export function setPrompt(text) {
  if (!els) return;
  els.prompt.textContent = text ?? '';
  els.prompt.classList.toggle('show', !!text);
}

/** A short message that floats up and fades. */
export function showToast(text) {
  if (!els || !text) return;
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = text;
  els.toasts.appendChild(div);
  while (els.toasts.children.length > 4) els.toasts.removeChild(els.toasts.firstChild);
  setTimeout(() => div.remove(), 3600);
}

export function showTitle() {
  if (els) els.titleScreen.classList.remove('hidden');
}
export function hideTitle() {
  if (els) els.titleScreen.classList.add('hidden');
}
export function showDeath(state) {
  if (!els) return;
  els.deathStats.textContent = `你在第 ${state.day} ${isNight(state.weather) ? '夜' : '天'}倒下了 · 熬过 ${Math.max(0, state.day - 1)} 夜 · 驱散 ${state.kills} 只影狼`;
  els.deathScreen.classList.remove('hidden');
}
export function hideDeath() {
  if (els) els.deathScreen.classList.add('hidden');
}
