import { actionStats, BOSS_ATTACK_CUES } from './enemies.ts';
import type { Attack } from '../domain/combat.ts';

export function castellanAttackPhase(attack?: Attack) {
  if (!attack) return 'idle';
  const { windup, active } = actionStats('boss', attack.action);
  // The swept charge marks release on colliding with a wall. The volley uses release to launch its bolts.
  if (attack.action === 'charge' && attack.released) return 'interrupted';
  if (attack.age + 1e-8 < windup) return 'windup';
  return attack.age < windup + active - 1e-8 ? 'impact' : 'recovery';
}

export function castellanAttackLabel(attack?: Attack) {
  const phase = castellanAttackPhase(attack);
  const action = attack?.action ?? 'melee';
  const cue = BOSS_ATTACK_CUES[action];
  switch (phase) {
    case 'idle':
      return 'Reposicionándose';
    case 'interrupted':
      return 'Arremetida interrumpida · aprovecha la apertura';
    case 'recovery':
      return action === 'volley'
        ? 'En recuperación · vigila los virotes en vuelo'
        : 'En recuperación · aprovecha la apertura';
    default:
      return cue ? `${cue.name} · ${cue.instruction}` : 'Prepárate para esquivar';
  }
}
