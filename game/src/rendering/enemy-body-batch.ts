import * as THREE from 'three';
import { CAMPAIGN } from '../content/campaign.ts';

type BodyMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>;

/** Every opaque enemy of one kind shares its geometry/materials; only its pose and emissive feedback vary. */
export function createEnemyBodyBatch(parent: THREE.Group, parts: readonly BodyMesh[]) {
  const emission = new THREE.InstancedBufferAttribute(new Float32Array(CAMPAIGN.maxEnemies * 3), 3);
  emission.setUsage(THREE.DynamicDrawUsage);
  const meshes = parts.map(part => {
    const geometry = part.geometry.clone();
    const material = part.material.clone();
    if (material instanceof THREE.MeshStandardMaterial) {
      geometry.setAttribute('instanceEmission', emission);
      material.emissive.setHex(0);
      material.onBeforeCompile = shader => {
        shader.vertexShader = `
attribute vec3 instanceEmission;
varying vec3 vInstanceEmission;
${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceEmission = instanceEmission;')}
`;
        shader.fragmentShader = `
varying vec3 vInstanceEmission;
${shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vInstanceEmission;')}
`;
      };
    }
    const mesh = new THREE.InstancedMesh(geometry, material, CAMPAIGN.maxEnemies);
    mesh.name = 'Cuerpo articulado · instancias';
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    return mesh;
  });
  const relative = new THREE.Matrix4();
  const inverseParent = new THREE.Matrix4();
  let count = 0;
  return {
    setCastShadow(enabled: boolean) {
      for (const mesh of meshes) mesh.castShadow = enabled && mesh.receiveShadow;
    },
    reset() {
      count = 0;
      for (const mesh of meshes) {
        mesh.count = 0;
        mesh.visible = false;
      }
    },
    add(body: THREE.Group, source: readonly BodyMesh[], material: THREE.MeshStandardMaterial) {
      if (count >= CAMPAIGN.maxEnemies) return false;
      body.updateWorldMatrix(true, true);
      inverseParent.copy(parent.matrixWorld).invert();
      source.forEach((part, index) => {
        meshes[index].setMatrixAt(count, relative.multiplyMatrices(inverseParent, part.matrixWorld));
      });
      const emissive = material.emissive;
      const intensity = material.emissiveIntensity;
      emission.setXYZ(count, emissive.r * intensity, emissive.g * intensity, emissive.b * intensity);
      count++;
      return true;
    },
    flush() {
      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
        if (count > 0) {
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, count * 16);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (count > 0) {
        emission.clearUpdateRanges();
        emission.addUpdateRange(0, count * 3);
        emission.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) {
        parent.remove(mesh);
        mesh.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
