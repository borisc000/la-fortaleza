import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { HERO_COMBAT } from '../src/content/combat.ts';
import { PLAY_AREA, SIMULATION_STEP as dt } from '../src/content/config.ts';
import { actionStats, CASTER_BLIGHT, ENEMIES, PROTECTOR_WARD, isNormalEnemy } from '../src/content/enemies.ts';
import type { EnemyKind } from '../src/content/enemies.ts';
import { Combat } from '../src/domain/combat.ts';
import type { Body, Solid } from '../src/domain/movement.ts';
import { overlaps } from '../src/domain/movement.ts';
import { clearPath } from '../src/domain/navigation.ts';
import { createWorld } from '../src/rendering/world.ts';

const bounds = { minX: -25, maxX: 25, minZ: -25, maxZ: 25 };
const hero: Body = { x: 0, z: 0, yaw: 0 };

function arena(solids: readonly Solid[] = [], area = bounds) {
  const combat = new Combat(area, solids, [], false);
  combat.cooldown = 999;
  combat.whirlwindCooldown = 999;
  return combat;
}

function advance(combat: Combat, ticks: number, body: Body = hero) {
  for (let step = 0; step < ticks; step++) combat.step(dt, body);
  return combat.takeEvents();
}

test('an ash circle snapshots the hero, resolves once and leaves a real recovery window', () => {
  const damage = actionStats('caster', 'blight').damage;
  for (const escapes of [false, true]) {
    const combat = arena();
    combat.addEnemies([{ x: 0, z: -8 }], 0, 'caster');
    const caster = combat.enemies[0];
    caster.cooldown = 0;
    advance(combat, 1);
    const attack = caster.attack!;
    assert.equal(attack.action, 'blight');
    assert.deepEqual(attack.groundTarget, { x: 0, z: 0 });
    const position = escapes ? { ...hero, x: CASTER_BLIGHT.range + 0.4 } : hero;
    advance(combat, Math.round((CASTER_BLIGHT.windup - 0.1) / dt), position);
    assert.equal(combat.hp, combat.maxHp);
    assert.deepEqual(attack.groundTarget, { x: 0, z: 0 });
    const impact = advance(combat, 32, position);
    assert.equal(
      impact.filter(e => e.type === 'hit' && e.target === 0 && e.attackId === attack.id).length,
      escapes ? 0 : 1,
    );
    assert.equal(combat.hp, combat.maxHp - (escapes ? 0 : damage));
    assert.equal(caster.attack?.id, attack.id);
    assert.ok(caster.attack!.age > CASTER_BLIGHT.windup + CASTER_BLIGHT.active);
    advance(combat, 80, position);
    assert.equal(caster.attack, undefined);
    assert.equal(caster.actionCount, 1);
  }
});

test('ash cannot be cast through a wall or hit a hero who takes cover after targeting', () => {
  const across: Solid = { min: { x: -1.4, z: -4.2 }, max: { x: 1.4, z: -3.8 } };
  const combat = arena([across]);
  combat.addEnemies([{ x: 0, z: -8.2 }], 0, 'caster');
  const caster = combat.enemies[0];
  caster.cooldown = 0;
  advance(combat, 30);
  assert.equal(caster.attack, undefined);
  let routed = 0;
  while (!caster.attack && routed++ < 600) {
    advance(combat, 1);
    assert.ok(!overlaps(caster, caster.radius, across));
  }
  assert.ok(caster.attack && routed < 600);
  assert.ok(clearPath(caster, hero, [across], 0.04));

  const barrier: Solid = { min: { x: 0.4, z: -1.5 }, max: { x: 0.8, z: 1.5 } };
  const blocked = arena([barrier]);
  blocked.addEnemies([{ x: 0, z: -7 }], 0, 'caster');
  blocked.enemies[0].cooldown = 0;
  advance(blocked, 1);
  assert.equal(blocked.enemies[0].attack?.action, 'blight');
  advance(blocked, 100, { ...hero, x: 1.4 });
  assert.equal(blocked.hp, blocked.maxHp);
});

test('multiple casters leave time and space between overlapping warnings', () => {
  const combat = arena();
  combat.addEnemies(
    [
      { x: -5, z: -5 },
      { x: 0, z: -7 },
      { x: 5, z: -5 },
    ],
    0,
    'caster',
  );
  for (const enemy of combat.enemies) enemy.cooldown = 0;
  advance(combat, 1);
  const active = () => combat.enemies.filter(enemy => enemy.attack?.action === 'blight');
  assert.equal(active().length, 1);
  advance(combat, 1, { ...hero, x: 3 });
  assert.equal(active().length, CASTER_BLIGHT.simultaneous);
  advance(combat, 5, { ...hero, x: -3 });
  assert.equal(active().length, CASTER_BLIGHT.simultaneous);
  assert.deepEqual(
    active().map(enemy => enemy.attack!.groundTarget),
    [
      { x: 0, z: 0 },
      { x: 3, z: 0 },
    ],
  );
});

test('guards shield reachable normal allies only during the active period and never stack', () => {
  const barrier: Solid = { min: { x: 0.6, z: -4.2 }, max: { x: 0.85, z: -0.65 } };
  const combat = arena([barrier]);
  combat.addEnemies(
    [
      { x: -1.5, z: -3.65 },
      { x: -1.1, z: -3.4 },
    ],
    0,
    'protector',
  );
  combat.addEnemies(
    [
      { x: 0, z: -1.45 },
      { x: 1.15, z: -2.1 },
    ],
    0,
    'archer',
  );
  combat.addEnemies([{ x: -2.5, z: -2.6 }], 0, 'elite');
  const [first, second, ally, blocked, elite] = combat.enemies;
  for (const protector of [first, second]) protector.cooldown = 0;
  for (const enemy of [ally, blocked, elite]) enemy.stationary = true;
  advance(combat, 1);
  assert.equal(first.attack?.action, 'guard');
  assert.equal(second.attack?.action, 'guard');
  assert.equal(ally.wardedBy, undefined);
  advance(combat, Math.ceil(PROTECTOR_WARD.windup / dt) + 1);
  assert.equal(ally.wardedBy, first.id);
  for (const unprotected of [first, second, blocked, elite]) assert.equal(unprotected.wardedBy, undefined);
  assert.equal(combat.hp, combat.maxHp);

  function slash(amount: number) {
    combat.impetusStacks = 0;
    combat.attack = { id: 99, yaw: 0, age: HERO_COMBAT.windup - dt, hits: new Set() };
    const event = advance(combat, 1).find(e => e.type === 'hit' && e.target === ally.id);
    assert.ok(event);
    assert.ok(Math.abs(event.amount - amount) < 1e-8);
  }
  slash(HERO_COMBAT.damage * PROTECTOR_WARD.damageFactor);
  advance(combat, Math.ceil(PROTECTOR_WARD.active / dt) + 2);
  assert.equal(ally.wardedBy, undefined);
  slash(HERO_COMBAT.damage);
});

test('a protector separated from every ally pursues and strikes using the existing melee navigation', () => {
  const wall: Solid = { min: { x: -1.4, z: -4.2 }, max: { x: 1.4, z: -3.8 } };
  const combat = arena([wall]);
  combat.addEnemies([{ x: 0, z: -8.2 }], 0, 'protector');
  const guard = combat.enemies[0];
  let steps = 0;
  while (combat.hp === combat.maxHp && steps++ < 600) {
    advance(combat, 1);
    assert.ok(!overlaps(guard, guard.radius, wall));
  }
  assert.ok(steps < 600);
  assert.equal(guard.attack?.action, 'melee');
  assert.equal(combat.hp, combat.maxHp - ENEMIES.protector.damage);
  for (const kind of ['protector', 'caster', 'hunter', 'elite', 'boss'] satisfies EnemyKind[])
    assert.equal(isNormalEnemy(kind), kind === 'protector' || kind === 'caster');
});

test('both new normals route around the real ruin and abbey without colliding with masonry', () => {
  const material = new THREE.MeshStandardMaterial();
  const world = createWorld({
    materials: {
      castle_wall_slates: material,
      cobblestone_floor_04: material,
      brown_mud_02: material,
      weathered_brown_planks: material,
    },
    failures: [],
    dispose() {},
  });
  const solids = world.movementSolids;
  try {
    for (const [spawnX, z, heroX] of [
      [-54, 67, -43],
      [-44, 80, -38],
    ]) {
      const spawn = { x: spawnX, z };
      const target = { x: heroX, z, yaw: 0 };
      assert.equal(clearPath(spawn, target, solids, 0.04), false);
      const combat = arena(solids, PLAY_AREA);
      combat.addEnemies([spawn], 0, 'caster');
      combat.addEnemies([{ ...spawn, z: z + 0.85 }], 0, 'protector');
      const [caster, protector] = combat.enemies;
      let cast = false,
        guarded = false,
        attacked = false;
      for (let tick = 0; tick < 900 && !attacked; tick++) {
        advance(combat, 1, target);
        for (const enemy of combat.enemies) assert.ok(!solids.some(solid => overlaps(enemy, enemy.radius, solid)));
        if (caster.attack?.action === 'blight') cast = true;
        if (protector.attack?.action === 'guard') guarded = true;
        if (protector.attack?.action === 'melee') attacked = true;
      }
      assert.ok(cast && (guarded || attacked), `${spawnX},${z} never reached the fight`);
    }
  } finally {
    world.dispose();
    material.dispose();
  }
});
