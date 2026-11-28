import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMPAIGN, incursionSchedule, LOCAL_HORDE } from '../src/content/campaign.ts';
import { PLAYER, PLAY_AREA } from '../src/content/config.ts';
import { ENEMIES } from '../src/content/enemies.ts';
import type { Body, Point, Solid } from '../src/domain/movement.ts';
import { Progression } from '../src/domain/progression.ts';
import { Run } from '../src/domain/run.ts';
import { TRAINING_EXPEDITION } from './support/training-expedition.ts';

const seed = 19;

function sample(hero: Point, arrivals: readonly Point[]) {
  return arrivals.map(p => ({ ahead: p.z - hero.z, side: p.x - hero.x }));
}

function assertLaneOpen(spawns: readonly { ahead: number; side: number }[]) {
  for (const { ahead, side } of spawns)
    assert.ok(ahead <= 0 || Math.abs(side) >= Math.max(LOCAL_HORDE.escapeHalfWidth, ahead * LOCAL_HORDE.escapeSlope));
}

function firstWave(movingFrames: number) {
  const run = new Run(PLAY_AREA, [], seed, 'warrior', undefined, TRAINING_EXPEDITION);
  // The test walks south while facing north. Spawn pressure follows the path traveled.
  const hero: Body = { x: 0, z: 160, yaw: 0 };
  const opening = run.combat.enemies.length;
  run.combat.time = 2.4;
  for (let frame = 0; frame < 60 && run.combat.enemies.length === opening; frame++) {
    if (frame < movingFrames) hero.z += PLAYER.speed * PLAYER.step;
    run.step(PLAYER.step, hero, p => p.z >= hero.z);
  }
  const arrivals = run.combat.enemies.slice(opening);
  assert.equal(arrivals.length, 6);
  assert.ok(arrivals.every(enemy => enemy.spawnRemaining === CAMPAIGN.spawnWarning));
  return { hero, arrivals };
}

test('continuous advance gains ambush shoulders with a free lane through the warning', () => {
  const { hero, arrivals } = firstWave(60);
  const repeated = firstWave(60);
  assert.deepEqual(sample(hero, arrivals), sample(repeated.hero, repeated.arrivals));
  const spawns = sample(hero, arrivals);
  assertLaneOpen(spawns);
  assert.ok(spawns.some(p => p.ahead > PLAYER.speed * CAMPAIGN.spawnWarning && p.side < 0));
  assert.ok(spawns.some(p => p.ahead > PLAYER.speed * CAMPAIGN.spawnWarning && p.side > 0));
});

test('stopping before the wave restores the original invisible-position preference', () => {
  const stopped = firstWave(33);
  assert.ok(stopped.arrivals.every(enemy => enemy.z < stopped.hero.z));
  const oldPolicy = new Run(PLAY_AREA, [], seed, 'warrior', undefined, TRAINING_EXPEDITION);
  const positions = oldPolicy.reinforcementPositions(
    stopped.hero,
    6,
    ENEMIES.soldier.radius,
    p => p.z >= stopped.hero.z,
  );
  assert.deepEqual(sample(stopped.hero, stopped.arrivals), sample(stopped.hero, positions));
});

test('siege flank pressure preserves the four archers, shared headroom and individual warnings', () => {
  const run = new Run(PLAY_AREA, [], seed, 'warrior', undefined, TRAINING_EXPEDITION);
  const event = incursionSchedule(seed)[0];
  const opening = CAMPAIGN.maxEnemies - 1 - event.enemies.length;
  run.combat.enemies.forEach(enemy => {
    enemy.spawnRemaining = 999;
  });
  run.combat.addEnemies(
    Array.from({ length: opening - run.combat.enemies.length }, () => ({ x: 20, z: 145 })),
    999,
  );
  run.combat.time = event.at - 0.6;
  const hero: Body = { x: 0, z: 160, yaw: 0 };
  for (let frame = 0; frame < 60 && run.combat.enemies.length === opening; frame++) {
    hero.z += PLAYER.speed * PLAYER.step;
    run.step(PLAYER.step, hero, p => p.z >= hero.z);
  }
  const arrivals = run.combat.enemies.slice(opening);
  assert.equal(arrivals.length, event.enemies.length);
  assert.ok(arrivals.every(enemy => enemy.spawnRemaining === CAMPAIGN.spawnWarning));
  assert.equal(run.combat.enemies.filter(enemy => !enemy.dead).length, CAMPAIGN.maxEnemies - 1);
  const archers = arrivals.filter(enemy => enemy.kind === 'archer');
  assert.equal(archers.length, 4);
  const spawns = sample(hero, arrivals);
  assertLaneOpen(spawns);
  assert.ok(spawns.some(p => p.ahead > PLAYER.speed * CAMPAIGN.spawnWarning));
});

test('an edge with no forward shoulder keeps reachable fallback positions', () => {
  const run = new Run(PLAY_AREA, [], seed, 'warrior', undefined, TRAINING_EXPEDITION);
  const hero: Body = { x: 0, z: PLAY_AREA.maxZ - 0.5, yaw: 0 };
  const positions = run.reinforcementPositions(hero, 8, ENEMIES.soldier.radius, () => false, { x: 0, z: 1, speed: 5 });
  assert.equal(positions.length, 8);
  assertLaneOpen(sample(hero, positions));
  for (const p of positions) {
    const distance = Math.hypot(p.x - hero.x, p.z - hero.z);
    assert.ok(p.z <= PLAY_AREA.maxZ - ENEMIES.soldier.radius);
    assert.ok(distance >= LOCAL_HORDE.minDistance - 1e-8 && distance <= LOCAL_HORDE.maxDistance + 1e-8);
  }
});

test('out-of-range essence skips line of sight and is collected once within the original radius', () => {
  const progression = new Progression();
  let passes = 0;
  const solids = new Proxy([] as Solid[], {
    get(target, key, receiver) {
      if (key === Symbol.iterator) passes++;
      return Reflect.get(target, key, receiver);
    },
  });
  const hero = { x: 0, z: 0 };
  progression.receive([{ id: 1, type: 'death', target: 1, amount: 0, x: 0, z: 20 }]);
  progression.step(PLAYER.step, hero, solids);
  assert.equal(passes, 0);
  assert.equal(progression.totalEssence, 0);
  progression.step(PLAYER.step, { ...hero, z: 19 }, solids);
  assert.equal(passes, 1);
  assert.equal(progression.totalEssence, 1);
  assert.equal(progression.drops.length, 0);
});
