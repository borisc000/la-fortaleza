import * as THREE from 'three';
import { beveledBox, type EnemyPartBuilder, shade } from './enemy-shapes.ts';

function plate(points: readonly (readonly [number, number])[], depth: number) {
  return new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth,
    bevelEnabled: false,
  }).translate(0, 0, -depth / 2);
}

export function addProtectorKit(put: EnemyPartBuilder) {
  const shield = [
    [-0.55, 0.37],
    [-0.45, 0.54],
    [0.45, 0.54],
    [0.55, 0.37],
    [0.49, -0.32],
    [0.33, -0.51],
    [-0.33, -0.51],
    [-0.49, -0.32],
  ] as const;
  put('arm0', 'iron', shade(plate(shield, 1), 1.39, 0.29), -0.14, -0.35, -0.22, 0.61, 1, 0.067);
  put('arm0', 'cloth', shade(plate(shield, 1), 0.8, 0.38), -0.14, -0.35, -0.26, 0.5, 0.87, 0.022);
  for (const y of [-0.58, -0.09]) put('arm0', 'iron', shade(beveledBox(), 1.45), -0.14, y, -0.282, 0.49, 0.072, 0.019);
  put('arm0', 'bone', shade(beveledBox(), 1.12), -0.14, -0.32, -0.298, 0.062, 0.24, 0.016);
  put('arm0', 'bone', shade(beveledBox(), 1.12), -0.14, -0.32, -0.299, 0.22, 0.048, 0.017);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'arm0' : 'arm1';
    put(arm, 'iron', shade(beveledBox(), 1.15), side * 0.07, -0.055, -0.009, 0.24, 0.23, 0.33, -0.12, side * 0.27);
    put(arm, 'cloth', shade(beveledBox(), 0.88), side * 0.08, -0.2, 0.017, 0.18, 0.23, 0.22, 0, side * 0.09);
  }
  put('body', 'iron', shade(beveledBox(), 1.1), 0, 1.229, -0.017, 0.43, 0.45, 0.32, 0.09);
  put('body', 'cloth', shade(beveledBox(), 1.22), 0, 0.903, -0.132, 0.235, 0.42, 0.043, 0.11, -0.045);
  put('body', 'iron', shade(new THREE.CylinderGeometry(0.39, 0.5, 1, 8), 1.34), 0, 1.69, -0.06, 0.32, 0.16, 0.32);
  put('body', 'dark', shade(beveledBox(), 0.76), 0, 1.643, -0.194, 0.196, 0.05, 0.024);
  put('arm1', 'dark', shade(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), 1), 0.04, -0.586, -0.12, 0.065, 0.23, 0.065);
  put('arm1', 'iron', shade(beveledBox(), 1.14), 0.04, -0.73, -0.123, 0.11, 0.18, 0.105, 0, 0, 0.26);
}

export function addCasterKit(put: EnemyPartBuilder) {
  const mantle = [
    [-0.48, 0.46],
    [0.46, 0.45],
    [0.35, 0.1],
    [0.42, -0.35],
    [0.15, -0.5],
    [0.08, -0.35],
    [-0.19, -0.47],
    [-0.39, -0.55],
    [-0.32, -0.22],
  ] as const;
  put('body', 'cloth', shade(plate(mantle, 0.2), 1.21, 0.44), 0, 1.12, 0.135, 0.49, 0.84, 0.07, -0.11);
  put('body', 'cloth', shade(plate(mantle, 0.2), 0.92, 0.46), 0, 0.97, -0.153, 0.33, 0.82, 0.062, 0.065);
  put('body', 'bone', shade(beveledBox(), 0.91), 0, 1.263, -0.162, 0.084, 0.3, 0.02, 0.05, -0.05);
  put(
    'body',
    'cloth',
    shade(new THREE.CylinderGeometry(0.21, 0.51, 1, 8), 1.07, 0.3),
    0,
    1.406,
    0.009,
    0.55,
    0.25,
    0.37,
    0.06,
  );
  put(
    'body',
    'cloth',
    shade(new THREE.ConeGeometry(0.5, 1, 5), 1.08, 0.48),
    0,
    1.765,
    -0.035,
    0.4,
    0.43,
    0.32,
    -0.16,
    0.05,
  );
  for (const side of [-1, 1])
    put('body', 'cloth', shade(beveledBox(), 0.89), side * 0.13, 1.591, -0.054, 0.09, 0.32, 0.234, -0.14, -side * 0.15);
  for (const [arm, side] of [
    ['arm0', -1],
    ['arm1', 1],
  ] as const)
    put(
      arm,
      'cloth',
      shade(new THREE.CylinderGeometry(0.49, 0.35, 1, 7), 0.96),
      side * 0.032,
      -0.16,
      -0.012,
      0.19,
      0.36,
      0.19,
    );

  // The tall caged censer distinguishes the caster even when turned away.
  put(
    'arm1',
    'dark',
    shade(new THREE.CylinderGeometry(0.38, 0.5, 1, 6), 1.28, 0.27),
    0.059,
    -0.177,
    -0.139,
    0.078,
    1.52,
    0.073,
  );
  put('arm1', 'iron', shade(new THREE.TorusGeometry(0.5, 0.108, 4, 6), 1.64), 0.059, 0.646, -0.139, 0.25, 0.32, 0.22);
  put(
    'arm1',
    'iron',
    shade(new THREE.TorusGeometry(0.5, 0.108, 4, 6), 1.64),
    0.059,
    0.646,
    -0.139,
    0.25,
    0.32,
    0.22,
    0,
    0,
    Math.PI / 2,
  );
  put('arm1', 'glow', shade(new THREE.OctahedronGeometry(0.5), 1.1), 0.059, 0.645, -0.139, 0.144, 0.199, 0.144);
}
