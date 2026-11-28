import { angleDelta } from '../domain/movement.ts';
import type { Run } from '../domain/run.ts';
import type { UiContext } from './context.ts';
import { element } from './dom.ts';

const TUTORIAL_KEY = 'fortaleza.primeros-pasos';
const BASICS = ['move', 'look', 'attack', 'essence'] as const;
const LESSONS = [...BASICS, 'interaction', 'merchant', 'altar', 'capture', 'mastery'] as const;
type Lesson = (typeof LESSONS)[number];
type Focus = ReturnType<Run['focus']>;

function readLessons(): Set<Lesson> {
  try {
    const raw = localStorage.getItem(TUTORIAL_KEY);
    if (raw === 'hecho') return new Set([...BASICS, 'interaction']);
    const saved: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(saved)) return new Set(LESSONS.filter(lesson => saved.includes(lesson)));
  } catch {
    /* The tutorial works during the session without storage. */
  }
  return new Set();
}

export function createTutorial(ctx: UiContext, onStep: () => void) {
  const learned = readLessons();
  const touch = matchMedia('(pointer: coarse)');
  const box = element('tutorial');
  const message = element('tutorial-step');
  let currentRun: Run | undefined;
  let startYaw = 0;
  let basicRange = '';
  let shown: { lesson: Lesson; since: number } | undefined;

  function remember(lesson: Lesson) {
    learned.add(lesson);
    try {
      localStorage.setItem(TUTORIAL_KEY, JSON.stringify([...learned]));
    } catch {
      /* The tutorial still advances in memory. */
    }
  }

  function update(focus: Focus) {
    if (!ctx.state.active) {
      box.hidden = true;
      return;
    }
    const { run, body, camera, definition } = ctx;
    if (run !== currentRun) {
      currentRun = run;
      startYaw = camera.yaw;
      basicRange = definition.basic.range.toLocaleString('es-CL');
      shown = undefined;
    }
    const interact = touch.matches ? 'Toca el botón de acción' : 'Pulsa E';
    const steps: { lesson: Lesson; text: string; met: boolean; relevant?: boolean }[] = [
      {
        lesson: 'move',
        text: touch.matches ? 'Toca y arrastra a la izquierda para caminar.' : 'Camina con W, A, S y D.',
        met: Math.hypot(body.x - run.layout.start.x, body.z - run.layout.start.z) > 3,
      },
      {
        lesson: 'look',
        text: touch.matches
          ? 'Arrastra a la derecha para mirar.'
          : 'Mueve el ratón para mirar y usa la rueda para acercar la cámara.',
        met: Math.abs(angleDelta(startYaw, camera.yaw)) > 0.35,
      },
      {
        lesson: 'interaction',
        text: `${interact} para abrir el cofre y elegir su recompensa.`,
        relevant: focus?.kind === 'chest' && focus.status === 'available',
        met: run.exploration.chestsOpened > 0,
      },
      {
        lesson: 'merchant',
        text: `${interact} para ver los precios. Puedes salir sin comprar.`,
        relevant: focus?.kind === 'shop',
        met: run.shop.revision > 0,
      },
      {
        lesson: 'altar',
        text: run.progression.element
          ? `${interact} y elige una reliquia afín o las monedas del altar.`
          : 'Elige tu afinidad principal para poder usar el altar.',
        relevant: focus?.kind === 'altar' && focus.status === 'available',
        met: focus?.kind === 'altar' && focus.status === 'used',
      },
      {
        lesson: 'capture',
        text: 'El puesto avanza mientras sigues dentro del círculo. Sal si necesitas recuperarte.',
        relevant: run.capture.inside && (run.capture.state === 'warning' || run.capture.state === 'active'),
        met: run.capture.state === 'completed',
      },
      {
        lesson: 'attack',
        text: `Colócate a ${basicRange} m o menos. Tu ataque básico se activa solo.`,
        met: run.combat.kills > 0,
      },
      {
        lesson: 'essence',
        text: 'Pasa cerca de los cristales para recoger esencia y subir de nivel.',
        met: run.progression.totalEssence > 0,
      },
      {
        lesson: 'mastery',
        text: run.progression.core
          ? 'Ya tienes el núcleo. Sube tu afinidad principal a rango III para despertar la maestría.'
          : 'Recoge un núcleo de élite y llega a afinidad III para despertar tu maestría.',
        relevant: run.eliteSpawned && !run.stoneHeart,
        met: run.progression.mastery,
      },
    ];
    for (const step of steps) if (step.met && !learned.has(step.lesson)) remember(step.lesson);

    const next = steps.find(step => !learned.has(step.lesson) && step.relevant !== false);
    box.hidden = !next;
    if (!next) {
      shown = undefined;
      return;
    }
    if (next.lesson !== shown?.lesson) {
      if (shown) onStep();
      shown = { lesson: next.lesson, since: run.combat.time };
    }
    if (message.textContent !== next.text) message.textContent = next.text;
    if (next.relevant && run.combat.time - shown.since >= 6) remember(next.lesson);
  }

  return { update };
}
