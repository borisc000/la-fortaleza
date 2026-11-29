import type { CampaignProfile } from '../app/profile.ts';
import type { PreviewState } from '../app/state.ts';
import type { PlayableClass } from '../content/ability-schema.ts';
import { classAffinity, requiresInitialAffinity } from '../content/class-definition.ts';
import { mageRange } from '../content/classes/mage.ts';
import { classDefinition } from '../content/classes.ts';
import type { Element } from '../content/elements.ts';
import { ELEMENTS, isElement } from '../content/elements.ts';
import { EXPEDITION_TITLES } from '../content/expedition.ts';
import type { ExpeditionId } from '../content/expedition.ts';
import { element } from './dom.ts';
import { renderRefuge } from './refuge.ts';

const SCREENS = {
  home: 'campaign-play',
  expeditions: 'expedition-title',
  welcome: 'welcome-title',
  refuge: 'refuge-title',
} as const;
type CampaignScreen = keyof typeof SCREENS;
const KIT_DETAILS = {
  warrior: {
    basic: 'Taja a los enemigos cercanos de frente.',
    passive: 'Los golpes consecutivos aumentan el daño.',
    skill: 'Seis pulsos de acero a tu alrededor.',
  },
  mage: {
    passive: 'Cada cuarto proyectil estalla con más potencia.',
    skill: 'Tres pulsos de área en una zona fija.',
  },
  archer: {
    basic: 'Dispara flechas desde lejos.',
    passive: 'Encadena aciertos para atravesar más enemigos.',
    skill: 'Cuatro descargas de flechas en una zona fija.',
  },
  priest: {
    passive: 'El proyectil potenciado estalla y concede una barrera temporal.',
    skill: 'Tres pulsos dañinos en una zona fija de 3,1 m.',
  },
};

export function bindCampaign(
  state: PreviewState,
  portrait: MediaQueryList,
  signal: AbortSignal,
  profile: CampaignProfile,
) {
  const campaign = element('campaign');
  const classSelect = element<HTMLSelectElement>('select-class');
  const elementSelect = element<HTMLSelectElement>('select-element');
  const portraitImage = element<HTMLImageElement>('class-portrait');
  const preview = element('loadout-preview');
  const classCards = [...campaign.querySelectorAll<HTMLButtonElement>('.class-card')];
  const elementChips = [...campaign.querySelectorAll<HTMLButtonElement>('.element-chip')];
  const masteryPreviews: Record<'warrior' | 'archer', Element> = {
    warrior: 'fire',
    archer: 'fire',
  };
  let screen: CampaignScreen = 'home';
  const openers: Partial<Record<CampaignScreen, HTMLButtonElement>> = {};
  let expedition: ExpeditionId = 'exterior';

  function selection(): {
    expedition: ExpeditionId;
    classId: PlayableClass;
    affinity: Element;
  } {
    const id = classSelect.value;
    const classId =
      id === 'mage' || id === 'archer' || (id === 'priest' && profile.hasUnlock('priest')) ? id : 'warrior';
    const affinity = elementSelect.value;
    const definition = classDefinition(classId);
    return {
      expedition,
      classId,
      affinity:
        requiresInitialAffinity(classId) && isElement(affinity) && definition.affinities[affinity]
          ? affinity
          : classId === 'priest'
            ? 'water'
            : 'fire',
    };
  }

  function selectExpedition(id: ExpeditionId) {
    expedition = id;
    element('prepare-stage').textContent = EXPEDITION_TITLES[id];
    element('guide-mastery').textContent =
      id === 'stone-heart'
        ? 'El capitán deja un núcleo. Reúnelo con afinidad principal III para despertar tu única maestría. El segundo elemento aporta apoyo.'
        : 'El Portador y el Verdugo dejan núcleos. Reúne uno con afinidad principal III para despertar tu única maestría. El segundo elemento aporta apoyo.';
    element('guide-objective').textContent =
      id === 'stone-heart'
        ? 'Despeja el patio para levantar el rastrillo. Recupera el salón y pulsa E o toca el botón para encender la almenara.'
        : 'Resiste seis minutos entre oleadas e incursiones y derrota al Castellano Vacío.';
  }

  function refreshLoadout() {
    const { classId, affinity } = selection();
    const definition = classDefinition(classId);
    const startsWithAffinity = requiresInitialAffinity(classId);
    const previewElement = classId === 'warrior' || classId === 'archer' ? masteryPreviews[classId] : affinity;
    const mastery = classAffinity(definition, previewElement);
    const details = KIT_DETAILS[classId];
    const range =
      classId === 'mage' ? mageRange({ element: affinity, rank: 1, mastery: false }) : definition.basic.range;
    if (preview.dataset.class !== classId) {
      preview.dataset.class = classId;
      portraitImage.src = `${import.meta.env.BASE_URL}assets/interface/${classId === 'priest' ? 'mage' : classId}.webp`;
    }
    element('loadout-health').textContent = String(definition.stats.hp);
    element('loadout-range').textContent = `${range.toLocaleString('es-CL')} m`;
    element('loadout-basic').textContent = definition.weapon.name;
    element('loadout-basic-detail').textContent = 'basic' in details ? details.basic : mastery.description;
    element('loadout-passive').textContent = definition.passive.name;
    element('loadout-passive-detail').textContent = details.passive;
    element('loadout-skill').textContent = definition.skill.name;
    element('loadout-skill-detail').textContent = details.skill;
    element('element-label').textContent = startsWithAffinity ? 'Afinidad inicial' : 'Maestrías por afinidad';
    element('element-help').textContent = startsWithAffinity
      ? `Elige la afinidad con la que entra el ${definition.name}.`
      : 'La afinidad se elige al nivel 2.';
    element('mastery-preview').dataset.element = previewElement;
    element('mastery-preview-name').textContent = mastery.mastery;
    element('mastery-preview-detail').textContent = mastery.masteryDescription;
    element<HTMLAnchorElement>('practice-mastery').href =
      `${import.meta.env.BASE_URL}model-lab.html?afinidad=${previewElement}#trial-${classId}`;
    element('deploy-summary').textContent =
      `${definition.name} · ${startsWithAffinity ? `${ELEMENTS[affinity].name} I` : 'Afinidad por elegir'}`;
    for (const card of classCards) card.setAttribute('aria-pressed', String(card.dataset.class === classId));
    for (const chip of elementChips) {
      const key = chip.dataset.element ?? '';
      chip.hidden = !isElement(key) || !definition.affinities[key];
      chip.setAttribute('aria-pressed', String(key === previewElement));
    }
  }

  function show(next: CampaignScreen, returnTo?: HTMLButtonElement) {
    screen = next;
    campaign.dataset.screen = screen;
    for (const id of Object.keys(SCREENS)) element(id).hidden = id !== screen;
    if (screen === 'refuge') renderRefuge(profile);
    if (screen === 'welcome') {
      profile.refresh();
      const priest = profile.hasUnlock('priest');
      for (const card of classCards) if (card.dataset.class === 'priest') card.hidden = !priest;
      for (const option of classSelect.options) if (option.value === 'priest') option.disabled = !priest;
      if (!priest && classSelect.value === 'priest') classSelect.value = 'warrior';
      refreshLoadout();
    }
    element(screen).scrollTop = 0;
    if (returnTo?.getClientRects().length) returnTo.focus();
    else element(SCREENS[screen]).focus({ preventScroll: true });
  }

  for (const button of campaign.querySelectorAll<HTMLButtonElement>('[data-screen-link]')) {
    button.addEventListener(
      'click',
      () => {
        const stage = button.dataset.expedition;
        if (stage === 'exterior' || stage === 'stone-heart') selectExpedition(stage);
        const target = button.dataset.screenLink;
        if (target !== 'home' && target !== 'expeditions' && target !== 'welcome' && target !== 'refuge') return;
        if (button.classList.contains('back-link')) show(target, openers[screen]);
        else {
          if (target !== screen) openers[target] = button;
          show(target);
        }
      },
      { signal },
    );
  }

  for (const card of classCards) {
    card.addEventListener(
      'click',
      () => {
        classSelect.value = card.dataset.class ?? 'warrior';
        refreshLoadout();
      },
      { signal },
    );
  }
  for (const chip of elementChips) {
    chip.addEventListener(
      'click',
      () => {
        const { classId } = selection();
        const value = chip.dataset.element;
        if (!value || !isElement(value) || !classDefinition(classId).affinities[value]) return;
        if (classId === 'warrior' || classId === 'archer') masteryPreviews[classId] = value;
        else elementSelect.value = value;
        refreshLoadout();
      },
      { signal },
    );
  }
  for (const select of [classSelect, elementSelect]) select.addEventListener('change', refreshLoadout, { signal });

  document.addEventListener(
    'keydown',
    event => {
      if (event.key !== 'Escape' || event.defaultPrevented || campaign.hidden || document.querySelector('dialog[open]'))
        return;
      if (screen === 'home') return;
      event.preventDefault();
      show(screen === 'welcome' ? 'expeditions' : 'home', openers[screen]);
    },
    { signal },
  );
  refreshLoadout();

  return {
    show,
    selection,
    prepare(id: ExpeditionId) {
      selectExpedition(id);
      openers.welcome = element<HTMLButtonElement>(id === 'stone-heart' ? 'prepare-stone-heart' : 'prepare-expedition');
      show('welcome');
    },
    sync() {
      const ready = state.phase === 'ready';
      campaign.hidden = !ready && state.phase !== 'loading';
      element('loading').hidden = state.phase !== 'loading';
      element('landscape-hint').hidden = !ready || !portrait.matches;
      element<HTMLButtonElement>('enter').disabled = !ready || portrait.matches;
    },
  };
}
