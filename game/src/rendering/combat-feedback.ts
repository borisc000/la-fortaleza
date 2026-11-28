import * as THREE from 'three';
import type { CombatEvent } from '../domain/combat.ts';

export const IMPACT_TIME = 0.16;
export const GUARD_MARK_TIME = 0.32;

export function defeatedPose(age: number, retired: boolean, reducedMotion: boolean, settled: boolean) {
  if (retired) {
    const withdrawal = THREE.MathUtils.smoothstep(age, 0, 0.34);
    return {
      visible: age < 0.34,
      pitch: 0,
      roll: 0,
      lift: reducedMotion ? 0 : -0.27 * withdrawal,
      scale: reducedMotion ? 0.75 : 1 - 0.68 * withdrawal,
    };
  }
  const fallen = reducedMotion || settled ? 1 : THREE.MathUtils.smoothstep(age + 0.055, 0, 0.31);
  const depart = reducedMotion || settled ? 0 : THREE.MathUtils.smoothstep(age, 0.86, 1.24);
  return {
    visible: age < 1.24,
    pitch: -0.16 * fallen,
    roll: 1.52 * fallen,
    lift: 0.16 * fallen,
    scale: 1 - 0.64 * depart,
  };
}

export function visuallyReacts(event: CombatEvent) {
  return event.type === 'hit' && event.amount > 0 && event.source !== 'burn';
}

function shieldOutline() {
  const outline = new THREE.Shape();
  outline.moveTo(-0.32, 0.26);
  outline.lineTo(0, 0.32);
  outline.lineTo(0.32, 0.26);
  outline.lineTo(0.27, -0.12);
  outline.lineTo(0, -0.32);
  outline.lineTo(-0.27, -0.12);
  outline.closePath();
  const opening = new THREE.Path();
  opening.moveTo(-0.23, 0.18);
  opening.lineTo(-0.19, -0.073);
  opening.lineTo(0, -0.225);
  opening.lineTo(0.19, -0.073);
  opening.lineTo(0.23, 0.18);
  opening.lineTo(0, 0.235);
  opening.closePath();
  outline.holes.push(opening);
  return new THREE.ShapeGeometry(outline);
}

/** One brief, silhouette-sized cue. A fully absorbed blow never needs a red flash. */
export function createGuardImpact() {
  const geometry = shieldOutline();
  const light = new THREE.MeshBasicMaterial({ color: 0xb1e4eb, transparent: true, depthWrite: false });
  const shadow = new THREE.MeshBasicMaterial({ color: 0x233c46, transparent: true, depthWrite: false });
  const root = new THREE.Group();
  root.name = 'Impacto absorbido';
  root.visible = false;
  const border = new THREE.Mesh(geometry, shadow);
  border.scale.setScalar(1.14);
  border.position.z = -0.012;
  root.add(border, new THREE.Mesh(geometry, light));
  let start = -Infinity;
  return {
    root,
    event(event: CombatEvent, time: number) {
      if (event.type === 'guard-block' && event.target === 0 && event.amount > 0) start = time;
    },
    update(hero: THREE.Vector3, camera: THREE.Camera, time: number, reducedMotion: boolean) {
      const elapsed = time - start;
      root.visible = elapsed >= 0 && elapsed < GUARD_MARK_TIME;
      if (!root.visible) return;
      root.position.copy(hero).y += 1.43;
      root.quaternion.copy(camera.quaternion);
      root.translateZ(0.57);
      const fraction = elapsed / GUARD_MARK_TIME;
      root.scale.setScalar(reducedMotion ? 0.95 : 0.88 + 0.21 * THREE.MathUtils.smoothstep(fraction, 0, 0.45));
      light.opacity = (reducedMotion ? 0.65 : 0.94) * (1 - THREE.MathUtils.smoothstep(fraction, 0.48, 1));
      shadow.opacity = 0.78 * light.opacity;
    },
    reset() {
      start = -Infinity;
      root.visible = false;
    },
    dispose() {
      geometry.dispose();
      light.dispose();
      shadow.dispose();
    },
  };
}
