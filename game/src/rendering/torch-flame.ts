import * as THREE from 'three';

type FlameRing = readonly [x: number, y: number, z: number, radiusX: number, radiusZ: number, brightness: number];
type FlameTip = readonly [x: number, y: number, z: number, brightness: number];

/** Closed tips of three uneven tongues in one mesh. Local Y is the flame height. */
export function flameGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  function tongue(rings: readonly FlameRing[], tip: FlameTip, sides: number, heading: number) {
    const first = positions.length / 3;
    for (const [row, [x, y, z, rx, rz, brightness]] of rings.entries())
      for (let side = 0; side < sides; side++) {
        const angle = heading + (side * Math.PI * 2) / sides + row * 0.17;
        const facet = 0.91 + 0.13 * Math.sin(angle + row * 0.7);
        positions.push(x + Math.sin(angle) * rx, y, z + Math.cos(angle) * rz);
        const shade = brightness * facet;
        colors.push(shade, shade, shade);
        if (row === 0) continue;
        const lower = first + (row - 1) * sides;
        const upper = lower + sides;
        const next = (side + 1) % sides;
        indices.push(lower + side, lower + next, upper + side, lower + next, upper + next, upper + side);
      }
    const tipIndex = positions.length / 3;
    positions.push(tip[0], tip[1], tip[2]);
    colors.push(tip[3], tip[3], tip[3]);
    const last = tipIndex - sides;
    for (let i = 0; i < sides; i++) indices.push(last + i, last + ((i + 1) % sides), tipIndex);
  }
  tongue(
    [
      [0, 0.015, 0.015, 0.16, 0.17, 0.53],
      [-0.045, 0.2, 0, 0.28, 0.285, 1.68],
      [0, 0.43, -0.02, 0.235, 0.217, 1.34],
      [0.068, 0.68, 0.035, 0.105, 0.113, 0.99],
    ],
    [0.165, 1, 0.026, 0.62],
    7,
    0,
  );
  tongue(
    [
      [-0.13, 0.027, 0.055, 0.14, 0.11, 0.65],
      [-0.205, 0.213, 0.06, 0.105, 0.105, 1.52],
      [-0.254, 0.411, 0.085, 0.078, 0.077, 1.03],
    ],
    [-0.325, 0.677, 0.155, 0.6],
    6,
    0.45,
  );
  tongue(
    [
      [0.112, 0.023, 0.15, 0.111, 0.115, 0.96],
      [0.17, 0.177, 0.205, 0.111, 0.105, 2.2],
      [0.23, 0.332, 0.237, 0.065, 0.07, 1.7],
    ],
    [0.251, 0.554, 0.337, 0.88],
    6,
    0.8,
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function flameMaterial() {
  return new THREE.MeshBasicMaterial({ color: 0xffa94a, vertexColors: true });
}

export function createTorchFitting(
  from: THREE.Vector3,
  to: THREE.Vector3,
  iron: THREE.Material,
  geometry: THREE.BufferGeometry,
) {
  const root = new THREE.Group();
  root.name = 'Antorcha de la fortaleza';
  const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, from.distanceTo(to), 8), iron);
  bracket.position.copy(from).add(to).multiplyScalar(0.5);
  bracket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.07, 0.2, 8), iron);
  cup.position.set(to.x, to.y + 0.06, to.z);
  const flame = new THREE.Mesh(geometry, flameMaterial());
  flame.name = 'Llama';
  flame.position.set(to.x, to.y + 0.1, to.z);
  flame.scale.set(0.28, 0.48, 0.28);
  root.add(bracket, cup, flame);
  return { root, flame };
}
