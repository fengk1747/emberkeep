// The campfire for Emberkeep: the last fire on the island, and the only thing the
// shadow wolves fear. Fuel burns every second; rain burns it faster; a bigger fire
// throws a wider circle of safety and burns slower.

import { FIRE_X, FIRE_Y } from './world.js';

export const MAX_FIRE_LEVEL = 3;

/** A fresh campfire, lit, at the island's heart. */
export function createFire() {
  return {
    x: FIRE_X,
    y: FIRE_Y,
    fuel: 70,
    maxFuel: 100,
    level: 1,
    flicker: 0,
    out: false,
  };
}

/** How wide the safe light is, in pixels. A dead fire throws no light at all. */
export function fireRadius(fire) {
  if (fire.out || fire.fuel <= 0) return 0;
  const levelBonus = 1 + 0.25 * (fire.level - 1);
  return (70 + fire.fuel * 1.5) * levelBonus;
}

/** Burn fuel for one tick. Returns true the moment the fire goes out. */
export function burnFuel(fire, dt, isNight, raining) {
  if (fire.out) return false;
  let rate = isNight ? 1.4 : 0.8;
  if (raining) rate *= 1.8;
  rate *= 1 - 0.15 * (fire.level - 1);
  fire.fuel -= rate * dt;
  if (fire.fuel <= 0) {
    fire.fuel = 0;
    fire.out = true;
    return true;
  }
  return false;
}

/** Feed one wood to the fire. Returns the fuel gained, or 0 when it cannot burn. */
export function feedFire(fire) {
  if (fire.out) {
    fire.out = false;
    fire.fuel = 25;
    return 25;
  }
  const gain = Math.min(30, fire.maxFuel - fire.fuel);
  fire.fuel += gain;
  return gain;
}

/** Upgrade the fire one level. Returns true when it worked. */
export function upgradeFire(fire) {
  if (fire.level >= MAX_FIRE_LEVEL) return false;
  fire.level += 1;
  fire.maxFuel = 100 + 30 * (fire.level - 1);
  fire.fuel = Math.min(fire.fuel + 20, fire.maxFuel);
  return true;
}

/** The fire's breathing: its flames swell and shrink with the fuel it holds. */
export function fireBreath(fire, time) {
  const base = 0.75 + 0.25 * (fire.fuel / fire.maxFuel);
  const wobble = Math.sin(time * 5.1) * 0.06 + Math.sin(time * 9.7 + 1.3) * 0.04;
  return base + wobble;
}
