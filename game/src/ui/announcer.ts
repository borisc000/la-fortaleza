import { PORTADOR_TACTIC } from '../content/campaign.ts';
import { classAffinity } from '../content/class-definition.ts';
import type { Element } from '../content/elements.ts';
import { BOSS_FURY, ENEMIES } from '../content/enemies.ts';
import { STONE_HEART_CAPTAIN } from '../content/stone-heart.ts';
import type { UiContext } from './context.ts';
import { element } from './dom.ts';

const fresh = () => ({
  started: false,
  mastery: false,
  phase: 'waves',
  interior: 'entry',
  eliteWarning: false,
  elite: false,
  fury: false,
  capture: 'idle',
  incursionAt: 0,
});

/** Large, brief centre-screen titles for the moments that change what the player should do. */
export function createAnnouncer(ctx: UiContext) {
  let announced = fresh();

  function announce(title: string, detail: string, tone = '', affinity?: Element) {
    const box = element('announce');
    box.dataset.tone = tone;
    box.dataset.element = affinity ?? '';
    element('announce-title').textContent = title;
    element('announce-detail').textContent = detail;
    for (const running of box.getAnimations()) running.cancel();
    box.animate(
      ctx.quiet()
        ? [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'translate(-50%, 14px) scale(.94)' },
            { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.1 },
            { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.84 },
            { opacity: 0, transform: 'translate(-50%, -8px) scale(1)' },
          ],
      { duration: affinity ? 5000 : 3400, easing: 'ease-out' },
    );
  }

  function checkEncounter() {
    const run = ctx.run;
    if (!announced.started) {
      announced.started = true;
      announce(run.title, run.objective);
    }
    if (run.stoneHeart) {
      const { phase } = run.stoneHeart;
      if (phase !== announced.interior) {
        announced.interior = phase;
        switch (phase) {
          case 'reinforcements':
            announce('Refuerzos en el patio', 'Vigila los flancos', 'danger');
            break;
          case 'passage':
            announce('Patio asegurado', 'Rastrillo abierto · armería al oeste', 'gain');
            break;
          case 'captain':
            announce(STONE_HEART_CAPTAIN, 'Esquiva el barrido y el golpe al suelo', 'danger');
            break;
          case 'signal':
            announce(
              'Salón recuperado',
              run.stoneHeart.shrineAvailable
                ? 'Almenara al fondo · el santuario al oeste ya puede consagrarse'
                : 'Enciende la almenara junto al muro del fondo',
              'gain',
            );
            break;
          case 'complete':
            announce('Almenara encendida', 'La expedición ha recuperado el recinto', 'gain');
            break;
        }
      }
      return;
    }
    if (run.coreBearerWarning && !announced.eliteWarning) {
      announced.eliteWarning = true;
      announce(
        `${ENEMIES.elite.name} en ${run.coreBearerWarning} s`,
        run.progression.needsCore ? `${PORTADOR_TACTIC} · deja un núcleo` : PORTADOR_TACTIC,
        'danger',
      );
    }
    if (run.eliteSpawned && !announced.elite) {
      announced.elite = true;
      announce(
        ENEMIES.elite.name,
        run.progression.needsCore ? 'Derrótalo y recoge su núcleo' : PORTADOR_TACTIC,
        'danger',
      );
    }
    if (run.phase !== announced.phase) {
      announced.phase = run.phase;
      if (run.phase === 'elite-gate') announce('Último obstáculo', run.objective, 'danger');
      else if (run.phase === 'arrival')
        announce(
          'El Castellano se aproxima',
          run.bossEntry === 'gate' ? 'Se manifiesta ante el rastrillo' : 'Las hordas se retiran',
          'danger',
        );
      else if (run.phase === 'boss')
        announce(
          ENEMIES.boss.name,
          run.bossEntry === 'gate' ? 'Duelo ante la fortaleza' : 'Duelo en el territorio',
          'danger',
        );
    }
    const boss = run.boss;
    if (!announced.fury && boss && !boss.dead && boss.hp <= boss.maxHp * BOSS_FURY.healthFraction) {
      announced.fury = true;
      announce('Furia', 'El Castellano se mueve y ataca más rápido', 'danger');
    }
    if (run.capture.state !== announced.capture) {
      announced.capture = run.capture.state;
      if (run.capture.state === 'warning')
        announce('Captura inminente', `Resiste ${run.capture.profile.duration} s dentro del círculo`);
      else if (run.capture.state === 'completed')
        announce('Puesto asegurado', `+${run.capture.profile.reward} monedas`, 'gain');
    }
    const incursion = run.incursion;
    if (incursion && incursion.at !== announced.incursionAt) {
      announced.incursionAt = incursion.at;
      announce(
        incursion.title,
        incursion.kind === 'hunt' && !run.progression.needsCore ? incursion.active : incursion.warning,
        'danger',
      );
    }
  }

  /** Announces each transition once per expedition. */
  function check() {
    checkEncounter();
    const { progression, definition } = ctx.run;
    if (announced.mastery || !progression.mastery || !progression.element || element('announce').getAnimations().length)
      return;
    const affinity = classAffinity(definition, progression.element);
    announced.mastery = true;
    announce(affinity.mastery, affinity.masteryDescription, 'mastery', progression.element);
  }

  return {
    check,
    priestUnlocked(saved: boolean) {
      announce(
        'Sacerdote desbloqueado',
        saved ? 'Disponible al preparar otra expedición' : 'Disponible durante esta visita',
        'gain',
      );
    },
    reset() {
      announced = fresh();
    },
  };
}
