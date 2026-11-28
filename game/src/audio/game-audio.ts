import type { CombatEvent } from '../domain/combat.ts';
import type { Run } from '../domain/run.ts';
import type { Point } from '../domain/movement.ts';
import { WARRIOR } from '../content/classes/warrior.ts';
import { Soundscape } from './soundscape.ts';

export type Cue =
  | 'hit'
  | 'hurt'
  | 'whirlwind'
  | 'coin'
  | 'heal'
  | 'upgrade'
  | 'purchase'
  | 'warning'
  | 'danger'
  | 'castellan'
  | 'mastery'
  | 'flame'
  | 'splash'
  | 'capture'
  | 'secured'
  | 'low'
  | 'victory'
  | 'defeat'
  | 'spell'
  | 'cataclysm'
  | 'arrow'
  | 'rain'
  | 'stone'
  | 'gust'
  | 'tick'
  | 'select'
  | 'menu';
type Tone = { notes: number[]; duration: number; gain: number; type: OscillatorType; cooldown: number };
const TONES: Record<Cue, Tone> = {
  // Interface: deliberately quieter and shorter than anything in the world.
  tick: { notes: [1250], duration: 0.03, gain: 0.035, type: 'sine', cooldown: 0.04 },
  select: { notes: [520, 780], duration: 0.09, gain: 0.09, type: 'triangle', cooldown: 0.08 },
  menu: { notes: [330, 247], duration: 0.16, gain: 0.1, type: 'sine', cooldown: 0.2 },
  stone: { notes: [90, 60], duration: 0.2, gain: 0.2, type: 'triangle', cooldown: 0.35 },
  gust: { notes: [380, 640, 300], duration: 0.18, gain: 0.1, type: 'sine', cooldown: 0.4 },
  arrow: { notes: [900, 220], duration: 0.09, gain: 0.1, type: 'triangle', cooldown: 0.15 },
  rain: { notes: [450, 300, 200], duration: 0.4, gain: 0.18, type: 'triangle', cooldown: 1 },
  spell: { notes: [620, 410], duration: 0.14, gain: 0.12, type: 'sine', cooldown: 0.25 },
  cataclysm: { notes: [130, 196, 294], duration: 0.5, gain: 0.2, type: 'triangle', cooldown: 1 },
  hit: { notes: [180, 90], duration: 0.08, gain: 0.16, type: 'triangle', cooldown: 0.13 },
  hurt: { notes: [105, 55], duration: 0.18, gain: 0.32, type: 'triangle', cooldown: 0.3 },
  whirlwind: { notes: [120, 240, 160], duration: 0.3, gain: 0.2, type: 'sine', cooldown: 1 },
  coin: { notes: [740, 990], duration: 0.1, gain: 0.09, type: 'sine', cooldown: 0.3 },
  heal: { notes: [330, 440, 550], duration: 0.3, gain: 0.16, type: 'sine', cooldown: 0.4 },
  upgrade: { notes: [294, 440, 587], duration: 0.45, gain: 0.21, type: 'triangle', cooldown: 0.3 },
  purchase: { notes: [440, 660], duration: 0.18, gain: 0.15, type: 'sine', cooldown: 0.15 },
  warning: { notes: [110, 147, 110], duration: 0.6, gain: 0.26, type: 'triangle', cooldown: 1 },
  danger: { notes: [392, 294], duration: 0.27, gain: 0.16, type: 'sine', cooldown: 0.95 },
  castellan: { notes: [73, 110, 98, 65], duration: 1.1, gain: 0.3, type: 'triangle', cooldown: 1 },
  mastery: { notes: [196, 294, 392, 587], duration: 0.85, gain: 0.26, type: 'triangle', cooldown: 1 },
  flame: { notes: [120, 290, 80], duration: 0.23, gain: 0.115, type: 'triangle', cooldown: 0.45 },
  splash: { notes: [750, 1050, 620], duration: 0.16, gain: 0.11, type: 'sine', cooldown: 0.45 },
  capture: { notes: [196, 147], duration: 0.3, gain: 0.18, type: 'triangle', cooldown: 1 },
  secured: { notes: [262, 330, 392, 523], duration: 0.55, gain: 0.2, type: 'triangle', cooldown: 1 },
  low: { notes: [82, 65, 82], duration: 0.5, gain: 0.26, type: 'sine', cooldown: 5 },
  victory: { notes: [262, 330, 392, 523], duration: 0.8, gain: 0.24, type: 'triangle', cooldown: 1 },
  defeat: { notes: [196, 147, 98], duration: 0.7, gain: 0.22, type: 'triangle', cooldown: 1 },
};

const PRIORITY = new Set<Cue>(['low', 'warning', 'danger', 'castellan', 'mastery', 'victory', 'defeat']);
type Voice = { envelope: GainNode; priority: boolean };

/** Original score and short procedural cues. The browser context requires a gesture. */
export class GameAudio {
  enabled = true;
  volume = 0.25;
  private playing = false;
  private disposed = false;
  private context?: AudioContext;
  private master?: GainNode;
  private limiter?: DynamicsCompressorNode;
  private sfx?: GainNode;
  private interface?: GainNode;
  private soundscape = new Soundscape();
  private voices = new Map<OscillatorNode, Voice>();
  private last = new Map<Cue, number>();
  private factory: () => AudioContext;
  constructor(factory: () => AudioContext = () => new AudioContext()) {
    this.factory = factory;
  }
  async unlock() {
    if (this.disposed || !this.enabled) return;
    try {
      if (!this.context) {
        this.context = this.factory();
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        this.limiter = this.context.createDynamicsCompressor?.();
        if (this.limiter) {
          this.limiter.threshold.value = -8;
          this.limiter.knee.value = 5;
          this.limiter.ratio.value = 12;
          this.limiter.attack.value = 0.003;
          this.limiter.release.value = 0.13;
          this.master.connect(this.limiter);
          this.limiter.connect(this.context.destination);
        } else this.master.connect(this.context.destination);
        this.sfx = this.context.createGain();
        this.sfx.gain.value = 0.82;
        this.sfx.connect(this.master);
        this.interface = this.context.createGain();
        this.interface.gain.value = 0.72;
        this.interface.connect(this.master);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      this.syncSoundscape();
    } catch {
      /* Audio is optional; rejected activation must not stop the game. */
    }
  }
  setPlaying(value: boolean) {
    this.playing = value;
    if (!value) this.silence();
    else this.syncSoundscape();
  }
  setEnabled(value: boolean) {
    this.enabled = value;
    if (!value) this.silence();
    else this.syncSoundscape();
  }
  setVolume(value: number) {
    this.volume = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.25;
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.02);
    if (!this.volume) this.silence();
    else this.syncSoundscape();
  }
  setSoundscape(region: 'exterior' | 'stone-heart', pressure: boolean) {
    this.soundscape.setRegion(region);
    this.soundscape.setPressure(pressure);
    this.syncSoundscape();
  }
  private syncSoundscape() {
    if (this.playing && this.enabled && this.volume > 0 && this.context?.state === 'running' && this.master)
      this.soundscape.start(this.context, this.master);
  }
  cue(id: Cue, menu = false) {
    const ctx = this.context,
      tone = TONES[id],
      channel = menu ? this.interface : this.sfx;
    if (
      this.disposed ||
      !this.enabled ||
      this.volume <= 0 ||
      !ctx ||
      !channel ||
      ctx.state !== 'running' ||
      (!this.playing && !menu)
    )
      return;
    if (ctx.currentTime - (this.last.get(id) ?? -Infinity) < tone.cooldown) return;
    const priority = PRIORITY.has(id);
    if (this.voices.size >= 8) {
      if (!priority) return;
      const expendable = [...this.voices].find(([, voice]) => !voice.priority);
      if (!expendable) return;
      this.stopVoice(...expendable);
    }
    this.last.set(id, ctx.currentTime);
    if (priority) this.soundscape.duck();
    const osc = ctx.createOscillator(),
      envelope = ctx.createGain(),
      start = ctx.currentTime;
    osc.type = tone.type;
    const pitch = priority || menu ? 1 : 0.975 + Math.random() * 0.05;
    tone.notes.forEach((note, index) =>
      osc.frequency.setValueAtTime(note * pitch, start + (index * tone.duration) / tone.notes.length),
    );
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(tone.gain, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
    osc.connect(envelope);
    envelope.connect(channel);
    this.voices.set(osc, { envelope, priority });
    osc.onended = () => {
      osc.disconnect();
      envelope.disconnect();
      this.voices.delete(osc);
    };
    osc.start(start);
    osc.stop(start + tone.duration + 0.01);
  }
  private stopVoice(osc: OscillatorNode, { envelope }: Voice) {
    osc.onended = null;
    try {
      osc.stop();
    } catch {
      /* Already stopped. */
    }
    osc.disconnect();
    envelope.disconnect();
    this.voices.delete(osc);
  }
  silence() {
    for (const [osc, voice] of this.voices) this.stopVoice(osc, voice);
    this.soundscape.silence();
  }
  reset() {
    this.silence();
    this.last.clear();
    this.soundscape.reset();
  }
  dispose() {
    this.disposed = true;
    this.silence();
    this.sfx?.disconnect();
    this.interface?.disconnect();
    this.master?.disconnect();
    this.limiter?.disconnect();
    void this.context?.close().catch(() => {});
  }
}

/** Read simulation changes, never derive game rules from audio playback. */
export class AudioFeedback {
  private coins = 0;
  private hp: number;
  constructor(initialHp: number = WARRIOR.stats.hp) {
    this.hp = initialHp;
  }
  private low = false;
  private capture = 'idle';
  private elite = false;
  private boss = false;
  update(run: Run, events: readonly CombatEvent[], play: (cue: Cue) => void, hero?: Point) {
    const nowLow = run.combat.hp > 0 && run.combat.hp / run.combat.maxHp <= 0.3;
    if (nowLow && !this.low) play('low');
    if (events.some(e => e.type === 'hit' && e.target === 0)) play('hurt');
    else if (events.some(e => e.type === 'hit' && e.target > 0 && e.source === 'basic')) play('hit');
    if (events.some(e => e.type === 'stone-guard' || e.type === 'guard-block' || e.type === 'quake')) play('stone');
    if (events.some(e => e.type === 'gust')) play('gust');
    if (events.some(e => e.type === 'explosion')) play('flame');
    if (events.some(e => e.type === 'splash')) play('splash');
    if (events.some(e => e.type === 'whirlwind-start')) play('whirlwind');
    if (events.some(e => e.type === 'arrow-shot')) play('arrow');
    if (events.some(e => e.type === 'rain-start')) play('rain');
    if (events.some(e => e.type === 'spell-cast')) play('spell');
    if (events.some(e => e.type === 'cataclysm-start')) play('cataclysm');
    if (run.capture.state !== this.capture && run.capture.state === 'completed') play('secured');
    else if (run.exploration.coins > this.coins) play('coin');
    if (run.capture.state === 'warning' && this.capture === 'idle') play('capture');
    if (run.combat.hp > this.hp) play('heal');
    if (run.bossSpawned && !this.boss) play('castellan');
    else if (run.eliteSpawned && !this.elite) play('warning');
    if (
      hero &&
      run.combat.enemies.some(enemy => {
        const attack = enemy.attack;
        return (
          !enemy.dead &&
          attack &&
          attack.age < 0.035 &&
          (enemy.kind === 'caster' || enemy.kind === 'charger' || enemy.kind === 'boss') &&
          (hero.x - enemy.x) ** 2 + (hero.z - enemy.z) ** 2 <= 16 ** 2
        );
      })
    )
      play('danger');
    this.coins = run.exploration.coins;
    this.hp = run.combat.hp;
    this.low = nowLow;
    this.capture = run.capture.state;
    this.elite = run.eliteSpawned;
    this.boss = run.bossSpawned;
  }
}
