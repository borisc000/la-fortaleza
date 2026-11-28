import assert from 'node:assert/strict';
import { isElement } from '../src/content/elements.ts';
import { regionAt } from '../src/content/map.ts';
import * as THREE from 'three';
import { EXPEDITION } from '../src/content/expedition.ts';
import { PLAY_AREA, PLAYER } from '../src/content/config.ts';
import { actionStats } from '../src/content/enemies.ts';
import { Run } from '../src/domain/run.ts';
import { createWorld } from '../src/rendering/world.ts';
import { Navigation } from '../src/domain/navigation.ts';
import { stepMovement } from '../src/domain/movement.ts';
import type { Point } from '../src/domain/movement.ts';
import { inArc } from '../src/domain/targeting.ts';

// Isolated normal-health route audit for the current real exterior map.
const [classId = 'warrior', affinity = 'water', requestedSeed = '19', mode = 'activities', build = 'balanced'] =
  process.argv.slice(2);
const seed = Number(requestedSeed);
if (
  (classId !== 'warrior' && classId !== 'mage' && classId !== 'archer' && classId !== 'priest') ||
  (classId === 'priest' && affinity !== 'water' && affinity !== 'earth') ||
  !['balanced', 'focused', 'spread'].includes(build) ||
  !isElement(affinity) ||
  !Number.isInteger(seed) ||
  seed < 0 ||
  !['combat', 'activities'].includes(mode)
)
  throw new Error('Uso: normal-health.ts <warrior|mage|archer> <fire|water|earth|air> <semilla> <combat|activities>');

const route = mode === 'activities';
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
const run = new Run(PLAY_AREA, world.movementSolids, seed, classId, affinity, EXPEDITION, classId === 'priest');
const { combat, progression, exploration } = run;
const body = { ...EXPEDITION.start };
const movement = { ...PLAYER, ...run.definition.movement };
const nav = new Navigation(PLAY_AREA, world.movementSolids, movement.radius);
const distance = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.z - from.z);
const nearest = <T extends Point>(points: readonly T[], max = Infinity) => {
  let best: T | undefined;
  for (const point of points) {
    const gap = distance(body, point);
    if (gap >= max || !nav.clearPath(body, point, 0.08)) continue;
    best = point;
    max = gap;
  }
  return best;
};
const headings = Array.from({ length: 24 }, (_, i) => ({
  dx: Math.sin((i * Math.PI) / 12),
  dz: Math.cos((i * Math.PI) / 12),
})).concat({ dx: 0, dz: 0 });
const layout = exploration.objects;
const chest = layout.find(item => item.kind === 'chest')!;
const shop = layout.find(item => item.kind === 'shop')!;
const choices: string[] = [];
const levelChoiceTimes: number[] = [];
const heroDamage: Record<string, number> = {};
const healedFrom: Record<string, number> = {};
const visited = new Set<string>();
const buyIds: string[] = [];
let lowestHp = combat.hp;
let distanceWalked = 0;
let lastBody = { ...body };
let masteryAt: number | undefined;
let localSamples = 0;
let localSum = 0;
let quietSince = 0;
let longestQuiet = 0;
const damageBy: Record<string, number> = {};
const moments = [];
let bossStartHp: number | undefined;
let move = headings.at(-1)!;
let task: number | undefined;
let peak = combat.enemies.length;
let bought = false;
let aim: Point | undefined;
let routeTime = -1;

try {
  for (let frame = 0; frame < 37500 && combat.status === 'running'; frame++) {
    if (progression.pending) {
      const choice = progression.choice()!;
      const find = (prefix: string) => choice.options.find(option => option.startsWith(prefix));
      const learned = progression.development!.book.snapshot;
      const slots = progression.development!.book.slotsUsed;
      const learn =
        slots < (build === 'focused' ? 2 : 4) ? choice.options.find(option => option.includes('/learn/')) : undefined;
      const branch = choice.options.find(o => o.startsWith('ability:') && !o.includes('/learn/'));
      const baseSkill = learned[1];
      const narrow = branch && baseSkill && choice.options.find(o => o.startsWith(`ability:${baseSkill.id}/`));
      const supporting = choice.options.find(o => o.startsWith('secondary_') || o === 'secondary-affinity');
      const utility = choice.options.find(o =>
        ['speed', 'collection', 'stat:ward', 'stat:area', 'stat:persistence'].includes(o),
      );
      const specialize = choice.options.find(option => option.includes('/specialization/'));
      const protect = combat.hp < combat.maxHp * 0.74 && choice.options.includes('vitality') ? 'vitality' : undefined;
      const option =
        choice.kind === 'element'
          ? affinity
          : choice.kind === 'mastery'
            ? 'mastery'
            : choice.kind === 'relic'
              ? ['relic_heart', 'relic_mender', 'relic_guard', 'relic_edge', 'salvage'].map(find).find(Boolean)
              : build === 'focused'
                ? (protect ??
                  narrow ??
                  learn ??
                  find('affinity') ??
                  find('damage') ??
                  branch ??
                  choice.options.find(o => !o.includes('/learn/')) ??
                  choice.options[0])
                : build === 'spread'
                  ? (protect ?? learn ?? supporting ?? utility ?? branch ?? choice.options[0])
                  : (protect ??
                    find('affinity') ??
                    learn ??
                    find('damage') ??
                    find('stat:temple') ??
                    find('stat:ward') ??
                    specialize ??
                    find('ability:') ??
                    choice.options[0]);
      if (!(option ? run.choose(choice.id, option) : run.fallback(choice.id))) throw new Error(JSON.stringify(choice));
      if (choice.kind === 'upgrade' || choice.kind === 'element') levelChoiceTimes.push(combat.time);
      if (option) choices.push(option);
      if (option === 'mastery') masteryAt = combat.time;
      continue;
    }
    if (frame % 8 === 0) {
      const enemies = combat.enemies.filter(
        enemy => !enemy.dead && enemy.spawnRemaining <= 0 && distance(body, enemy) < 23,
      );
      const target = run.boss ?? run.elite ?? nearest(enemies);
      const supply =
        combat.hp < combat.maxHp * 0.8
          ? nearest(
              exploration.objects.filter(
                item =>
                  item.status === 'available' &&
                  (item.kind === 'supply' ||
                    item.kind === 'fountain' ||
                    (item.kind === 'shop' && run.shop.stock.heal > 0 && exploration.coins >= 8)),
              ),
              21,
            )
          : undefined;
      const core = progression.drops.find(drop => drop.core);
      const loot = nearest(progression.drops, classId === 'warrior' ? 6 : 9);
      let detour =
        route && run.phase === 'waves' && combat.hp > combat.maxHp * 0.6
          ? chest.status === 'available'
            ? chest
            : run.capture.state !== 'completed'
              ? run.capture.point
              : !bought
                ? shop
                : undefined
          : undefined;
      if (combat.time > 210) detour = undefined;
      const resource = supply ?? core ?? detour ?? loot;
      task = supply?.id ?? (detour === chest || detour === shop ? (detour as typeof shop).id : undefined);
      const destination = resource ?? target ?? aim ?? { x: 20, z: 196 };
      if (nav.clearPath(body, destination)) {
        aim = destination;
      } else if (combat.time >= routeTime) {
        nav.update(destination);
        aim = nav.waypoint(body, destination) ?? destination;
        routeTime = combat.time + 0.6;
      }
      const seek = aim ?? destination;
      const restingRange = target === destination ? (classId === 'warrior' ? 1.8 : 5.1) : 0;
      const lookahead = progression.speed * 0.39;
      let best = -Infinity;
      for (const heading of headings) {
        const next = { x: body.x + heading.dx * lookahead, z: body.z + heading.dz * lookahead };
        if (
          next.x < PLAY_AREA.minX + 1 ||
          next.x > PLAY_AREA.maxX - 1 ||
          next.z < PLAY_AREA.minZ + 1 ||
          next.z > PLAY_AREA.maxZ - 1 ||
          !nav.clearPath(body, next, movement.radius + 0.025)
        )
          continue;
        let score = -Math.abs(distance(next, seek) - restingRange) * (supply || core ? 1.9 : 1.1);
        for (const enemy of enemies) {
          const attack = enemy.attack;
          const threat = distance(next, enemy);
          const spacing = classId === 'warrior' ? 1.1 : 2.0;
          score -= Math.max(0, spacing - threat) * 2;
          if (!attack) continue;
          const timing = actionStats(enemy.kind, attack.action);
          if (attack.age >= timing.windup + timing.active) continue;
          const decisive = attack.age + 0.48 >= timing.windup;
          const strength = decisive ? 1 : 0.22;
          if (attack.groundTarget) {
            const gap = distance(next, attack.groundTarget);
            const overlap = attack.action === 'edict' ? gap - timing.range + 0.62 : timing.range + 0.62 - gap;
            score -= Math.max(0, overlap) * timing.damage * strength;
          } else if (attack.action === 'charge' || attack.action === 'shot' || attack.action === 'volley') {
            const dx = next.x - enemy.x,
              dz = next.z - enemy.z;
            const along = -dx * Math.sin(attack.yaw) - dz * Math.cos(attack.yaw);
            const across = Math.abs(dx * Math.cos(attack.yaw) - dz * Math.sin(attack.yaw));
            const width = attack.action === 'volley' ? 0.7 + along * 0.34 : 0.73;
            if (along >= -0.2 && along <= timing.range + 0.2 && across < width)
              score -= (width - across) * timing.damage * strength;
          } else if (inArc(enemy, next, attack.yaw, timing.range + 0.4, timing.arc, movement.radius)) {
            score -= (timing.range + 0.9 - threat) * timing.damage * strength * 0.7;
          }
        }
        for (const bolt of combat.projectiles.items) {
          const nearBolt = Math.min(
            ...[0.15, 0.29, 0.44].map(seconds =>
              Math.hypot(next.x - bolt.x - bolt.vx * seconds, next.z - bolt.z - bolt.vz * seconds),
            ),
          );
          score -= Math.max(0, 1.0 - nearBolt) * 12;
        }
        score += (move.dx * heading.dx + move.dz * heading.dz) * 0.13;
        if (score > best) {
          best = score;
          move = heading;
        }
      }
    }
    if (move.dx || move.dz)
      stepMovement(
        body,
        { forward: 1, right: 0 },
        Math.atan2(-move.dx, -move.dz),
        PLAYER.step,
        { ...movement, speed: progression.speed },
        PLAY_AREA,
        world.movementSolids,
      );
    distanceWalked += distance(body, lastBody);
    lastBody = { ...body };
    const visible = (point: Point) => {
      const length = distance(body, point);
      return (
        length < 36 &&
        (-(point.x - body.x) * Math.sin(body.yaw) - (point.z - body.z) * Math.cos(body.yaw)) / Math.max(0.001, length) >
          0.42
      );
    };
    const hpBeforeStep = combat.hp;
    const healingTask = exploration.objects.find(item => item.id === task)?.kind;
    for (const event of run.step(PLAYER.step, body, visible, task)) {
      if (event.type !== 'hit') continue;
      const key = event.target === 0 ? (event.enemyKind ?? event.source ?? 'enemy') : (event.source ?? 'ability');
      const tally = event.target === 0 ? damageBy : heroDamage;
      tally[key] = (tally[key] ?? 0) + event.amount;
    }
    if (combat.hp > hpBeforeStep) {
      const key = healingTask ?? 'combat-or-auto';
      healedFrom[key] = (healedFrom[key] ?? 0) + combat.hp - hpBeforeStep;
    }
    lowestHp = Math.min(lowestHp, combat.hp);
    if (frame % 30 === 0 && run.phase === 'waves') {
      visited.add(regionAt(body));
      const local = combat.enemies.filter(e => !e.dead && e.spawnRemaining <= 0 && distance(body, e) <= 26).length;
      localSum += local;
      localSamples++;
      if (local > 0) quietSince = combat.time;
      else longestQuiet = Math.max(longestQuiet, combat.time - quietSince);
    }
    if (run.shop.isOpen) {
      for (const id of ['heal', 'relic_mender', 'relic_heart', 'vitality', 'damage', 'speed', 'heal'] as const) {
        const offer = run.shop.offers.find(item => item.id === id);
        if (offer && !run.shop.reason(offer, exploration, progression, combat)) {
          const before = combat.hp;
          if (run.shop.buy(id, run.shop.revision, exploration, progression, combat)) {
            bought = true;
            buyIds.push(id);
            if (combat.hp > before) healedFrom.shop = (healedFrom.shop ?? 0) + combat.hp - before;
          }
        }
      }
      run.shop.close();
    }
    if (run.phase === 'boss') bossStartHp ??= combat.hp;
    if (frame % 1800 === 0)
      moments.push([
        Math.round(combat.time),
        combat.hp,
        combat.kills,
        progression.level,
        +body.x.toFixed(1),
        +body.z.toFixed(1),
      ]);
    peak = Math.max(
      peak,
      combat.enemies.reduce((sum, e) => sum + Number(!e.dead), 0),
    );
  }
  const gearHp = progression.relics.includes('relic_heart') ? 25 : 0;
  assert.equal(
    combat.maxHp,
    run.definition.stats.hp + progression.vitalityAmount() * progression.ranks.vitality + gearHp,
  );
  console.log(
    JSON.stringify({
      classId,
      affinity,
      seed,
      route,
      mode,
      build,
      status: combat.status,
      time: combat.time,
      hp: combat.hp,
      maxHp: combat.maxHp,
      bossStartHp,
      bossHp: run.boss?.hp,
      level: progression.level,
      kills: combat.kills,
      peak,
      mastery: progression.mastery,
      coins: exploration.coins,
      spent: run.shop.spent,
      captured: run.capture.state,
      chests: exploration.chestsOpened,
      damageBy,
      heroDamage,
      healedFrom,
      buyIds,
      lowestHp,
      startingHp: run.definition.stats.hp,
      distance: +distanceWalked.toFixed(1),
      visited: [...visited],
      localMean: +(localSamples ? localSum / localSamples : 0).toFixed(1),
      longestQuiet: +longestQuiet.toFixed(2),
      captureVariant: run.capture.point?.captureVariant ?? 'abbey',
      masteryAt,
      levelChoiceTimes,
      repertoire: progression.development?.book.snapshot,
      primaryRank: progression.affinityRank,
      support: progression.secondaryElement,
      supportRank: progression.secondaryRank,
      relics: progression.relics,
      choices,
      moments,
    }),
  );
} finally {
  world.dispose();
  material.dispose();
}
