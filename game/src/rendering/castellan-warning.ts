import * as THREE from 'three';
import { castellanAttackPhase } from '../content/castellan-phase.ts';
import { actionStats, isGroundAttack } from '../content/enemies.ts';
import type { Attack } from '../domain/combat.ts';

function outerDangerGeometry() {
  const geometry = new THREE.RingGeometry(1, 5.5, 64, 8);
  const vertices = geometry.getAttribute('position');
  const colors = new Float32Array(vertices.count * 4);
  for (let i = 0; i < vertices.count; i++) {
    const radius = Math.hypot(vertices.getX(i), vertices.getY(i));
    colors.set([1, 1, 1, Math.max(0, (5.5 - radius) / 4.5) ** 2], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geometry;
}

function groundPointers(refuge: boolean) {
  const vertices: number[] = [];
  const tail = refuge ? 0.99 : 0.97;
  const tip = refuge ? 0.84 : 1.14;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    for (const [radius, angle] of [
      [tail, a - 0.043],
      [tip, a],
      [tail, a + 0.043],
    ])
      vertices.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

export function createCastellanWarning(parent: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Aviso global del Castellano';
  root.visible = false;
  parent.add(root);
  const make = (geometry: THREE.BufferGeometry, height: number, vertexColors = false) => {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexColors,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = height;
    mesh.renderOrder = 13;
    root.add(mesh);
    return mesh;
  };
  const floor = make(new THREE.CircleGeometry(1, 64), 0.045);
  const outline = make(new THREE.RingGeometry(0.915, 1.027, 64), 0.054);
  outline.material.color.setHex(0x251620);
  outline.material.opacity = 0.82;
  const rim = make(new THREE.RingGeometry(0.947, 1, 64), 0.055);
  const inward = make(groundPointers(true), 0.057);
  inward.material.color.setHex(0xaffff2);
  const outward = make(groundPointers(false), 0.057);
  outward.material.color.setHex(0xffb777);
  for (const edge of [outline, rim, inward, outward]) edge.renderOrder = 14;
  const outerDanger = make(outerDangerGeometry(), 0.046, true);
  outerDanger.material.color.setHex(0xb74776);
  const anchor = new THREE.Vector3();

  return {
    update(attack?: Attack) {
      root.visible = false;
      if (!attack?.groundTarget || !isGroundAttack(attack.action)) return;
      const data = actionStats('boss', attack.action);
      const phase = castellanAttackPhase(attack);
      if (phase !== 'windup' && phase !== 'impact') return;

      const refuge = attack.action === 'edict';
      const impact = phase === 'impact';
      const progress = impact ? 1 - (attack.age - data.windup) / data.active : attack.age / data.windup;
      root.visible = true;
      anchor.set(attack.groundTarget.x, 0, attack.groundTarget.z);
      root.position.copy(parent.worldToLocal(anchor));
      root.scale.setScalar(data.range);
      floor.material.color.setHex(refuge ? 0x45dee3 : 0xf45149);
      floor.material.opacity = refuge ? 0.1 + 0.12 * progress : 0.23 + 0.35 * progress;
      rim.material.color.setHex(refuge ? 0x8cfff3 : 0xffae75);
      rim.material.opacity = 0.65 + 0.35 * progress;
      inward.visible = refuge;
      outward.visible = !refuge;
      inward.material.opacity = outward.material.opacity = impact ? 0.88 : 0.76 + 0.24 * progress;
      outerDanger.visible = refuge;
      outerDanger.material.opacity = 0.24 + 0.34 * progress;
    },
    dispose() {
      for (const mesh of [floor, outline, rim, inward, outward, outerDanger]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
