import type { Point } from '../domain/movement.ts';
import type { ObjectKind } from './exploration.ts';

export type ExpeditionId = 'exterior' | 'stone-heart';

export const EXPEDITION_TITLES: Readonly<Record<ExpeditionId, string>> = {
  exterior: 'Los dominios exteriores',
  'stone-heart': 'El corazón de piedra',
};

export type InteriorExpeditionLayout = {
  id: 'stone-heart';
  start: Point & { yaw: number };
  arrivalName: string;
  objects: readonly (Point & { kind: ObjectKind; region: string; amount: number; uses: number })[];
};

type ConnectorCache = {
  from: string;
  region: string;
  approach: Point;
  point: Point;
};

export type ExpeditionLayout = {
  start: Point & { yaw: number };
  arrivalName: string;
  chest: Point;
  supply: Point;
  coins: Point;
  shop: Point;
  capture: Point;
  watchCapture?: Point;
  altar?: Point;
  roadsidePlacement?: boolean;
  connectorCaches?: readonly ConnectorCache[];
  bossApproach?: readonly Point[];
};

export type PlayableLayout = ExpeditionLayout | InteriorExpeditionLayout;

// Shared arrival, opening guards and early activities for the exterior scenario.
export const EXPEDITION: ExpeditionLayout = {
  start: { x: 20, z: 205, yaw: Math.atan2(16, 223) },
  arrivalName: 'Llegada de la expedición',
  roadsidePlacement: true,
  chest: { x: 25, z: 195 },
  supply: { x: 12, z: 199 },
  coins: { x: 20, z: 194 },
  shop: { x: 35, z: 180 },
  // Eight metres north of the E0 sketch, clear of the abbey's existing rewards.
  capture: { x: -20, z: 102 },
  watchCapture: { x: 107.25, z: 76 },
  altar: { x: -3.5, z: 130.25 },
  // The Castellano manifests outside the closed portcullis, on the approach to the gate.
  bossApproach: [
    { x: 4, z: -10 },
    { x: 4, z: -5 },
    { x: 4, z: 0 },
  ],
  // Loose rewards move from landmark pairs into the longest stretches between opportunities.
  connectorCaches: [
    {
      from: 'Gran explanada del sur',
      region: 'Camino de la fortaleza',
      approach: { x: -2.29, z: 91.41 },
      point: { x: 3, z: 90 },
    },
    {
      from: 'Campos del asedio',
      region: 'Circuito del asedio',
      approach: { x: -36.24, z: 167.7 },
      point: { x: -37, z: 172.5 },
    },
    {
      from: 'Camino de las caravanas',
      region: 'Circuito de la atalaya',
      approach: { x: 90, z: 154 },
      point: { x: 85, z: 154 },
    },
    {
      from: 'Pradera de poniente',
      region: 'Paso de poniente',
      approach: { x: -65.78, z: 47.95 },
      point: { x: -64, z: 51 },
    },
    {
      from: 'Encrucijada del exilio',
      region: 'Travesía de la abadía',
      approach: { x: 52.52, z: 124.57 },
      point: { x: 53, z: 128.5 },
    },
    {
      from: 'Linde del bosque',
      region: 'Paso de las ruinas',
      approach: { x: 9.37, z: 77.57 },
      point: { x: 11, z: 80.5 },
    },
    {
      from: 'Atalaya lejana',
      region: 'Ronda de la muralla',
      approach: { x: 37.92, z: 31.59 },
      point: { x: 41, z: 30 },
    },
    {
      from: 'Torre del este',
      region: 'Camino de la fortaleza',
      approach: { x: 4, z: 15 },
      point: { x: 9.5, z: 15 },
    },
  ],
};

export const OPENING_GUARD_OFFSETS = [
  { x: -3, z: -6.5 },
  { x: 4, z: -9 },
  { x: 8, z: -5.5 },
  { x: -8, z: -8 },
  { x: 10, z: -13 },
] as const;
