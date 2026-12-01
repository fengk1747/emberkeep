// The shadow wolves for Emberkeep: black shapes with lit eyes that circle the
// firelight and only dare to lunge when the light is weak or the keeper strays out
// of it. A fence stops one lunge; a trap roots one wolf where it stands.

import { fireRadius } from './fire.js';
import { hurtPlayer } from './player.js';

/** One wolf. `alpha` is the big pack leader that only hunts from the third night. */
export function makeWolf(x, y, alpha = false) {
  return {
    x, y,
    hp: alpha ? 6 : 3,
    alpha,
    angle: Math.atan2(y - 900, x - 1300),
    radius: 0,
    state: 'stalk',
    stateT: 0,
    biteCooldown: 0,
    trapped: 0,
    stagger: 0,
    flash: 0,
    speed: alpha ? 132 : 96,
    dead: false,
    howled: false,
  };
}

/** How many wolves hunt on a given night, and whether the alpha joins them. */
export function wolvesForNight(day) {
  const count = Math.min(3 + (day - 1), 5);
  const alpha = day >= 3;
  return { count, alpha };
}

/** Spawn the night's pack at the dark edge of the island. */
export function spawnNightWolves(state) {
  const { count, alpha } = wolvesForNight(state.day);
  const wolves = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    const r = 560 + Math.random() * 160;
    const wolf = makeWolf(
      state.fire.x + Math.cos(ang) * r,
      state.fire.y + Math.sin(ang) * r,
      alpha && i === 0,
    );
    wolf.angle = ang;
    wolves.push(wolf);
  }
  state.wolves = wolves;
}

/** One wolf's step: circle the light, lunge at weakness, bite, retreat. */
export function updateWolves(state, dt, addFloat) {
  const { fire, player, world } = state;
  const light = fireRadius(fire);
  const safeEdge = light + 42;
  const keeperOut = Math.hypot(player.x - fire.x, player.y - fire.y) > safeEdge + 50;

  for (const wolf of state.wolves) {
    if (wolf.dead) continue;
    if (wolf.flash > 0) wolf.flash -= dt;
    if (wolf.stagger > 0) {
      wolf.stagger -= dt;
      continue;
    }
    if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
    if (wolf.trapped > 0) {
      wolf.trapped -= dt;
      continue;
    }

    const distFire = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
    const distKeeper = Math.hypot(wolf.x - player.x, wolf.y - player.y);

    // A trap underfoot roots the wolf.
    for (const trap of world.traps) {
      if (trap.armed && Math.hypot(wolf.x - trap.x, wolf.y - trap.y) < 48) {
        trap.armed = false;
        trap.cooldown = 8;
        wolf.trapped = 5;
        wolf.state = 'trapped';
        addFloat(wolf.x, wolf.y - 34, '陷阱困住了影狼', '#c9f7b2');
        break;
      }
    }
    if (wolf.trapped > 0) continue;

    if (wolf.state === 'stalk') {
      wolf.stateT += dt;
      const orbit = Math.max(safeEdge, distFire);
      const target = orbit;
      const angSpeed = 0.24 + (wolf.alpha ? 0.1 : 0);
      wolf.angle += angSpeed * dt * (wolf.alpha ? -1 : 1);
      const wantX = fire.x + Math.cos(wolf.angle) * target;
      const wantY = fire.y + Math.sin(wolf.angle) * target;
      const dx = wantX - wolf.x;
      const dy = wantY - wolf.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = Math.min(d, wolf.speed * dt);
      wolf.x += (dx / d) * step;
      wolf.y += (dy / d) * step;

      const weakLight = light < 130 || fire.out;
      if ((weakLight || keeperOut) && distKeeper < 420 && wolf.stateT > 1.2) {
        wolf.state = 'lunge';
        wolf.stateT = 0;
      }
    } else if (wolf.state === 'lunge') {
      wolf.stateT += dt;
      const dx = player.x - wolf.x;
      const dy = player.y - wolf.y;
      const d = Math.hypot(dx, dy) || 1;
      const lungeSpeed = wolf.speed * 2.1;
      wolf.x += (dx / d) * lungeSpeed * dt;
      wolf.y += (dy / d) * lungeSpeed * dt;

      // A fence in the way takes the hit instead of the keeper.
      for (const fence of world.fences) {
        if (fence.broken) continue;
        if (Math.hypot(wolf.x - fence.x, wolf.y - fence.y) < 46) {
          fence.broken = true;
          wolf.x -= (dx / d) * 90;
          wolf.y -= (dy / d) * 90;
          wolf.state = 'stalk';
          wolf.stateT = 0;
          wolf.biteCooldown = 1.6;
          addFloat(fence.x, fence.y - 30, '栅栏挡住了影狼', '#ffd27a');
          break;
        }
      }
      if (wolf.state !== 'lunge') continue;

      if (d < 34 && wolf.biteCooldown <= 0) {
        hurtPlayer(player, 1);
        wolf.biteCooldown = 1.4;
        wolf.state = 'retreat';
        wolf.stateT = 0;
        addFloat(player.x, player.y - 44, '-1 ❤', '#ff6b6b');
      } else if (wolf.stateT > 2.6 || d > 520) {
        wolf.state = 'stalk';
        wolf.stateT = 0;
      }
    } else if (wolf.state === 'retreat') {
      wolf.stateT += dt;
      const dx = wolf.x - fire.x;
      const dy = wolf.y - fire.y;
      const d = Math.hypot(dx, dy) || 1;
      wolf.x += (dx / d) * wolf.speed * 1.4 * dt;
      wolf.y += (dy / d) * wolf.speed * 1.4 * dt;
      if (wolf.stateT > 1.4 || d > safeEdge + 60) {
        wolf.state = 'stalk';
        wolf.stateT = 0;
      }
    }
  }

  state.wolves = state.wolves.filter((w) => !w.dead);
}

/** At dawn the pack melts back into the woods. */
export function clearWolves(state) {
  state.wolves = [];
}

/** The nearest live wolf to a point, inside a range, or null. */
export function nearestWolf(wolves, x, y, range) {
  let best = null;
  let bestD = range;
  for (const wolf of wolves) {
    if (wolf.dead) continue;
    const d = Math.hypot(wolf.x - x, wolf.y - y);
    if (d < bestD) {
      bestD = d;
      best = wolf;
    }
  }
  return best;
}
