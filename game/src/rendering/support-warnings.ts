import * as THREE from 'three';
import { CAMPAIGN } from '../content/campaign.ts';
import { CASTER_BLIGHT, PROTECTOR_WARD } from '../content/enemies.ts';
import type { Attack, Enemy } from '../domain/combat.ts';

function rim(segments: number, tooth: boolean) {
  const shapes: THREE.Shape[] = [];
  const point = (a: number, r: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  const turn = (2 * Math.PI) / segments;
  for (let i = 0; i < segments; i++) {
    const start = i * turn + 0.05;
    const end = start + turn * 0.76;
    const middle = (start + end) / 2;
    shapes.push(
      new THREE.Shape([
        point(start, 1),
        point(middle, 1),
        point(end, 1),
        point(end, tooth ? 0.945 : 0.9),
        point(middle, tooth ? 0.81 : 0.86),
        point(start, tooth ? 0.945 : 0.9),
      ]),
    );
  }
  return new THREE.ShapeGeometry(shapes);
}

function groundMesh(geometry: THREE.BufferGeometry, color: number, y: number, renderOrder: number) {
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = renderOrder;
  return mesh;
}

export function createBlightWarning(parent: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Ceniza hostil';
  root.visible = false;
  root.scale.setScalar(CASTER_BLIGHT.range);
  parent.add(root);
  const floor = groundMesh(new THREE.CircleGeometry(1, 48), 0x63213d, 0.021, 11);
  const teeth = groundMesh(rim(14, true), 0xffb6bc, 0.026, 13);
  root.add(floor, teeth);
  const anchor = new THREE.Vector3();
  return {
    update(attack?: Attack) {
      root.visible = false;
      if (attack?.action !== 'blight' || !attack.groundTarget) return;
      const { age, groundTarget } = attack;
      const { windup, active } = CASTER_BLIGHT;
      if (age >= windup + active) return;
      const cast = age >= windup;
      const progress = cast ? 1 - (age - windup) / active : age / windup;
      root.visible = true;
      anchor.set(groundTarget.x, 0, groundTarget.z);
      root.position.copy(parent.worldToLocal(anchor));
      floor.material.color.setHex(cast ? 0xa33353 : 0x63213d);
      floor.material.opacity = 0.2 + progress * (cast ? 0.32 : 0.13);
      teeth.material.opacity = 0.63 + progress * 0.31;
    },
    dispose() {
      for (const mesh of [floor, teeth]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

export function createGuardWarning(parent: THREE.Group) {
  const ring = groundMesh(rim(8, false), 0xe3c997, 0.062, 12);
  ring.name = 'Preparación del custodio';
  ring.visible = false;
  parent.add(ring);
  return {
    update(attack?: Attack) {
      ring.visible = false;
      if (attack?.action !== 'guard' || attack.age >= PROTECTOR_WARD.windup + PROTECTOR_WARD.active) return;
      const progress = Math.min(1, attack.age / PROTECTOR_WARD.windup);
      ring.visible = true;
      ring.scale.setScalar(0.82 + progress * 0.37);
      ring.material.opacity = 0.36 + progress * 0.39;
    },
    dispose() {
      ring.geometry.dispose();
      ring.material.dispose();
    },
  };
}

export function createWardRecipients(parent: THREE.Group) {
  const shapes = [-1, 1].map(
    side =>
      new THREE.Shape(
        [
          [0.28, -0.36],
          [0.53, -0.23],
          [0.55, 0.13],
          [0.41, 0.22],
          [0.38, -0.15],
        ].map(([x, y]) => new THREE.Vector2(side * x, side * y)),
      ),
  );
  const geometry = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: 0xe3c997,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const markers = new THREE.InstancedMesh(geometry, material, CAMPAIGN.maxEnemies);
  markers.name = 'Aliados protegidos';
  markers.count = 0;
  markers.visible = false;
  markers.frustumCulled = false;
  markers.renderOrder = 12;
  markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(markers);
  const transform = new THREE.Matrix4();
  const active = new Set<number>();
  return {
    update(enemies: readonly Enemy[], alpha: number) {
      active.clear();
      for (const enemy of enemies) {
        const attack = enemy.attack;
        if (
          !enemy.dead &&
          attack?.action === 'guard' &&
          attack.age + 1e-8 >= PROTECTOR_WARD.windup &&
          attack.age < PROTECTOR_WARD.windup + PROTECTOR_WARD.active
        )
          active.add(enemy.id);
      }
      let count = 0;
      if (active.size)
        for (const enemy of enemies) {
          if (enemy.dead || enemy.wardedBy === undefined || !active.has(enemy.wardedBy)) continue;
          transform.makeTranslation(
            THREE.MathUtils.lerp(enemy.previous.x, enemy.x, alpha),
            0.075,
            THREE.MathUtils.lerp(enemy.previous.z, enemy.z, alpha),
          );
          markers.setMatrixAt(count++, transform);
          if (count === CAMPAIGN.maxEnemies) break;
        }
      markers.count = count;
      markers.visible = count > 0;
      if (count) markers.instanceMatrix.needsUpdate = true;
    },
    reset() {
      markers.count = 0;
      markers.visible = false;
    },
    dispose() {
      markers.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
