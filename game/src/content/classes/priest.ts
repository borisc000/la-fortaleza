import type { ClassDefinition } from '../class-definition.ts';

export const PRIEST: ClassDefinition = {
  id: 'priest',
  name: 'Sacerdote',
  stats: { hp: 105, armor: 0, protection: 0.4 },
  movement: {
    speed: 5,
    maxSpeed: 6.5,
    radius: 0.4,
    height: 1.86,
    turnSpeed: 14,
  },
  weapon: { id: 'votive-staff', name: 'Proyectil votivo' },
  basic: {
    damage: 24,
    range: 9,
    arc: 0,
    windup: 0.18,
    active: 0.04,
    duration: 0.4,
    cooldown: 0.8,
  },
  passive: { id: 'vigil', name: 'Amparo votivo' },
  skill: { id: 'cataclysm', name: 'Liturgia' },
  affinities: {
    water: {
      description: 'Empapa y ralentiza durante 3 s. Cada cuarto proyectil estalla y concede una barrera.',
      upgradeDescription: '+10 % de daño elemental por rango. La barrera otorga 10/13/16 puntos.',
      mastery: 'Bendición de la marea',
      masteryDescription: 'Liturgia aumenta su radio hasta un 25 % y empuja a los enemigos hacia fuera.',
    },
    earth: {
      description: 'Aplica Quebranto durante 3 s. Cada cuarto proyectil estalla y concede una barrera.',
      upgradeDescription: '+10 % de daño elemental por rango. La barrera otorga 10/13/16 puntos.',
      mastery: 'Bendición del umbral',
      masteryDescription: 'Liturgia duplica su último pulso. Con Último sello, duplica el penúltimo.',
    },
  },
};

export const PRIEST_WARD = {
  strength: [10, 13, 16],
  duration: 3,
  cooldown: 4,
} as const;
