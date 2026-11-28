import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CampaignProfile, PROFILE_KEY, type ProfileStorage, discoveryGroups } from '../src/app/profile.ts';
import { STONE_HEART_BOUNDS, STONE_HEART_LAYOUT } from '../src/content/stone-heart.ts';
import { Run } from '../src/domain/run.ts';
import { TRAINING_EXPEDITION } from './support/training-expedition.ts';

const arena = { minX: -25, maxX: 25, minZ: -25, maxZ: 40 };
const settingsKey = 'fortaleza-view-settings';

function memory() {
  const values = new Map<string, string>();
  let writes = 0;
  const storage: ProfileStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
      writes++;
    },
  };
  return { values, storage, writes: () => writes };
}

function run() {
  return new Run(arena, [], 7, 'mage', 'water', TRAINING_EXPEDITION);
}

test('completed outcomes, location and unlock flags reload while a new run starts clean', () => {
  const { storage, writes, values } = memory();
  const p = new CampaignProfile(() => storage);
  values.set(settingsKey, '{"quality":"low","distance":9}');
  const defeat = run();
  assert.equal(p.recordResult(defeat), false);
  assert.equal(p.discover('exterior', 'Abadía derruida'), true);
  const alreadySaved = writes();
  assert.equal(p.discover('exterior', 'Abadía derruida'), false);
  assert.equal(writes(), alreadySaved);
  assert.equal(p.hasUnlock('priest'), false);
  assert.equal(p.unlock('priest'), true);
  assert.equal(p.unlock('priest'), false);

  Object.assign(defeat.combat, { status: 'defeat', time: 182.5, kills: 52 });
  assert.equal(p.recordResult(defeat), true);
  assert.equal(p.recordResult(defeat), false);
  const victory = run();
  Object.assign(victory.combat, { status: 'victory', time: 372.75, kills: 128 });
  Object.assign(victory.progression, {
    level: 21,
    mastery: true,
    affinityRank: 3,
    secondaryElement: 'fire',
    secondaryRank: 2,
  });
  assert.ok(victory.progression.equipRelic('relic_tide'));
  assert.equal(p.recordResult(victory), true);

  const reopened = new CampaignProfile(() => storage);
  assert.deepEqual(reopened.snapshot.records.exterior, {
    victories: 1,
    defeats: 1,
    bestKills: 128,
    bestVictorySeconds: 372,
  });
  assert.deepEqual(reopened.snapshot.latest, p.snapshot.latest);
  assert.deepEqual(reopened.snapshot.latest!.primary, { element: 'water', rank: 3 });
  assert.deepEqual(reopened.snapshot.latest!.support, { element: 'fire', rank: 2 });
  assert.deepEqual(reopened.snapshot.latest!.relics, ['relic_tide']);
  assert.ok(reopened.snapshot.latest!.skills.some(skill => skill.id === 'mage:cataclysm'));
  assert.ok(reopened.snapshot.latest!.mastery);
  assert.equal(reopened.hasUnlock('priest'), true);
  assert.deepEqual(discoveryGroups(reopened.snapshot)[0].places, ['Abadía derruida']);
  assert.equal(values.get(settingsKey), '{"quality":"low","distance":9}');

  const fresh = run();
  assert.equal(fresh.progression.level, 1);
  assert.equal(fresh.progression.affinityRank, 1);
  assert.equal(fresh.progression.secondaryElement, undefined);
  assert.equal(fresh.progression.mastery, false);
  assert.deepEqual(fresh.progression.relics, []);
});

test('records distinguish expeditions and count a new completion even when the seed repeats', () => {
  const { storage } = memory();
  const p = new CampaignProfile(() => storage);
  for (const time of [405, 390, 420]) {
    const finished = run();
    Object.assign(finished.combat, { status: 'victory', time, kills: 64 });
    assert.ok(p.recordResult(finished));
  }
  const interior = new Run(STONE_HEART_BOUNDS, [], 7, 'archer', undefined, STONE_HEART_LAYOUT);
  Object.assign(interior.combat, { status: 'defeat', time: 33, kills: 6 });
  assert.ok(p.recordResult(interior));
  assert.equal(p.snapshot.latest!.expedition, 'stone-heart');
  assert.equal(p.snapshot.records.exterior.victories, 3);
  assert.equal(p.snapshot.records.exterior.bestVictorySeconds, 390);
  assert.equal(p.snapshot.records['stone-heart'].defeats, 1);
  assert.equal(p.snapshot.records['stone-heart'].bestVictorySeconds, undefined);
});

test('unsupported saves remain intact while malformed supported fields are validated', () => {
  const { storage, values } = memory();
  const future = JSON.stringify({ version: 99, remember: 'do not overwrite' });
  values.set(PROFILE_KEY, future);
  const incompatible = new CampaignProfile(() => storage);
  assert.equal(incompatible.storageStatus, 'incompatible');
  assert.ok(incompatible.discover('exterior', 'La explanada'));
  incompatible.refresh();
  assert.equal(values.get(PROFILE_KEY), future);
  assert.deepEqual(discoveryGroups(incompatible.snapshot)[0].places, ['La explanada']);

  values.set(PROFILE_KEY, '{qué');
  const malformed = new CampaignProfile(() => storage);
  assert.equal(malformed.storageStatus, 'invalid');
  assert.equal(malformed.snapshot.latest, undefined);
  assert.ok(malformed.discover('stone-heart', 'Salón principal'));
  assert.equal(malformed.storageStatus, 'available');
  assert.doesNotThrow(() => JSON.parse(values.get(PROFILE_KEY)!));

  values.set(
    PROFILE_KEY,
    JSON.stringify({
      version: 1,
      records: { exterior: { victories: -3, defeats: 2, bestKills: '500', bestVictorySeconds: 2 } },
      unlocks: ['priest', 'armored', 'priest'],
      discoveries: [
        { expedition: 'exterior', place: 'La explanada' },
        { expedition: 'exterior', place: 'La explanada' },
        { expedition: 'elsewhere', place: 'Lugar perdido' },
        { expedition: 'stone-heart', place: '<script>' },
      ],
      latest: {
        expedition: 'exterior',
        classId: 'mage',
        outcome: 'victory',
        seconds: 401,
        kills: 92,
        level: 24,
        primary: { element: 'air', rank: 2 },
        support: { element: 'air', rank: 1 },
        mastery: true,
        skills: [
          { id: 'warrior:sword', level: 6 },
          { id: 'mage:orb', level: 2 },
          { id: 'mage:cataclysm', level: 99 },
        ],
        relics: ['forged', 'relic_edge', 'relic_edge'],
      },
    }),
  );
  const valid = new CampaignProfile(() => storage).snapshot;
  assert.deepEqual(valid.records.exterior, { victories: 0, defeats: 2, bestKills: 0, bestVictorySeconds: undefined });
  assert.deepEqual(valid.unlocks, ['priest']);
  assert.deepEqual(valid.discoveries, [{ expedition: 'exterior', place: 'La explanada' }]);
  assert.equal(valid.latest!.mastery, false);
  assert.equal(valid.latest!.support, undefined);
  assert.deepEqual(valid.latest!.skills, [{ id: 'mage:orb', level: 2 }]);
  assert.deepEqual(valid.latest!.relics, ['relic_edge']);
});

test('restricted storage keeps the session usable and queued writes merge with newer recorded progress', () => {
  const locked = new CampaignProfile(() => {
    throw new Error('storage denied');
  });
  const ended = run();
  ended.combat.status = 'defeat';
  assert.ok(locked.recordResult(ended));
  assert.equal(locked.snapshot.records.exterior.defeats, 1);
  assert.equal(locked.storageStatus, 'session');

  const { storage } = memory();
  let blocked = true;
  const delayed = new CampaignProfile(() => ({
    getItem: storage.getItem,
    setItem(key, value) {
      if (blocked) throw new Error('quota');
      storage.setItem(key, value);
    },
  }));
  assert.ok(delayed.recordResult(ended));
  assert.ok(delayed.discover('exterior', 'La explanada'));
  assert.equal(delayed.storageStatus, 'session');
  const anotherTab = new CampaignProfile(() => storage);
  assert.ok(anotherTab.discover('stone-heart', 'Salón principal'));
  assert.ok(anotherTab.unlock('priest'));
  blocked = false;
  delayed.refresh();
  delayed.refresh();
  const reopened = new CampaignProfile(() => storage);
  assert.equal(reopened.storageStatus, 'available');
  assert.equal(reopened.snapshot.records.exterior.defeats, 1);
  assert.equal(reopened.hasUnlock('priest'), true);
  assert.deepEqual(
    reopened.snapshot.discoveries.map(d => d.place),
    ['Salón principal', 'La explanada'],
  );
});
