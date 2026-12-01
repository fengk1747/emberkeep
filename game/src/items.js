// Inventory for Emberkeep: six slots of things the keeper carries. Wood is the
// pivot resource — fuel, fence and torch all spend it — so every count is visible.

export const SLOT_DEFS = [
  { key: 'wood', name: '木材', icon: '🪵' },
  { key: 'stone', name: '石头', icon: '🪨' },
  { key: 'berry', name: '浆果', icon: '🫐' },
  { key: 'mushroom', name: '蘑菇', icon: '🍄' },
  { key: 'torch', name: '火把', icon: '🔦' },
  { key: 'fence', name: '栅栏', icon: '🚧' },
];

/** An empty inventory. */
export function emptyInventory() {
  return { wood: 0, stone: 0, berry: 0, mushroom: 0, torch: 0, fence: 0 };
}

/** Add `n` of a resource. */
export function addItem(inv, key, n = 1) {
  inv[key] = (inv[key] ?? 0) + n;
}

/** Take `n` of a resource. Returns false when there is not enough. */
export function takeItem(inv, key, n = 1) {
  if ((inv[key] ?? 0) < n) return false;
  inv[key] -= n;
  return true;
}

/** Does the inventory hold at least `n` of a resource? */
export function hasItem(inv, key, n = 1) {
  return (inv[key] ?? 0) >= n;
}

/** Does the inventory cover every line of a cost list? */
export function canAfford(inv, cost) {
  return cost.every(([key, n]) => hasItem(inv, key, n));
}

/** Spend every line of a cost list. Assumes canAfford was checked first. */
export function payCost(inv, cost) {
  for (const [key, n] of cost) takeItem(inv, key, n);
}

/** A short Chinese label for a cost list, e.g. "木材×6 石头×4". */
export function costLabel(cost) {
  const names = { wood: '木材', stone: '石头', berry: '浆果', mushroom: '蘑菇', torch: '火把', fence: '栅栏' };
  return cost.map(([key, n]) => `${names[key] ?? key}×${n}`).join(' ');
}
