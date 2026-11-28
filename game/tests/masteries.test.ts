import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classAffinity } from '../src/content/class-definition.ts';
import { SIMULATION_STEP as dt } from '../src/content/config.ts';
import type { Element } from '../src/content/elements.ts';
import { trialBuild } from '../src/domain/ability-lab.ts';
import { RangedArsenal } from '../src/domain/classes/ranged-arsenal.ts';
import { WarriorArsenal } from '../src/domain/classes/warrior-arsenal.ts';
import type { CombatEvent } from '../src/domain/combat.ts';
import { secondaryElement } from '../src/domain/progression.ts';
import { Run } from '../src/domain/run.ts';
import { TRAINING_EXPEDITION } from './support/training-expedition.ts';

const bounds = { minX: -25, maxX: 25, minZ: -25, maxZ: 40 };
const hero = TRAINING_EXPEDITION.start;
const elements = ['fire', 'water', 'earth', 'air'] as const;
const initialSkills = { warrior: 'warrior:whirlwind', mage: 'mage:cataclysm', archer: 'archer:rain' } as const;
type Class = keyof typeof initialSkills;
const classes = Object.keys(initialSkills) as Class[];

function supportFor(element: Element) {
  return element === 'fire' ? 'water' : 'fire';
}

function spendLevels(run: Run, element: Element, promote: boolean) {
  const p = run.progression;
  for (let i = 0; i < 150; i++) {
    const choice = p.choice();
    if (!choice || choice.kind === 'mastery') return;
    const offered = choice.options;
    const option =
      choice.kind === 'element'
        ? element
        : (offered.find(id => secondaryElement(id)) ??
          (promote && offered.includes('affinity') ? 'affinity' : undefined) ??
          offered.find(id => id === 'secondary-affinity') ??
          offered.find(id => id !== 'affinity' && !secondaryElement(id)));
    if (option) assert.ok(run.choose(choice.id, option), option);
    else assert.ok(run.fallback(choice.id));
  }
  assert.fail('Level choices did not clear');
}

for (const cls of classes)
  for (const element of elements)
    test(`${cls}/${element} awakens once through the expedition's level and core choices`, () => {
      const run = new Run(bounds, [], 19, cls, element, TRAINING_EXPEDITION);
      const p = run.progression;
      const coreFirst = element === 'water' || element === 'air';
      p.gain(1500);
      spendLevels(run, element, !coreFirst);
      assert.equal(p.element, element);
      assert.equal(p.affinityRank, coreFirst ? 1 : 3);
      const support = p.secondaryElement;
      assert.ok(support && support !== element);
      assert.equal(p.choice(), undefined);
      const damageBeforeRelic = p.damageMultiplier;
      assert.ok(p.equipRelic('relic_concord'));
      assert.ok(Math.abs(p.damageMultiplier - damageBeforeRelic - 0.12) < 1e-8);

      // Use the live kill → essence → core pipeline, speeding up the fight to isolate the choice order.
      for (const enemy of run.combat.enemies) run.combat.retireNormal(enemy);
      run.combat.addEnemies([{ x: hero.x, z: hero.z - 1.05 }], 0, 'elite');
      const elite = run.elite!;
      elite.hp = 1;
      elite.stationary = true;
      const deaths: CombatEvent[] = [];
      for (let step = 0; step < 150 && !p.core; step++)
        deaths.push(...run.step(dt, hero).filter(e => e.type === 'death'));
      assert.equal(deaths.filter(e => e.target === elite.id && e.core).length, 1);
      assert.equal(p.core, true);

      if (coreFirst) {
        assert.notEqual(p.choice()?.kind, 'mastery');
        p.gain(1500);
        spendLevels(run, element, true);
      }
      const choice = p.choice()!;
      assert.equal(p.affinityRank, 3);
      assert.equal(choice.kind, 'mastery');
      assert.deepEqual(choice.options, ['mastery']);
      assert.equal(p.option('mastery').name, classAffinity(run.definition, element).mastery);
      const { xp, pending, level, secondaryRank } = p;
      assert.ok(run.choose(choice.id, 'mastery'));
      assert.equal(run.choose(choice.id, 'mastery'), false);
      assert.equal(p.pending, pending - 1);
      assert.equal(p.xp, xp);
      assert.equal(p.level, level);
      assert.equal(p.core, false);
      assert.equal(run.combat.loadout.mastery, true);
      assert.equal(run.combat.loadout.element, element);
      assert.deepEqual(run.combat.loadout.secondary, { element: support, rank: secondaryRank });
      assert.deepEqual(run.combat.loadout.relics, ['relic_concord']);
      assert.equal(run.combat.damageMultiplier, p.damageMultiplier);
      p.grantCore();
      assert.equal(p.core, false);
      assert.notEqual(p.choice()?.kind, 'mastery');
    });

function arena(cls: Class, element: Element, mastery: boolean, positions = [{ x: hero.x, z: hero.z - 1.65 }]) {
  const c = new Run(bounds, [], 31, cls, element, TRAINING_EXPEDITION).combat;
  for (const enemy of c.enemies) c.retireNormal(enemy);
  c.addEnemies(positions);
  const targets = c.enemies.filter(enemy => !enemy.dead);
  for (const target of targets) {
    target.stationary = true;
    target.hp = target.maxHp = 100_000;
    target.armor = 0;
    if (element === 'earth') target.brokenRemaining = 30;
  }
  const kit = c.heroKit;
  assert.ok(kit instanceof WarriorArsenal || kit instanceof RangedArsenal);
  c.loadout = {
    element,
    rank: 3,
    mastery,
    secondary: { element: supportFor(element), rank: 2 },
    relics: ['relic_concord'],
  };
  return { c, kit, targets };
}

function firstArea(
  cls: Class,
  element: Element,
  mastery: boolean,
  level = 1,
  mutation: 0 | 1 = 0,
  finisher: 0 | 1 = 0,
) {
  const center = { x: hero.x, z: hero.z - 1.65 };
  const displaced = cls === 'mage' && (element === 'water' || element === 'air');
  const positions = displaced ? [center, { x: hero.x + 1.8, z: center.z }] : [center];
  const { c, kit, targets } = arena(cls, element, mastery, positions);
  kit.abilities = trialBuild({
    abilityId: initialSkills[cls],
    element,
    level,
    focus: 'specialization',
    mutation,
    finisher,
  }).abilities;
  kit.state.cooldown = 100;
  const target = targets[0];
  const witness = targets.at(-1)!;
  const initial = { x: witness.x, z: witness.z };
  if (cls === 'archer' && element === 'earth') target.armor = 20;
  const hits: CombatEvent[] = [];
  let radius = 0;
  let pulses = 0;
  let areaStarted = false;
  let firstShift: number | undefined;
  for (let step = 0; step < 360; step++) {
    c.step(dt, hero);
    const impacts = c.takeEvents().filter(event => event.type === 'hit');
    if (firstShift === undefined && impacts.some(event => event.target === witness.id))
      firstShift = Math.hypot(witness.x - initial.x, witness.z - initial.z);
    hits.push(...impacts.filter(event => event.target === target.id));
    const area = kit.state.area;
    if (area) {
      areaStarted = true;
      radius = area.radius;
      pulses = area.maxPulses;
    } else if (areaStarted) break;
  }
  assert.ok(areaStarted);
  return { radius, pulses, hits, firstShift: firstShift ?? 0 };
}

for (const cls of classes) {
  test(`${cls} fire mastery adds two pulses with the level-10 repertoire and support`, () => {
    const before = firstArea(cls, 'fire', false, 10);
    const after = firstArea(cls, 'fire', true, 10);
    assert.equal(after.pulses, before.pulses + 2);
    assert.equal(after.radius, before.radius);
    const primary = cls === 'warrior' ? 'whirlwind' : cls === 'mage' ? 'cataclysm' : 'rain';
    assert.equal(
      after.hits.filter(h => h.source === primary).length,
      before.hits.filter(h => h.source === primary).length + 2,
    );
  });

  for (const element of ['water', 'air'] as const)
    test(`${cls} ${element} mastery expands its live automatic area`, () => {
      const before = firstArea(cls, element, false);
      const after = firstArea(cls, element, true);
      const bonus = element === 'water' ? (cls === 'mage' ? 1.25 : 1.2) : cls === 'mage' ? 1.3 : 1.25;
      assert.ok(Math.abs(after.radius - before.radius * bonus) < 1e-8);
      assert.equal(after.pulses, before.pulses);
      if ((cls === 'warrior' && element === 'air') || cls === 'mage') assert.ok(after.firstShift > before.firstShift);
    });
}

test('Guerrero sísmico releases quakes on full whirlwind pulses without duplicating Segunda vuelta', () => {
  const before = firstArea('warrior', 'earth', false, 10);
  const after = firstArea('warrior', 'earth', true, 10);
  assert.equal(after.pulses, before.pulses);
  assert.equal(before.hits.filter(h => h.source === 'quake').length, 0);
  assert.equal(after.hits.filter(h => h.source === 'quake').length, Math.floor(after.pulses / 2));
  assert.equal(after.hits.filter(h => h.source === 'ability-extra').length, 3);
});

test('Falla tectónica doubles a separate pulse when Cataclismo also has Último sello', () => {
  const pulses = (mastery: boolean, level: number) =>
    firstArea('mage', 'earth', mastery, level)
      .hits.filter(h => h.source === 'cataclysm')
      .map(h => h.amount);
  const base = pulses(false, 10);
  const mastered = pulses(true, 10);
  assert.ok(base.length > 2);
  assert.equal(mastered.length, base.length);
  assert.deepEqual(mastered.slice(0, -2), base.slice(0, -2));
  assert.equal(mastered.at(-2), base.at(-2)! * 2);
  assert.equal(mastered.at(-1), base.at(-1));
  const plain = pulses(false, 1);
  const masteredPlain = pulses(true, 1);
  assert.deepEqual(masteredPlain.slice(0, -1), plain.slice(0, -1));
  assert.equal(masteredPlain.at(-1), plain.at(-1)! * 2);
});

test('Lluvia de pedernal pierces more armor and doubles only its last volley', () => {
  const damage = (mastery: boolean) =>
    firstArea('archer', 'earth', mastery)
      .hits.filter(h => h.source === 'rain')
      .map(h => h.amount);
  const base = damage(false);
  const mastered = damage(true);
  assert.equal(base.length, 4);
  assert.equal(mastered.length, base.length);
  assert.ok(mastered[0] > base[0]);
  assert.ok(mastered.slice(0, -1).every(amount => amount === mastered[0]));
  assert.equal(mastered.at(-1), mastered[0] * 2);
});

test('Torbellino starts with an enemy reachable only through its mastered radius', () => {
  for (const element of ['water', 'air'] as const) {
    const position = { x: hero.x, z: hero.z - 3.45 };
    for (const mastery of [false, true]) {
      const { c, kit } = arena('warrior', element, mastery, [position]);
      kit.state.cooldown = 100;
      c.step(dt, hero);
      assert.equal(!!kit.state.area, mastery, element);
    }
  }
});

test('Cazador del vendaval pierces one more aligned target with the live basic attack', () => {
  const positions = Array.from({ length: 6 }, (_, i) => ({ x: hero.x, z: hero.z - 2 - i * 1.2 }));
  for (const mastery of [false, true]) {
    const { c, kit } = arena('archer', 'air', mastery, positions);
    kit.abilities = trialBuild({
      abilityId: 'archer:arrow',
      element: 'air',
      level: 1,
      focus: 'power',
      mutation: 0,
      finisher: 0,
    }).abilities;
    kit.state.passiveStacks = 3;
    kit.state.passiveRemaining = 4;
    const hits: CombatEvent[] = [];
    for (let step = 0; step < 60; step++) {
      c.step(dt, hero);
      hits.push(...c.takeEvents().filter(e => e.type === 'hit' && e.source === 'arrow'));
    }
    assert.equal(hits.filter(hit => hit.attackId === hits[0]?.attackId).length, mastery ? 5 : 4);
  }
});

test('Guerrero de la brasa turns a burning death into just one non-recursive blast', () => {
  const positions = [
    { x: hero.x, z: hero.z - 1.65 },
    { x: hero.x + 1.65, z: hero.z - 1.65 },
  ];
  for (const mastery of [false, true]) {
    const { c, kit, targets } = arena('warrior', 'fire', mastery, positions);
    kit.state.cooldown = 100;
    targets[0].hp = 1;
    // This target survives the direct pulse but dies to the mastery blast when it's active.
    targets[1].hp = 17;
    c.step(dt, hero);
    const events = c.takeEvents();
    assert.equal(events.filter(event => event.type === 'explosion').length, mastery ? 1 : 0);
    assert.equal(events.filter(event => event.type === 'hit' && event.source === 'explosion').length, mastery ? 1 : 0);
    assert.equal(targets[1].dead, mastery);
  }
});

test('Water masteries preserve their distinct impacts on the sword and arrow', () => {
  for (const cls of ['warrior', 'archer'] as const)
    for (const mastery of [false, true]) {
      const point = { x: hero.x, z: hero.z - 1.65 };
      const { c, kit, targets } = arena(cls, 'water', mastery, [point, { x: point.x + 1.76, z: point.z }]);
      if (cls === 'warrior') targets[0].wetRemaining = 1;
      kit.abilities = trialBuild({
        abilityId: cls === 'warrior' ? 'warrior:sword' : 'archer:arrow',
        element: 'water',
        level: 1,
        focus: 'power',
        mutation: 0,
        finisher: 0,
      }).abilities;
      const events: CombatEvent[] = [];
      for (let step = 0; step < 30; step++) {
        c.step(dt, hero);
        events.push(...c.takeEvents());
      }
      const splash = events.filter(e => e.type === 'hit' && e.source === 'splash' && e.target === targets[1].id);
      assert.equal(splash.length, mastery ? 1 : 0, `${cls}: physical splash reach`);
    }
});
