import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALTAR, CAPTURE, captureProfile } from '../src/content/activities.ts';
import { CAMPAIGN } from '../src/content/campaign.ts';
import { PLAY_AREA, PLAYER } from '../src/content/config.ts';
import { EXPEDITION } from '../src/content/expedition.ts';
import { RELICS } from '../src/content/relics.ts';
import { Capture } from '../src/domain/capture.ts';
import { Run } from '../src/domain/run.ts';

for (const [heroClass, element, offering] of [
  ['warrior', 'fire', 'relic_ember'],
  ['mage', 'water', 'relic_tide'],
  ['archer', 'air', 'relic_wind'],
] as const)
  test(`${heroClass} takes one compatible altar offering through the shared interaction`, () => {
    const run = new Run(PLAY_AREA, [], 19, heroClass, element);
    const object = run.exploration.objects.find(p => p.kind === 'altar')!;
    const hero = { x: object.x, z: object.z, yaw: 0 };
    assert.equal(run.focus(hero)?.id, object.id);
    if (!run.progression.element) {
      run.step(PLAYER.step, hero, undefined, object.id);
      assert.equal(object.status, 'available');
      assert.equal(run.progression.pending, 0);
      run.progression.gain(run.progression.threshold);
      const affinity = run.progression.choice()!;
      assert.equal(affinity.kind, 'element');
      assert.ok(run.choose(affinity.id, element));
    }
    assert.deepEqual(run.altarRelics, [offering]);
    run.step(PLAYER.step, { ...hero, x: hero.x + 6 }, undefined, object.id);
    assert.equal(object.status, 'available');
    assert.equal(run.exploration.interact(object.id, hero, run.combat), false);
    const rank = run.progression.affinityRank;
    run.step(PLAYER.step, hero, undefined, object.id);
    const choice = run.progression.choice()!;
    assert.equal(choice.source, ALTAR.name);
    assert.deepEqual(choice.options, [offering, 'salvage']);
    assert.equal(object.status, 'used');
    const at = run.combat.time;
    run.step(1, hero, undefined, object.id);
    assert.equal(run.combat.time, at);
    assert.ok(run.choose(choice.id, offering));
    assert.equal(run.combat.loadout.relics?.includes(offering), true);
    assert.equal(RELICS[offering].element, element);
    assert.equal(run.progression.affinityRank, rank);
    assert.equal(run.progression.core, false);
    assert.equal(run.progression.mastery, false);
    run.step(PLAYER.step, hero, undefined, object.id);
    assert.equal(run.progression.pending, 0);
    assert.equal(run.choose(choice.id, offering), false);
  });

test('the altar rejects use through walls, and a full inventory can salvage the offering once', () => {
  const wall = { min: { x: -2.3, z: 128.5 }, max: { x: -2.08, z: 132 } };
  const run = new Run(PLAY_AREA, [wall], 19, 'mage', 'earth');
  const object = run.exploration.objects.find(p => p.kind === 'altar')!;
  assert.ok(object);
  const hero = { x: object.x, z: object.z, yaw: 0 };
  assert.equal(run.focus({ ...hero, x: -1.5 }), undefined);
  run.step(PLAYER.step, { ...hero, x: -1.5 }, undefined, object.id);
  assert.equal(object.status, 'available');
  for (const id of ['relic_edge', 'relic_heart', 'relic_boots', 'relic_magnet'] as const)
    assert.ok(run.progression.equipRelic(id));
  assert.deepEqual(run.altarRelics, []);
  run.step(PLAYER.step, hero, undefined, object.id);
  const choice = run.progression.choice()!;
  assert.deepEqual(choice.options, ['salvage']);
  assert.ok(run.choose(choice.id, 'salvage'));
  assert.equal(run.choose(choice.id, 'salvage'), false);
  run.step(PLAYER.step, hero, undefined, object.id);
  assert.equal(run.exploration.coins, ALTAR.salvage);
  assert.equal(run.progression.pending, 0);
});

test('the watch replaces only the seeded capture and uses the same state machine', () => {
  const abbey = new Run(PLAY_AREA, [], 19);
  const watch = new Run(PLAY_AREA, [], 2);
  assert.equal(abbey.capture.profile.duration, CAPTURE.duration);
  assert.equal(abbey.capture.point?.captureVariant, undefined);
  assert.equal(watch.capture.point?.captureVariant, 'watch');
  assert.equal(watch.exploration.objects.filter(o => o.kind === 'capture').length, 1);
  assert.equal(watch.capture.point?.x, EXPEDITION.watchCapture?.x);
  assert.deepEqual(watch.capture.profile, captureProfile('watch'));
  assert.deepEqual(watch.capture.point, new Run(PLAY_AREA, [], 2).capture.point);
  const capture = new Capture({ ...watch.capture.point! }, []);
  const hero = { ...capture.point!, yaw: 0 };
  assert.equal(capture.step(capture.profile.warning + 9, hero, true), undefined);
  assert.equal(capture.progress, 9);
  assert.equal(capture.step(25, { ...hero, x: hero.x + 20 }, true), undefined);
  assert.equal(capture.progress, 9);
  assert.equal(capture.step(capture.profile.duration - 9, hero, true), 'completed');
  assert.equal(capture.step(10, hero, true), undefined);
});

test('the watch uses the director deadline and pays its prize once', () => {
  for (const deadline of [false, true]) {
    const run = new Run(PLAY_AREA, [], 2, 'mage', 'water');
    const point = run.capture.point!;
    const hero = { x: point.x, z: point.z, yaw: 0 };
    run.capture.state = 'active';
    run.capture.progress = run.capture.profile.duration - 0.01;
    if (deadline) run.combat.time = CAMPAIGN.bossAt;
    run.step(PLAYER.step, hero);
    assert.equal(run.capture.state, deadline ? 'closed' : 'completed');
    assert.equal(run.exploration.coins, deadline ? 0 : run.capture.profile.reward);
    assert.equal(run.progression.core, false);
    if (deadline) assert.equal(run.progression.pending, 0);
    else {
      const choice = run.progression.choice()!;
      assert.equal(choice.kind, 'relic');
      assert.ok(run.choose(choice.id, 'salvage'));
      run.step(1, hero);
      assert.equal(run.exploration.coins, run.capture.profile.reward + 12);
    }
  }
});
