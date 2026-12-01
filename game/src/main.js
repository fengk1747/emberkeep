// Emberkeep: the keeper, the fire and the night. Main loop, state machine and
// wiring — every other file does one job; this one makes them play together.

import { generateWorld, sproutMushrooms, regrowAtDawn, FIRE_X, FIRE_Y } from './world.js';
import { emptyInventory } from './items.js';
import { createFire, burnFuel, fireRadius } from './fire.js';
import {
  createWeather, updateWeather, isNight, DAY_LENGTH, NIGHT_LENGTH,
} from './weather.js';
import {
  createPlayer, updatePlayer, nearestNode, updateGather, attackWolves,
  eatBerry, eatMushroom, feedCampfire, updateHunger, GATHER_RANGE,
} from './player.js';
import { spawnNightWolves, updateWolves, clearWolves, nearestWolf } from './wolves.js';
import { craftRecipe, startPlacingFence, placeHeld, cancelPlacing } from './craft.js';
import { createInput, wasPressed, wasClicked, endFrameInput } from './input.js';
import {
  initAudio, setFireLevel, sfxPickup, sfxChop, sfxHit, sfxHurt,
  sfxCraft, sfxHowl, sfxFeed, sfxEat,
} from './audio.js';
import { drawScene, updateCamera } from './render.js';
import {
  initHud, updateHud, setPrompt, showToast, renderCraftMenu,
  showTitle, hideTitle, showDeath, hideDeath,
} from './hud.js';
import { shotFromUrl, applyShot } from './shots.js';
import { mulberry32, hashSeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame(seed) {
  const world = generateWorld(seed);
  const weather = createWeather(seed);
  return {
    seed,
    mode: 'title',
    day: 1,
    time: 0,
    world,
    weather,
    player: createPlayer(FIRE_X, FIRE_Y + 110),
    fire: createFire(),
    inv: emptyInventory(),
    wolves: [],
    floats: [],
    kills: 0,
    craftOpen: false,
    placing: null,
    placeX: 0,
    placeY: 0,
    frozen: false,
    paused: false,
    prevHp: 10,
    lowFuelWarned: false,
    cam: { x: FIRE_X - 640, y: FIRE_Y - 360, w: 1280, h: 720 },
  };
}

function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, color, t: 0, life: 1.5 });
}

const NODE_VERBS = { tree: '砍树', rock: '敲石头', bush: '摘浆果', mushroom: '采蘑菇' };

function nodeName(node) {
  return { tree: '树', rock: '石头', bush: '浆果丛', mushroom: '蘑菇' }[node.kind] ?? '';
}

function startPlaying(state) {
  initAudio();
  state.mode = 'play';
  hideTitle();
  hideDeath();
  showToast('白天 90 秒：砍树、敲石、摘浆果，入夜前把火烧旺');
}

function restart(state) {
  const fresh = newGame((Math.random() * 1e9) | 0);
  Object.assign(state, fresh);
  state.mode = 'play';
  hideDeath();
  showToast('新的一天，火重新点燃了');
}

function screenToWorld(state, sx, sy) {
  return { x: sx + state.cam.x, y: sy + state.cam.y };
}

function update(state, dt, input) {
  state.time += dt;
  const { player, fire, weather, world } = state;

  const event = updateWeather(weather, dt, state.cam);
  if (event === 'dawn') {
    state.day += 1;
    regrowAtDawn(world);
    clearWolves(state);
    showToast(`第 ${state.day} 天：清晨来临，浆果与树木重新长出`);
  } else if (event === 'dusk') {
    sproutMushrooms(world, mulberry32(hashSeed(`night-${state.seed}-${state.day}`)));
    spawnNightWolves(state);
    sfxHowl();
    showToast('夜幕降临，影狼从黑暗里围上来了');
  } else if (event === 'rain-start') {
    showToast('下雨了，火烧得更快了');
  }

  const night = isNight(weather);
  const wentOut = burnFuel(fire, dt, night, weather.rain > 0);
  if (wentOut) {
    showToast('篝火熄灭了！快添柴，狼群要扑上来了');
    sfxHowl();
  }
  if (!fire.out && fire.fuel < 25 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    showToast('篝火燃料不多了，按 F 添柴');
  }
  if (fire.fuel > 40) state.lowFuelWarned = false;
  setFireLevel(fire.out ? 0 : fire.fuel / fire.maxFuel);

  player.torchLit = night && state.inv.torch > 0;

  updatePlayer(player, input.keys, dt, world);

  const holdingGather =
    input.keys.has('KeyE') ||
    (input.mouse.down && nearestNode(player, world) !== null);
  const got = updateGather(player, world, state.inv, holdingGather, dt, (x, y, t, c) =>
    addFloat(state, x, y, t, c),
  );
  if (got) sfxChop();

  const click = wasClicked(input);
  if (click) {
    const w = screenToWorld(state, click.x, click.y);
    if (state.placing) {
      const msg = placeHeld(state, w.x, w.y);
      if (msg) {
        showToast(msg);
        sfxCraft();
      }
    } else {
      const wolf = nearestWolf(state.wolves, w.x, w.y, 130);
      if (wolf) {
        player.dir = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      } else {
        player.dir = Math.atan2(w.y - player.y, w.x - player.x);
      }
      const before = state.wolves.length;
      const hits = attackWolves(player, state.wolves, (x, y, t, c) => addFloat(state, x, y, t, c));
      if (hits > 0) sfxHit();
      state.kills += Math.max(0, before - state.wolves.length);
    }
  }

  if (state.placing) {
    const w = screenToWorld(state, input.mouse.x, input.mouse.y);
    state.placeX = w.x;
    state.placeY = w.y;
  }

  const beforeWolves = state.wolves.length;
  updateWolves(state, dt, (x, y, t, c) => addFloat(state, x, y, t, c));
  state.kills += Math.max(0, beforeWolves - state.wolves.length);

  const starved = updateHunger(player, dt);
  if (starved) showToast('饥饿难耐，生命在流失');
  if (player.hp < state.prevHp) sfxHurt();
  state.prevHp = player.hp;

  if (player.hp <= 0 && state.mode === 'play') {
    state.mode = 'dead';
    showDeath(state);
    return;
  }

  for (const f of state.floats) {
    f.t += dt;
    f.y -= 26 * dt;
  }
  state.floats = state.floats.filter((f) => f.t < f.life);

  for (const trap of world.traps) {
    if (trap.cooldown > 0) {
      trap.cooldown -= dt;
      if (trap.cooldown <= 0) trap.armed = true;
    }
  }

  updateCamera(state.cam, player);
}

function handleKeys(state, input) {
  if (wasPressed(input, 'KeyQ') && state.mode === 'play') {
    state.craftOpen = !state.craftOpen;
    state.placing = null;
    if (state.craftOpen) renderCraftMenu(state);
  }
  if (wasPressed(input, 'Escape')) {
    if (state.placing) cancelPlacing(state);
    else if (state.craftOpen) state.craftOpen = false;
  }
  if (wasPressed(input, 'KeyP') && state.mode === 'play') {
    state.paused = !state.paused;
    showToast(state.paused ? '已暂停，按 P 继续' : '继续守夜');
  }
  if (state.mode === 'play' && !state.paused) {
    if (state.craftOpen) {
      for (const [key, id] of [['Digit1', 'upgrade'], ['Digit2', 'torch'], ['Digit3', 'fence'], ['Digit4', 'trap']]) {
        if (wasPressed(input, key)) {
          const msg = craftRecipe(state, id);
          if (msg) {
            showToast(msg);
            if (msg.includes('做好') || msg.includes('升到')) sfxCraft();
            if (msg.includes('陷阱') && state.placing) sfxCraft();
          }
          renderCraftMenu(state);
        }
      }
    } else {
      if (wasPressed(input, 'Digit1')) {
        if (eatBerry(state.player, state.inv)) {
          showToast('吃了浆果，饥饿 +25');
          sfxEat();
        } else showToast('没有浆果可吃');
      }
      if (wasPressed(input, 'Digit2')) {
        if (eatMushroom(state.player, state.inv)) {
          showToast('吃了蘑菇，生命 +1');
          sfxEat();
        } else showToast('没有蘑菇可吃');
      }
      if (wasPressed(input, 'Digit6')) {
        if (state.placing === 'fence') cancelPlacing(state);
        else if (startPlacingFence(state)) showToast('拿着栅栏，点击地面放置');
        else showToast('没有做好的栅栏，先按 Q 制作');
      }
      if (wasPressed(input, 'KeyF')) {
        const near = Math.hypot(state.player.x - state.fire.x, state.player.y - state.fire.y) < 130;
        if (!near) showToast('要站在篝火旁才能添柴');
        else {
          const gain = feedCampfire(state.player, state.fire, state.inv);
          if (gain > 0) {
            showToast(`添了一根柴，燃料 +${gain}`);
            sfxFeed();
          } else showToast('没有木材了');
        }
      }
    }
  }
  if (state.mode === 'dead' && wasPressed(input, 'KeyR')) restart(state);
  if (state.mode === 'title' && (wasPressed(input, 'Enter') || wasPressed(input, 'Space'))) {
    startPlaying(state);
  }
}

function currentPrompt(state) {
  if (state.mode !== 'play' || state.paused) return '';
  if (state.placing === 'fence') return '放置木栅栏：点击地面 · 右键取消';
  if (state.placing === 'trap') return '放置陷阱：点击地面 · 右键取消';
  if (state.craftOpen) return '制作菜单：按 1-4 制作 · Q 关闭';
  const node = nearestNode(state.player, state.world);
  if (node) return `按住 E ${NODE_VERBS[node.kind]}（${nodeName(node)}）`;
  const nearFire = Math.hypot(state.player.x - state.fire.x, state.player.y - state.fire.y) < 130;
  if (nearFire && state.inv.wood > 0) return '按 F 添柴（木材×1）· Q 打开制作';
  if (nearFire) return 'Q 打开制作 · 砍树得木材';
  if (isNight(state.weather) && state.wolves.length > 0) return '影狼来了！靠近点击攻击 · 守住火光';
  return 'WASD 移动 · E 采集 · Q 制作 · F 添柴';
}

const { shot, seed } = shotFromUrl();
const state = newGame(seed);
window.__emberkeep = state;
const input = createInput(canvas);
initHud();

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) {
    if (state.placing) cancelPlacing(state);
    else if (state.craftOpen) state.craftOpen = false;
  }
});
document.getElementById('startButton').addEventListener('click', () => startPlaying(state));
document.getElementById('restartButton').addEventListener('click', () => restart(state));
document.getElementById('craftCards').addEventListener('click', (e) => {
  const card = e.target.closest('[data-recipe]');
  if (!card || state.mode !== 'play') return;
  const msg = craftRecipe(state, card.dataset.recipe);
  if (msg) {
    showToast(msg);
    if (msg.includes('做好') || msg.includes('升到')) sfxCraft();
  }
  renderCraftMenu(state);
});

if (shot) {
  applyShot(state, shot);
  hideTitle();
  state.mode = 'play';
  document.title = `Emberkeep — ${shot}`;
} else {
  showTitle();
}

let last = performance.now();
let hudTimer = 1;
let frames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys(state, input);
  if (state.mode === 'play' && !state.paused && !state.frozen) {
    update(state, dt, input);
  } else if (state.mode === 'title') {
    state.time += dt;
    state.fire.flicker = state.time;
  }
  if (state.frozen) state.time += dt;
  drawScene(ctx, state, state.cam, state.time);
  hudTimer += dt;
  if (hudTimer > 0.12) {
    hudTimer = 0;
    updateHud(state);
    setPrompt(currentPrompt(state));
  }
  endFrameInput(input);
  frames += 1;
  if (frames === 3) window.__emberkeepReady = true;
}

requestAnimationFrame(frame);
