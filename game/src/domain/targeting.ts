import type { Enemy } from './combat.ts';
import type { Point, Solid } from './movement.ts';
import { angleDelta } from './movement.ts';
import { clearPath } from './navigation.ts';
import { WARRIOR } from '../content/classes/warrior.ts';

export function inArc(origin: Point, target: Point, yaw: number, range: number, arc: number, radius: number): boolean {
  const dx = target.x - origin.x,
    dz = target.z - origin.z;
  if (Math.hypot(dx, dz) > range + radius) return false;
  return Math.abs(angleDelta(yaw, Math.atan2(-dx, -dz))) <= arc / 2 + 1e-8;
}
export function chooseTarget(
  origin: Point,
  enemies: readonly Enemy[],
  currentId: number | undefined,
  solids: readonly Solid[],
  range: number = WARRIOR.basic.range,
  lineClear: (from: Point, to: Point, padding: number) => boolean = (from, to, padding) =>
    clearPath(from, to, solids, padding),
): number | undefined {
  let nearest: Enemy | undefined;
  let nearestDistance = Infinity;
  let current: Enemy | undefined;
  let currentDistance = 0;
  let currentVisible: boolean | undefined;
  for (const enemy of enemies) {
    if (enemy.dead || !(enemy.hp > 0) || !(enemy.spawnRemaining <= 0)) continue;
    const distance = Math.hypot(enemy.x - origin.x, enemy.z - origin.z);
    if (!(distance <= range + enemy.radius)) continue;
    if (enemy.id === currentId) {
      current = enemy;
      currentDistance = distance;
    }
    if (nearest && (distance > nearestDistance || (distance === nearestDistance && enemy.id >= nearest.id))) continue;
    const visible = lineClear(origin, enemy, 0.04);
    if (enemy === current) currentVisible = visible;
    if (!visible) continue;
    nearest = enemy;
    nearestDistance = distance;
  }
  if (!nearest) return undefined;
  if (current && nearestDistance > currentDistance * 0.75 && (currentVisible ?? lineClear(origin, current, 0.04)))
    return current.id;
  return nearest.id;
}
