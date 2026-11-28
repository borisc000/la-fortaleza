import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMPAIGN, incursionSchedule } from '../src/content/campaign.ts';
import { PLAY_AREA, SIMULATION_STEP } from '../src/content/config.ts';
import { EXPEDITION } from '../src/content/expedition.ts';
import { Run } from '../src/domain/run.ts';

test('the exterior tapers normal reinforcements into each respite without dismissing living enemies', () => {
  const run = new Run(PLAY_AREA, [], 19);
  const hero = { ...EXPEDITION.start };
  const target = run.stage.localTarget;
  run.combat.time = CAMPAIGN.restStart - CAMPAIGN.restLeadIn - 1;
  assert.equal(run.reinforcementTarget, target);
  assert.match(run.objective, /hasta 6:00/);

  run.combat.time = CAMPAIGN.restStart - 2;
  assert.ok(run.reinforcementTarget >= Math.ceil(target * CAMPAIGN.restPressureFloor));
  assert.ok(run.reinforcementTarget < target);
  assert.match(run.objective, /pausa de refuerzos en 2 s/);

  run.combat.time = CAMPAIGN.restStart;
  const living = run.combat.enemies.filter(enemy => !enemy.dead).length;
  const spawned = run.totalSpawned;
  assert.ok(run.resting);
  assert.equal(run.reinforcementTarget, 0);
  assert.match(run.objective, /Refuerzos en pausa · 4 s/);
  run.step(SIMULATION_STEP, hero);
  assert.equal(run.totalSpawned, spawned);
  assert.equal(run.combat.enemies.filter(enemy => !enemy.dead).length, living);

  run.combat.time = 60;
  assert.equal(run.resting, false);
  assert.equal(run.reinforcementTarget, run.stage.localTarget);
});

test('capture and siege pressure take precedence over the scheduled easing', () => {
  const capture = new Run(PLAY_AREA, [], 19);
  capture.combat.time = CAMPAIGN.restStart;
  capture.capture.state = 'active';
  capture.capture.inside = true;
  assert.ok(capture.capture.pressure);
  assert.equal(capture.reinforcementTarget, capture.stage.localTarget);
  assert.doesNotMatch(capture.objective, /Refuerzos en pausa/);
  const point = capture.capture.point!;
  const spawned = capture.totalSpawned;
  capture.step(SIMULATION_STEP, { x: point.x, z: point.z, yaw: 0 });
  assert.ok(capture.totalSpawned > spawned);

  const seed = 19;
  const siege = new Run(PLAY_AREA, [], seed);
  const lastIncursion = incursionSchedule(seed)[2];
  siege.combat.time = Math.min(295.5, lastIncursion.at + lastIncursion.duration - 0.5);
  siege.step(SIMULATION_STEP, { ...EXPEDITION.start });
  assert.equal(siege.incursion?.kind, 'siege');
  assert.equal(siege.reinforcementTarget, siege.stage.localTarget);
  assert.match(siege.objective, /Toque de asedio/);
});

test('a shop crosses no respite boundary and accumulates no reinforcements while open', () => {
  const run = new Run(PLAY_AREA, [], 19);
  const hero = { ...EXPEDITION.start };
  const time = CAMPAIGN.restStart - SIMULATION_STEP * 0.5;
  const spawned = run.totalSpawned;
  run.combat.time = time;
  run.shop.open();
  assert.deepEqual(run.step(10, hero), []);
  assert.equal(run.combat.time, time);
  assert.equal(run.totalSpawned, spawned);
  assert.equal(run.resting, false);
  run.shop.close();
  run.step(SIMULATION_STEP, hero);
  assert.ok(run.resting);
  assert.equal(run.totalSpawned, spawned);
});
