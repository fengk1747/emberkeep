// The keeper for Emberkeep: walking, gathering, fighting back and eating. The
// keeper is slow on purpose — every trip away from the fire is a decision.

import { allNodes, nodeSpent, solidAt, WORLD_W, WORLD_H } from './world.js';
import { addItem, takeItem } from './items.js';
import { feedFire } from './fire.js';

export const PLAYER_SPEED = 195;
export const GATHER_RANGE = 78;
export const GATHER_TIME = 0.5;
export const ATTACK_RANGE = 96;
export const ATTACK_ARC = 1.15;

/** A fresh keeper, standing by the fire. */
export function createPlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    dir: -Math.PI / 2,
    hp: 10, maxHp: 10,
    hunger: 100,
    walkPhase: 0,
    moving: false,
    gather: null,
    attackTimer: 0,
    attackCooldown: 0,
    hurtTimer: 0,
    starveTimer: 0,
    torchLit: false,
  };
}

/** Move the keeper with the held keys, pushing out of trees, rocks and the shore. */
export function updatePlayer(player, keys, dt, world) {
  let ax = 0;
  let ay = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ax -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ax += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ay -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ay += 1;
  const len = Math.hypot(ax, ay);
  player.moving = len > 0;
  if (len > 0) {
    ax /= len;
    ay /= len;
    player.dir = Math.atan2(ay, ax);
    player.walkPhase += dt * 9;
  }
  const speed = PLAYER_SPEED * (player.gather ? 0.25 : 1);
  player.vx = ax * speed;
  player.vy = ay * speed;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const blocker = solidAt(world, player.x, player.y, 16);
  if (blocker) {
    const dx = player.x - blocker.x;
    const dy = player.y - blocker.y;
    const d = Math.hypot(dx, dy) || 1;
    const push = (blocker.kind === 'tree' ? 22 : 26) + 16 - d;
    player.x += (dx / d) * push;
    player.y += (dy / d) * push;
  }
  player.x = Math.max(56, Math.min(WORLD_W - 56, player.x));
  player.y = Math.max(56, Math.min(WORLD_H - 56, player.y));

  if (player.attackTimer > 0) player.attackTimer -= dt;
  if (player.attackCooldown > 0) player.attackCooldown -= dt;
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
}

/** The nearest gatherable node inside reach, or null. */
export function nearestNode(player, world) {
  let best = null;
  let bestDist = GATHER_RANGE;
  for (const node of allNodes(world)) {
    if (nodeSpent(node)) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** What one take from a node yields. */
export function nodeYield(node) {
  if (node.kind === 'tree') return { key: 'wood', label: '木材', n: 1 };
  if (node.kind === 'rock') return { key: 'stone', label: '石头', n: 1 };
  if (node.kind === 'bush') return { key: 'berry', label: '浆果', n: 1 };
  return { key: 'mushroom', label: '蘑菇', n: 1 };
}

/**
 * Hold-to-gather: call every tick while the gather key or mouse is held near a node.
 * Returns a float text when a take completes, or null.
 */
export function updateGather(player, world, inv, holding, dt, addFloat) {
  const node = nearestNode(player, world);
  if (!holding || !node) {
    player.gather = null;
    return null;
  }
  if (!player.gather || player.gather.node !== node) {
    player.gather = { node, t: 0 };
  }
  player.gather.t += dt;
  if (player.gather.t < GATHER_TIME) return null;
  player.gather = null;
  node.amount -= 1;
  const got = nodeYield(node);
  addItem(inv, got.key, got.n);
  addFloat(node.x, node.y - 26, `+1 ${got.label}`, '#ffd27a');
  return got;
}

/** Swing at the wolves in front of the keeper. Returns how many were hit. */
export function attackWolves(player, wolves, addFloat) {
  if (player.attackCooldown > 0) return 0;
  player.attackCooldown = 0.42;
  player.attackTimer = 0.18;
  let hits = 0;
  for (const wolf of wolves) {
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d > ATTACK_RANGE) continue;
    const ang = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    let diff = Math.abs(ang - player.dir);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > ATTACK_ARC) continue;
    wolf.hp -= 1;
    wolf.flash = 0.14;
    const kx = (wolf.x - player.x) / (d || 1);
    const ky = (wolf.y - player.y) / (d || 1);
    wolf.x += kx * 46;
    wolf.y += ky * 46;
    wolf.stagger = 0.35;
    hits++;
    addFloat(wolf.x, wolf.y - 30, '命中', '#ffffff');
    if (wolf.hp <= 0) {
      wolf.dead = true;
      addFloat(wolf.x, wolf.y - 52, '驱散了影狼', '#9fd8ff');
    }
  }
  return hits;
}

/** Eat a berry: +25 hunger. Returns false with nothing to eat. */
export function eatBerry(player, inv) {
  if (!takeItem(inv, 'berry', 1)) return false;
  player.hunger = Math.min(100, player.hunger + 25);
  return true;
}

/** Eat a mushroom: +1 heart and +10 hunger. Returns false with nothing to eat. */
export function eatMushroom(player, inv) {
  if (!takeItem(inv, 'mushroom', 1)) return false;
  player.hp = Math.min(player.maxHp, player.hp + 1);
  player.hunger = Math.min(100, player.hunger + 10);
  return true;
}

/** Feed one wood to the campfire. Returns the fuel gained, or 0. */
export function feedCampfire(player, fire, inv) {
  if (!takeItem(inv, 'wood', 1)) return 0;
  return feedFire(fire);
}

/** Hunger drains; an empty belly eats the keeper's health. Returns true on a starve tick. */
export function updateHunger(player, dt) {
  player.hunger -= dt * 0.42;
  if (player.hunger > 0) {
    player.starveTimer = 0;
    return false;
  }
  player.hunger = 0;
  player.starveTimer += dt;
  if (player.starveTimer >= 5) {
    player.starveTimer = 0;
    hurtPlayer(player, 1);
    return true;
  }
  return false;
}

/** Lose hearts to a bite or to starvation. */
export function hurtPlayer(player, n) {
  player.hp = Math.max(0, player.hp - n);
  player.hurtTimer = 0.45;
}
