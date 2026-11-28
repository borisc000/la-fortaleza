import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CAMPAIGN, INCURSION_WARNING, incursionSchedule } from '../src/content/campaign.ts';
import { HERO_COMBAT } from '../src/content/combat.ts';
import { PLAY_AREA, SIMULATION_STEP as dt } from '../src/content/config.ts';
import { actionStats, ENEMIES, HUNTER_ATTACK_CUES } from '../src/content/enemies.ts';
import { Combat, type CombatEvent } from '../src/domain/combat.ts';
import { moveCircle } from '../src/domain/movement.ts';
import { Progression } from '../src/domain/progression.ts';
import { Run } from '../src/domain/run.ts';
import { createCombatView } from '../src/rendering/combat.ts';
import { createEssenceView } from '../src/rendering/essence.ts';
import { TRAINING_EXPEDITION } from './support/training-expedition.ts';

const bounds = { minX: -24, maxX: 24, minZ: -24, maxZ: 24 };
const hero = { x: 0, z: 0, yaw: 0 };
const kinds = ['elite', 'hunter'] as const;

function coreDeaths() {
  const combat = new Combat(bounds, [], [], false);
  combat.whirlwindCooldown = 100;
  const events: CombatEvent[] = [];
  for (const [i, kind] of kinds.entries()) {
    const x = i * 12;
    combat.addEnemies([{ x, z: -1.3 }], 0, kind);
    const enemy = combat.enemies.at(-1)!;
    enemy.hp = 1;
    enemy.stationary = true;
    combat.attack = { id: 500 + i, yaw: 0, age: HERO_COMBAT.windup - dt, hits: new Set() };
    combat.step(dt, { ...hero, x });
    const death = combat.takeEvents().find(e => e.type === 'death' && e.target === enemy.id);
    assert.ok(death?.core);
    assert.equal(death.enemyKind, kind);
    assert.equal(death.reward, ENEMIES[kind].essence);
    events.push(death);
  }
  return events;
}

test('either real core is collectible first, clears only the other core marker and awards both XP values once', () => {
  const deaths = coreDeaths();
  for (const first of deaths) {
    const p = new Progression();
    p.element = 'fire';
    p.affinityRank = 3;
    p.receive([...deaths, ...deaths]);
    assert.equal(p.drops.filter(d => d.core).length, 2);
    assert.equal(p.needsCore, true);
    const scene = new THREE.Scene();
    const view = createEssenceView(scene);
    view.update(p.drops, 0);
    const other = deaths.find(death => death !== first)!;
    const [cores] = scene.children[0].children as THREE.InstancedMesh[];
    assert.equal(cores.count, 2);
    const matrix = new THREE.Matrix4();
    cores.getMatrixAt(
      p.drops.findIndex(drop => drop.x === other.x),
      matrix,
    );
    assert.ok(Math.abs(matrix.elements[12] - other.x) < 1e-6);
    assert.ok(Math.abs(matrix.getMaxScaleOnAxis() - 2) < 1e-6);
    p.step(dt, first, []);
    view.update(p.drops, 1);
    assert.equal(cores.count, 0);
    const normal = (scene.children[0].children as THREE.InstancedMesh[]).find(mesh => mesh.count === 1)!;
    normal.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[12] - other.x) < 1e-6);
    assert.ok(Math.abs(matrix.getMaxScaleOnAxis() - 1) < 1e-6);
    assert.notEqual(normal.material, cores.material);
    view.dispose();
    assert.equal(p.totalEssence, first.reward);
    assert.equal(p.needsCore, false);
    assert.equal(p.drops.filter(d => d.core).length, 0);
    const choice = p.choice()!;
    assert.equal(choice.kind, 'mastery');
    assert.ok(p.choose(choice.id, 'mastery'));
    assert.equal(p.choose(choice.id, 'mastery'), false);
    p.step(dt, other, []);
    p.receive(deaths);
    assert.equal(p.totalEssence, ENEMIES.elite.essence + ENEMIES.hunter.essence);
    assert.equal(p.drops.length, 0);
    assert.equal(p.core, false);
    assert.notEqual(p.choice()?.kind, 'mastery');
  }
});

test('the second elite pays essence when a core is already held or the player already awakened', () => {
  const [porter, hunter] = coreDeaths();
  const p = new Progression();
  p.element = 'water';
  p.affinityRank = 2;
  p.receive([porter]);
  p.step(dt, porter, []);
  assert.equal(p.core, true);
  assert.notEqual(p.choice()?.kind, 'mastery');
  p.receive([hunter]);
  assert.equal(p.drops[0].core, false);
  p.step(dt, hunter, []);
  assert.ok(p.choose(p.choice()!.id, 'affinity'));
  assert.ok(p.choose(p.choice()!.id, 'mastery'));

  const freshDeath = { ...hunter, target: hunter.target + 30 };
  p.receive([freshDeath]);
  assert.equal(p.drops[0].core, false);
  p.step(dt, freshDeath, []);
  assert.equal(p.totalEssence, ENEMIES.elite.essence + 2 * ENEMIES.hunter.essence);
  assert.notEqual(p.choice()?.kind, 'mastery');
});

test('the Verdugo has a short-arced, single-hit sweep and a genuine follow-through', () => {
  const timing = actionStats('hunter', 'melee');
  for (const dodge of [false, true]) {
    const combat = new Combat(bounds, [], [], false);
    combat.cooldown = combat.whirlwindCooldown = 100;
    combat.addEnemies([{ x: 0, z: -1.9 }], 0, 'hunter');
    const hunter = combat.enemies[0];
    hunter.cooldown = 0;
    combat.step(dt, hero);
    const attack = hunter.attack!;
    assert.equal(attack.action, 'melee');
    assert.match(HUNTER_ATTACK_CUES.melee!.instruction, /arco/);
    const target = dodge ? { ...hero, x: 2.4 } : hero;
    const start = { x: hunter.x, z: hunter.z };
    const knock = [];
    for (let tick = 0; tick < Math.ceil((timing.windup + timing.active + 0.1) / dt); tick++) {
      combat.step(dt, target);
      if (attack.age < timing.windup) assert.equal(combat.hp, combat.maxHp);
      knock.push(...combat.takeEvents().filter(e => e.type === 'hit' && e.target === 0));
    }
    assert.equal(knock.length, dodge ? 0 : 1);
    assert.equal(combat.hp, combat.maxHp - (dodge ? 0 : timing.damage));
    assert.equal(hunter.attack?.id, attack.id);
    assert.deepEqual({ x: hunter.x, z: hunter.z }, start);
  }
});

test('the Verdugo sweep renders its arc at melee reach instead of reusing the charge range', () => {
  const scene = new THREE.Scene();
  const combat = new Combat(bounds, [], [], false);
  const view = createCombatView(scene);
  try {
    combat.cooldown = combat.whirlwindCooldown = 100;
    combat.addEnemies([{ x: 0, z: -1.9 }], 0, 'hunter');
    combat.enemies[0].cooldown = 0;
    combat.step(dt, hero);
    view.update(combat, new THREE.Vector3(), new THREE.PerspectiveCamera(), 0, dt);
    const actor = scene.getObjectByName(ENEMIES.hunter.name)!;
    const arc = actor.children.find(
      child => child.visible && child instanceof THREE.Mesh && child.geometry instanceof THREE.RingGeometry,
    ) as THREE.Mesh<THREE.RingGeometry>;
    assert.ok(arc);
    const sweep = actionStats('hunter', 'melee');
    assert.equal(arc.geometry.parameters.outerRadius, sweep.range + 0.4);
    assert.equal(arc.geometry.parameters.thetaLength, sweep.arc);
  } finally {
    view.dispose();
  }
});

test('warnings announce both rewards in advance and only the Portador can hold the six-minute gate', () => {
  const run = new Run(PLAY_AREA, [], 19, 'mage', 'fire', TRAINING_EXPEDITION);
  const combat = run.combat;
  combat.cooldown = combat.whirlwindCooldown = 100;
  combat.time = CAMPAIGN.eliteAt - CAMPAIGN.eliteWarning;
  assert.equal(run.coreBearerWarning, 4);
  assert.match(run.objective, /Portador del núcleo en 4 s.*núcleo de maestría/);
  assert.equal(run.elite, undefined);
  combat.time = CAMPAIGN.eliteAt;
  run.step(dt, hero);
  const porter = run.elite!;
  assert.ok(porter.spawnRemaining > 0);
  assert.equal(run.coreBearerWarning, 0);
  porter.spawnRemaining = 1_000;
  const hunt = incursionSchedule(run.seed).find(event => event.kind === 'hunt')!;
  combat.time = hunt.at - INCURSION_WARNING;
  run.step(dt, hero);
  assert.match(run.objective, /Montería.*esquiva la carga.*núcleo de maestría/);
  assert.equal(run.hunter, undefined);
  combat.time = hunt.at;
  run.step(dt, hero);
  const hunter = run.hunter!;
  assert.ok(hunter.spawnRemaining > 0);
  hunter.spawnRemaining = 1_000;
  combat.time = CAMPAIGN.bossAt;
  const close = run.step(dt, hero);
  assert.equal(run.phase, 'elite-gate');
  assert.equal(run.elite, porter);
  assert.equal(run.boss, undefined);
  assert.equal(run.hunter, undefined);
  assert.equal(hunter.retired, true);
  assert.ok(!close.some(e => e.target === hunter.id));
  assert.ok(!run.progression.drops.some(drop => drop.core));
});

test('the scheduled hunt can supply the mastery while the Portador remains alive', () => {
  const run = new Run(PLAY_AREA, [], 19, 'mage', 'fire', TRAINING_EXPEDITION);
  const p = run.progression;
  p.affinityRank = 3;
  const combat = run.combat;
  for (const enemy of combat.enemies) combat.retireNormal(enemy);
  run.eliteSpawned = true;
  combat.addEnemies([{ x: 35, z: 20 }], 1_000, 'elite');
  const event = incursionSchedule(run.seed).find(incursion => incursion.kind === 'hunt')!;
  combat.time = event.at;
  run.step(dt, hero);
  const hunter = run.hunter!;
  Object.assign(hunter, { x: 0, z: -1, hp: 1, spawnRemaining: 0, stationary: true });
  const deaths: CombatEvent[] = [];
  for (let tick = 0; tick < 120 && !p.core; tick++)
    deaths.push(...run.step(dt, hero).filter(attack => attack.type === 'death'));
  assert.equal(deaths.filter(death => death.target === hunter.id && death.core).length, 1);
  assert.ok(run.elite);
  assert.equal(p.totalEssence, ENEMIES.hunter.essence);
  assert.equal(p.choice()?.kind, 'mastery');
  assert.ok(run.choose(p.choice()!.id, 'mastery'));
  assert.equal(combat.loadout.mastery, true);
  assert.equal(run.phase, 'waves');
});

for (const cls of ['warrior', 'mage', 'archer'] as const)
  for (const kind of kinds)
    test(`${cls} can defeat ${kind} at ordinary health and collect its core`, t => {
      const run = new Run(bounds, [], 19, cls, 'fire', TRAINING_EXPEDITION);
      const { combat, progression: p } = run;
      p.gain(800);
      while (p.pending && p.affinityRank < 3) {
        const choice = p.choice()!;
        const option =
          choice.kind === 'element'
            ? 'fire'
            : choice.options.includes('affinity')
              ? 'affinity'
              : choice.options.find(id => id !== 'vitality');
        assert.ok(option ? run.choose(choice.id, option) : run.fallback(choice.id));
      }
      assert.equal(p.affinityRank, 3);
      assert.equal(combat.hp, run.definition.stats.hp);
      for (const enemy of combat.enemies) combat.retireNormal(enemy);
      combat.addEnemies([{ x: 0, z: -6 }], 0, kind);
      const target = combat.enemies.at(-1)!;
      const body = { ...hero };
      const pace = p.speed * dt;
      let death: CombatEvent | undefined;
      let dodgedAttack = 0;
      let dodgeSign = 1;
      for (let tick = 0; tick < 7_200 && !target.dead && combat.hp > 0; tick++) {
        const dx = body.x - target.x;
        const dz = body.z - target.z;
        const distance = Math.hypot(dx, dz) || 1;
        const attack = target.attack;
        const timing = attack && actionStats(kind, attack.action);
        let x = 0,
          z = 0;
        if (attack && timing && attack.age <= timing.windup + timing.active) {
          if (attack.action === 'charge') {
            x = Math.cos(attack.yaw);
            z = -Math.sin(attack.yaw);
            if (dodgedAttack !== attack.id) {
              dodgedAttack = attack.id;
              dodgeSign = body.x * x + body.z * z > 0 ? -1 : 1;
            }
            x *= dodgeSign;
            z *= dodgeSign;
          } else if (distance < timing.range + 0.7) {
            x = dx / distance;
            z = dz / distance;
          }
        } else if (distance > (cls === 'warrior' ? 1.2 : 5.8)) {
          x = -dx / distance;
          z = -dz / distance;
        }
        Object.assign(body, moveCircle(body, { x: x * pace, z: z * pace }, run.definition.movement.radius, bounds, []));
        combat.step(dt, body);
        death ??= combat.takeEvents().find(e => e.type === 'death' && e.target === target.id);
      }
      assert.ok(death?.core, `No kill after ${combat.time.toFixed(2)} s (${combat.hp} HP)`);
      assert.ok(combat.hp > 0);
      p.receive([death]);
      p.step(dt, death, []);
      assert.equal(p.choice()?.kind, 'mastery');
      t.diagnostic(`${combat.time.toFixed(2)} s, ${Math.ceil(combat.hp)}/${combat.maxHp} HP, núcleo recogido`);
    });
