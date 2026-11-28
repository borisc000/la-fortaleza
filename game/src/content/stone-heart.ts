import type { EnemyKind } from './enemies.ts';
import type { InteriorExpeditionLayout } from './expedition.ts';
import type { Bounds, Point } from '../domain/movement.ts';

export const STONE_HEART_BOUNDS: Bounds = { minX: -37, maxX: 25, minZ: -44, maxZ: 38 };
export const STONE_HEART_CAPTAIN = 'Capitán de la guarnición';
export const STONE_HEART_SHRINE = {
  id: 'shrine',
  kind: 'shrine',
  name: 'Santuario del salón',
  x: -11.75,
  z: -38.55,
} as const;

// North is −Z. The floor footprints and openings below are shared by the plan,
// the rendered blockout and the mission. Each expedition has its own origin.
export const STONE_HEART_PLAN = {
  rooms: {
    entry: {
      name: 'Portón interior',
      floor: { x: 0, z: 31.9, width: 11.7, depth: 12.2 },
      regionFromZ: 25,
    },
    courtyard: { name: 'Patio de armas', floor: { x: 0, z: 9.3, width: 46, depth: 33 } },
    armory: { name: 'Armería', floor: { x: -29.8, z: 12.4, width: 13.6, depth: 18.4 } },
    passage: { name: 'Paso del rastrillo', floor: { x: 0, z: -11.2, width: 11.7, depth: 8 } },
    hall: {
      name: 'Salón principal',
      floor: { x: 0, z: -29.6, width: 31.6, depth: 28.8 },
      regionUntilZ: -16,
    },
  },
  apertures: {
    entry: { x: 0, z: 25.8, spring: 3.84, span: 10, rise: 2.8, rotation: 0 },
    gate: { x: 0, z: -7.2, spring: 3.77, span: 9.6, rise: 2.95, rotation: 0 },
    hall: { x: 0, z: -15.2, spring: 3.62, span: 9.6, rise: 3, rotation: 0 },
    armory: { x: -23, z: 12.6, spring: 3.28, span: 8.9, rise: 2.45, rotation: Math.PI / 2 },
  },
  route: {
    start: { x: 0, z: 29, yaw: 0 },
    courtyard: { x: 0, z: 9.5 },
    hallApproach: { x: 0, z: -16.5, name: 'Paso al salón' },
    beacon: { id: 'beacon', kind: 'beacon', x: 0, z: -37.6 },
  },
  entrances: {
    courtyardZ: 22,
    hall: { z: -16.1, halfWidth: 14.3 },
  },
  hallBays: [-21.5, -29, -36.5],
  sealedStair: { x: 10.35, z: -41.77 },
} as const;

const { rooms, apertures, route } = STONE_HEART_PLAN;

// The northbound route runs on -Z. Rectangular walls also define the combat and camera collision volumes.
export type StoneBlock = Point & {
  width: number;
  depth: number;
  height: number;
};

export function stoneBounds(block: StoneBlock) {
  return {
    min: { x: block.x - block.width / 2, y: 0, z: block.z - block.depth / 2 },
    max: { x: block.x + block.width / 2, y: block.height, z: block.z + block.depth / 2 },
  };
}

export const STONE_HEART_WALLS: readonly StoneBlock[] = [
  // Portón de entrada y patio.
  { x: -5.8, z: 31.4, width: 1.6, depth: 12.8, height: 7 },
  { x: 5.8, z: 31.4, width: 1.6, depth: 12.8, height: 7 },
  { x: 0, z: 37.2, width: 11.6, depth: 1.6, height: 4.8 },
  { x: -14, z: apertures.entry.z, width: 18, depth: 2, height: 7.4 },
  { x: 14, z: apertures.entry.z, width: 18, depth: 2, height: 7.4 },
  { x: 23, z: 9.4, width: 2, depth: 34.8, height: 7.5 },
  { x: apertures.armory.x, z: 22, width: 2, depth: 9.8, height: 7.5 },
  { x: apertures.armory.x, z: 0, width: 2, depth: 16.2, height: 7.5 },
  { x: -14, z: apertures.gate.z, width: 18.4, depth: 2, height: 8.6 },
  { x: 14, z: apertures.gate.z, width: 18.4, depth: 2, height: 8.6 },

  // Armería de poniente. El vano lateral mide nueve metros.
  { x: -36.1, z: 12.4, width: 1.8, depth: 18.6, height: 6.4 },
  { x: -29.2, z: 3.3, width: 14.4, depth: 1.6, height: 6.4 },
  { x: -29.2, z: 21.3, width: 14.4, depth: 1.6, height: 6.4 },

  // Pasaje corto y salón. Los pilares dejan libres la nave y dos flancos.
  { x: -5.6, z: -11.2, width: 1.6, depth: 8.8, height: 7.2 },
  { x: 5.6, z: -11.2, width: 1.6, depth: 8.8, height: 7.2 },
  { x: -10.4, z: apertures.hall.z, width: 11.2, depth: 1.8, height: 8.8 },
  { x: 10.4, z: apertures.hall.z, width: 11.2, depth: 1.8, height: 8.8 },
  { x: -15.3, z: -29.4, width: 1.8, depth: 28.8, height: 9.4 },
  { x: 15.3, z: -29.4, width: 1.8, depth: 28.8, height: 9.4 },
  { x: 0, z: -43.1, width: 31, depth: 1.8, height: 10 },
];

export const STONE_HEART_COLUMNS: readonly StoneBlock[] = STONE_HEART_PLAN.hallBays.flatMap(z =>
  [-8.35, 8.35].map(x => ({ x, z, width: 1.62, depth: 1.62, height: 8.4 })),
);

export const STONE_HEART_SHRINE_PEDESTAL = {
  x: STONE_HEART_SHRINE.x,
  z: STONE_HEART_SHRINE.z - 1.35,
  width: 1.65,
  depth: 0.85,
  height: 2.3,
};
export const STONE_HEART_SOLIDS = [...STONE_HEART_WALLS, ...STONE_HEART_COLUMNS, STONE_HEART_SHRINE_PEDESTAL].map(
  stoneBounds,
);
export const STONE_HEART_GATE: StoneBlock = {
  x: apertures.gate.x,
  z: apertures.gate.z,
  width: 9.8,
  depth: 0.48,
  height: 5.5,
};
export const STONE_HEART_BEACON = route.beacon;
export const STONE_HEART_ARCH = { x: route.hallApproach.x, z: route.hallApproach.z };
export const STONE_HEART_COURT = route.courtyard;

export const STONE_HEART_LAYOUT: InteriorExpeditionLayout = {
  id: 'stone-heart',
  start: route.start,
  arrivalName: rooms.entry.name,
  objects: [
    { kind: 'chest', x: -32.6, z: 14.2, region: rooms.armory.name, amount: 14, uses: 1 },
    { kind: 'shop', x: -31.6, z: 7.1, region: rooms.armory.name, amount: 0, uses: 1 },
    { kind: 'supply', x: -26.1, z: 17.1, region: rooms.armory.name, amount: 25, uses: 1 },
    { kind: 'coins', x: -27.8, z: 11.2, region: rooms.armory.name, amount: 7, uses: 1 },
    { kind: 'fountain', x: 13.4, z: -0.8, region: rooms.courtyard.name, amount: 35, uses: 2 },
    { kind: 'supply', x: 0.95, z: -11.4, region: rooms.passage.name, amount: 30, uses: 1 },
    { kind: 'supply', x: 10.8, z: -33.5, region: rooms.hall.name, amount: 24, uses: 1 },
  ],
};

export type StoneHeartSpawn = Point & { kind: EnemyKind };

export const COURT_GUARDS: readonly StoneHeartSpawn[] = [
  { x: -5.1, z: 11.6, kind: 'thrall' },
  { x: 5.1, z: 12.5, kind: 'thrall' },
  { x: -11.8, z: 9.4, kind: 'thrall' },
  { x: 10.8, z: 8.8, kind: 'thrall' },
  { x: -3.8, z: 3.3, kind: 'soldier' },
  { x: 4, z: 3.2, kind: 'soldier' },
  { x: 14.5, z: 0.8, kind: 'archer' },
];

export const COURT_REINFORCEMENTS: readonly StoneHeartSpawn[] = [
  { x: -17.5, z: -2.5, kind: 'soldier' },
  { x: 17, z: -2.2, kind: 'charger' },
  { x: -12, z: 2.5, kind: 'thrall' },
  { x: 12, z: 2.5, kind: 'thrall' },
  { x: -17, z: 19.5, kind: 'thrall' },
  { x: 17, z: 19.5, kind: 'archer' },
];

export const HALL_GUARDS: readonly StoneHeartSpawn[] = [
  { x: -4, z: -25.3, kind: 'soldier' },
  { x: 4, z: -25.6, kind: 'soldier' },
  { x: -10.9, z: -27.1, kind: 'thrall' },
  { x: 10.9, z: -28, kind: 'thrall' },
  { x: 2.9, z: -35.5, kind: 'charger' },
  { x: -12, z: -36.5, kind: 'archer' },
];

export const HALL_CAPTAIN: StoneHeartSpawn = { x: 0, z: -34.1, kind: 'elite' };

export function stoneHeartRegion(point: Point) {
  if (point.z >= rooms.entry.regionFromZ) return rooms.entry.name;
  if (point.z <= rooms.hall.regionUntilZ) return rooms.hall.name;
  if (point.z <= apertures.gate.z) return rooms.passage.name;
  return point.x <= apertures.armory.x ? rooms.armory.name : rooms.courtyard.name;
}
