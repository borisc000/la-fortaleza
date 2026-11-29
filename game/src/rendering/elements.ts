import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ELEMENTS, type Element } from '../content/elements.ts';
import type { Combat, CombatEvent } from '../domain/combat.ts';

const MASTERY_STANCE = {
  warrior: { width: 1.12, height: 0.88, depth: 0.85, lift: 0 },
  mage: { width: 0.94, height: 1.08, depth: 0.94, lift: 0.14 },
  priest: { width: 0.94, height: 1.08, depth: 0.94, lift: 0.14 },
  archer: { width: 0.89, height: 1, depth: 1.12, lift: 0.04 },
} as const;

type MotifPart = readonly [geometry: THREE.BufferGeometry, color: number];

function batchMotif(parts: readonly MotifPart[]) {
  for (const [geometry, color] of parts) {
    const tint = new THREE.Color(color);
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const colors: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      const height = THREE.MathUtils.clamp(positions.getY(i) / 0.8, 0, 1);
      const face = Math.max(0, normals.getX(i) * -0.75 + normals.getY(i) * 0.6);
      const light = 0.7 + 0.18 * height + 0.12 * face;
      colors.push(tint.r * light, tint.g * light, tint.b * light);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  const geometry = mergeGeometries(parts.map(([part]) => part))!;
  for (const [part] of parts) part.dispose();
  return geometry;
}

function ribbon(radius: number, width: number, start: number, sweep: number, height: number, lift: number) {
  const segments = 18;
  const geometry = new THREE.RingGeometry(radius, radius + width, segments, 1, start, sweep);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const progress = (i % (segments + 1)) / segments;
    const angle = start + sweep * progress;
    const taper = Math.sin(Math.PI * progress);
    const edge = i > segments ? width * (0.12 + taper * 0.88) : 0;
    const distance = radius + Math.sin(progress * Math.PI * 2) * 0.045 + edge;
    positions.setXYZ(i, Math.cos(angle) * distance, height + lift * progress, -Math.sin(angle) * distance);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Four compact motifs share a single draw call with the current element's geometry. */
function masteryMotifs(): Record<Element, THREE.BufferGeometry> {
  const fire: MotifPart[] = [];
  const earth: MotifPart[] = [];
  for (const side of [-1, 1]) {
    fire.push(
      [
        new THREE.OctahedronGeometry(1)
          .scale(0.09, 0.23, 0.085)
          .rotateZ(-side * 0.28)
          .rotateX(-0.3)
          .translate(side * 0.58, 0.34, -0.15),
        0xf78741,
      ],
      [
        new THREE.OctahedronGeometry(1)
          .scale(0.065, 0.15, 0.06)
          .rotateZ(side * 0.24)
          .translate(side * 0.65, 0.5, 0.16),
        0xffb76d,
      ],
      [new THREE.OctahedronGeometry(1).scale(0.045, 0.08, 0.045).translate(side * 0.57, 0.24, 0.35), 0xd45a30],
    );
    earth.push(
      [
        new THREE.DodecahedronGeometry(1)
          .scale(0.19, 0.135, 0.15)
          .rotateZ(side * 0.24)
          .rotateY(side)
          .translate(side * 0.56, 0.19, 0.05),
        0xc1a378,
      ],
      [
        new THREE.DodecahedronGeometry(1)
          .scale(0.115, 0.085, 0.14)
          .rotateY(side * 0.7)
          .translate(side * 0.51, 0.12, 0.4),
        0x9a7b55,
      ],
    );
  }
  return {
    fire: batchMotif(fire),
    earth: batchMotif(earth),
    water: batchMotif([
      [ribbon(0.6, 0.15, -0.8, 1.9, 0.2, 0.12), 0x65cee6],
      [ribbon(0.65, 0.115, 2.04, 2.02, 0.18, 0.06), 0x429ea9],
    ]),
    air: batchMotif([
      [ribbon(0.69, 0.064, -0.78, 1.53, 0.37, 0.23), 0xd9efd3],
      [ribbon(0.66, 0.056, 2.28, 1.53, 0.61, -0.23), 0xc1e5bb],
      [ribbon(0.63, 0.043, -0.51, 1.13, 0.31, 0.19), 0xa4c7a1],
    ]),
  };
}

type ElementPresentation = { heading?: number; reducedMotion?: boolean };

/** All enemies share the same three local flame poses for a given combat time. */
function burningShards() {
  const source = new THREE.OctahedronGeometry(1);
  const vertices = source.getAttribute('position');
  const offsets = Array.from({ length: 3 }, (_, i) => ({
    x: Math.sin(i * 2.1) * 0.24,
    z: Math.cos(i * 2.1) * 0.24,
  }));
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(vertices.count * offsets.length * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  for (const [part, offset] of offsets.entries()) {
    for (let i = 0; i < vertices.count; i++)
      positions.setXYZ(
        part * vertices.count + i,
        offset.x + vertices.getX(i) * 0.07,
        0,
        offset.z + vertices.getZ(i) * 0.07,
      );
  }
  geometry.setAttribute('position', positions);
  // The span between flame centers is at most 5/6 m. This sphere also encloses each shard.
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  geometry.boundingSphere = sphere;
  let updatedAt = NaN;
  return {
    geometry,
    update(time: number) {
      if (time === updatedAt) return;
      updatedAt = time;
      let center = 0;
      for (let part = 0; part < offsets.length; part++) {
        const phase = (time * 1.4 + part / 3) % 1;
        const height = 0.65 + phase * 1.25;
        const scale = 0.12 + 0.12 * (1 - phase);
        center += height;
        for (let i = 0; i < vertices.count; i++)
          positions.setY(part * vertices.count + i, height + vertices.getY(i) * scale);
      }
      sphere.center.y = center / offsets.length;
      positions.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      source.dispose();
    },
  };
}

export function createElementView(scene: THREE.Scene) {
  const root = new THREE.Group();
  scene.add(root);
  const ring = new THREE.RingGeometry(0.88, 1, 40),
    shards = burningShards();
  const fire = new THREE.MeshBasicMaterial({
    color: ELEMENTS.fire.color,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const water = new THREE.MeshBasicMaterial({
    color: ELEMENTS.water.color,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const earth = new THREE.MeshBasicMaterial({
    color: ELEMENTS.earth.color,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const air = new THREE.MeshBasicMaterial({
    color: ELEMENTS.air.color,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const stoneRing = new THREE.RingGeometry(0.72, 1, 6),
    windArc = new THREE.RingGeometry(0.94, 1, 32, 1, 0, Math.PI * 1.45);
  const stoneGeometry = new THREE.DodecahedronGeometry(0.13);
  const shield = new THREE.Group();
  shield.name = 'Protección pétrea';
  root.add(shield);
  shield.visible = false;
  for (let i = 0; i < 6; i++) {
    const piece = new THREE.Mesh(stoneGeometry, earth);
    const a = (i * Math.PI) / 3;
    piece.position.set(Math.sin(a) * 0.56, 0.65 + (i % 2) * 0.2, Math.cos(a) * 0.56);
    shield.add(piece);
  }
  const vortex = new THREE.Group();
  root.add(vortex);
  vortex.visible = false;
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(windArc, air);
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = 0.2 + i * 0.3;
    vortex.add(arc);
  }
  const auraMaterial = water.clone();
  auraMaterial.opacity = 0.35;
  const aura = new THREE.Mesh(ring, auraMaterial);
  aura.rotation.x = -Math.PI / 2;
  aura.visible = false;
  root.add(aura);
  const motifs = masteryMotifs();
  const motifMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const motif = new THREE.Mesh(motifs.fire, motifMaterial);
  motif.name = 'Maestría elemental';
  let shownMastery: Element | undefined;
  let masterySince = 0;
  motif.visible = false;
  root.add(motif);
  const secondaryMaterial = auraMaterial.clone();
  secondaryMaterial.opacity = 0.2;
  const secondaryRing = new THREE.RingGeometry(0.95, 1, 32, 1, Math.PI * 0.15, Math.PI * 1.55);
  const secondaryAura = new THREE.Mesh(secondaryRing, secondaryMaterial);
  secondaryAura.name = 'Afinidad de apoyo';
  secondaryAura.rotation.x = -Math.PI / 2;
  secondaryAura.visible = false;
  root.add(secondaryAura);
  const statuses = new Map<number, THREE.Group>();
  const bursts: Array<{
    mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    age: number;
    radius: number;
    wind: boolean;
  }> = [];
  return {
    events(events: readonly CombatEvent[]) {
      for (const event of events)
        if (
          event.type === 'splash' ||
          event.type === 'explosion' ||
          event.type === 'quake' ||
          event.type === 'gust' ||
          event.type === 'ability-pulse'
        ) {
          if (bursts.length >= 24) {
            const old = bursts.shift()!;
            root.remove(old.mesh);
            old.mesh.material.dispose();
          }
          const material = (
            event.type === 'explosion' ? fire : event.type === 'quake' ? earth : event.type === 'gust' ? air : water
          ).clone();
          if (event.type === 'ability-pulse') material.color.set('#d8c99b');
          material.side = THREE.DoubleSide;
          material.forceSinglePass = true;
          const mesh = new THREE.Mesh(
            event.type === 'quake' ? stoneRing : event.type === 'gust' ? windArc : ring,
            material,
          );
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(event.x, 0.18, event.z);
          mesh.scale.setScalar(0.1);
          root.add(mesh);
          bursts.push({ mesh, age: 0, radius: event.amount, wind: event.type === 'gust' });
        }
    },
    update(combat: Combat, hero: THREE.Vector3, alpha: number, dt: number, presentation?: ElementPresentation) {
      shield.visible = !!combat.heroKit.state.barrier;
      shield.position.copy(hero);
      shield.rotation.y = combat.time * 0.7;
      vortex.visible = combat.definition.id === 'warrior' && combat.whirlwind?.loadout.element === 'air';
      vortex.position.copy(hero);
      vortex.rotation.y = -combat.time * 5;
      if (vortex.visible)
        vortex.children.forEach((arc, i) => arc.scale.setScalar(combat.whirlwind!.radius * (1 - i * 0.12)));
      secondaryAura.visible = !!combat.loadout.secondary;
      if (combat.loadout.secondary) {
        secondaryMaterial.color.set(ELEMENTS[combat.loadout.secondary.element].color);
        secondaryAura.position.copy(hero).y += 0.055;
        secondaryAura.scale.setScalar(1.02);
      }
      const { element, mastery } = combat.loadout;
      aura.visible = !!element;
      motif.visible = !!element && mastery;
      const activeMastery = mastery ? element : undefined;
      if (activeMastery !== shownMastery) {
        shownMastery = activeMastery;
        masterySince = combat.time;
      }
      if (element) {
        auraMaterial.color.set(ELEMENTS[element].color);
        auraMaterial.opacity = mastery ? 0.37 : 0.25;
        aura.position.copy(hero).y += 0.05;
        aura.scale.setScalar(mastery ? 0.76 : 0.55);
        if (mastery) {
          const stance = MASTERY_STANCE[combat.definition.id === 'armored' ? 'warrior' : combat.definition.id];
          const heading = presentation?.heading ?? 0;
          const sway = presentation?.reducedMotion ? 0 : Math.sin(combat.time * 1.65);
          motif.geometry = motifs[element];
          const reveal = presentation?.reducedMotion
            ? 0
            : 1 - THREE.MathUtils.smoothstep(combat.time - masterySince, 0, 0.48);
          motifMaterial.opacity = presentation?.reducedMotion ? 0.68 : 0.78 + 0.14 * reveal;
          motif.position.copy(hero).y += stance.lift + sway * 0.026;
          motif.scale.set(stance.width, stance.height, stance.depth).multiplyScalar(1 + 0.14 * reveal);
          motif.rotation.y = heading + sway * 0.12;
        }
      }
      const active = new Set<number>();
      for (const enemy of combat.enemies) {
        if (enemy.dead || (!enemy.burn && enemy.wetRemaining <= 0 && !(enemy.brokenRemaining! > 0))) continue;
        active.add(enemy.id);
        let status = statuses.get(enemy.id);
        if (!status) {
          status = new THREE.Group();
          const wet = new THREE.Mesh(ring, water);
          wet.rotation.x = -Math.PI / 2;
          wet.scale.setScalar(0.48);
          wet.position.y = 0.06;
          status.add(wet);
          const flames = new THREE.Mesh(shards.geometry, fire);
          flames.name = 'Fragmentos de combustión';
          status.add(flames);
          const broken = new THREE.Mesh(stoneRing, earth);
          broken.name = 'Quebranto';
          broken.rotation.x = -Math.PI / 2;
          broken.scale.setScalar(0.5);
          broken.position.y = 0.08;
          status.add(broken);
          statuses.set(enemy.id, status);
          root.add(status);
        }
        status.position.set(
          THREE.MathUtils.lerp(enemy.previous.x, enemy.x, alpha),
          0,
          THREE.MathUtils.lerp(enemy.previous.z, enemy.z, alpha),
        );
        status.children[0].visible = enemy.wetRemaining > 0;
        status.children[1].visible = !!enemy.burn;
        if (enemy.burn) shards.update(combat.time);
        status.children[2].visible = (enemy.brokenRemaining ?? 0) > 0;
      }
      for (const [id, status] of statuses)
        if (!active.has(id)) {
          root.remove(status);
          statuses.delete(id);
        }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const burst = bursts[i];
        burst.age += dt;
        burst.mesh.scale.setScalar(burst.radius * Math.min(1, 0.2 + burst.age / 0.45));
        burst.mesh.material.opacity = Math.max(0, 0.7 * (1 - burst.age / 0.6));
        if (burst.wind) {
          burst.mesh.rotation.z = burst.age * 7;
          burst.mesh.position.y = 0.18 + burst.age * 0.5;
        }
        if (burst.age >= 0.6) {
          root.remove(burst.mesh);
          burst.mesh.material.dispose();
          bursts.splice(i, 1);
        }
      }
    },
    reset() {
      shownMastery = undefined;
      masterySince = 0;
      for (const s of statuses.values()) root.remove(s);
      statuses.clear();
      for (const b of bursts) {
        root.remove(b.mesh);
        b.mesh.material.dispose();
      }
      bursts.length = 0;
      aura.visible = false;
      secondaryAura.visible = false;
      motif.visible = false;
      shield.visible = false;
      vortex.visible = false;
    },
    dispose() {
      this.reset();
      scene.remove(root);
      ring.dispose();
      shards.dispose();
      fire.dispose();
      water.dispose();
      auraMaterial.dispose();
      motifMaterial.dispose();
      for (const geometry of Object.values(motifs)) geometry.dispose();
      secondaryMaterial.dispose();
      secondaryRing.dispose();
      earth.dispose();
      air.dispose();
      stoneRing.dispose();
      windArc.dispose();
      stoneGeometry.dispose();
    },
  };
}
