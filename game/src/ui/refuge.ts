import { type CampaignProfile, type ProfileStatus, discoveryGroups } from '../app/profile.ts';
import { ABILITY_CATALOG } from '../content/ability-schema.ts';
import { classDefinition } from '../content/classes.ts';
import { ELEMENTS } from '../content/elements.ts';
import { EXPEDITION_TITLES } from '../content/expedition.ts';
import { RELICS } from '../content/relics.ts';
import { fillTiles } from './build-summary.ts';
import { clockLabel, element } from './dom.ts';

const STORAGE_WARNING: Partial<Record<ProfileStatus, string>> = {
  session: 'El navegador impide guardar el progreso. El refugio conserva los cambios durante esta visita.',
  invalid: 'El guardado estaba dañado. El refugio empieza con un registro nuevo.',
  incompatible: 'El guardado existente requiere otra versión. Los cambios de esta visita no lo reemplazarán.',
};

function buildLine(label: string, details: readonly string[]) {
  if (!details.length) return [];
  const line = document.createElement('li');
  const title = document.createElement('strong');
  title.textContent = label;
  line.append(title, ` · ${details.join(' · ')}`);
  return [line];
}

export function renderRefuge(profile: CampaignProfile) {
  profile.refresh();
  const save = profile.snapshot;
  const storage = element('refuge-storage');
  storage.textContent = STORAGE_WARNING[profile.storageStatus] ?? '';
  storage.hidden = !storage.textContent;
  const latest = save.latest;
  const records = element('refuge-expeditions');
  const discoveries = element('refuge-discoveries');
  records.replaceChildren();
  discoveries.replaceChildren();
  for (const { expedition, places } of discoveryGroups(save)) {
    const summary = save.records[expedition];
    const group = document.createElement('section');
    const title = document.createElement('h4');
    const tiles = document.createElement('dl');
    title.textContent = EXPEDITION_TITLES[expedition];
    tiles.className = 'stat-grid refuge-stats';
    fillTiles(tiles, [
      ['Victorias', summary.victories],
      ['Derrotas', summary.defeats],
      ['Más bajas', summary.bestKills],
      ['Mejor tiempo', summary.bestVictorySeconds === undefined ? '—' : clockLabel(summary.bestVictorySeconds)],
    ]);
    group.append(title, tiles);
    records.append(group);
    if (!places.length) continue;
    const discovered = document.createElement('section');
    const label = document.createElement('h4');
    const list = document.createElement('ul');
    label.textContent = EXPEDITION_TITLES[expedition];
    for (const place of places) {
      const item = document.createElement('li');
      item.textContent = place;
      list.append(item);
    }
    discovered.append(label, list);
    discoveries.append(discovered);
  }
  element('refuge-discoveries-empty').hidden = save.discoveries.length > 0;
  const heading = element('refuge-last-title');
  const summary = element('refuge-last-summary');
  const build = element('refuge-build');
  if (latest) {
    const cls = classDefinition(latest.classId);
    const primary = latest.primary;
    const support = latest.support;
    heading.textContent = `${latest.outcome === 'victory' ? 'Victoria' : 'Derrota'} · ${EXPEDITION_TITLES[latest.expedition]}`;
    summary.textContent = `${cls.name} · Nivel ${latest.level} · ${latest.kills} abatidos · ${clockLabel(latest.seconds)}`;
    build.replaceChildren(
      ...buildLine(
        'Habilidades',
        latest.skills.map(s => `${ABILITY_CATALOG.find(a => a.id === s.id)!.name} ${s.level}/10`),
      ),
      ...buildLine('Afinidad', [
        ...(primary ? [`${ELEMENTS[primary.element].name} ${primary.rank}/3`] : []),
        ...(support ? [`Apoyo: ${ELEMENTS[support.element].name} ${support.rank}/3`] : []),
      ]),
      ...buildLine(
        'Maestría',
        primary && latest.mastery && cls.affinities[primary.element] ? [cls.affinities[primary.element]!.mastery] : [],
      ),
      ...buildLine(
        'Reliquias',
        latest.relics.map(id => RELICS[id].name),
      ),
    );
  } else {
    heading.textContent = 'Aún no hay resultados';
    summary.textContent = 'Tu primera expedición completada aparecerá aquí.';
    build.replaceChildren();
  }
  element('refuge-unlocks-card').hidden = !save.unlocks.length;
  const unlocked = element('refuge-unlocks');
  unlocked.replaceChildren();
  if (profile.hasUnlock('priest')) {
    const item = document.createElement('li');
    item.textContent = 'Sacerdote';
    unlocked.append(item);
  }
}
