import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STONE_HEART_COLUMNS, STONE_HEART_GATE, STONE_HEART_PLAN, stoneBounds } from '../content/stone-heart.ts';
import type { Enemy } from '../domain/combat.ts';
import type { Solid } from '../domain/movement.ts';
import { clearPath } from '../domain/navigation.ts';
import { createKit } from './exterior-pieces.ts';
import type { Kit, PieceMaterials } from './exterior-pieces.ts';

export function batchStoneHeart(build: (kit: Kit) => void, fallback: THREE.Material) {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  build(
    createKit(
      {
        geometry(geometry, material) {
          const batch = byMaterial.get(material) ?? [];
          if (geometry.index) {
            batch.push(geometry.toNonIndexed());
            geometry.dispose();
          } else batch.push(geometry);
          byMaterial.set(material, batch);
        },
        solid() {},
      },
      fallback,
    ),
  );
  const group = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    const merged = mergeGeometries(geometries);
    if (!merged) throw new Error('Geometría incompatible en El corazón de piedra');
    for (const geometry of geometries) geometry.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function dressStoneHeart(
  kit: Kit,
  materials: PieceMaterials,
  paving: THREE.MeshStandardMaterial,
  brass: THREE.MeshStandardMaterial,
  cloth: THREE.MeshStandardMaterial,
) {
  const { stone, trim, keepStone, wood, iron, dark, slate } = materials;
  const { rooms, apertures } = STONE_HEART_PLAN;
  const yardFlags = paving.clone();
  yardFlags.color.set(0x69736a);
  yardFlags.normalScale.setScalar(0.24);
  const approachFlags = paving.clone();
  approachFlags.color.set(0xa4987e);
  approachFlags.normalScale.setScalar(0.25);

  // Flush paving separates the open drill lanes from the main approach.
  for (const x of [-15.6, 15.6]) {
    const z = rooms.courtyard.floor.z - 0.1;
    kit.box(x, 0.004, z, 10.7, 0.012, 27.1, yardFlags);
    for (const edge of [-5.35, 5.35]) kit.box(x + edge, 0.011, z, 0.13, 0.014, 27.1, trim);
    for (const z of [-4.3, 2.4, 15.4, 22.7]) kit.box(x, 0.011, z, 10.7, 0.014, 0.18, trim);
  }
  for (const z of [
    apertures.entry.z - 0.9,
    apertures.gate.z + 1.25,
    apertures.gate.z - 1.3,
    apertures.hall.z + 0.95,
    apertures.hall.z - 1.0,
  ])
    kit.box(0, 0.018, z, 9.45, 0.022, 0.74, approachFlags);
  for (const x of [-4.16, 4.16]) kit.box(x, 0.009, rooms.passage.floor.z - 0.17, 0.42, 0.018, 7.6, approachFlags);

  // Gate masonry and iron guides sit on the existing jambs, outside the usable aperture.
  const { z, width } = STONE_HEART_GATE;
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.66);
    kit.box(x, 3.3, z + 1.04, 1.05, 6.6, 0.15, keepStone);
    for (const y of [0.27, 3.76, 6.62]) kit.box(x, y, z + 1.135, 1.16, 0.26, 0.16, trim);
    kit.box(side * (width / 2 + 0.13), 2.95, z + 1.17, 0.19, 5.9, 0.12, iron);
    for (const y of [0.65, 1.9, 3.15, 4.4, 5.65])
      kit.box(side * (width / 2 + 0.13), y, z + 1.242, 0.09, 0.12, 0.055, brass);
    kit.box(side * 10.1, 1.06, z + 1.031, 4.65, 2.12, 0.12, keepStone);
    kit.box(side * 10.1, 2.18, z + 1.126, 4.76, 0.17, 0.19, trim);
  }

  // Reinforced rear racks and storage planks give the merchant a backdrop without crossing the room.
  kit.box(rooms.armory.floor.x + 0.1, 0.006, rooms.armory.floor.z - 0.05, 12.7, 0.016, 17.1, approachFlags);
  kit.box(-34.7, 0.017, rooms.armory.floor.z - 0.05, 2.15, 0.018, 16.55, wood);
  for (const armoryZ of [6.2, 18.55]) {
    kit.box(-34.92, 1.46, armoryZ, 0.16, 2.9, 2.25, keepStone);
    kit.box(-34.79, 1.13, armoryZ, 0.21, 0.13, 2.57, wood);
    kit.box(-34.79, 2.72, armoryZ, 0.22, 0.12, 2.57, wood);
    kit.box(-34.78, 1.95, armoryZ - 0.6, 0.09, 1.22, 0.11, iron);
    kit.box(-34.78, 1.84, armoryZ - 0.6, 0.11, 0.09, 0.34, brass);
    kit.box(-34.78, 1.95, armoryZ + 0.42, 0.09, 1.22, 0.11, iron);
    kit.box(-34.78, 1.84, armoryZ + 0.42, 0.11, 0.09, 0.34, brass);
  }
  for (const armoryZ of [7.67, 17.55]) {
    kit.box(-21.95, 2.45, armoryZ, 0.14, 4.9, 0.62, keepStone);
    kit.box(-21.86, 0.2, armoryZ, 0.19, 0.4, 0.71, trim);
    kit.box(-21.86, 3.34, armoryZ, 0.19, 0.2, 0.71, trim);
  }
  kit.box(-21.8, 3.08, 6.72, 0.07, 1.42, 1.52, trim);
  kit.box(-21.75, 3.08, 6.72, 0.08, 1.27, 1.36, dark);
  for (const side of [-1, 1]) {
    const low = new THREE.Vector3(-21.69, 2.68, 6.72 - side * 0.43);
    const high = new THREE.Vector3(-21.69, 3.52, 6.72 + side * 0.43);
    kit.cylinderBetween(low, high, 0.056, 0.023, brass);
    kit.box(-21.687, 2.83, 6.72 - side * 0.33, 0.06, 0.07, 0.26, iron);
  }

  // A raised stone backdrop frames the beacon from the aisle, leaving its interaction circle flush.
  for (const x of [-4.6, 4.6]) {
    kit.box(x, 3.07, -42.12, 0.68, 6.14, 0.21, keepStone);
    for (const y of [0.24, 2.76, 5.74]) kit.box(x, y, -41.97, 0.86, 0.19, 0.19, trim);
  }
  kit.box(0, 6.36, -42.08, 9.85, 0.68, 0.22, stone);
  kit.box(0, 6.36, -41.91, 8.35, 0.16, 0.085, brass);
  kit.box(0, 4.73, -42.02, 4.5, 2.44, 0.16, slate);
  kit.box(0, 4.68, -41.9, 1.63, 1.59, 0.065, cloth);
  for (const x of [-0.45, 0, 0.45]) kit.box(x, 4.68, -41.85, 0.11, 0.88, 0.07, brass);
  for (const x of [-6.2, 6.2]) kit.box(x, 0.007, -29.3, 0.55, 0.016, 23.8, approachFlags);
}

export function createHallColumns(materials: PieceMaterials, solids: readonly Solid[]) {
  const root = new THREE.Group();
  root.name = 'Pilares del salón';
  const columns = STONE_HEART_COLUMNS.map(column => {
    const shaft = materials.trim.clone();
    const cap = materials.stone.clone();
    const group = batchStoneHeart(kit => {
      kit.box(column.x, column.height / 2, column.z, column.width, column.height, column.depth, shaft);
      kit.box(column.x, 0.19, column.z, column.width, 0.38, column.depth, cap);
      kit.box(column.x, 7.34, column.z, 2.05, 0.4, 1.95, cap);
      kit.box(column.x, 6.88, column.z, column.width, 0.14, column.depth, cap);
    }, shaft);
    const bounds = stoneBounds(column);
    const box = new THREE.Box3(new THREE.Vector3().copy(bounds.min), new THREE.Vector3().copy(bounds.max));
    group.name = `Pilar ${column.x}, ${column.z}`;
    root.add(group);
    return { box, group, materials: [shaft, cap], opacity: 1 };
  });
  const target = new THREE.Vector3();
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const clip = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const focus = new THREE.Sphere(target, 0.9);
  return {
    root,
    update(dt: number, camera: THREE.PerspectiveCamera | undefined, hero: THREE.Vector3, enemies: readonly Enemy[]) {
      const inHall = camera && hero.z < STONE_HEART_PLAN.rooms.hall.regionUntilZ;
      if (inHall)
        clip.setFromProjectionMatrix(
          viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
      const threats = inHall
        ? enemies.filter(
            enemy =>
              !enemy.dead &&
              Math.hypot(enemy.x - hero.x, enemy.z - hero.z) <= 14 &&
              clearPath(hero, enemy, solids, 0.08),
          )
        : [];
      for (const column of columns) {
        const occluded =
          inHall &&
          threats.some(enemy => {
            for (const height of [1.35, 0.1]) {
              target.set(enemy.x, height, enemy.z);
              if (!clip.intersectsSphere(focus)) continue;
              ray.origin.copy(camera.position);
              ray.direction.subVectors(target, ray.origin).normalize();
              if (
                ray.intersectBox(column.box, hit) &&
                hit.distanceToSquared(ray.origin) < target.distanceToSquared(ray.origin)
              )
                return true;
            }
            return false;
          });
        const goal = occluded ? 0.18 : 1;
        const opacity = THREE.MathUtils.damp(column.opacity, goal, occluded ? 22 : 9, dt);
        const settledOpacity = Math.abs(opacity - goal) < 0.008 ? goal : opacity;
        if (column.opacity === settledOpacity) continue;
        column.opacity = settledOpacity;
        const faded = column.opacity < 1;
        for (const material of column.materials) {
          if (material.transparent !== faded) {
            material.transparent = faded;
            material.depthWrite = !faded;
            material.needsUpdate = true;
          }
          material.opacity = column.opacity;
        }
        for (const mesh of column.group.children) mesh.castShadow = !faded;
      }
    },
  };
}
