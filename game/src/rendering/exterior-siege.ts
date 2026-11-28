import * as THREE from 'three';
import { buildLadder, buildShield, buildStake, type Kit, type PieceMaterials } from './exterior-pieces.ts';

function buildSill(kit: Kit, m: PieceMaterials, x: number, z: number) {
  // Keep the existing solid sill and the three uprights in their original order.
  kit.box(x, 0.3, z, 7, 0.6, 0.7, m.wood, true);
  for (const dx of [-2.5, 0, 2.5]) kit.box(x + dx, 1, z, 0.28, 2, 0.28, m.wood, true, 0.12);
}

function buildSplitRail(
  kit: Kit,
  wood: THREE.Material,
  from: THREE.Vector3,
  to: THREE.Vector3,
  width: number,
  depth: number,
) {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const tip = Math.min(0.26, length * 0.25);
  const outline = new THREE.Shape();
  outline.moveTo(0, -width / 2);
  outline.lineTo(length - tip, -width / 2);
  outline.lineTo(length, -width * 0.27);
  outline.lineTo(length - tip * 0.73, -width * 0.05);
  outline.lineTo(length - tip * 0.17, width * 0.16);
  outline.lineTo(length - tip, width / 2);
  outline.lineTo(0, width / 2);
  outline.closePath();
  const rail = kit.metreUV(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false }));
  rail.translate(0, 0, -depth / 2);
  rail.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize()));
  kit.add(rail, wood, from.toArray());
}

function tornCloth() {
  const cloth = new THREE.Shape();
  cloth.moveTo(0, 0.03);
  cloth.lineTo(0.98, -0.07);
  cloth.lineTo(0.83, -0.39);
  cloth.lineTo(0.89, -0.68);
  cloth.lineTo(0.67, -0.55);
  cloth.lineTo(0.61, -1.04);
  cloth.lineTo(0.48, -0.91);
  cloth.lineTo(0.34, -1.15);
  cloth.lineTo(0.29, -0.96);
  cloth.lineTo(0, -1.1);
  cloth.closePath();

  const rip = new THREE.Path();
  rip.moveTo(0.48, -0.25);
  rip.lineTo(0.38, -0.54);
  rip.lineTo(0.58, -0.49);
  rip.lineTo(0.64, -0.29);
  rip.closePath();
  cloth.holes.push(rip);
  return new THREE.ShapeGeometry(cloth);
}

function buildStonePacking(kit: Kit, m: PieceMaterials, x: number, z: number, turn: number) {
  for (const [dx, dz, size, heading] of [
    [-0.29, 0.16, 0.31, 0.1],
    [0.19, 0.2, 0.22, 0.7],
    [0.37, -0.12, 0.18, -0.5],
    [-0.05, -0.31, 0.25, 1.4],
  ]) {
    const rock = new THREE.IcosahedronGeometry(1, 0);
    rock.scale(size * 1.35, size * 0.62, size);
    kit.add(rock, m.trim, [x + dx, size * 0.5, z + dz], heading + turn);
  }
}

function buildNorthernLine(kit: Kit, m: PieceMaterials, x: number, z: number) {
  buildSill(kit, m, x, z);
  const point = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, y, z + dz);
  buildSplitRail(kit, m.wood, point(-2.65, 1.52, 0.19), point(0.7, 1.36, 0.28), 0.3, 0.2);
  buildSplitRail(kit, m.wood, point(2.65, 1.05, 0.16), point(1.14, 0.77, 0.26), 0.23, 0.16);
  buildSplitRail(kit, m.wood, point(-2.53, 0.44, -0.16), point(-1.08, 1.2, 0), 0.2, 0.14);
  for (const [dx, y, dz] of [
    [-2.5, 1.56, 0.31],
    [0, 1.43, 0.39],
    [2.5, 1.04, 0.29],
  ])
    kit.box(x + dx, y, z + dz, 0.075, 0.21, 0.044, m.iron);
  buildStonePacking(kit, m, x - 2.49, z - 0.58, 0.25);
  buildStonePacking(kit, m, x + 2.58, z + 0.54, 1);
  buildStake(kit, m, point(-3.17, 0.05, 0.98), point(-2.04, 0.77, 0.57));
  buildShield(kit, m, x + 2.39, z + 0.93, 0.93, 0.95);

  const poleX = 0.05;
  kit.cylinderBetween(point(poleX, 0.3, -0.14), point(poleX, 2.63, -0.14), 0.035, 0.025, m.bark);
  kit.add(tornCloth(), m.banner, point(poleX, 2.53, -0.14).toArray(), 1.31);
  kit.add(new THREE.ConeGeometry(0.055, 0.19, 6), m.iron, point(poleX, 2.7, -0.14).toArray());
}

function buildSouthernBreach(kit: Kit, m: PieceMaterials, x: number, z: number) {
  buildSill(kit, m, x, z);
  const point = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, y, z + dz);
  buildSplitRail(kit, m.wood, point(-2.67, 1.49, -0.04), point(-1.18, 1.07, 0.67), 0.24, 0.17);
  buildSplitRail(kit, m.wood, point(2.58, 1.06, -0.19), point(1.27, 0.24, -0.86), 0.24, 0.18);
  buildSplitRail(kit, m.wood, point(-1.26, 0.16, 1.61), point(0.85, 0.2, 0.89), 0.22, 0.13);
  for (const [dx, dz, heading] of [
    [-2.9, 1.15, -0.38],
    [-1.72, -1.51, 0.26],
    [1.41, 1.53, -0.6],
  ])
    kit.box(x + dx, 0.1, z + dz, 0.15, 0.14, 0.71, m.wood, false, heading);
  buildStonePacking(kit, m, x - 2.75, z - 0.53, -0.3);
  buildStake(kit, m, point(-2.88, 0.12, -0.5), point(-1.42, 0.11, 0.15));
  buildStake(kit, m, point(2.08, 0.09, 0.87), point(2.85, 0.27, 1.55));
  buildShield(kit, m, x - 1.54, z - 1.03, 0.16, -0.42);

  kit.cylinderBetween(point(1.96, 0.074, -1.62), point(1.96, 0.074, -0.24), 0.032, 0.027, m.bark);
  const fallen = tornCloth();
  fallen.rotateX(-Math.PI / 2);
  kit.add(fallen, m.banner, point(1.96, 0.06, -1.49).toArray());
}

function buildMillRelayDebris(kit: Kit, m: PieceMaterials, x: number, z: number) {
  const point = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, y, z + dz);
  buildLadder(kit, m, point(-3.13, 0.12, 0.58), point(0.08, 0.17, -0.52), 4);
  buildSplitRail(kit, m.wood, point(1.8, 0.14, 0.62), point(-0.1, 0.19, 1.24), 0.21, 0.16);
  buildStake(kit, m, point(0.4, 0.16, 1.59), point(2.34, 0.12, 1.32));
  buildStake(kit, m, point(2.86, 0.1, -0.42), point(1.07, 0.38, -0.84));
  buildStonePacking(kit, m, x + 0.84, z - 0.68, 0.3);
  buildShield(kit, m, x + 2.68, z + 0.45, 0.14, 1.4);
}

export function buildSiegeField(kit: Kit, materials: PieceMaterials) {
  buildNorthernLine(kit, materials, -113, 145);
  buildSouthernBreach(kit, materials, -112, 171);
  buildMillRelayDebris(kit, materials, -104, 125);
}
