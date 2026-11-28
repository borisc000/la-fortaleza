import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIMULATION_STEP } from '../src/content/config.ts';
import { AbilityOffers, type OfferCandidate } from '../src/domain/ability-offers.ts';
import { Run } from '../src/domain/run.ts';
import { TRAINING_EXPEDITION } from './support/training-expedition.ts';

const bounds = { minX: -35, maxX: 35, minZ: -35, maxZ: 40 };
const hero = TRAINING_EXPEDITION.start;

test('renewing a queued level is seeded, costs one renewal, and invalidates all old actions', () => {
  function attempt() {
    const run = new Run(bounds, [], 59, 'mage', 'earth', TRAINING_EXPEDITION);
    const p = run.progression;
    p.gain(120);
    const choice = p.choice()!;
    assert.equal(choice.kind, 'upgrade');
    const before = { xp: p.xp, level: p.level, pending: p.pending, essence: p.totalEssence, time: run.combat.time };
    const build = p.development!.book.snapshot;
    assert.ok(before.pending > 1);
    assert.equal(p.renewalsRemaining, 1);
    assert.equal(p.canRenew(choice.id + 1000), false);
    assert.equal(run.renewChoice(choice.id + 1000), false);
    assert.equal(p.canRenew(choice.id), true);
    assert.deepEqual(p.choice(), choice);
    assert.equal(run.renewChoice(choice.id), true);
    const renewed = p.choice()!;
    assert.notEqual(renewed.id, choice.id);
    assert.equal(renewed.kind, 'upgrade');
    assert.equal(renewed.level, choice.level);
    assert.equal(renewed.options.length, choice.options.length);
    assert.equal(new Set(renewed.options).size, renewed.options.length);
    const newOption = renewed.options.find(option => !choice.options.includes(option));
    assert.ok(newOption);
    assert.equal(p.renewalsRemaining, 0);
    assert.equal(p.canRenew(choice.id), false);
    assert.equal(run.renewChoice(choice.id), false);
    assert.equal(run.renewChoice(renewed.id), false);
    assert.equal(run.choose(choice.id, newOption), false);
    assert.equal(run.fallback(choice.id), false);
    assert.deepEqual(run.step(SIMULATION_STEP, hero), []);
    assert.deepEqual(
      { xp: p.xp, level: p.level, pending: p.pending, essence: p.totalEssence, time: run.combat.time },
      before,
    );
    assert.deepEqual(p.development!.book.snapshot, build);
    assert.equal(run.choose(renewed.id, newOption), true);
    const next = p.choice()!;
    assert.equal(next.level, choice.level + 1);
    assert.equal(p.pending, before.pending - 1);
    assert.equal(p.canRenew(next.id), false);
    return { old: choice.options, new: renewed.options };
  }
  assert.deepEqual(attempt(), attempt());
  assert.equal(new Run(bounds, [], 59, 'mage', 'earth', TRAINING_EXPEDITION).progression.renewalsRemaining, 1);
});

test('initial affinity, relic and mastery offers keep the renewal available for a later level', () => {
  const run = new Run(bounds, [], 11, 'warrior', undefined, TRAINING_EXPEDITION);
  const p = run.progression;
  p.gain(120);
  function rejectsRenewal(kind: string) {
    const choice = p.choice()!;
    assert.equal(choice.kind, kind);
    assert.equal(p.canRenew(choice.id), false);
    assert.equal(run.renewChoice(choice.id), false);
    assert.equal(p.renewalsRemaining, 1);
    assert.deepEqual(p.choice(), choice);
    return choice.id;
  }
  assert.equal(run.choose(rejectsRenewal('element'), 'fire'), true);
  assert.ok(p.offerRelics('renewal-probe', 'Cofre', 11, 5));
  assert.equal(run.choose(rejectsRenewal('relic'), 'salvage'), true);
  p.affinityRank = 3;
  p.grantCore();
  assert.equal(run.choose(rejectsRenewal('mastery'), 'mastery'), true);
  const level = p.choice()!;
  assert.equal(p.canRenew(level.id), true);
  run.combat.hp = 0;
  assert.equal(run.renewChoice(level.id), false);
  assert.equal(p.renewalsRemaining, 1);
});

test('an exhausted choice keeps the exact offer and a renewal keeps paired milestones together', () => {
  const single = new AbilityOffers(15);
  const only = [{ key: 'vitality', category: 'stat' }] satisfies OfferCandidate[];
  const original = single.open(1, only)!;
  assert.equal(single.canRenew(1, [...only, ...only]), false);
  assert.equal(single.renew(1, only), false);
  assert.equal(single.open(1, only), original);
  assert.equal(single.canChoose(original.id, 'vitality', 1), true);

  const paired = new AbilityOffers(15);
  const choices = [
    { key: 'mutation-a', category: 'develop', milestone: 'test:mutation' },
    { key: 'mutation-b', category: 'develop', milestone: 'test:mutation' },
    { key: 'stat-a', category: 'stat' },
    { key: 'stat-b', category: 'stat' },
  ] satisfies OfferCandidate[];
  const initial = paired.open(3, choices)!;
  assert.equal(initial.cards.filter(c => c.milestone).length, 2);
  assert.equal(paired.canRenew(2, choices), false);
  assert.equal(paired.canRenew(3, choices), true);
  assert.equal(paired.renew(3, choices), true);
  const next = paired.open(3, choices)!;
  assert.equal(next.cards.filter(c => c.milestone).length, 2);
  assert.notEqual(next.cards.find(c => !c.milestone)?.key, initial.cards.find(c => !c.milestone)?.key);
  assert.equal(paired.canChoose(initial.id, 'mutation-a', 3), false);
  assert.equal(paired.commit(initial.id), false);
  assert.equal(paired.commit(next.id), true);
});

test('renewal preserves a due learn offer and does not advance the seeded queue', () => {
  const onlyLearning = { key: 'learn-guardian-orbs', category: 'learn' } as const;
  const choices = [
    onlyLearning,
    { key: 'vitality', category: 'stat' },
    { key: 'damage', category: 'stat' },
    { key: 'collection', category: 'stat' },
    { key: 'branch', category: 'develop' },
  ] satisfies OfferCandidate[];
  const control = new AbilityOffers(145);
  const experiment = new AbilityOffers(145);
  const regular = control.open(0, choices)!;
  assert.deepEqual(experiment.open(0, choices), regular);
  assert.equal(experiment.renew(0, choices), true);
  const renewal = experiment.open(0, choices)!;
  assert.ok(renewal.cards.some(card => card.key === onlyLearning.key));
  assert.ok(renewal.cards.some(card => !regular.cards.some(old => old.key === card.key)));
  assert.equal(control.commit(regular.id), true);
  assert.equal(experiment.commit(renewal.id), true);
  assert.deepEqual(experiment.open(1, choices)!.cards, control.open(1, choices)!.cards);
});
