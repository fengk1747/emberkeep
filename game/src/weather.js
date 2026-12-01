// Weather and the day-night cycle for Emberkeep. One full day is 150 seconds:
// 90 seconds of daylight to gather and build, 60 seconds of night when the wolves
// come. Rain hurries the fire's burning; fog drifts; fireflies wake after dark.

import { mulberry32 } from './random.js';

export const DAY_LENGTH = 90;
export const NIGHT_LENGTH = 60;
export const CYCLE_LENGTH = DAY_LENGTH + NIGHT_LENGTH;

/** Fresh weather state, starting at dawn of day one. */
export function createWeather(seed) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const fog = [];
  for (let i = 0; i < 7; i++) {
    fog.push({
      x: rng.next() * 2600, y: rng.next() * 1800,
      r: 180 + rng.next() * 260, speed: 6 + rng.next() * 14,
      drift: rng.next() * Math.PI * 2,
    });
  }
  const fireflies = [];
  for (let i = 0; i < 42; i++) {
    fireflies.push({
      x: rng.next() * 2600, y: rng.next() * 1800,
      phase: rng.next() * Math.PI * 2, speed: 0.4 + rng.next() * 0.9,
    });
  }
  return {
    cycleTime: 0,
    rain: 0,
    rainTimer: 26 + rng.next() * 20,
    rainDuration: 0,
    fog,
    fireflies,
    drops: [],
  };
}

/** Is it night right now? */
export function isNight(weather) {
  return weather.cycleTime >= DAY_LENGTH;
}

/** Seconds into the current phase (day or night). */
export function phaseTime(weather) {
  return isNight(weather) ? weather.cycleTime - DAY_LENGTH : weather.cycleTime;
}

/** How dark the world is, 0 for noon light, 1 for the black of midnight. */
export function darknessOf(weather) {
  if (!isNight(weather)) {
    const h = Math.sin((Math.PI * weather.cycleTime) / DAY_LENGTH);
    return 0.34 - 0.29 * h;
  }
  const h = Math.sin((Math.PI * phaseTime(weather)) / NIGHT_LENGTH);
  return 0.55 + 0.33 * h;
}

/** Where the sun hangs in the sky, as a fraction across the screen (0..1). */
export function sunPosition(weather) {
  const f = weather.cycleTime / DAY_LENGTH;
  return { x: 0.08 + f * 0.84, y: 0.62 - Math.sin(Math.PI * f) * 0.42 };
}

/** Where the moon hangs in the sky, as a fraction across the screen (0..1). */
export function moonPosition(weather) {
  const f = phaseTime(weather) / NIGHT_LENGTH;
  return { x: 0.08 + f * 0.84, y: 0.6 - Math.sin(Math.PI * f) * 0.4 };
}

/**
 * Advance the cycle. Returns 'dawn' when a new day breaks, 'dusk' when night falls,
 * 'rain-start' / 'rain-stop' at the edges of a shower, or null.
 */
export function updateWeather(weather, dt, view) {
  let event = null;
  const wasNight = isNight(weather);
  weather.cycleTime += dt;
  if (weather.cycleTime >= CYCLE_LENGTH) {
    weather.cycleTime -= CYCLE_LENGTH;
    event = 'dawn';
  } else if (!wasNight && isNight(weather)) {
    event = 'dusk';
  }

  for (const blob of weather.fog) {
    blob.x += Math.cos(blob.drift) * blob.speed * dt;
    blob.y += Math.sin(blob.drift) * blob.speed * dt * 0.4;
    if (blob.x < -320) blob.x += 2600 + 640;
    if (blob.x > 2920) blob.x -= 2600 + 640;
    if (blob.y < -320) blob.y += 1800 + 640;
    if (blob.y > 2120) blob.y -= 1800 + 640;
  }
  for (const fly of weather.fireflies) {
    fly.phase += dt * fly.speed;
    fly.x += Math.cos(fly.phase * 0.7) * 12 * dt;
    fly.y += Math.sin(fly.phase * 0.9) * 9 * dt;
  }

  weather.rainTimer -= dt;
  if (weather.rain <= 0 && weather.rainTimer <= 0) {
    weather.rain = 0.55 + Math.random() * 0.45;
    weather.rainDuration = 8 + Math.random() * 7;
    event = 'rain-start';
  } else if (weather.rain > 0) {
    weather.rainDuration -= dt;
    if (weather.rainDuration <= 0) {
      weather.rain = 0;
      weather.rainTimer = 30 + Math.random() * 30;
      event = 'rain-stop';
    }
  }

  if (weather.rain > 0 && view) {
    while (weather.drops.length < 90) {
      weather.drops.push({
        x: view.x + Math.random() * (view.w + 80) - 40,
        y: view.y - 20 - Math.random() * 60,
        speed: 620 + Math.random() * 260,
      });
    }
  }
  for (const drop of weather.drops) {
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * 0.18 * dt;
  }
  weather.drops = weather.drops.filter((d) => d.y < view.y + view.h + 30);
  return event;
}

/** A short Chinese line for the current sky, shown under the clock. */
export function skyLabel(weather) {
  if (weather.rain > 0) return isNight(weather) ? '雨夜' : '小雨';
  if (!isNight(weather)) {
    if (weather.cycleTime < 12) return '清晨';
    if (weather.cycleTime > DAY_LENGTH - 14) return '黄昏';
    return '白天';
  }
  if (phaseTime(weather) < 8) return '入夜';
  if (phaseTime(weather) > NIGHT_LENGTH - 10) return '黎明前';
  return '深夜';
}
