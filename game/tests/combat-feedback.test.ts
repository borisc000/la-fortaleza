import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CAMPAIGN } from '../src/content/campaign.ts';
import { SIMULATION_STEP } from '../src/content/config.ts';
import { actionStats } from '../src/content/enemies.ts';
import { Combat } from '../src/domain/combat.ts';
import type { CombatEvent } from '../src/domain/combat.ts';
import { createGuardImpact, defeatedPose, visuallyReacts } from '../src/rendering/combat-feedback.ts';
import { createElementView } from '../src/rendering/elements.ts';
import { createHordeView } from '../src/rendering/horde.ts';

const bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const hero = { x: 0, z: 0, yaw: 0 };

test('a fully absorbed hit has its own visible cue and does not trigger a damage reaction', () => {
  const combat = new Combat(bounds, [], [{ x: 0, z: -1.55 }], false);
  combat.cooldown = 999;
  combat.whirlwindCooldown = 999;
  combat.heroKit.state.barrier = { amount: actionStats('soldier').damage, remaining: 3 };
  combat.enemies[0].cooldown = 0;
  let block: CombatEvent | undefined;
  let hurt = false;
  for (let i = 0; i < 120; i++) {
    combat.step(SIMULATION_STEP, hero);
    for (const event of combat.takeEvents()) {
      if (event.type === 'guard-block') block = event;
      if (event.target === 0 && visuallyReacts(event)) hurt = true;
    }
    if (block) break;
  }
  assert.ok(block);
  assert.equal(combat.hp, combat.maxHp);
  assert.equal(combat.heroKit.state.barrier, undefined);
  assert.equal(hurt, false);
  assert.equal(visuallyReacts({ ...block, type: 'hit', source: 'burn' }), false);

  const cue = createGuardImpact();
  const camera = new THREE.PerspectiveCamera();
  cue.event(block, combat.time);
  cue.update(new THREE.Vector3(), camera, combat.time, true);
  assert.ok(cue.root.visible);
  const size = cue.root.scale.x;
  cue.update(new THREE.Vector3(), camera, combat.time + 0.1, true);
  assert.equal(cue.root.scale.x, size);
  cue.update(new THREE.Vector3(), camera, combat.time + 0.35, true);
  assert.equal(cue.root.visible, false);
  cue.reset();
  cue.dispose();
});

test('corpse poses differ from withdrawals and the thrall instance budget always keeps living fighters', () => {
  assert.ok(defeatedPose(0.3, false, false, false).roll > 1.4);
  assert.equal(defeatedPose(0.3, true, false, false).roll, 0);
  assert.equal(defeatedPose(0.4, true, false, false).visible, false);
  assert.equal(defeatedPose(0.4, false, false, false).visible, true);
  assert.equal(defeatedPose(0, false, true, false).roll, defeatedPose(0.05, false, true, false).roll);

  const combat = new Combat(bounds, [], [], false);
  combat.addEnemies([{ x: 88, z: 0 }], 0, 'thrall');
  combat.retireNormal(combat.enemies[0]);
  combat.addEnemies(
    Array.from({ length: CAMPAIGN.maxEnemies }, (_, i) => ({ x: i * 0.75, z: 0 })),
    0,
    'thrall',
  );
  const fighter = combat.enemies[1];
  fighter.attack = { id: 999, age: 0.45, yaw: Math.PI / 3, hits: new Set(), action: 'melee' };
  const group = new THREE.Group();
  const view = createHordeView(group);
  const matrix = new THREE.Matrix4();
  try {
    view.update(combat.enemies, 1, 0, false, false, new Map());
    const body = group.getObjectByName('Despojos · cuerpos instanciados') as THREE.InstancedMesh;
    const warning = group.getObjectByName('Despojos · ataques') as THREE.InstancedMesh;
    assert.equal(body.count, CAMPAIGN.maxEnemies);
    assert.equal(warning.count, 1);
    body.getMatrixAt(0, matrix);
    assert.equal(new THREE.Vector3().setFromMatrixPosition(matrix).x, fighter.x);
    warning.getMatrixAt(0, matrix);
    assert.deepEqual(new THREE.Vector3(0, 1, 0).transformDirection(matrix).toArray(), [0, 1, 0]);
    view.update(combat.enemies, 1, 0, true, false, new Map());
    const reduced = new THREE.Matrix4();
    warning.getMatrixAt(0, reduced);
    assert.deepEqual(reduced.elements, matrix.elements);
    assert.equal(group.children.length, 3);
  } finally {
    view.dispose();
  }
});

test('the mastery reveal uses simulated time and the reduced motif keeps its ordinary size', () => {
  const scene = new THREE.Scene();
  const combat = new Combat(bounds, [], [], false);
  const view = createElementView(scene);
  const position = new THREE.Vector3();
  combat.loadout = { element: 'water', mastery: true, rank: 3 };
  try {
    const motif = scene.getObjectByName('Maestría elemental')!;
    view.update(combat, position, 1, 0);
    const start = motif.scale.x;
    view.update(combat, position, 1, 9);
    assert.equal(motif.scale.x, start);
    combat.time += 0.5;
    view.update(combat, position, 1, 0);
    assert.ok(motif.scale.x < start);
    const regular = motif.scale.x;
    view.reset();
    view.update(combat, position, 1, 0, { heading: 0, reducedMotion: true });
    assert.equal(motif.scale.x, regular);
  } finally {
    view.dispose();
  }
});
