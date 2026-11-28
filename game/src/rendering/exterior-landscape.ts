import * as THREE from 'three';

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };
type TerrainHeight = (x: number, z: number) => number;

const TURN = Math.PI * 2;

function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

class LandscapeMesh {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];

  point(x: number, y: number, z: number, color: THREE.Color) {
    const index = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.colors.push(color.r, color.g, color.b);
    return index;
  }

  addTo(scene: THREE.Scene, material: THREE.Material, name: string) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    scene.add(mesh);
  }
}

function perimeter(bounds: Bounds, angle: number, offset: number) {
  const x = Math.cos(angle),
    z = Math.sin(angle),
    square = 1 / Math.max(Math.abs(x), Math.abs(z));
  return {
    x: (bounds.minX + bounds.maxX) / 2 + x * square * ((bounds.maxX - bounds.minX) / 2 + offset),
    z: (bounds.minZ + bounds.maxZ) / 2 + z * square * ((bounds.maxZ - bounds.minZ) / 2 + offset),
  };
}

const RIDGES = [
  {
    name: 'Lomas del cerco',
    offsets: [41, 54, 72, 90, 110],
    heights: [-1.6, 3, 13, 7, -1.6],
    silhouette: [0, 0.25, 1, 0.55, 0],
    colors: [0x455348, 0x4a574b, 0x5b6459, 0x4c594d, 0x475348],
    phase: 1.1,
  },
  {
    name: 'Sierra lejana',
    offsets: [91, 113, 140, 158, 177],
    heights: [-1.6, 7, 24, 13, -1.6],
    silhouette: [0, 0.27, 1.4, 0.6, 0],
    colors: [0x576366, 0x5a666a, 0x69777c, 0x626f74, 0x59666a],
    phase: 3.8,
  },
] as const;

function addRidges(scene: THREE.Scene, bounds: Bounds, rise: TerrainHeight, material: THREE.Material) {
  const resolution = 128;
  const chunkSize = 32;
  for (const ridge of RIDGES) {
    const profile = Array.from({ length: resolution }, (_, i) => {
      const angle = (i / resolution) * TURN;
      return {
        angle,
        broad: Math.sin(angle * 3 + ridge.phase) * 0.68 + Math.sin(angle * 5 - ridge.phase) * 0.32,
        crest: Math.sin(angle * 7 + ridge.phase * 2) + Math.sin(angle * 13 - ridge.phase) * 0.33,
        north: Math.max(0, -Math.sin(angle)),
      };
    });
    const points = ridge.offsets.map((offset, row) =>
      profile.map(({ angle, broad, crest, north }) => {
        const point = perimeter(bounds, angle, offset + (broad * 12 + crest * 3) * ridge.silhouette[row]);
        const height = (broad * 8 + crest * 3) * ridge.silhouette[row] + ridge.heights[row];
        return {
          ...point,
          y: rise(point.x, point.z) + height * (1 - north * 0.16),
          color: new THREE.Color(ridge.colors[row]).multiplyScalar(0.94 + broad * 0.075 + crest * 0.032),
        };
      }),
    );
    // Adjacent chunks share the same sampled edge so culling never creates seams.
    for (let start = 0; start < resolution; start += chunkSize) {
      const mesh = new LandscapeMesh();
      const rowLength = chunkSize + 1;
      for (const row of points)
        for (let i = 0; i < rowLength; i++) {
          const p = row[(start + i) % resolution];
          mesh.point(p.x, p.y, p.z, p.color);
        }
      for (let row = 1; row < points.length; row++)
        for (let i = 0; i < chunkSize; i++) {
          const a = (row - 1) * rowLength + i,
            b = a + rowLength;
          mesh.indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      mesh.addTo(scene, material, ridge.name);
    }
  }
}

function addPine(
  mesh: LandscapeMesh,
  x: number,
  y: number,
  z: number,
  height: number,
  radius: number,
  rotation: number,
  color: THREE.Color,
  near: boolean,
) {
  const base = color.clone().multiplyScalar(0.67),
    tip = color.clone().multiplyScalar(1.23),
    sides = near ? 5 : 4;
  function crown(bottom: number, top: number, width: number, angle: number) {
    const apex = mesh.point(x + width * 0.09, y + height * top, z, tip);
    for (let i = 0; i < sides; i++) {
      const a = angle + (i / sides) * TURN;
      mesh.point(x + Math.cos(a) * width, y + height * bottom, z + Math.sin(a) * width, i % 2 ? color : base);
    }
    for (let i = 0; i < sides; i++) mesh.indices.push(apex, apex + 1 + ((i + 1) % sides), apex + 1 + i);
  }
  if (near) {
    const trunk = new THREE.Color(0x524a3b);
    const start = mesh.positions.length / 3;
    for (let i = 0; i < 3; i++) {
      const a = rotation + (i / 3) * TURN,
        dx = Math.cos(a) * radius * 0.11,
        dz = Math.sin(a) * radius * 0.11;
      mesh.point(x + dx, y, z + dz, trunk);
      mesh.point(x + dx * 0.7, y + height * 0.42, z + dz * 0.7, trunk);
    }
    for (let i = 0; i < 3; i++) {
      const a = start + i * 2,
        b = start + ((i + 1) % 3) * 2;
      mesh.indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
    crown(0.29, 0.84, radius, rotation);
    crown(0.56, 1, radius * 0.62, rotation + 0.44);
  } else {
    crown(0.17, 1, radius, rotation);
  }
}

function addWoods(scene: THREE.Scene, bounds: Bounds, rise: TerrainHeight, material: THREE.Material) {
  const random = randomSource(1936183),
    tint = new THREE.Color(),
    chunkSize = 124;
  const chunks = new Map<string, LandscapeMesh>();
  for (const band of [
    { groves: 44, offset: 27, spread: 13, skip: 0.13 },
    { groves: 32, offset: 56, spread: 19, skip: 0.2 },
  ]) {
    for (let i = 0; i < band.groves; i++) {
      const angle = ((i + random() * 0.72) / band.groves) * TURN;
      if (random() < band.skip) continue;
      const offset = band.offset + Math.sin(angle * 5 + 0.8) * 5 + Math.max(0, -Math.sin(angle)) * 14;
      const center = perimeter(bounds, angle, offset);
      const groveSize = 7 + Math.floor(random() * 6);
      for (let t = 0; t < groveSize; t++) {
        const direction = random() * TURN,
          spread = Math.sqrt(random()) * band.spread,
          x = center.x + Math.cos(direction) * spread,
          z = center.z + Math.sin(direction) * spread;
        const dx = Math.max(bounds.minX - x, x - bounds.maxX, 0),
          dz = Math.max(bounds.minZ - z - 10, z - bounds.maxZ, 0);
        const distance = Math.hypot(dx, dz);
        if (distance < 17 || distance > 79) continue;
        const near = distance < 40,
          height = 4.8 + random() * (near ? 6.3 : 7.4),
          radius = height * (0.15 + random() * 0.085),
          rotation = random() * TURN;
        const key = `${Math.floor(x / chunkSize)},${Math.floor(z / chunkSize)}`;
        let mesh = chunks.get(key);
        if (!mesh) {
          mesh = new LandscapeMesh();
          chunks.set(key, mesh);
        }
        tint.setHex(near ? 0x405043 : 0x4b5b51).multiplyScalar(0.75 + random() * 0.48);
        addPine(mesh, x, rise(x, z) - 0.14, z, height, radius, rotation, tint, near);
      }
    }
  }
  for (const [key, mesh] of chunks) mesh.addTo(scene, material, `Bosque exterior · ${key}`);
}

/** Distant scenery shares scene fog, casts no shadows, and never adds camera or movement obstacles. */
export function addExteriorLandscape(scene: THREE.Scene, bounds: Bounds, terrainHeight: TerrainHeight) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  addRidges(scene, bounds, terrainHeight, material);
  addWoods(scene, bounds, terrainHeight, material);
}
