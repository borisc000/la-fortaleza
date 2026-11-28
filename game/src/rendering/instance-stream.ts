import * as THREE from 'three';

/** An opaque layer whose active instances may grow between expeditions. */
export function createInstanceStream(root: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material) {
  let mesh: THREE.InstancedMesh | undefined;

  function release() {
    if (!mesh) return;
    root.remove(mesh);
    mesh.dispose();
    mesh = undefined;
  }

  return {
    update(count: number) {
      if (count === 0) {
        if (mesh) {
          mesh.count = 0;
          mesh.visible = false;
        }
        return undefined;
      }
      if (!mesh || mesh.instanceMatrix.count < count) {
        const capacity = Math.max(count, 16, (mesh?.instanceMatrix.count ?? 0) * 2);
        release();
        mesh = new THREE.InstancedMesh(geometry, material, capacity);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // The objects can move anywhere in the map. Clip individual vertices instead of using stale instance bounds.
        mesh.frustumCulled = false;
        root.add(mesh);
      }
      mesh.count = count;
      mesh.visible = true;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    },
    dispose: release,
  };
}
