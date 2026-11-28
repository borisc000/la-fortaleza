import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAPTURE, type CaptureVariant } from '../content/activities.ts';
import { ELEMENTS } from '../content/elements.ts';
import type { ObjectKind } from '../content/exploration.ts';
import { ROUTES } from '../content/terrain-layout.ts';
import type { Point } from '../domain/movement.ts';
import { createKit, type Kit } from './exterior-pieces.ts';

type Materials = Record<'wood' | 'iron' | 'stone' | 'gold' | 'water' | 'cloth' | 'red' | 'watch', THREE.Material>;
type Activity = Exclude<ObjectKind, 'coins'>;
type Part = { geometry: THREE.BufferGeometry; material: THREE.Material };
type Model = { parts: Part[]; lid?: Part[] };

/** Face the nearest lane, using the same curved centerlines as the route renderer. */
export function exteriorActivityYaw(point: Point) {
  let best = Infinity,
    yaw = 0;
  for (const route of ROUTES)
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1],
        b = route.points[i];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        lengthSq = dx * dx + dz * dz;
      if (!lengthSq) continue;
      const along = THREE.MathUtils.clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSq, 0, 1);
      const towardX = a.x + dx * along - point.x,
        towardZ = a.z + dz * along - point.z;
      const distance = Math.hypot(towardX, towardZ),
        edge = distance - route.width / 2;
      if (edge < best) {
        best = edge;
        yaw = distance > 0.001 ? Math.atan2(towardX, towardZ) : 0;
      }
    }
  return yaw;
}

function chestBody(kit: Kit, m: Materials) {
  kit.box(0, 0.09, 0, 1.05, 0.08, 0.69, m.wood);
  for (const side of [-1, 1]) {
    kit.box(side * 0.487, 0.25, 0, 0.076, 0.28, 0.69, m.wood);
    kit.box(0, 0.25, side * 0.306, 0.9, 0.28, 0.078, m.wood);
  }
  for (const x of [-0.42, 0.42]) {
    kit.box(x, 0.055, 0, 0.16, 0.11, 0.77, m.wood);
    kit.box(x, 0.22, 0, 0.07, 0.36, 0.71, m.iron);
  }
  for (const y of [0.13, 0.32]) kit.box(0, y, 0.347, 0.99, 0.033, 0.044, m.wood);
  kit.box(0, 0.29, 0.368, 0.16, 0.2, 0.035, m.gold);
  kit.box(0, 0.28, 0.39, 0.038, 0.069, 0.012, m.iron);
}

function chestLid(kit: Kit, m: Materials) {
  function arch(width: number, rim: number) {
    const profile = new THREE.Shape();
    profile.moveTo(-rim, 0);
    profile.lineTo(0.71 + rim, 0);
    profile.lineTo(0.71 + rim, 0.065);
    profile.lineTo(0.58 + rim, 0.17 + rim);
    profile.lineTo(0.44, 0.22 + rim);
    profile.lineTo(0.27, 0.22 + rim);
    profile.lineTo(0.13 - rim, 0.17 + rim);
    profile.lineTo(-rim, 0.065);
    profile.closePath();
    return kit
      .metreUV(new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false }))
      .rotateY(-Math.PI / 2)
      .translate(width / 2, 0, 0);
  }
  kit.add(arch(1.06, 0), m.wood);
  for (const x of [-0.42, 0.42]) kit.add(arch(0.076, 0.008), m.iron, [x, 0.005, 0]);
}

function fountain(kit: Kit, m: Materials) {
  const profile = [
    [0, 0],
    [0.65, 0],
    [0.73, 0.065],
    [0.67, 0.17],
    [0.64, 0.29],
    [0.69, 0.39],
    [0.75, 0.43],
    [0.74, 0.5],
    [0.61, 0.5],
    [0.55, 0.34],
    [0, 0.34],
  ].map(([radius, height]) => new THREE.Vector2(radius, height));
  kit.add(new THREE.LatheGeometry(profile, 12), m.stone);
  kit.box(0, 0.62, -0.51, 0.48, 0.66, 0.26, m.stone);
  kit.box(0, 0.94, -0.51, 0.55, 0.13, 0.31, m.stone);
  kit.cylinderBetween(new THREE.Vector3(0, 0.69, -0.39), new THREE.Vector3(0, 0.66, -0.18), 0.052, 0.04, m.iron);
  kit.box(0, 0.63, -0.181, 0.11, 0.055, 0.07, m.iron);
}

function supply(kit: Kit, m: Materials) {
  kit.add(new THREE.SphereGeometry(1, 10, 6).scale(0.29, 0.16, 0.22), m.cloth, [0, 0.2, 0]);
  kit.box(0, 0.19, 0, 0.12, 0.27, 0.43, m.wood);
  kit.box(0, 0.37, 0, 0.23, 0.02, 0.11, m.red);
  kit.box(0, 0.371, 0, 0.095, 0.02, 0.23, m.red);
  kit.box(0, 0.21, 0.221, 0.23, 0.065, 0.023, m.red);
  kit.box(0, 0.211, 0.224, 0.062, 0.19, 0.023, m.red);
}

function canopyBand(kit: Kit, material: THREE.Material, x: number, width: number) {
  const x0 = x - width / 2,
    x1 = x + width / 2;
  const band = new THREE.BufferGeometry();
  const roof = [x0, 2.5, -0.86, x0, 2.37, 0, x1, 2.5, -0.86, x1, 2.37, 0, x0, 2.2, 0.94, x1, 2.2, 0.94];
  const uv = [0, 0, 0, 0.5, 1, 0, 1, 0.5, 0, 1, 1, 1];
  band.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([...roof, ...roof.map((n, i) => n - (i % 3 === 1 ? 0.015 : 0))], 3),
  );
  band.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, ...uv], 2));
  band.setIndex([0, 1, 2, 1, 3, 2, 1, 4, 3, 4, 5, 3, 8, 7, 6, 8, 9, 7, 9, 10, 7, 9, 11, 10]);
  band.computeVertexNormals();
  kit.add(band, material);
  kit.box(x, 2.13, 0.94, width, 0.15, 0.025, material);
}

function shop(kit: Kit, m: Materials) {
  for (const x of [-0.91, 0.91]) {
    kit.box(x, 1.235, -0.72, 0.098, 2.47, 0.098, m.wood);
    kit.box(x, 1.11, 0.71, 0.1, 2.22, 0.099, m.wood);
  }
  kit.box(0, 2.14, 0.76, 1.98, 0.09, 0.09, m.wood);
  kit.box(0, 0.81, 0.41, 1.95, 0.12, 0.72, m.wood);
  kit.box(0, 0.45, 0.69, 1.63, 0.6, 0.13, m.wood);
  kit.box(0, 0.59, 0.765, 1.63, 0.08, 0.03, m.iron);
  for (let band = 0; band < 6; band++) canopyBand(kit, band % 2 ? m.red : m.cloth, (band - 2.5) * 0.38, 0.38);

  kit.add(new THREE.CapsuleGeometry(0.24, 0.48, 3, 8), m.cloth, [0, 1.05, -0.46]);
  kit.add(new THREE.SphereGeometry(0.18, 10, 8), m.wood, [0, 1.71, -0.38]);
  kit.add(new THREE.ConeGeometry(0.234, 0.3, 8).rotateZ(0.14), m.cloth, [0, 1.88, -0.43]);
  kit.box(-0.57, 0.89, 0.43, 0.39, 0.08, 0.27, m.iron);
  kit.box(0.51, 0.94, 0.46, 0.4, 0.16, 0.2, m.cloth, false, 0.27);

  // A hanging balance above the counter, separate from the interaction ring on the ground.
  kit.box(0.7, 1.87, 0.78, 0.033, 0.35, 0.034, m.iron);
  kit.box(0.7, 1.74, 0.78, 0.41, 0.043, 0.029, m.gold);
  for (const x of [0.53, 0.87]) {
    kit.box(x, 1.665, 0.78, 0.018, 0.13, 0.02, m.iron);
    kit.add(new THREE.CylinderGeometry(0.084, 0.057, 0.037, 8), m.gold, [x, 1.607, 0.78]);
  }
}

function capture(kit: Kit, m: Materials) {
  kit.add(new THREE.CylinderGeometry(0.18, 0.2, 0.13, 8), m.stone, [0, 0.065, 0]);
  kit.add(new THREE.CylinderGeometry(0.048, 0.075, 3.3, 8), m.wood, [0, 1.65, 0]);
  for (const y of [0.18, 2.37, 3.08]) kit.add(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 8), m.iron, [0, y, 0]);
  kit.add(new THREE.SphereGeometry(0.09, 8, 6), m.iron, [0, 3.32, 0]);
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4,
      radius = CAPTURE.radius - 0.46;
    kit.box(Math.sin(yaw) * radius, 0.017, Math.cos(yaw) * radius, 0.33, 0.034, 0.25, m.stone, false, yaw);
  }
}

function altar(kit: Kit, m: Materials) {
  kit.add(new THREE.CylinderGeometry(0.76, 0.86, 0.17, 8), m.stone, [0, 0.085, 0], Math.PI / 8);
  kit.add(new THREE.CylinderGeometry(0.43, 0.55, 0.76, 6), m.stone, [0, 0.5, 0]);
  kit.add(new THREE.CylinderGeometry(0.64, 0.51, 0.15, 8), m.stone, [0, 0.92, 0], Math.PI / 8);
  kit.add(new THREE.CylinderGeometry(0.5, 0.58, 0.046, 8), m.iron, [0, 1.008, 0], Math.PI / 8);
  kit.add(new THREE.CylinderGeometry(0.15, 0.23, 0.12, 6), m.gold, [0, 1.072, 0]);
  for (const side of [-1, 1]) {
    kit.box(side * 0.36, 0.72, 0.31, 0.2, 0.34, 0.06, m.iron, false, side * 0.23);
    kit.box(side * 0.36, 0.32, 0.33, 0.04, 0.25, 0.045, m.gold, false, side * 0.1);
  }
}

function altarSigils() {
  const pieces = Object.values(ELEMENTS).map(({ color }, index) => {
    const angle = 0.4 + (index * Math.PI) / 2;
    const gem = new THREE.OctahedronGeometry(1)
      .scale(0.135, 0.24, 0.135)
      .rotateY(angle)
      .translate(Math.sin(angle) * 0.34, 1.23, Math.cos(angle) * 0.34);
    const shades = new Float32Array(gem.getAttribute('position').count * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < shades.length; i += 3) tint.toArray(shades, i);
    gem.setAttribute('color', new THREE.BufferAttribute(shades, 3));
    return gem;
  });
  const result = mergeGeometries(pieces)!;
  pieces.forEach(piece => piece.dispose());
  return result;
}

function captureBanner(watch = false) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1.12, -0.06);
  shape.lineTo(watch ? 0.62 : 0.88, -0.36);
  shape.lineTo(1.16, -0.72);
  shape.lineTo(0, -0.75);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false }).translate(0, 0, -0.009);
}

/** Cache static pieces by material and share their geometry across props and restarts. */
export function createExteriorActivities(m: Materials) {
  const models = new Map<Activity, Model>();
  const recipes = { chest: chestBody, fountain, supply, shop, capture, altar };
  const geometry = new Set<THREE.BufferGeometry>();
  const water = new THREE.CircleGeometry(0.58, 20);
  const flag = captureBanner();
  const watchFlag = captureBanner(true);
  const sigils = altarSigils();
  const sigilMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  geometry.add(water).add(flag).add(watchFlag).add(sigils);
  function bake(build: (kit: Kit, mats: Materials) => void): Part[] {
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    build(
      createKit(
        {
          geometry(source, material) {
            const plain = source.index ? source.toNonIndexed() : source;
            if (plain !== source) source.dispose();
            const batch = byMaterial.get(material);
            if (batch) batch.push(plain);
            else byMaterial.set(material, [plain]);
          },
          solid() {},
        },
        m.wood,
      ),
      m,
    );
    return Array.from(byMaterial, ([material, batch]) => {
      const merged = mergeGeometries(batch);
      batch.forEach(part => part.dispose());
      if (!merged) throw new Error('Geometría exterior incompatible');
      geometry.add(merged);
      return { geometry: merged, material };
    });
  }
  function mount(group: THREE.Group, parts: Part[], castsShadow: boolean) {
    for (const part of parts) {
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return {
    add(
      group: THREE.Group,
      kind: Activity,
      variant?: CaptureVariant,
    ): {
      lid?: THREE.Group;
      water?: THREE.Mesh;
      flag?: THREE.Mesh;
      sigils?: THREE.Mesh;
    } {
      let model = models.get(kind);
      if (!model) {
        model = { parts: bake(recipes[kind]), lid: kind === 'chest' ? bake(chestLid) : undefined };
        models.set(kind, model);
      }
      mount(group, model.parts, kind !== 'supply');
      if (model.lid) {
        const lid = new THREE.Group();
        lid.position.set(0, 0.39, -0.34);
        mount(lid, model.lid, true);
        group.add(lid);
        return { lid };
      }
      if (kind === 'fountain') {
        const surface = new THREE.Mesh(water, m.water);
        surface.rotation.x = -Math.PI / 2;
        group.add(surface);
        return { water: surface };
      }
      if (kind === 'capture') {
        const standard = new THREE.Mesh(variant === 'watch' ? watchFlag : flag, variant === 'watch' ? m.watch : m.red);
        standard.position.set(0.045, 3.06, 0);
        standard.castShadow = true;
        group.add(standard);
        return { flag: standard };
      }
      if (kind === 'altar') {
        const glow = new THREE.Mesh(sigils, sigilMaterial);
        group.add(glow);
        return { sigils: glow };
      }
      return {};
    },
    dispose() {
      geometry.forEach(part => part.dispose());
      sigilMaterial.dispose();
      models.clear();
    },
  };
}
