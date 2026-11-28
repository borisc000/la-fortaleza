import * as THREE from 'three';
import { buildCampfire, type Kit, type PieceMaterials } from './exterior-pieces.ts';

type Vertex = readonly [number, number, number];
type Triangle = readonly [Vertex, Vertex, Vertex];

function atSite(kit: Kit, x: number, z: number) {
  const point = ([u, y, v]: Vertex) => new THREE.Vector3(x + u, y, z + v);
  return {
    box([u, y, v]: Vertex, w: number, h: number, d: number, mat: THREE.Material, yaw = 0) {
      kit.box(x + u, y, z + v, w, h, d, mat, false, yaw);
    },
    part(geometry: THREE.BufferGeometry, mat: THREE.Material, [u, y, v]: Vertex, yaw = 0) {
      kit.add(geometry, mat, [x + u, y, z + v], yaw);
    },
    beam(from: Vertex, to: Vertex, r0: number, r1: number, mat: THREE.Material) {
      kit.cylinderBetween(point(from), point(to), r0, r1, mat);
    },
    fabric(mat: THREE.Material, ...faces: Triangle[]) {
      const geometry = new THREE.BufferGeometry();
      const vertices = faces.flat();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
      geometry.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(
          vertices.flatMap(([u, y, v]) => [u + v, y]),
          2,
        ),
      );
      geometry.computeVertexNormals();
      kit.add(geometry, mat, [x, 0, z]);
    },
  };
}

type Site = ReturnType<typeof atSite>;

function sack(site: Site, m: PieceMaterials, [x, y, z]: Vertex, scale: number, yaw: number) {
  const body = new THREE.DodecahedronGeometry(1);
  body.scale(0.36 * scale, 0.22 * scale, 0.49 * scale);
  site.part(body, m.bark, [x, y + 0.17 * scale, z], yaw);
  site.beam([x - 0.12 * scale, y + 0.29 * scale, z], [x + 0.13 * scale, y + 0.29 * scale, z], 0.018, 0.018, m.wood);
}

function openCrate(site: Site, m: PieceMaterials, [x, y, z]: Vertex, scale = 1) {
  site.box([x, y + 0.035, z], 0.85 * scale, 0.07, 0.67 * scale, m.bark);
  for (const side of [-1, 1]) {
    site.box([x + side * 0.39 * scale, y + 0.19 * scale, z], 0.075, 0.38 * scale, 0.64 * scale, m.wood);
    site.box([x, y + 0.16 * scale, z + side * 0.31 * scale], 0.74 * scale, 0.32 * scale, 0.075, m.wood);
  }
  for (const [dx, dz] of [
    [-0.35, -0.28],
    [0.35, 0.28],
  ])
    site.box([x + dx * scale, y + 0.21 * scale, z + dz * scale], 0.1, 0.42 * scale, 0.1, m.bark);
}

function rolledBlanket(site: Site, m: PieceMaterials, at: Vertex, yaw: number) {
  site.part(new THREE.CylinderGeometry(0.15, 0.17, 0.71, 8).rotateZ(Math.PI / 2), m.banner, at, yaw);
  for (const side of [-1, 1]) {
    const ring = new THREE.CylinderGeometry(0.169, 0.169, 0.034, 8, 1, true).rotateZ(Math.PI / 2);
    ring.translate(side * 0.21, 0, 0);
    site.part(ring, m.bark, at, yaw);
  }
}

function tent(kit: Kit, m: PieceMaterials, x: number, z: number, damaged: boolean) {
  const site = atSite(kit, x, z);
  // The two existing uprights still define movement. The torn sides are open rather than solid walls.
  for (const end of [-2, 2]) kit.box(x, 1.3, z + end, 0.22, 2.6, 0.22, m.wood, true);
  const rows = [-2.28, -1.16, 0.02, 1.17, 2.29];
  const ridge = rows.map(
    (row, i): Vertex => [
      damaged ? [0, -0.26, -0.39, -0.19, 0][i] : 0,
      (damaged ? [2.62, 2.34, 2.04, 2.34, 2.62] : [2.7, 2.64, 2.59, 2.65, 2.7])[i],
      row,
    ],
  );
  for (let i = 0; i < rows.length - 1; i++) site.beam(ridge[i], ridge[i + 1], 0.066, 0.051, m.wood);
  for (const side of [-1, 1]) {
    const edge = rows.map(
      (row, i): Vertex => [
        side * [1.62, 1.8, 1.63, 1.78, 1.52][i],
        (damaged ? [1.31, 1.19, 0.37, 0.73, 1.22] : [1.46, 1.59, 1.46, 1.6, 1.5])[i],
        row + side * 0.05,
      ],
    );
    for (let i = 0; i < rows.length - 1; i++) {
      const a = ridge[i],
        b = ridge[i + 1],
        c = edge[i],
        d = edge[i + 1];
      const short = damaged && (i === 1 || (side === 1 && i === 2));
      if (short) {
        // Irregular triangular remnants leave a gap where the wind split the cloth.
        const tear: Vertex = [(a[0] + c[0]) * 0.52, (a[1] + c[1]) * 0.48, a[2] + 0.28];
        site.fabric(m.banner, [a, b, tear]);
      } else {
        const fold: Vertex = [
          (c[0] + a[0] + d[0] + b[0]) / 4 - side * 0.075,
          (c[1] + a[1] + d[1] + b[1]) / 4 - 0.15,
          (a[2] + b[2]) * 0.5,
        ];
        site.fabric(m.banner, [a, b, fold], [b, d, fold], [d, c, fold], [c, a, fold]);
        site.beam(c, d, 0.026, 0.022, m.bark);
      }
    }
    for (const i of [0, 4]) {
      const [u, y, v] = edge[i];
      const peg: Vertex = [u + side * 0.47, 0.08, v + (i === 0 ? -0.3 : 0.3)];
      site.beam([u, y, v], peg, 0.024, 0.02, m.bark);
      site.beam([peg[0] + 0.05, 0, peg[2]], [peg[0] - 0.04, 0.24, peg[2]], 0.043, 0.032, m.wood);
    }
  }
  if (damaged) {
    site.fabric(
      m.banner,
      [
        [0.64, 0.04, 0.54],
        [2.1, 0.09, 0.78],
        [1.26, 0.12, 1.23],
      ],
      [
        [1.26, 0.12, 1.23],
        [2.1, 0.09, 0.78],
        [1.79, 0.04, 1.92],
      ],
      [
        [0.64, 0.04, 0.54],
        [1.26, 0.12, 1.23],
        [0.94, 0.04, 1.74],
      ],
    );
    site.beam([-2.2, 0.08, -0.9], [-2.5, 0.14, 1.62], 0.08, 0.039, m.wood);
  }
}

/** E4.1. Helpers at the two original siege camp sites. Left is the intact supply stop, right the abandoned shelter. */
export function buildSiegeCamp(kit: Kit, m: PieceMaterials) {
  tent(kit, m, -56, 27, false);
  tent(kit, m, -18, 20, true);
  const supplies = atSite(kit, -56, 27);
  openCrate(supplies, m, [-2.8, 0, 0.12]);
  openCrate(supplies, m, [-3.6, 0, -0.55], 0.76);
  sack(supplies, m, [-2.85, 0, 0.95], 1.04, 0.25);
  sack(supplies, m, [-3.37, 0, 0.98], 0.85, 0.7);
  rolledBlanket(supplies, m, [-1.14, 0.17, -1.5], 0.21);
  for (const [x, z] of [
    [-59.25, 25.9],
    [-59.46, 26.07],
    [-58.95, 26.16],
  ])
    kit.box(x, 0.055, z, 0.14, 0.06, 1.08, m.wood, false, 0.35);

  const shelter = atSite(kit, -18, 20);
  openCrate(shelter, m, [-2.66, 0, 1.07], 0.78);
  rolledBlanket(shelter, m, [-1.22, 0.18, 1.67], -0.52);
  sack(shelter, m, [2.81, 0, 0.04], 0.81, 0.52);
  let seed = 451233;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  buildCampfire(kit, m, -20.8, 23.9, random);
}

function wagonWheel(site: Site, m: PieceMaterials, x: number, z: number, damaged: boolean) {
  const hub: Vertex = [x, 0.68, z];
  const rim = damaged ? 5.25 : Math.PI * 2;
  const iron = new THREE.TorusGeometry(0.65, 0.024, 4, 12, rim).rotateY(Math.PI / 2);
  const felloe = new THREE.TorusGeometry(0.598, 0.057, 4, 12).rotateY(Math.PI / 2);
  const axle = new THREE.CylinderGeometry(0.11, 0.11, 0.25, 8).rotateZ(Math.PI / 2);
  site.part(iron, m.iron, hub);
  site.part(felloe, m.wood, hub);
  site.part(axle, m.bark, hub);
  for (let i = 0; i < 8; i++) {
    if (damaged && (i === 4 || i === 5)) continue;
    const angle = (i / 8) * Math.PI * 2;
    site.beam(hub, [x, hub[1] + Math.cos(angle) * 0.585, z + Math.sin(angle) * 0.585], 0.055, 0.035, m.wood);
  }
}

function wheelSolid(kit: Kit, x: number, z: number) {
  // Match the old disc's bounds exactly, including the ten-sided vertical span.
  const bounds = new THREE.CylinderGeometry(0.68, 0.68, 0.16, 10).rotateZ(Math.PI / 2).translate(x, 0.68, z);
  bounds.computeBoundingBox();
  const { min, max } = bounds.boundingBox!;
  kit.solid(min.x, min.y, min.z, max.x, max.y, max.z);
  bounds.dispose();
}

function wagon(kit: Kit, m: PieceMaterials, x: number, z: number, state: 'loaded' | 'covered' | 'broken') {
  const site = atSite(kit, x, z);
  // Dummy dressing never takes the place of the expedition's actual chest, supply or merchant.
  kit.box(x, 0.95, z, 2.4, 0.32, 4.3, m.wood, true);
  kit.box(x, 1.55, z, 2.5, 0.8, 0.18, m.wood, true);
  for (const side of [-1, 1]) {
    site.box([side * 0.85, 0.68, 0], 0.19, 0.2, 4.12, m.bark);
    if (state !== 'broken' || side < 0) site.box([side * 1.13, 1.38, 0.81], 0.11, 0.43, 2.68, m.wood);
    for (const v of [-1.4, 1.4]) {
      wagonWheel(site, m, side * 1.35, v, state === 'broken' && side > 0 && v > 0);
      wheelSolid(kit, x + side * 1.35, z + v);
    }
  }
  for (const v of [-1.75, -0.55, 0.65, 1.86]) site.box([0, 1.12, v], 2.3, 0.065, 0.11, m.bark);
  for (const side of [-1, 1]) {
    const brokenShaft = state === 'broken' && side > 0;
    site.beam(
      [side * 0.84, 0.86, -2.02],
      [side * 0.53, brokenShaft ? 0.4 : 0.16, brokenShaft ? -3 : -4.34],
      0.105,
      0.055,
      m.wood,
    );
    if (!brokenShaft) site.beam([side * 0.54, 0.21, -4.16], [side * 0.39, 0.07, -4.88], 0.027, 0.019, m.bark);
  }
  if (state !== 'broken') site.beam([-0.62, 0.25, -4.12], [0.62, 0.25, -4.12], 0.073, 0.073, m.wood);
  kit.box(x + 1.1, 2.3, z - 1.5, 0.14, 2.5, 0.14, m.wood, true);
  site.fabric(
    m.banner,
    [
      [1.083, 3.42, -1.54],
      [1.113, 3.46, -0.59],
      [1.1, 2.88, -0.77],
    ],
    [
      [1.083, 3.42, -1.54],
      [1.1, 2.88, -0.77],
      [1.09, 2.62, -1.24],
    ],
    [
      [1.083, 3.42, -1.54],
      [1.09, 2.62, -1.24],
      [1.09, 2.78, -1.53],
    ],
  );

  if (state === 'loaded') {
    openCrate(site, m, [-0.46, 1.13, 0.85]);
    sack(site, m, [0.4, 1.14, 0.88], 0.93, 0.2);
    rolledBlanket(site, m, [0.3, 1.34, 1.54], -0.27);
    sack(site, m, [1.94, 0, 2.35], 0.8, 0.51);
  } else if (state === 'covered') {
    // A surviving canvas half-round comes down over one side, exposing the baggage underneath.
    const bows = [0.3, 1.02, 1.89];
    for (const v of bows) {
      site.beam([-0.97, 1.18, v], [-0.69, 2.1, v], 0.06, 0.05, m.wood);
      site.beam([-0.69, 2.1, v], [0.16, 2.38, v], 0.05, 0.047, m.wood);
      site.beam([0.16, 2.38, v], [0.81, 1.94, v], 0.047, 0.04, m.wood);
    }
    for (let i = 0; i < bows.length - 1; i++) {
      const a = bows[i],
        b = bows[i + 1];
      site.fabric(
        m.banner,
        [
          [-0.97, 1.29, a],
          [-0.69, 2.13, a],
          [-0.69, 2.13, b],
        ],
        [
          [-0.97, 1.29, a],
          [-0.69, 2.13, b],
          [-0.98, 1.39, b],
        ],
        [
          [-0.69, 2.13, a],
          [0.16, 2.41, a],
          [0.16, 2.41, b],
        ],
        [
          [-0.69, 2.13, a],
          [0.16, 2.41, b],
          [-0.69, 2.13, b],
        ],
      );
    }
    sack(site, m, [-0.58, 1.14, 1.4], 0.98, -0.27);
    openCrate(site, m, [-1.84, 0, 2.45], 0.8);
  } else {
    site.box([1.3, 0.12, 2.12], 0.22, 0.16, 1.41, m.wood, 0.5);
    openCrate(site, m, [2.29, 0, 1.82], 0.83);
    sack(site, m, [2.82, 0, 2.5], 0.86, 0.41);
    sack(site, m, [2.08, 0, 3.1], 0.7, -0.27);
    rolledBlanket(site, m, [1.28, 0.18, 3.14], 0.65);
    site.part(new THREE.TorusGeometry(0.52, 0.065, 4, 10, 4.4).rotateX(Math.PI / 2), m.wood, [2.1, 0.08, 0.44], 0.45);
  }
}

/** E4.1. The old verge positions tell a short sequence of provisioning, stopped travel and salvage. */
export function buildCaravanWrecks(kit: Kit, m: PieceMaterials) {
  wagon(kit, m, 39, 216, 'loaded');
  wagon(kit, m, 70, 212, 'covered');
  wagon(kit, m, 111, 201, 'broken');
}
