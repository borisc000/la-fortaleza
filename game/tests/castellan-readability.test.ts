import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castellanAttackLabel, castellanAttackPhase } from '../src/content/castellan-phase.ts';
import { SIMULATION_STEP } from '../src/content/config.ts';
import { actionStats, BOSS_ATTACK_CUES, BOSS_ROTATION } from '../src/content/enemies.ts';
import { Combat } from '../src/domain/combat.ts';
import type { Attack } from '../src/domain/combat.ts';

test('the Castellano presents the dodge instruction through impact and recovery after every active window', () => {
  for (const action of BOSS_ROTATION) {
    const { windup, active } = actionStats('boss', action);
    const attack: Attack = { id: 1, yaw: 0, age: windup - 0.05, hits: new Set(), action };
    assert.equal(castellanAttackPhase(attack), 'windup');
    attack.age = windup + active / 2;
    assert.equal(castellanAttackPhase(attack), 'impact');
    assert.ok(castellanAttackLabel(attack).startsWith(BOSS_ATTACK_CUES[action]!.name));
    attack.age = windup + active;
    assert.equal(castellanAttackPhase(attack), 'recovery');
    assert.match(castellanAttackLabel(attack), action === 'volley' ? /virotes en vuelo/ : /apertura/);
  }
});

test('a blocked Castellano charge presents interruption before the end of its nominal active window', () => {
  const combat = new Combat(
    { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
    [{ min: { x: -2, z: 0.9 }, max: { x: 2, z: 1.2 } }],
    [],
    false,
  );
  combat.addEnemies([{ x: 0, z: -13 }], 0, 'boss');
  combat.cooldown = 999;
  combat.whirlwindCooldown = 999;
  const boss = combat.enemies[0];
  boss.cooldown = 0;
  combat.step(SIMULATION_STEP, { x: 0, z: 0, yaw: 0 });
  assert.equal(boss.attack?.action, 'charge');
  const { windup, active } = actionStats('boss', 'charge');
  for (let i = 0; i < Math.floor((windup + active) / SIMULATION_STEP); i++) {
    combat.step(SIMULATION_STEP, { x: 3, z: 0, yaw: 0 });
    if (boss.attack?.released) break;
  }
  assert.ok(boss.attack?.released && boss.attack.age < windup + active);
  assert.equal(castellanAttackPhase(boss.attack), 'interrupted');
  assert.match(castellanAttackLabel(boss.attack), /Arremetida interrumpida/);
  assert.equal(combat.hp, combat.maxHp);
});
