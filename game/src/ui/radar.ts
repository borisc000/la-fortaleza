import { STONE_HEART_BEACON } from '../content/stone-heart.ts';
import type { Point } from '../domain/movement.ts';
import { projectRadarOffset } from '../app/guidance.ts';
import type { UiContext } from './context.ts';

const RADAR_RANGE = 32;
const RADAR_COLORS: Record<string, string> = {
  shop: '#ecd599',
  chest: '#e0a050',
  fountain: '#7fc8e8',
  capture: '#a8d890',
  altar: '#d5b2ea',
};
type Shape = 'dot' | 'square' | 'ring' | 'diamond';

/** Hero-centred radar, camera forward at the top. Reads positions only; nothing here feeds back into the run. */
export function createRadar(radar: HTMLCanvasElement, ctx: UiContext) {
  const g = radar.getContext('2d');
  const point = { x: 0, y: 0, pinned: false };
  function draw() {
    if (!g) return;
    const { body, camera, run } = ctx,
      combat = run.combat;
    const size = radar.clientWidth || 150,
      ratio = Math.min(devicePixelRatio, 2),
      half = size / 2,
      reach = half - 9;
    if (radar.width !== Math.round(size * ratio)) radar.width = radar.height = Math.round(size * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, size, size);
    g.strokeStyle = '#c5ced838';
    g.lineWidth = 1;
    for (const ring of [0.5, 1]) {
      g.beginPath();
      g.arc(half, half, reach * ring, 0, Math.PI * 2);
      g.stroke();
    }
    const cosYaw = Math.cos(camera.yaw),
      sinYaw = Math.sin(camera.yaw);
    const at = (target: Point) => {
      projectRadarOffset(target.x - body.x, target.z - body.z, cosYaw, sinYaw, RADAR_RANGE, point);
      point.x = half + point.x * reach;
      point.y = half + point.y * reach;
      return point;
    };
    const mark = (target: Point, color: string, shape: Shape, r: number, dim = false) => {
      const p = at(target);
      g.globalAlpha = dim ? 0.35 : 1;
      g.fillStyle = g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      if (shape === 'square') g.rect(p.x - r, p.y - r, r * 2, r * 2);
      else if (shape === 'diamond') {
        g.moveTo(p.x, p.y - r);
        g.lineTo(p.x + r, p.y);
        g.lineTo(p.x, p.y + r);
        g.lineTo(p.x - r, p.y);
        g.closePath();
      } else g.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (shape === 'ring') g.stroke();
      else g.fill();
      g.globalAlpha = 1;
    };
    g.fillStyle = '#d8634fd9';
    for (const enemy of combat.enemies) {
      if (enemy.dead || enemy.kind === 'elite' || enemy.kind === 'boss' || enemy.kind === 'hunter') continue;
      const p = at(enemy);
      if (!p.pinned) g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    for (const object of run.exploration.objects) {
      if (!object.discovered || !Object.hasOwn(RADAR_COLORS, object.kind)) continue;
      const shape: Shape =
        object.kind === 'shop' || object.kind === 'altar'
          ? 'diamond'
          : object.kind === 'chest'
            ? 'square'
            : object.kind === 'capture'
              ? 'ring'
              : 'dot';
      mark(
        object,
        RADAR_COLORS[object.kind],
        shape,
        object.kind === 'capture' ? 6 : object.kind === 'shop' ? 5 : 3.5,
        object.status !== 'available',
      );
    }
    const core = run.progression.drops.find(drop => drop.core);
    if (core) {
      mark(core, '#fff0b8', 'dot', 3.5);
      mark(core, '#fff0b8', 'ring', 7);
    }
    const major = run.boss && !run.boss.dead ? run.boss : run.elite;
    if (major && !major.dead) mark(major, '#ff5a3c', 'diamond', 6.5);
    if (run.hunter) mark(run.hunter, '#eca076', 'diamond', 5);
    if (run.stoneHeart?.phase === 'signal') mark(STONE_HEART_BEACON, '#ffd68a', 'ring', 6.5);
    g.fillStyle = '#f1f4f7';
    g.beginPath();
    g.moveTo(half, half - 6);
    g.lineTo(half + 4.5, half + 5);
    g.lineTo(half, half + 2.5);
    g.lineTo(half - 4.5, half + 5);
    g.closePath();
    g.fill();
  }
  return { draw };
}
