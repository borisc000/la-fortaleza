import { ABILITY_CATALOG, ABILITY_MAX_LEVEL, ABILITY_SLOTS, type PlayableClass } from '../content/ability-schema.ts';
import type { Element } from '../content/elements.ts';
import { isElement } from '../content/elements.ts';
import { EXPEDITION_TITLES, type ExpeditionId } from '../content/expedition.ts';
import { RELIC_SLOTS, type RelicId, isRelic } from '../content/relics.ts';
import { STONE_HEART_SHRINE } from '../content/stone-heart.ts';
import type { Run } from '../domain/run.ts';

export const PROFILE_KEY = 'fortaleza-campaign-profile';
const VERSION = 1;
const MAX_DISCOVERIES = 96;
const MAX_NUMBER = 1_000_000_000;
const MAX_SAVE_LENGTH = 32_768;
const expeditionIds = Object.keys(EXPEDITION_TITLES) as ExpeditionId[];
const unlockIds = ['priest'] as const;
export type UnlockId = (typeof unlockIds)[number];
export type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>;
export type ProfileStatus = 'available' | 'session' | 'invalid' | 'incompatible';

type RecordSummary = Readonly<{ victories: number; defeats: number; bestKills: number; bestVictorySeconds?: number }>;
type Discovery = Readonly<{ expedition: ExpeditionId; place: string }>;
type Affinity = Readonly<{ element: Element; rank: number }>;
type Skill = Readonly<{ id: string; level: number }>;
export type SavedResult = Readonly<{
  expedition: ExpeditionId;
  classId: PlayableClass;
  outcome: 'victory' | 'defeat';
  completedAt: number;
  seconds: number;
  kills: number;
  level: number;
  primary?: Affinity;
  support?: Affinity;
  mastery: boolean;
  skills: readonly Skill[];
  relics: readonly RelicId[];
}>;
export type CampaignSave = Readonly<{
  version: typeof VERSION;
  records: Readonly<Record<ExpeditionId, RecordSummary>>;
  discoveries: readonly Discovery[];
  unlocks: readonly UnlockId[];
  latest?: SavedResult;
}>;

function emptySave(): CampaignSave {
  const record: RecordSummary = { victories: 0, defeats: 0, bestKills: 0 };
  return { version: VERSION, records: { exterior: record, 'stone-heart': record }, discoveries: [], unlocks: [] };
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function count(value: unknown, max = MAX_NUMBER): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : undefined;
}

function isExpedition(value: unknown): value is ExpeditionId {
  return typeof value === 'string' && Object.hasOwn(EXPEDITION_TITLES, value);
}

function isUnlock(value: unknown): value is UnlockId {
  return unlockIds.some(id => id === value);
}

function readAffinity(value: unknown): Affinity | undefined {
  const data = object(value);
  const rank = count(data?.rank, 3);
  return data && typeof data.element === 'string' && isElement(data.element) && rank
    ? { element: data.element, rank }
    : undefined;
}

function readResult(value: unknown): SavedResult | undefined {
  const data = object(value);
  if (!data || !isExpedition(data.expedition) || (data.outcome !== 'victory' && data.outcome !== 'defeat')) return;
  const classId = ABILITY_CATALOG.find(a => a.classId === data.classId)?.classId;
  const seconds = count(data.seconds),
    kills = count(data.kills),
    level = count(data.level);
  if (!classId || seconds === undefined || kills === undefined || !level) return;
  const primary = readAffinity(data.primary);
  const support = readAffinity(data.support);
  const skills: Skill[] = [];
  let usedSlots = 0;
  for (const value of Array.isArray(data.skills) ? data.skills : []) {
    const skill = object(value);
    const definition = ABILITY_CATALOG.find(a => a.classId === classId && a.id === skill?.id);
    const level = count(skill?.level, ABILITY_MAX_LEVEL);
    if (!definition || !level || skills.some(s => s.id === definition.id)) continue;
    if (definition.kind === 'skill' && usedSlots++ >= ABILITY_SLOTS) continue;
    skills.push({ id: definition.id, level });
  }
  return {
    expedition: data.expedition,
    classId,
    outcome: data.outcome,
    completedAt: count(data.completedAt, Number.MAX_SAFE_INTEGER) ?? 0,
    seconds,
    kills,
    level,
    primary,
    support: primary && support?.element !== primary.element ? support : undefined,
    mastery: primary?.rank === 3 && data.mastery === true,
    skills,
    relics: Array.isArray(data.relics)
      ? [...new Set(data.relics.filter((id): id is RelicId => typeof id === 'string' && isRelic(id)))].slice(
          0,
          RELIC_SLOTS,
        )
      : [],
  };
}

function readRecord(value: unknown): RecordSummary {
  const data = object(value);
  const victories = count(data?.victories) ?? 0;
  return {
    victories,
    defeats: count(data?.defeats) ?? 0,
    bestKills: count(data?.bestKills) ?? 0,
    bestVictorySeconds: victories ? count(data?.bestVictorySeconds) : undefined,
  };
}

function validPlace(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && /^[\p{L}\p{N}][\p{L}\p{N} .·,'’()–-]*$/u.test(value);
}

function readDiscoveries(value: unknown): Discovery[] {
  const result: Discovery[] = [];
  for (const entry of Array.isArray(value) ? value : []) {
    if (result.length >= MAX_DISCOVERIES) break;
    const data = object(entry);
    if (!data || !isExpedition(data.expedition) || !validPlace(data.place)) continue;
    if (!result.some(d => d.expedition === data.expedition && d.place === data.place))
      result.push({ expedition: data.expedition, place: data.place });
  }
  return result;
}

function readSave(encoded: string | null): { data: CampaignSave; status: ProfileStatus } {
  if (encoded === null) return { data: emptySave(), status: 'available' };
  if (encoded.length > MAX_SAVE_LENGTH) return { data: emptySave(), status: 'incompatible' };
  let raw: Record<string, unknown> | undefined;
  try {
    raw = object(JSON.parse(encoded));
  } catch {
    return { data: emptySave(), status: 'invalid' };
  }
  if (!raw || raw.version !== VERSION)
    return {
      data: emptySave(),
      status: typeof raw?.version === 'number' && raw.version > VERSION ? 'incompatible' : 'invalid',
    };
  const records = object(raw.records);
  return {
    data: {
      version: VERSION,
      records: { exterior: readRecord(records?.exterior), 'stone-heart': readRecord(records?.['stone-heart']) },
      discoveries: readDiscoveries(raw.discoveries),
      unlocks: Array.isArray(raw.unlocks) ? [...new Set(raw.unlocks.filter(isUnlock))] : [],
      latest: readResult(raw.latest),
    },
    status: 'available',
  };
}

type Change = (data: CampaignSave) => CampaignSave;

function addDiscovery(save: CampaignSave, expedition: ExpeditionId, place: string) {
  if (
    save.discoveries.length >= MAX_DISCOVERIES ||
    save.discoveries.some(discovery => discovery.expedition === expedition && discovery.place === place)
  )
    return save;
  return { ...save, discoveries: [...save.discoveries, { expedition, place }] };
}

export class CampaignProfile {
  private data = emptySave();
  private pending: Change[] = [];
  private readonly recorded = new WeakSet<Run>();
  private readonly storage: () => ProfileStorage | undefined;
  private status: ProfileStatus = 'available';

  constructor(storage = () => globalThis.localStorage as ProfileStorage | undefined) {
    this.storage = storage;
    this.refresh();
  }

  get snapshot() {
    return this.data;
  }

  get storageStatus() {
    return this.status;
  }

  refresh() {
    try {
      const storage = this.storage();
      if (!storage) {
        this.status = 'session';
        return;
      }
      const saved = readSave(storage.getItem(PROFILE_KEY));
      this.status = saved.status;
      // Older builds may still be opened in another tab. Leave a newer save intact.
      if (saved.status === 'incompatible') return;
      if (!this.pending.length) {
        this.data = saved.data;
        return;
      }
      const updated = this.pending.reduce((data, change) => change(data), saved.data);
      storage.setItem(PROFILE_KEY, JSON.stringify(updated));
      this.pending.length = 0;
      this.data = updated;
      this.status = 'available';
    } catch {
      this.status = 'session';
    }
  }

  private update(change: Change) {
    const next = change(this.data);
    if (next === this.data) return false;
    this.data = next;
    this.pending.push(change);
    this.refresh();
    return true;
  }

  discover(expedition: ExpeditionId, place: string) {
    if (!isExpedition(expedition) || !validPlace(place)) return false;
    return this.update(save => addDiscovery(save, expedition, place));
  }

  recordShrine(run: Run) {
    if (!run.stoneHeart?.shrineClaimed) return false;
    this.refresh();
    return this.update(save =>
      save.unlocks.includes('priest')
        ? save
        : addDiscovery({ ...save, unlocks: [...save.unlocks, 'priest'] }, 'stone-heart', STONE_HEART_SHRINE.name),
    );
  }

  hasUnlock(id: UnlockId) {
    return this.data.unlocks.includes(id);
  }

  unlock(id: UnlockId) {
    this.refresh();
    return (
      isUnlock(id) &&
      this.update(save => (save.unlocks.includes(id) ? save : { ...save, unlocks: [...save.unlocks, id] }))
    );
  }

  recordResult(run: Run) {
    if (run.combat.status === 'running' || this.recorded.has(run)) return false;
    const p = run.progression;
    const result = readResult({
      expedition: run.expeditionId,
      classId: run.definition.id,
      outcome: run.combat.status,
      completedAt: Date.now(),
      seconds: Math.floor(run.combat.time),
      kills: run.combat.kills,
      level: p.level,
      primary: { element: p.element, rank: p.affinityRank },
      support: { element: p.secondaryElement, rank: p.secondaryRank },
      mastery: p.mastery,
      skills: p.development?.book.snapshot,
      relics: p.relics,
    });
    if (!result) return false;
    this.recorded.add(run);
    return this.update(save => {
      const record = save.records[result.expedition];
      const victory = result.outcome === 'victory';
      return {
        ...save,
        latest: !save.latest || result.completedAt >= save.latest.completedAt ? result : save.latest,
        records: {
          ...save.records,
          [result.expedition]: {
            victories: Math.min(MAX_NUMBER, record.victories + Number(victory)),
            defeats: Math.min(MAX_NUMBER, record.defeats + Number(!victory)),
            bestKills: Math.max(record.bestKills, result.kills),
            bestVictorySeconds: victory
              ? Math.min(record.bestVictorySeconds ?? result.seconds, result.seconds)
              : record.bestVictorySeconds,
          },
        },
      };
    });
  }
}

export function discoveryGroups(save: CampaignSave) {
  return expeditionIds.map(expedition => ({
    expedition,
    places: save.discoveries.filter(d => d.expedition === expedition).map(d => d.place),
  }));
}
