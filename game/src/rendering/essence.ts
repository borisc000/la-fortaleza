import * as THREE from 'three';
import type { Essence } from '../domain/progression.ts';
import { createInstanceStream } from './instance-stream.ts';

export function createEssenceView(scene: THREE.Scene) {
  const root = new THREE.Group();
  scene.add(root);
  const geometry = new THREE.OctahedronGeometry(0.17);
  const material = new THREE.MeshStandardMaterial({
    color: 0xa6ead5,
    emissive: 0x59bca1,
    emissiveIntensity: 1.5,
    roughness: 0.35,
  });
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd895,
    emissive: 0xc88933,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const crystals = createInstanceStream(root, geometry, material);
  const cores = createInstanceStream(root, geometry, coreMaterial);
  const pose = new THREE.Object3D();
  return {
    update(essence: readonly Essence[], time: number) {
      let coreCount = 0;
      for (const drop of essence) if (drop.core) coreCount++;
      const crystalMesh = crystals.update(essence.length - coreCount);
      const coreMesh = cores.update(coreCount);
      let crystalIndex = 0;
      let coreIndex = 0;
      for (const drop of essence) {
        pose.position.set(drop.x, 0.38 + Math.sin(time * 3 + drop.id) * 0.08, drop.z);
        pose.rotation.y = time + drop.id;
        pose.scale.setScalar(drop.core ? 2 : 1);
        pose.updateMatrix();
        if (drop.core) coreMesh!.setMatrixAt(coreIndex++, pose.matrix);
        else crystalMesh!.setMatrixAt(crystalIndex++, pose.matrix);
      }
    },
    reset() {
      crystals.update(0);
      cores.update(0);
    },
    dispose() {
      crystals.dispose();
      cores.dispose();
      scene.remove(root);
      geometry.dispose();
      material.dispose();
      coreMaterial.dispose();
    },
  };
}
