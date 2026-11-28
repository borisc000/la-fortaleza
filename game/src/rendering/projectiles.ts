import * as THREE from 'three';
import type { Projectile } from '../domain/projectiles.ts';
import { createInstanceStream } from './instance-stream.ts';

export function createProjectileView(scene: THREE.Scene) {
  const root = new THREE.Group();
  scene.add(root);
  const geometry = new THREE.BoxGeometry(0.09, 0.09, 0.65),
    material = new THREE.MeshBasicMaterial({ color: 0x9fdded });
  const stream = createInstanceStream(root, geometry, material);
  const pose = new THREE.Object3D();
  return {
    update(projectiles: readonly Projectile[], alpha: number) {
      const mesh = stream.update(projectiles.length);
      if (!mesh) return;
      for (let index = 0; index < projectiles.length; index++) {
        const p = projectiles[index];
        pose.position.set(
          THREE.MathUtils.lerp(p.previous.x, p.x, alpha),
          0.95,
          THREE.MathUtils.lerp(p.previous.z, p.z, alpha),
        );
        pose.rotation.y = Math.atan2(p.vx, p.vz);
        pose.updateMatrix();
        mesh.setMatrixAt(index, pose.matrix);
      }
    },
    reset() {
      stream.update(0);
    },
    dispose() {
      stream.dispose();
      scene.remove(root);
      geometry.dispose();
      material.dispose();
    },
  };
}
