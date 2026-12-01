// Screenshot staging for Emberkeep: `?shot=cover|night|craft|build&seed=7` puts the
// game into a real, reachable state — fixed seed, fixed time of day, fixed kit —
// and freezes the simulation so the frame is stable. Nothing here is faked: every
// staged thing is something a player can actually have at that moment.

import { makeWolf } from './wolves.js';
import { DAY_LENGTH } from './weather.js';
import { fireRadius } from './fire.js';

export const SHOT_NAMES = ['cover', 'night', 'craft', 'build'];

/** Read the staging request out of the page's URL. */
export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') ?? '7', 10);
  return {
    shot: SHOT_NAMES.includes(shot) ? shot : null,
    seed: Number.isFinite(seed) ? seed : 7,
  };
}

function stageCommon(state) {
  state.frozen = true;
  state.mode = 'play';
  state.craftOpen = false;
  state.placing = null;
  state.wolves = [];
  state.world.fences = [];
  state.world.traps = [];
  state.world.woodpiles = [];
}

function nearFire(state, dx, dy) {
  state.player.x = state.fire.x + dx;
  state.player.y = state.fire.y + dy;
}

/** The cover: golden late afternoon, keeper by the fire, fence and trap built. */
function stageCover(state) {
  stageCommon(state);
  state.weather.cycleTime = 72;
  state.weather.rain = 0;
  nearFire(state, 70, 44);
  state.player.dir = -Math.PI / 2;
  state.player.hp = 10;
  state.player.hunger = 82;
  state.inv.wood = 12;
  state.inv.stone = 8;
  state.inv.berry = 6;
  state.inv.mushroom = 1;
  state.fire.fuel = 78;
  state.fire.level = 1;
  state.world.fences.push(
    { x: state.fire.x - 170, y: state.fire.y - 40, broken: false },
    { x: state.fire.x - 170, y: state.fire.y + 30, broken: false },
    { x: state.fire.x - 170, y: state.fire.y + 100, broken: false },
  );
  state.world.traps.push({ x: state.fire.x + 150, y: state.fire.y + 92, armed: true, cooldown: 0 });
  state.world.woodpiles.push({ x: state.fire.x + 96, y: state.fire.y + 108 });
  const wolf = makeWolf(state.fire.x - 330, state.fire.y - 195);
  wolf.angle = Math.atan2(wolf.y - state.fire.y, wolf.x - state.fire.x);
  state.wolves = [wolf];
}

/** The night: moon up, firelight ringed by three pairs of lit eyes. */
function stageNight(state) {
  stageCommon(state);
  state.weather.cycleTime = DAY_LENGTH + 28;
  state.weather.rain = 0;
  nearFire(state, 46, 30);
  state.player.dir = -Math.PI * 0.75;
  state.player.hp = 8;
  state.player.hunger = 48;
  state.player.torchLit = true;
  state.inv.wood = 6;
  state.inv.stone = 4;
  state.inv.berry = 2;
  state.inv.torch = 1;
  state.fire.fuel = 65;
  state.fire.level = 2;
  state.fire.maxFuel = 130;
  const edge = fireRadius(state.fire) + 42;
  state.wolves = [0.5, 2.4, 4.4].map((ang) => {
    const wolf = makeWolf(
      state.fire.x + Math.cos(ang) * (edge + 26),
      state.fire.y + Math.sin(ang) * (edge + 26),
    );
    wolf.angle = ang;
    return wolf;
  });
}

/** The craft menu: open, four recipes, a pack full of the day's gathering. */
function stageCraft(state) {
  stageCommon(state);
  state.weather.cycleTime = 30;
  state.weather.rain = 0;
  nearFire(state, 60, 52);
  state.player.hp = 10;
  state.player.hunger = 90;
  state.inv.wood = 18;
  state.inv.stone = 12;
  state.inv.berry = 9;
  state.inv.mushroom = 3;
  state.inv.torch = 1;
  state.inv.fence = 2;
  state.fire.fuel = 80;
  state.craftOpen = true;
}

/** The build: midday, ghost fence in hand, upgraded fire and a trap behind. */
function stageBuild(state) {
  stageCommon(state);
  state.weather.cycleTime = 20;
  state.weather.rain = 0;
  nearFire(state, 92, -28);
  state.player.dir = -0.4;
  state.player.hp = 10;
  state.player.hunger = 94;
  state.inv.wood = 8;
  state.inv.stone = 6;
  state.inv.berry = 4;
  state.inv.fence = 2;
  state.fire.fuel = 90;
  state.fire.level = 2;
  state.fire.maxFuel = 130;
  state.world.traps.push({ x: state.fire.x - 120, y: state.fire.y + 110, armed: true, cooldown: 0 });
  state.world.woodpiles.push(
    { x: state.fire.x + 130, y: state.fire.y + 130 },
    { x: state.fire.x + 168, y: state.fire.y + 118 },
  );
  state.placing = 'fence';
  state.placeX = state.fire.x + 150;
  state.placeY = state.fire.y - 70;
}

/** Apply one staging preset to a fresh game state. */
export function applyShot(state, name) {
  if (name === 'cover') stageCover(state);
  else if (name === 'night') stageNight(state);
  else if (name === 'craft') stageCraft(state);
  else if (name === 'build') stageBuild(state);
}
