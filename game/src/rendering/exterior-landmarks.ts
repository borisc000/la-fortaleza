import * as THREE from 'three';
import { createKit, type Kit, type PieceMaterials } from './exterior-pieces.ts';

const RUINS = { x: -49, z: 67, height: 3.4, length: 14 };
const RUIN_FACE = { x: -46, z: 75, width: 7, height: 2.2, depth: 1 };
const EAST_TOWER = { x: 43, z: 10, height: 7.5, size: 4.5 };
const ABBEY = { x: -53, z: 74, width: 24, height: 4.5, depth: 1.2 };
const ABBEY_SIDES = [
  { x: -65, z: 83, height: 6.8, length: 18 },
  { x: -41, z: 80, height: 5, length: 12 },
];
const MILL = { x: -100, z: 103, height: 9, size: 5 };
const WATCH = { x: 121, z: 64, height: 14, size: 6 };

function wallCollision(kit: Kit, { x, z, width, height, depth }: typeof ABBEY) {
  kit.box(x, height / 2, z, width, height, depth, undefined, true);
  kit.box(x, 0.45, z, width + 0.35, 0.9, depth + 0.45, undefined, true);
  for (let n = -width / 2 + 0.55; n < width / 2; n += 1.75)
    kit.box(x + n, height + 0.48, z, 0.95, 0.96, depth + 0.15, undefined, true);
}

function towerCollision(kit: Kit, { x, z, height, size }: typeof EAST_TOWER) {
  kit.box(x, height / 2, z, size, height, size, undefined, true);
  kit.box(x, 0.65, z, size + 0.8, 1.3, size + 0.8, undefined, true);
}

function masonry(kit: Kit, outline: THREE.Shape, depth: number, x: number, z: number, material: THREE.Material) {
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 8 });
  geometry.translate(0, 0, -depth / 2);
  kit.add(kit.metreUV(geometry), material, [x, 0, z]);
}

function pointedWindow(path: THREE.Path, x: number, width: number, bottom: number, spring: number, top: number) {
  const half = width / 2;
  path.moveTo(x - half, bottom);
  path.lineTo(x + half, bottom);
  path.lineTo(x + half, spring);
  path.quadraticCurveTo(x + half, spring + (top - spring) * 0.54, x, top);
  path.quadraticCurveTo(x - half, spring + (top - spring) * 0.54, x - half, spring);
  path.closePath();
  return path;
}

function buildRoadsideRuins(kit: Kit, m: PieceMaterials) {
  const { x } = RUINS;
  for (const [z, length, height] of [
    [61.2, 2.4, 2.03],
    [63.8, 2.8, 2.68],
    [67.35, 4.3, 3.4],
    [71, 3, 2.63],
    [73.25, 1.5, 1.77],
  ]) {
    kit.box(x, height / 2, z, 1, height, length, m.stone);
    kit.box(x + 0.025, 0.27, z, 1.22, 0.54, length, m.trim);
    kit.box(x + 0.04, height + 0.09, z - 0.2, 0.85, 0.18, length * 0.68, m.trim, false, 0.08);
  }
  const face = RUIN_FACE;
  kit.box(face.x, 0.42, face.z, 7.34, 0.84, 1.44, m.trim);
  kit.box(face.x, 0.95, face.z, face.width, 1.9, 1, m.stone);
  kit.box(face.x - 2.45, 2.07, face.z, 2.1, 0.9, 1, m.stone);
  kit.box(face.x + 2.65, 1.91, face.z, 1.65, 0.66, 1, m.stone);
  for (const piece of [0, 1, 2, 4, 5, 6, 7]) {
    const a = (piece * Math.PI) / 9 + 0.018;
    const b = ((piece + 1) * Math.PI) / 9 - 0.018;
    const outline = new THREE.Shape();
    outline.moveTo(Math.cos(a) * 1.31, 2.16 + Math.sin(a) * 1.08);
    outline.lineTo(Math.cos(a) * 1.73, 2.16 + Math.sin(a) * 1.45);
    outline.lineTo(Math.cos(b) * 1.73, 2.16 + Math.sin(b) * 1.45);
    outline.lineTo(Math.cos(b) * 1.31, 2.16 + Math.sin(b) * 1.08);
    outline.closePath();
    masonry(kit, outline, 0.96, face.x - 0.12, face.z, piece % 2 ? m.trim : m.stone);
  }
  kit.box(face.x - 1.48, 1.97, face.z, 0.48, 0.62, 1, m.trim);
  kit.box(face.x + 1.4, 1.97, face.z, 0.48, 0.62, 1, m.trim);
  for (const [dx, dz, size, turn] of [
    [1.2, -5.1, 0.48, 0.6],
    [1.41, -4.43, 0.39, -0.2],
    [0.83, 4.1, 0.52, -0.55],
  ])
    kit.box(x + dx, size * 0.26, RUINS.z + dz, size, size * 0.52, size * 0.76, m.trim, false, turn);
}

function buildAbbey(kit: Kit, m: PieceMaterials) {
  const { x, z, depth } = ABBEY;
  const gable = new THREE.Shape();
  gable.moveTo(-12, 0);
  for (const [position, height] of [
    [12, 0],
    [12, 4.65],
    [10.2, 4.65],
    [9.7, 5.33],
    [8.5, 5.21],
    [7.7, 5.99],
    [6.55, 6.02],
    [5.1, 6.83],
    [3.7, 6.7],
    [2.3, 7.64],
    [0.8, 7.97],
    [0.35, 7.49],
    [-1.32, 7.63],
    [-3.35, 7.18],
    [-3.75, 7.35],
    [-6.4, 6.36],
    [-7.35, 6.13],
    [-8.45, 5.93],
    [-9.1, 5.27],
    [-10.7, 5.26],
    [-12, 4.73],
  ])
    gable.lineTo(position, height);
  gable.closePath();
  const windows = [
    { x: -7.25, w: 1.72, bottom: 2.65, spring: 4.22, top: 5.42 },
    { x: 0, w: 2.84, bottom: 2.24, spring: 4.65, top: 6.74 },
    { x: 7.1, w: 1.81, bottom: 2.71, spring: 4.11, top: 5.38 },
  ];
  for (const window of windows)
    gable.holes.push(pointedWindow(new THREE.Path(), window.x, window.w, window.bottom, window.spring, window.top));
  masonry(kit, gable, depth, x, z, m.stone);
  kit.box(x, 0.36, z, 24.28, 0.72, 1.6, m.trim);
  for (const w of windows) {
    const trim = new THREE.Shape();
    pointedWindow(trim, w.x, w.w + 0.48, w.bottom - 0.19, w.spring + 0.12, w.top + 0.37);
    trim.holes.push(pointedWindow(new THREE.Path(), w.x, w.w, w.bottom, w.spring, w.top));
    masonry(kit, trim, 0.18, x, z + depth / 2 + 0.07, m.trim);
    kit.box(x + w.x, w.bottom - 0.13, z + 0.6, w.w + 0.65, 0.21, 0.52, m.trim);
  }
  kit.box(x, 0.13, z + 1.66, 3.6, 0.26, 1.6, m.trim);
  kit.box(x, 0.38, z + 1.15, 2.55, 0.35, 1.04, m.stone);
  kit.box(x, 0.61, z + 1.12, 3, 0.14, 1.15, m.trim);
  for (const side of ABBEY_SIDES) {
    const sign = side.x < x ? 1 : -1;
    const start = side.z - side.length / 2;
    for (const [index, ratio] of [1, 0.72, 0.91, 0.53].entries()) {
      const length = side.length / 4;
      const height = side.height * ratio;
      const center = start + length * (index + 0.5);
      kit.box(side.x, height / 2, center, 1.2, height, length, m.stone);
      kit.box(side.x, height + 0.1, center + 0.12, 1.08, 0.2, length * 0.67, m.trim);
      if (index === 3) continue;
      const rib = side.x + sign * 0.59;
      kit.box(rib, height * 0.39, center, 0.41, height * 0.78, 0.65, m.trim);
      kit.box(rib, height * 0.78, center, 0.69, 0.27, 0.79, m.trim);
      const remnant = new THREE.ExtrudeGeometry(
        new THREE.Shape([
          new THREE.Vector2(0, 0),
          new THREE.Vector2(sign * 0.53, 0.11),
          new THREE.Vector2(sign * 1.37, 0.89),
          new THREE.Vector2(sign * 1.15, 1.2),
          new THREE.Vector2(sign * 0.56, 0.51),
          new THREE.Vector2(0, 0.38),
        ]),
        { depth: 0.54, bevelEnabled: false },
      );
      kit.add(kit.metreUV(remnant), m.trim, [rib, height * 0.78, center - 0.27]);
    }
  }
}

function buildEastTower(kit: Kit, m: PieceMaterials) {
  const { x, z, height, size } = EAST_TOWER;
  kit.box(x, height / 2, z, size, height, size, m.stone);
  kit.box(x, 0.65, z, size + 0.8, 1.3, size + 0.8, m.trim);
  kit.box(x, height - 0.23, z, size + 0.49, 0.39, size + 0.49, m.trim);
  for (const [offset, top] of [
    [-1.88, 0.84],
    [-0.61, 0.45],
    [0.65, 0.69],
    [1.88, 0.89],
  ]) {
    kit.box(x + offset, height + top / 2, z + 2.02, 0.81, top, 0.83, m.stone);
    kit.box(x + offset, height + top + 0.07, z + 2.02, 0.88, 0.14, 0.88, m.trim);
    kit.box(x + offset, height + top * 0.36, z - 2.02, 0.79, top * 0.72, 0.83, m.stone);
  }
  for (const side of [-1, 1]) {
    const wall = x + side * (size / 2 + 0.015);
    kit.box(wall, 5.25, z, 0.06, 1.66, 0.33, m.dark);
    kit.box(wall, 4.46, z, 0.19, 0.17, 0.79, m.trim);
  }
  const front = z + size / 2;
  kit.box(x, 4.81, front + 0.01, 1.07, 2.45, 0.09, m.dark);
  for (const side of [-1, 1]) kit.box(x + side * 0.62, 4.81, front + 0.09, 0.22, 2.61, 0.3, m.trim);
  kit.box(x, 6.13, front + 0.09, 1.58, 0.28, 0.34, m.trim);
  kit.box(x, 4.49, front + 0.16, 1.13, 0.17, 0.16, m.wood);
  kit.box(x, 5.22, front + 0.15, 1.13, 0.14, 0.12, m.wood);
}

function buildMill(kit: Kit, m: PieceMaterials) {
  const { x, z, size } = MILL;
  kit.box(x, 0.65, z, size + 0.8, 1.3, size + 0.8, m.trim);
  kit.box(x, 3.85, z, size, 7.7, size, m.stone);
  kit.box(x, 6.9, z, 5.27, 0.29, 5.27, m.trim);
  kit.drum(x, 8.45, z, 2.15, 2.49, 1.55, m.wood);
  kit.add(new THREE.ConeGeometry(2.8, 3.38, 10), m.slate, [x, 10.8, z], 0.12);
  kit.box(x, 1.22, z + 2.51, 1.21, 2.44, 0.052, m.dark);
  kit.box(x, 1.05, z + 2.57, 1.03, 2.1, 0.11, m.wood);
  kit.box(x, 2.45, z + 2.61, 1.49, 0.26, 0.33, m.trim);
  const hubY = 8.77;
  const hubZ = z + 2.94;
  kit.cylinderBetween(
    new THREE.Vector3(x, hubY, z + 1.63),
    new THREE.Vector3(x, hubY, hubZ + 0.34),
    0.42,
    0.27,
    m.wood,
  );
  for (let blade = 0; blade < 4; blade++) {
    const angle = 0.62 + (blade * Math.PI) / 2;
    const dx = Math.sin(angle);
    const dy = Math.cos(angle);
    function slat(from: number, side: number, width: number, length: number, depth: number, material: THREE.Material) {
      const geometry = new THREE.BoxGeometry(width, length, depth);
      geometry.rotateZ(-angle);
      kit.add(geometry, material, [x + dx * from + dy * side, hubY + dy * from - dx * side, hubZ]);
    }
    slat(3.05, 0, 0.25, 6.1, 0.19, m.wood);
    slat(4.44, 0.96, 0.12, 3.34, 0.13, m.wood);
    for (const offset of [2.85, 3.88, 4.92, 6.09]) slat(offset, 0.47, 1.13, 0.12, 0.15, m.wood);
    for (const panel of blade === 2 ? [5.53] : blade === 0 ? [3.4, 4.4] : [3.4, 4.4, 5.53])
      slat(panel, 0.55, 0.75, 0.93, 0.085, blade === 2 ? m.banner : m.wood);
  }
}

function buildWatchtower(kit: Kit, m: PieceMaterials) {
  const { x, z, size } = WATCH;
  kit.box(x, 0.65, z, size + 0.8, 1.3, size + 0.8, m.trim);
  kit.box(x, 5.05, z, size, 10.1, size, m.keepStone);
  kit.box(x, 9.26, z, 6.36, 0.44, 6.36, m.trim);
  kit.box(x, 10.1, z, 6.52, 0.43, 6.52, m.wood);
  kit.box(x, 8.35, z + 3.02, 0.42, 1.55, 0.06, m.dark);
  kit.box(x, 7.54, z + 3.11, 0.91, 0.16, 0.48, m.trim);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const cx = x + sx * 2.55;
      const cz = z + sz * 2.55;
      kit.box(cx, 12.13, cz, 0.45, 4.14, 0.45, m.wood);
      kit.cylinderBetween(
        new THREE.Vector3(cx, 10.21, cz),
        new THREE.Vector3(cx - sx * 1.61, 12.73, cz),
        0.15,
        0.13,
        m.wood,
      );
      kit.cylinderBetween(
        new THREE.Vector3(cx, 10.21, cz),
        new THREE.Vector3(cx, 12.73, cz - sz * 1.61),
        0.15,
        0.13,
        m.wood,
      );
    }
  for (const side of [-1, 1]) {
    const edge = side * 2.75;
    kit.box(x, 11.47, z + edge, 5.65, 0.22, 0.22, m.wood);
    kit.box(x + edge, 11.47, z, 0.22, 0.22, 5.65, m.wood);
    for (const slat of [-1.65, -0.83, 0, 0.83, 1.65]) {
      if (side > 0 && slat === 0.83) continue;
      kit.box(x + slat, 10.86, z + edge, 0.19, 1.14, 0.19, m.wood);
      kit.box(x + edge, 10.86, z + slat, 0.19, 1.14, 0.19, m.wood);
    }
  }
  kit.box(x, 14.05, z, 6.4, 0.4, 6.4, m.wood);
  const roof = new THREE.ConeGeometry(4.49, 4.6, 4);
  roof.rotateY(Math.PI / 4);
  kit.add(roof, m.slate, [x, 16.5, z]);
}

export function buildExteriorLandmarks(kit: Kit, materials: PieceMaterials) {
  // Keep the original movement and camera bounds while reshaping the visible landmarks.
  const collision = createKit(
    {
      geometry: geometry => geometry.dispose(),
      solid: (min, max) => kit.solid(min.x, min.y, min.z, max.x, max.y, max.z),
    },
    materials.stone,
  );
  collision.box(RUINS.x, RUINS.height / 2, RUINS.z, 1, RUINS.height, RUINS.length, undefined, true);
  wallCollision(collision, RUIN_FACE);
  towerCollision(collision, EAST_TOWER);
  wallCollision(collision, ABBEY);
  for (const { x, z, height, length } of ABBEY_SIDES)
    collision.box(x, height / 2, z, 1.2, height, length, undefined, true);
  towerCollision(collision, MILL);
  towerCollision(collision, WATCH);

  buildRoadsideRuins(kit, materials);
  buildEastTower(kit, materials);
  buildAbbey(kit, materials);
  buildMill(kit, materials);
  buildWatchtower(kit, materials);
}
