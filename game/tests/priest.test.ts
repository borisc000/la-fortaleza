import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CampaignProfile, type ProfileStorage } from '../src/app/profile.ts';
import { ABILITY_CATALOG, type PlayableClass, STARTING_CLASSES } from '../src/content/ability-schema.ts';
import { classDefinition } from '../src/content/classes.ts';
import type { Element } from '../src/content/elements.ts';
import {
  STONE_HEART_BOUNDS,
  STONE_HEART_LAYOUT,
  STONE_HEART_SHRINE,
  STONE_HEART_SOLIDS,
} from '../src/content/stone-heart.ts';
import type { CombatEvent } from '../src/domain/combat.ts';
import { stepMovement } from '../src/domain/movement.ts';
import { Run } from '../src/domain/run.ts';
import { createStoneHeartPilot, stoneHeartChoice } from './support/stone-heart-pilot.ts';

const step = 1 / 60;

function makeRun(classId: PlayableClass, affinity: Element, profile: CampaignProfile) {
  return new Run(
    STONE_HEART_BOUNDS,
    STONE_HEART_SOLIDS,
    19,
    classId,
    affinity,
    STONE_HEART_LAYOUT,
    profile.hasUnlock('priest'),
  );
}

function play(run: Run, profile: CampaignProfile, visitShrine: boolean) {
  const hero = { ...run.layout.start };
  const pilot = createStoneHeartPilot(run, false, visitShrine);
  const events: CombatEvent[] = [];
  let consecrations = 0;
  let learned = false;
  let developed = false;
  for (let frame = 0; frame < 60 * 150 && run.combat.status === 'running'; frame++) {
    const choice = run.progression.choice();
    if (choice) {
      const option = stoneHeartChoice(choice.options);
      assert.ok(option ? run.choose(choice.id, option) : run.fallback(choice.id));
      learned ||= !!option?.includes('/learn/');
      developed ||= !!option?.includes('/branch/');
      continue;
    }
    const input = pilot.act(hero, 0);
    stepMovement(
      hero,
      input,
      0,
      step,
      { ...run.definition.movement, speed: run.progression.speed },
      run.bounds,
      run.movementSolids,
    );
    events.push(...run.step(step, hero, undefined, input.interaction));
    if (input.interaction === 'shrine' && profile.recordShrine(run)) consecrations++;
  }
  assert.equal(
    run.combat.status,
    'victory',
    JSON.stringify({
      phase: run.stoneHeart?.phase,
      shrine: run.stoneHeart?.shrineClaimed,
      focus: run.focus(hero),
      hp: run.combat.hp,
      hero,
    }),
  );
  assert.equal(run.stoneHeart!.phase, 'complete');
  assert.equal(run.combat.kills, 20);
  assert.ok(run.combat.hp > 0);
  assert.ok(profile.recordResult(run));
  assert.equal(profile.recordResult(run), false);
  return { events, consecrations, learned, developed };
}

test('an ordinary Hall clear enables the optional shrine and a reopened save deploys either Priest affinity', () => {
  const values = new Map<string, string>();
  const storage: ProfileStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
  const initial = new CampaignProfile(() => storage);
  const unopened = makeRun('mage', 'water', initial);
  assert.equal(initial.hasUnlock('priest'), false);
  assert.throws(() => makeRun('priest', 'water', initial), /Consagra el santuario/);
  assert.equal(unopened.focus(STONE_HEART_SHRINE), undefined);
  unopened.step(step, { ...STONE_HEART_SHRINE, yaw: 0 }, undefined, 'shrine');
  assert.equal(initial.recordShrine(unopened), false);
  const unlockRun = makeRun('mage', 'water', initial);
  assert.equal(play(unlockRun, initial, true).consecrations, 1);
  const reopened = new CampaignProfile(() => storage);
  assert.equal(reopened.hasUnlock('priest'), true);
  assert.deepEqual(reopened.snapshot.discoveries, [{ expedition: 'stone-heart', place: STONE_HEART_SHRINE.name }]);
  const definitions = ABILITY_CATALOG.filter(ability => ability.classId === 'priest');
  assert.deepEqual(STARTING_CLASSES, ['warrior', 'mage', 'archer']);
  assert.deepEqual(Object.keys(classDefinition('priest').affinities), ['water', 'earth']);
  assert.equal(definitions.length, 5);
  assert.equal(definitions.filter(ability => ability.initial).length, 2);
  assert.throws(() => makeRun('priest', 'fire', reopened), /requiere una afinidad válida/);
  assert.throws(() => makeRun('priest', 'air', reopened), /requiere una afinidad válida/);
  for (const affinity of ['water', 'earth'] as const) {
    const run = makeRun('priest', affinity, reopened);
    assert.equal(run.combat.maxHp, 105);
    assert.equal(run.progression.element, affinity);
    assert.equal(run.progression.affinityRank, 1);
    assert.equal(run.progression.development?.book.slotsUsed, 1);
    const result = play(run, reopened, false);
    assert.equal(result.consecrations, 0);
    assert.ok(result.learned || result.developed);
    assert.ok(result.events.some(event => event.type === 'hit' && event.source === 'spell' && event.target > 0));
    assert.ok(result.events.some(event => event.type === 'hit' && event.source === 'cataclysm' && event.target > 0));
    assert.ok(result.events.some(event => event.type === 'stone-guard' && event.source === 'spell'));
    const saved = new CampaignProfile(() => storage).snapshot.latest!;
    assert.equal(saved.classId, 'priest');
    assert.equal(saved.primary?.element, affinity);
    assert.ok(saved.skills.some(skill => skill.id === 'priest:cataclysm'));
    console.log(
      `Sacerdote ${affinity} · ${run.combat.time.toFixed(1)} s · ${Math.ceil(run.combat.hp)} vida · ${run.combat.kills} bajas`,
    );
  }
  assert.equal(reopened.snapshot.records['stone-heart'].victories, 3);
});

test('the beacon still wins without claiming the shrine', () => {
  const profile = new CampaignProfile(() => undefined);
  const run = makeRun('archer', 'fire', profile);
  assert.equal(play(run, profile, false).consecrations, 0);
  assert.equal(profile.recordShrine(run), false);
  assert.equal(profile.hasUnlock('priest'), false);
});
