// Crafting for Emberkeep: four recipes that turn a day's gathering into a night's
// survival. The fire upgrade and the torch are instant; the fence and the trap are
// placed by hand, in the light, before dark.

import { canAfford, payCost, costLabel } from './items.js';
import { upgradeFire } from './fire.js';

export const RECIPES = [
  {
    id: 'upgrade',
    name: '篝火升级',
    desc: '火光更大，烧得更久',
    icon: '🔥',
    cost: [['wood', 6], ['stone', 4]],
    key: '1',
  },
  {
    id: 'torch',
    name: '火把',
    desc: '夜里随身一圈小光',
    icon: '🔦',
    cost: [['wood', 2]],
    key: '2',
  },
  {
    id: 'fence',
    name: '木栅栏',
    desc: '挡住影狼的一次扑咬',
    icon: '🚧',
    cost: [['wood', 4]],
    key: '3',
  },
  {
    id: 'trap',
    name: '陷阱',
    desc: '狼踩中定身 5 秒',
    icon: '🪤',
    cost: [['wood', 2], ['stone', 2]],
    key: '4',
  },
];

/** The recipe list with live affordability and cost labels, for the menu. */
export function recipeView(inv, fire) {
  return RECIPES.map((r) => {
    const maxed = r.id === 'upgrade' && fire.level >= 3;
    return {
      ...r,
      costText: costLabel(r.cost),
      afford: !maxed && canAfford(inv, r.cost),
      maxed,
    };
  });
}

/**
 * Craft one recipe. Returns a message for the toast line, or null when it cannot
 * be made. Fences go into the pack; traps go straight to the hand for placing.
 */
export function craftRecipe(state, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return null;
  if (id === 'upgrade') {
    if (state.fire.level >= 3) return '篝火已升到顶级';
    const near = Math.hypot(state.player.x - state.fire.x, state.player.y - state.fire.y) < 170;
    if (!near) return '要站在篝火旁才能升级';
    if (!canAfford(state.inv, recipe.cost)) return '材料不够';
    payCost(state.inv, recipe.cost);
    upgradeFire(state.fire);
    return `篝火升到 ${state.fire.level} 级，火光更亮了`;
  }
  if (id === 'torch') {
    if (!canAfford(state.inv, recipe.cost)) return '材料不够';
    payCost(state.inv, recipe.cost);
    state.inv.torch += 1;
    return '做好了一个火把';
  }
  if (id === 'fence') {
    if (!canAfford(state.inv, recipe.cost)) return '材料不够';
    payCost(state.inv, recipe.cost);
    state.inv.fence += 1;
    return '做好了一段木栅栏，按 6 拿出来放置';
  }
  if (id === 'trap') {
    if (!canAfford(state.inv, recipe.cost)) return '材料不够';
    payCost(state.inv, recipe.cost);
    state.placing = 'trap';
    state.craftOpen = false;
    return '拿着陷阱，点击地面放置';
  }
  return null;
}

/** Begin placing a fence from the pack. Returns false with none to place. */
export function startPlacingFence(state) {
  if (state.inv.fence <= 0) return false;
  state.placing = 'fence';
  state.craftOpen = false;
  return true;
}

/** Drop the held fence or trap at a world point. Returns a toast message or null. */
export function placeHeld(state, wx, wy) {
  if (state.placing === 'fence') {
    if (state.inv.fence <= 0) {
      state.placing = null;
      return null;
    }
    state.inv.fence -= 1;
    state.world.fences.push({ x: wx, y: wy, broken: false });
    if (state.inv.fence <= 0) state.placing = null;
    return '木栅栏立好了';
  }
  if (state.placing === 'trap') {
    state.world.traps.push({ x: wx, y: wy, armed: true, cooldown: 0 });
    state.placing = null;
    return '陷阱埋好了';
  }
  return null;
}

/** Cancel whatever the keeper is holding. */
export function cancelPlacing(state) {
  state.placing = null;
}
