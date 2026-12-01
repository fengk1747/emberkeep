// World generation for Emberkeep: one island, one campfire at its heart, and the
// things a keeper gathers — trees, stones, berry bushes — scattered by a fixed seed.
// Mushrooms only grow after dark, in the woods.

import { mulberry32 } from './random.js';

export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const FIRE_X = 1300;
export const FIRE_Y = 900;

/** Build a fresh world from a seed. Nodes carry `amount` (how much is left to take). */
export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const placed = [];
  const farEnough = (x, y, minGap) => {
    if (Math.hypot(x - FIRE_X, y - FIRE_Y) < 230) return false;
    for (const p of placed) {
      if (Math.hypot(x - p.x, y - p.y) < minGap) return false;
    }
    return true;
  };
  const scatter = (count, minGap, make) => {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < count * 60) {
      guard++;
      const x = 120 + rng.next() * (WORLD_W - 240);
      const y = 120 + rng.next() * (WORLD_H - 240);
      if (!farEnough(x, y, minGap)) continue;
      const node = make(x, y, rng);
      placed.push(node);
      out.push(node);
    }
    return out;
  };

  const trees = scatter(46, 95, (x, y, r) => ({
    kind: 'tree', x, y, amount: 3, max: 3,
    sway: r.next() * Math.PI * 2, size: 0.85 + r.next() * 0.45,
  }));
  const rocks = scatter(26, 90, (x, y, r) => ({
    kind: 'rock', x, y, amount: 3, max: 3, size: 0.8 + r.next() * 0.5,
  }));
  const bushes = scatter(16, 110, (x, y, r) => ({
    kind: 'bush', x, y, amount: 4, max: 4, size: 0.9 + r.next() * 0.35,
  }));

  return {
    seed,
    trees,
    rocks,
    bushes,
    mushrooms: [],
    fences: [],
    traps: [],
    woodpiles: [],
  };
}

/** At nightfall, mushrooms sprout in the woods near trees. Called once per night. */
export function sproutMushrooms(world, rng) {
  world.mushrooms = [];
  for (let i = 0; i < 9; i++) {
    const tree = world.trees[Math.floor(rng.next() * world.trees.length)];
    if (!tree) break;
    world.mushrooms.push({
      kind: 'mushroom',
      x: tree.x + (rng.next() - 0.5) * 170,
      y: tree.y + (rng.next() - 0.5) * 170,
      amount: 1, max: 1,
      glow: rng.next() * Math.PI * 2,
    });
  }
}

/** All gatherable nodes in one list, for the player and the renderer. */
export function allNodes(world) {
  return [...world.trees, ...world.rocks, ...world.bushes, ...world.mushrooms];
}

/** A node is spent when nothing is left to take from it. */
export function nodeSpent(node) {
  return node.amount <= 0;
}

/** At dawn every spent bush and tree grows back, and the night's mushrooms rot away. */
export function regrowAtDawn(world) {
  for (const node of [...world.trees, ...world.bushes]) node.amount = node.max;
  world.mushrooms = [];
}

/** Is a point blocked by a solid node (tree trunk or rock)? */
export function solidAt(world, x, y, radius) {
  for (const node of [...world.trees, ...world.rocks]) {
    if (nodeSpent(node)) continue;
    const hit = node.kind === 'tree' ? 22 : 26;
    if (Math.hypot(x - node.x, y - node.y) < hit + radius) return node;
  }
  return null;
}
