import * as THREE from 'three';
import { CAMPAIGN } from '../content/campaign.ts';
import { castellanAttackLabel, castellanAttackPhase } from '../content/castellan-phase.ts';
import { ARCHER_KIT, archerRange, arrowArmorIgnore } from '../content/classes/archer.ts';
import { MAGE_KIT, mageRange } from '../content/classes/mage.ts';
import { IMPETUS, WHIRLWIND } from '../content/combat.ts';
import { BOSS_FURY, ENEMIES, HUNTER_ATTACK_CUES, actionStats, isGroundAttack } from '../content/enemies.ts';
import { regionAt } from '../content/map.ts';
import { STONE_HEART_CAPTAIN, stoneHeartRegion } from '../content/stone-heart.ts';
import { abilityData } from '../content/ranged-abilities.ts';
import { RELICS, RELIC_SLOTS } from '../content/relics.ts';
import { techniqueValue } from '../content/techniques.ts';
import { RangedArsenal } from '../domain/classes/ranged-arsenal.ts';
import { WarriorArsenal } from '../domain/classes/warrior-arsenal.ts';
import type { Point } from '../domain/movement.ts';
import { HudCadence, edgeAnchor, incomingProjectile } from '../app/guidance.ts';
import { createIcon, iconPath } from '../app/icons.ts';
import { affinitySummary, relicSummary } from '../app/relics.ts';
import { techniqueSummary } from '../app/techniques.ts';
import { createAnnouncer } from './announcer.ts';
import { masteryStatus } from './build-summary.ts';
import type { UiContext } from './context.ts';
import { bearingArrow, bearingWord, clockLabel, element } from './dom.ts';
import { createRadar } from './radar.ts';
import { createTutorial } from './tutorial.ts';

const BASIC_ABILITIES = ['warrior:sword', 'mage:orb', 'archer:arrow', 'priest:orb'];
const MAJOR_ACTIONS: Record<string, string> = {
  melee: 'Barrido · sal del arco',
  slam: 'Golpe al suelo · sal del círculo',
  volley: 'Andanada · muévete de lado',
  shot: 'Disparo',
  charge: 'Carga · esquiva hacia un lado',
};

/**
 * Combat and exploration HUD: health, passive, skill, ability bar, relics, objective, threats,
 * edge markers, radar, tutorial and announcements. Reads the run; never changes it.
 */
export function createHud(ctx: UiContext, cue: (name: 'select') => void) {
  const radar = createRadar(element<HTMLCanvasElement>('radar'), ctx);
  const tutorial = createTutorial(ctx, () => cue('select'));
  const announcer = createAnnouncer(ctx);
  const cadence = new HudCadence(),
    projected = new THREE.Vector3();
  const stackPips = [...document.querySelectorAll<HTMLElement>('[data-stack]')];

  const abilitySlots = Array.from({ length: 4 }, () => {
    const item = document.createElement('div'),
      icon = document.createElement('i'),
      name = document.createElement('strong'),
      level = document.createElement('em'),
      feedback = document.createElement('div'),
      status = document.createElement('span'),
      mastery = document.createElement('i');
    item.className = 'ability-slot empty';
    icon.className = 'slot-icon';
    feedback.className = 'slot-feedback';
    mastery.className = 'slot-mastery';
    mastery.hidden = true;
    mastery.title = 'Potenciada por la maestría';
    mastery.setAttribute('role', 'img');
    mastery.setAttribute('aria-label', mastery.title);
    mastery.append(createIcon(iconPath('mastery')!));
    feedback.append(mastery, status);
    item.append(icon, name, level, feedback);
    return { item, icon, name, level, status, mastery, peak: 0, id: '' };
  });
  element('ability-bar').replaceChildren(...abilitySlots.map(slot => slot.item));

  const relicLabel = document.createElement('span');
  relicLabel.textContent = 'Reliquias';
  const relicSockets = Array.from({ length: 4 }, () => {
    const socket = document.createElement('i');
    socket.className = 'relic-socket';
    return socket;
  });
  element('relics-hud').replaceChildren(relicLabel, ...relicSockets);

  // Fixed slots per kind: 0 major enemy, 1-3 attackers, 4-5 projectiles, 6 core.
  const edgeMarkers = Array.from({ length: 7 }, () => {
    const item = document.createElement('i'),
      label = document.createElement('b');
    item.className = 'edge-marker';
    item.hidden = true;
    item.append(label);
    return { item, label };
  });
  element('edge-markers').replaceChildren(...edgeMarkers.map(marker => marker.item));

  let stamp = '',
    shownHp = ctx.run.combat.hp,
    shownEssence = 0,
    shownLevel = 1;

  function placeMarker(slot: number, kind: string, target: Point | undefined, label = '') {
    const marker = edgeMarkers[slot];
    marker.item.hidden = !target;
    if (!target) return;
    const bearing = ctx.bearingTo(target),
      anchor = edgeAnchor(bearing);
    marker.item.dataset.kind = kind;
    marker.label.textContent = label;
    marker.item.style.left = `${(50 + anchor.x * 50).toFixed(2)}%`;
    marker.item.style.top = `${(50 - anchor.y * 50).toFixed(2)}%`;
    marker.item.style.setProperty('--angle', `${(-bearing).toFixed(3)}rad`);
  }

  /** Text describing what the automatic combat is doing right now. */
  function actionText() {
    const { run, definition } = ctx,
      combat = run.combat,
      mage = ctx.classId === 'mage',
      priest = ctx.classId === 'priest',
      archer = ctx.classId === 'archer';
    if (combat.cleared && run.progression.drops.length) return 'Recoge la esencia restante';
    if (combat.whirlwind) return `${definition.skill.name} en curso`;
    if (combat.attack) {
      if (mage) return 'Lanzando hechizo';
      if (priest) return 'Lanzando proyectil votivo';
      if (archer) return combat.attack.age < definition.basic.windup ? 'Tensando el arco' : 'Flecha liberada';
      if (combat.attack.age < definition.basic.windup) return 'Preparando espadazo';
      if (combat.attack.age < definition.basic.windup + definition.basic.active)
        return (combat.attack.multiplier ?? 1) > 1 ? 'Espadazo potenciado' : 'Espadazo';
      return 'Recuperando postura';
    }
    if (combat.enemies.some(e => e.spawnRemaining > 0)) return 'Se acercan refuerzos';
    if (combat.targetId) return 'Objetivo a alcance';
    if (priest) return `Busca un objetivo a menos de ${definition.basic.range} m`;
    if (mage || archer)
      return `Busca un objetivo a menos de ${mage ? mageRange(combat.loadout) : archerRange(combat.loadout)} m`;
    return 'Acércate a un enemigo';
  }

  function updateAbilityBar() {
    const { progression: progress, combat, definition } = ctx.run,
      kit = combat.heroKit;
    const bar = element('ability-bar');
    bar.hidden = !progress.development;
    if (!progress.development || !(kit instanceof WarriorArsenal || kit instanceof RangedArsenal)) return;
    const slots = progress.development.book.snapshot.filter(s => !BASIC_ABILITIES.includes(s.id));
    const signature = `${definition.id}:${definition.skill.id}`;
    // Slots persist between refreshes so cooldown fills and highlights can animate.
    abilitySlots.forEach((slot, i) => {
      const s = slots[i];
      const affinity = progress.mastery && s?.id === signature ? (progress.element ?? '') : '';
      if (slot.item.dataset.element !== affinity) {
        slot.item.dataset.element = affinity;
        slot.mastery.hidden = !affinity;
      }
      slot.item.classList.toggle('empty', !s);
      if (!s) {
        slot.name.textContent = 'Espacio libre';
        slot.level.textContent = slot.status.textContent = '';
        slot.peak = 0;
        slot.id = '';
        slot.icon.replaceChildren();
        slot.item.classList.remove('active', 'ready');
        slot.item.style.setProperty('--cooldown', '0');
        return;
      }
      const active = kit.clock.active.some(a => a.ability.id === s.id),
        remaining = kit.clock.remaining(s.id),
        cooling = !active && remaining > 0.05;
      if (slot.id !== s.id) {
        const path = iconPath(s.id);
        slot.id = s.id;
        slot.icon.replaceChildren(...(path ? [createIcon(path)] : []));
      }
      slot.peak = cooling ? Math.max(slot.peak, remaining) : 0;
      slot.name.textContent = abilityData(s.id).name;
      slot.level.textContent = `${s.level}/10`;
      slot.status.textContent = active ? 'Activo' : cooling ? `${remaining.toFixed(1)} s` : 'Listo';
      slot.item.classList.toggle('active', active);
      slot.item.classList.toggle('ready', !active && !cooling);
      slot.item.style.setProperty('--cooldown', cooling ? (remaining / slot.peak).toFixed(3) : '0');
    });
  }

  /** Hero panel: only rebuilt when something it shows has changed. */
  function updateHeroPanel() {
    const { run, definition } = ctx,
      combat = run.combat,
      progress = run.progression;
    const mage = ctx.classId === 'mage',
      priest = ctx.classId === 'priest',
      archer = ctx.classId === 'archer';
    const clock = clockLabel(combat.time),
      action = actionText();
    const remaining = Math.ceil(combat.whirlwindCooldown * 10) / 10;
    const windLabel = combat.whirlwind
      ? `${Math.max(0, combat.whirlwind.duration - combat.whirlwind.age).toFixed(1)} s · activo`
      : remaining > 0
        ? `${remaining.toFixed(1)} s`
        : 'Listo · automático';
    const impetusTime = Math.ceil(combat.impetusRemaining * 10) / 10;
    const basicState = progress.development?.book.snapshot[0];
    const arcaneCharges = basicState?.finisher === 0 ? 2 : MAGE_KIT.arcane.charges;
    const passiveTimeout =
      basicState?.finisher === 0 ? (archer ? 6 : 5) : archer ? ARCHER_KIT.precision.timeout : IMPETUS.timeout;
    const untilBoss = Math.ceil(Math.max(0, CAMPAIGN.bossAt - combat.time));
    const kitState = combat.heroKit.state;
    const next = `${kitState.barrier?.amount}:${kitState.barrier?.remaining.toFixed(1)}:${kitState.barrierCooldown?.toFixed(1)}:${combat.hp}:${combat.maxHp}:${combat.kills}:${clock}:${action}:${combat.impetusStacks}:${impetusTime}:${windLabel}:${progress.level}:${progress.xp}:${run.wave}:${run.phase}:${progress.element}:${progress.affinityRank}:${progress.core}:${progress.mastery}:${JSON.stringify(progress.techniques)}:${progress.development?.book.revision}:${Math.floor(combat.time * 10)}:${progress.secondaryElement}:${progress.secondaryRank}:${progress.relics.join()} `;
    if (next === stamp) return;
    stamp = next;

    const health = element<HTMLProgressElement>('health');
    health.value = combat.hp;
    health.max = combat.maxHp;
    element('health-text').textContent = `${Math.ceil(combat.hp)} / ${combat.maxHp}`;
    // The pale "recent damage" segment trails the fill through a delayed CSS transition on --lag.
    health.style.setProperty('--lag', `${((combat.hp / combat.maxHp) * 100).toFixed(1)}%`);
    if (Math.abs(combat.hp - shownHp) > 0.01) {
      if (combat.hp < shownHp) {
        if (!ctx.quiet())
          health.parentElement!.animate(
            [{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
            { duration: 170 },
          );
      } else if (combat.hp - shownHp >= 1 && !ctx.quiet())
        element('health-text').animate([{ color: '#c4f5b3', textShadow: '0 0 10px #7fdc6a' }, {}], { duration: 800 });
      shownHp = combat.hp;
    }
    element('kills').textContent = String(combat.kills);

    const relics = element('relics-hud');
    relics.setAttribute('aria-label', `Reliquias ${progress.relics.length}/4`);
    relics.title = relicSummary(progress);
    relicSockets.forEach((socket, i) => {
      const id = progress.relics[i];
      if (socket.dataset.relic === (id ?? '')) return;
      const path = id && iconPath(id);
      socket.dataset.relic = id ?? '';
      socket.classList.toggle('filled', !!id);
      socket.replaceChildren(...(path ? [createIcon(path)] : []));
    });
    element('techniques-hud').textContent = techniqueSummary(progress);
    updateAbilityBar();

    element('level-text').textContent = `Nivel ${progress.level}`;
    element('xp-text').textContent = `${progress.xp} / ${progress.threshold} esencia`;
    const experience = element<HTMLProgressElement>('experience');
    experience.max = progress.threshold;
    experience.value = progress.xp;
    if (progress.totalEssence > shownEssence && !ctx.quiet())
      experience.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 380 });
    shownEssence = progress.totalEssence;
    element('group-text').textContent = run.stoneHeart
      ? `Tramo ${run.stoneHeart.gateOpen ? 2 : 1} de 2`
      : run.phase === 'waves'
        ? `Oleada ${run.wave} · ${clockLabel(untilBoss)} hasta el jefe`
        : run.phase === 'elite-gate'
          ? 'Último obstáculo · el Portador'
          : 'Duelo en el territorio';
    element('affinity-text').textContent = affinitySummary(progress);
    element('affinity-text').dataset.element = progress.element ?? '';
    const mastery = masteryStatus(progress, definition);
    const masteryText = element('mastery-text');
    masteryText.dataset.state = mastery.state;
    masteryText.dataset.element = progress.element ?? '';
    element('mastery-name').textContent = mastery.name;
    element('mastery-requirements').textContent = mastery.state === 'active' ? 'Maestría activa' : mastery.requirements;
    element('encounter-clock').textContent = clock;
    element('auto-action').textContent = action;

    const airTargets = progress.element === 'air' ? (progress.mastery ? 2 : 1) : 0;
    element('impetus-text').textContent = archer
      ? `${combat.impetusStacks} / 3 · hasta ${ARCHER_KIT.precision.targets[combat.impetusStacks] + airTargets + techniqueValue(progress.techniques, 'piercing')} blancos`
      : mage || priest
        ? `${combat.impetusStacks} / ${arcaneCharges}${combat.impetusStacks === arcaneCharges ? ' · preparado' : ''}`
        : `${combat.impetusStacks} / ${IMPETUS.maxStacks} · +${Math.round(combat.impetusStacks * IMPETUS.damagePerStack * 100)} %`;
    element('impetus-expiry').textContent = archer
      ? combat.impetusStacks
        ? `Acierta de nuevo en ${impetusTime.toFixed(1)} s · fallar rompe la racha`
        : 'Encadena aciertos para atravesar enemigos'
      : priest
        ? combat.impetusStacks === arcaneCharges
          ? 'Próximo proyectil: estalla y activa Amparo si está listo'
          : `Cada ${arcaneCharges + 1} lanzamientos se potencia`
        : mage
          ? combat.impetusStacks === arcaneCharges
            ? 'Próximo orbe: +60 % y daño en área'
            : `Cada ${arcaneCharges + 1} orbes se potencia · cargas sin caducidad`
          : combat.impetusStacks
            ? `Se pierde en ${impetusTime.toFixed(1)} s`
            : 'Acierta espadazos para acumular';
    const impetusBar = element<HTMLProgressElement>('impetus-time');
    impetusBar.hidden = mage || priest;
    impetusBar.max = passiveTimeout;
    impetusBar.value = combat.impetusRemaining;
    impetusBar.setAttribute('aria-label', `Tiempo de ${definition.passive.name}`);
    stackPips.forEach((pip, index) => {
      pip.hidden = (mage || priest || archer) && index >= (archer ? 3 : arcaneCharges);
      pip.classList.toggle('filled', index < combat.impetusStacks);
    });

    element('whirlwind-text').textContent = windLabel;
    const skillCooldown = priest
      ? abilityData('priest:cataclysm').cooldown
      : mage
        ? MAGE_KIT.cataclysm.cooldown
        : archer
          ? ARCHER_KIT.rain.cooldown
          : WHIRLWIND.cooldown;
    element<HTMLProgressElement>('whirlwind-time').value = combat.whirlwind
      ? 1 - combat.whirlwind.age / combat.whirlwind.duration
      : 1 - combat.whirlwindCooldown / skillCooldown;
    element('whirlwind-row').classList.toggle('skill-active', !!combat.whirlwind);

    const barrier = kitState.barrier,
      detail = element('element-detail');
    detail.hidden = !priest && progress.element !== 'earth' && progress.element !== 'air';
    detail.textContent = priest
      ? barrier
        ? `Amparo: ${Math.ceil(barrier.amount)} puntos · ${barrier.remaining.toFixed(1)} s`
        : `Amparo: ${kitState.barrierCooldown ? `${kitState.barrierCooldown.toFixed(1)} s` : 'listo'} · ${progress.element === 'earth' ? 'Quebranto +15 %' : 'Empapado ralentiza'}`
      : progress.element === 'earth'
        ? archer
          ? `Pedernal: ignora ${Math.round(arrowArmorIgnore(combat.loadout) * 100)} % de armadura · Quebranto +15 %`
          : barrier
            ? `Coraza: ${Math.ceil(barrier.amount)} puntos · ${Math.max(0, barrier.remaining).toFixed(1)} s`
            : `Coraza: ${(kitState.barrierCooldown ?? 0) > 0 ? `${kitState.barrierCooldown!.toFixed(1)} s` : mage ? 'al lanzar el cuarto hechizo' : 'al acertar con espada'} · Quebranto +15 %`
        : mage
          ? `Aire: alcance ${mageRange(combat.loadout)} m · empuje y vórtice`
          : archer
            ? `Aire: alcance ${archerRange(combat.loadout)} m · flechas rápidas y penetrantes`
            : 'Aire: tajos más largos · empuje y atracción';
  }

  /** Objective, boss panel, off-screen threats and low-health warning. */
  function updateSituation() {
    const { run, body, state, camera, definition } = ctx,
      combat = run.combat;
    const inGame = !['loading', 'ready', 'error', 'results'].includes(state.phase);
    const banner = element('encounter-banner');
    banner.hidden = !inGame;
    banner.textContent = run.objective;
    banner.dataset.stage = run.stoneHeart?.phase ?? run.incursion?.kind ?? run.phase;
    const boss = run.boss;
    const elite = run.elite;
    const hunter = run.hunter;
    const closer =
      elite &&
      hunter &&
      Math.hypot(hunter.x - body.x, hunter.z - body.z) < Math.hypot(elite.x - body.x, elite.z - body.z)
        ? hunter
        : (elite ?? hunter);
    const major = boss && !boss.dead ? boss : closer;
    const majorName = major && (run.stoneHeart ? STONE_HEART_CAPTAIN : ENEMIES[major.kind].name);
    element('place').textContent = run.stoneHeart ? stoneHeartRegion(body) : regionAt(body);
    const [core] = run.progression.drops
      .filter(drop => drop.core)
      .sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z));
    const heldPost = run.capture.pressure ? run.capture.point : undefined;
    const missionTarget = run.stoneHeart?.destination(combat, body);
    const destination = missionTarget ?? core ?? major ?? heldPost ?? { x: 4, z: -18 };
    const goal =
      missionTarget?.name ??
      (core ? 'Núcleo' : majorName ? majorName : heldPost ? 'Puesto disputado' : 'Puerta de la fortaleza');
    element('wayfinder').textContent =
      `${goal} · ${Math.round(Math.hypot(destination.x - body.x, destination.z - body.z))} m · ${bearingWord(ctx.bearingTo(destination))}`;
    element('boss-panel').hidden = !inGame || !major;
    if (major) {
      const action = major.attack?.action ?? 'melee';
      const cue = major.kind === 'hunter' ? HUNTER_ATTACK_CUES[action] : undefined;
      const timing = actionStats(major.kind, action);
      const recovery = major.kind === 'hunter' ? timing.windup + timing.active : Infinity;
      element('boss-name').textContent =
        `${majorName}${major.kind === 'boss' && major.hp <= major.maxHp * BOSS_FURY.healthFraction ? ' · Furia' : ''}`;
      element<HTMLProgressElement>('boss-health').max = major.maxHp;
      element<HTMLProgressElement>('boss-health').value = major.hp;
      element('boss-life').textContent = `${Math.ceil(major.hp)} / ${major.maxHp}`;
      const actionLabel = element('boss-action');
      actionLabel.dataset.castellanPhase =
        major.kind === 'boss' && major.spawnRemaining <= 0 ? castellanAttackPhase(major.attack) : '';
      actionLabel.textContent =
        major.spawnRemaining > 0
          ? major.kind === 'boss' && run.bossEntry === 'gate'
            ? 'Ante el rastrillo…'
            : 'Se aproxima…'
          : major.kind === 'boss'
            ? castellanAttackLabel(major.attack)
            : major.attack
              ? major.attack.age >= recovery
                ? 'Recuperándose · aprovecha para atacar'
                : cue
                  ? `${cue.name} · ${cue.instruction}`
                  : MAJOR_ACTIONS[action]
              : 'Reposicionándose';
    }

    let warning = '';
    const offscreen = (point: Point) => {
      projected.set(point.x, 1, point.z).project(camera.camera);
      return projected.z > 1 || projected.z < -1
        ? 'behind'
        : Math.abs(projected.x) > 0.95 || Math.abs(projected.y) > 0.95
          ? projected.x < 0
            ? 'left'
            : 'right'
          : '';
    };
    const attackers: Point[] = [],
      shots: Point[] = [];
    if (state.active)
      for (const enemy of combat.enemies) {
        if (enemy.dead || !enemy.attack || isGroundAttack(enemy.attack.action)) continue;
        const action = actionStats(enemy.kind, enemy.attack.action);
        if (
          enemy.attack.age >= action.windup ||
          Math.hypot(enemy.x - body.x, enemy.z - body.z) > Math.max(4, action.range + 3)
        )
          continue;
        const side = offscreen(enemy);
        if (!side) continue;
        warning ||=
          side === 'behind'
            ? '¡Ataque a tu espalda!'
            : side === 'left'
              ? '¡Ataque por la izquierda!'
              : '¡Ataque por la derecha!';
        if (enemy !== major && attackers.push(enemy) === 3) break;
      }
    if (state.active)
      for (const p of combat.projectiles.items) {
        if (!incomingProjectile(p, body, run.movementSolids, definition.movement.radius) || !offscreen(p)) continue;
        warning ||= '¡Proyectil fuera de vista! Muévete de lado';
        if (shots.push(p) === 2) break;
      }
    const majorAway = state.active && major && !major.dead && offscreen(major) ? major : undefined;
    placeMarker(
      0,
      majorAway?.attack ? 'attack' : 'major',
      majorAway,
      majorAway ? `${Math.round(Math.hypot(majorAway.x - body.x, majorAway.z - body.z))} m` : '',
    );
    for (let i = 0; i < 3; i++) placeMarker(1 + i, 'attack', attackers[i]);
    for (let i = 0; i < 2; i++) placeMarker(4 + i, 'shot', shots[i]);
    placeMarker(6, 'goal', state.active && core && offscreen(core) ? core : undefined, 'Núcleo');
    const low = state.active && combat.hp > 0 && combat.hp / combat.maxHp <= 0.3;
    element('combat-hud').classList.toggle('low-health', low);
    const threat = element('threat');
    threat.dataset.kind = warning ? 'attack' : 'health';
    threat.hidden = !warning && !low;
    threat.textContent = warning || (low ? 'Vida baja · busca un suministro o una fuente' : '');
    banner.hidden = !inGame || !!warning || low;
    return !!warning || low;
  }

  function updateExploration() {
    const { run, body, state } = ctx,
      exploration = run.exploration,
      combat = run.combat;
    element('exploration-hud').hidden = !state.active;
    element('coin-count').textContent = String(exploration.coins);
    const destinations = exploration.destinations(body);
    const list = element('nearby-objects');
    if (state.active) radar.draw();
    const descriptions = destinations.map(object => {
      const status =
        object.status === 'closed' ? '×' : object.status === 'used' ? '✓' : bearingArrow(ctx.bearingTo(object));
      return `${status} ${exploration.label(object)} · ${Math.round(Math.hypot(object.x - body.x, object.z - body.z))} m`;
    });
    // Only replace DOM when displayed names/distances/bearings actually change.
    const listStamp = descriptions.join('|');
    if (list.dataset.stamp !== listStamp) {
      list.dataset.stamp = listStamp;
      list.replaceChildren(
        ...descriptions.map((text, i) => {
          const line = document.createElement('li');
          line.textContent = text;
          line.dataset.kind = destinations[i].kind;
          return line;
        }),
      );
    }
    const explorationHelp = element('exploration-help');
    explorationHelp.hidden = !!destinations.length;
    const hint = run.stoneHeart
      ? 'La armería está al oeste del patio.'
      : 'Explora para descubrir altares, recompensas y puestos de captura.';
    if (explorationHelp.textContent !== hint) explorationHelp.textContent = hint;
    const focus = run.focus(body);
    element('interaction-prompt').hidden = !state.active || !focus;
    if (focus?.kind === 'beacon') {
      element('interaction-description').textContent = 'Salón asegurado · prende la señal';
      element<HTMLButtonElement>('interact').disabled = false;
      element('interaction-verb').textContent = 'Encender almenara';
    } else if (focus?.kind === 'shrine') {
      element('interaction-description').textContent = 'Santuario del salón · desbloquea al Sacerdote';
      element<HTMLButtonElement>('interact').disabled = false;
      element('interaction-verb').textContent = 'Consagrar santuario';
    } else if (focus?.kind === 'altar') {
      const labels = run.altarRelics.map(id => RELICS[id].name);
      const affinity = !!run.progression.element;
      element('interaction-description').textContent =
        focus.status === 'used'
          ? exploration.label(focus)
          : !affinity
            ? 'Altar · elige primero tu afinidad principal'
            : labels.length
              ? `Altar · ${labels.join(' o ')} · si renuncias, ${focus.amount} monedas`
              : run.progression.relics.length === RELIC_SLOTS
                ? `Altar · espacios llenos · ${focus.amount} monedas`
                : `Altar · reliquias afines ya equipadas · ${focus.amount} monedas`;
      element<HTMLButtonElement>('interact').disabled = focus.status !== 'available' || !affinity;
      element('interaction-verb').textContent = 'Abrir los sellos';
    } else if (focus) {
      const full = focus.kind === 'fountain' && combat.hp >= combat.maxHp;
      element('interaction-description').textContent =
        focus.status === 'used'
          ? exploration.label(focus)
          : focus.kind === 'shop'
            ? 'Mercader · comprar pausa la expedición'
            : focus.kind === 'chest'
              ? `Cofre · ${focus.amount} monedas`
              : full
                ? 'Vida completa · conserva sus usos'
                : `Fuente · +${focus.amount} vida · ${focus.uses} usos`;
      element<HTMLButtonElement>('interact').disabled = focus.status === 'used' || full;
      element('interaction-verb').textContent =
        focus.kind === 'shop' ? 'Ver mercancías' : focus.kind === 'chest' ? 'Abrir cofre' : 'Beber';
    }
    const capture = run.capture,
      profile = capture.profile,
      point = capture.point;
    element('capture-panel').hidden =
      !point?.discovered || Math.hypot(point.x - body.x, point.z - body.z) > profile.radius + 10;
    element('capture-title').textContent =
      capture.state === 'completed'
        ? `Puesto asegurado · +${profile.reward} monedas`
        : capture.state === 'closed'
          ? 'Captura cerrada'
          : capture.state === 'warning'
            ? `La captura comienza en ${Math.ceil(capture.warningRemaining)} s`
            : profile.name;
    element<HTMLProgressElement>('capture-progress').max = profile.duration;
    element<HTMLProgressElement>('capture-progress').value = capture.progress;
    element('capture-description').textContent =
      capture.state === 'completed'
        ? 'Recompensa obtenida'
        : capture.state === 'closed'
          ? 'La llegada del Castellano cierra este objetivo.'
          : capture.state === 'idle'
            ? `${profile.risk} · ${profile.duration} s · ${profile.reward} monedas y elección de reliquia`
            : capture.inside
              ? `${capture.progress.toFixed(1)} / ${profile.duration} s · ${profile.risk.toLowerCase()}`
              : 'Fuera del círculo · avance conservado';
    const loot = element('loot-feedback');
    loot.hidden = !state.active || exploration.noticeRemaining <= 0;
    if (loot.textContent !== exploration.notice) loot.textContent = exploration.notice;
    return focus;
  }

  function update() {
    updateHeroPanel();
    const alarmed = updateSituation();
    if (ctx.state.active) announcer.check();
    tutorial.update(updateExploration());
    if (alarmed) element('loot-feedback').hidden = true;
  }

  return {
    update,
    priestUnlocked: announcer.priestUnlocked,
    /** Throttle for the frame loop: true when the HUD should refresh this frame. */
    due: (dt: number) => cadence.due(dt),
    /** Brief arc towards whoever just landed a melee blow; projectiles keep only the full-screen flash. */
    showHitDirection(attacker: Point) {
      const arc = element('hit-direction');
      arc.style.setProperty('--angle', `${(-ctx.bearingTo(attacker)).toFixed(3)}rad`);
      for (const animation of arc.getAnimations()) animation.cancel();
      arc.animate(ctx.quiet() ? [{ opacity: 0.45 }, { opacity: 0.45 }] : [{ opacity: 0.95 }, { opacity: 0 }], {
        duration: 700,
        easing: 'ease-in',
      });
    },
    hideMarkers() {
      for (const marker of edgeMarkers) marker.item.hidden = true;
    },
    /** Pulses the level badge once after a level-up has been resolved. */
    celebrateLevel() {
      const level = ctx.run.progression.level;
      if (level === shownLevel) return;
      shownLevel = level;
      if (!ctx.quiet())
        element('level-text').animate(
          [{ transform: 'scale(1.45)', boxShadow: '0 0 20px #ecd599', background: '#5b4a22' }, {}],
          { duration: 700, easing: 'ease-out' },
        );
    },
    /** Forget everything shown for the previous expedition. */
    reset() {
      stamp = '';
      shownHp = ctx.run.combat.hp;
      shownEssence = 0;
      shownLevel = 1;
      announcer.reset();
    },
  };
}
