type Region = 'exterior' | 'stone-heart';
type Track = 'vigilia' | 'viento' | 'claustro' | 'boveda' | 'asedio';

const REGIONS: Record<Region, readonly [Track, Track]> = {
  exterior: ['vigilia', 'viento'],
  'stone-heart': ['claustro', 'boveda'],
};

type Loop = { source: AudioBufferSourceNode; level: GainNode };
type ActiveSoundscape = {
  region: Region;
  context: AudioContext;
  bus?: GainNode;
  loops: (Loop | undefined)[];
  started?: number;
};

export class Soundscape {
  private region: Region = 'exterior';
  private pressure = false;
  private clock = 0;
  private active?: ActiveSoundscape;
  private buffers = new Map<Track, Promise<AudioBuffer | undefined>>();

  setRegion(region: Region) {
    if (region === this.region) return;
    this.silence();
    this.region = region;
    this.clock = 0;
  }

  setPressure(pressure: boolean) {
    if (pressure === this.pressure) return;
    this.pressure = pressure;
    const active = this.active;
    active?.loops[2]?.level.gain.setTargetAtTime(pressure ? 0.42 : 0, active.context.currentTime, 0.16);
  }

  private load(context: AudioContext, track: Track) {
    const cached = this.buffers.get(track);
    if (cached) return cached;
    const base = import.meta.env.BASE_URL;
    const result = fetch(base + 'assets/audio/' + track + '.mp3')
      .then(response => {
        if (!response.ok) throw new Error('Pista no disponible');
        return response.arrayBuffer();
      })
      .then(data => context.decodeAudioData(data))
      .catch(() => undefined);
    this.buffers.set(track, result);
    return result;
  }

  start(context: AudioContext, master: GainNode) {
    if (this.active || typeof context.createBufferSource !== 'function') return;
    const active: ActiveSoundscape = { region: this.region, context, loops: [] };
    this.active = active;
    const tracks = [...REGIONS[active.region], 'asedio'] as const;
    void Promise.all(tracks.map(track => this.load(context, track))).then(buffers => {
      if (this.active !== active || context.state !== 'running') return;
      const bus = context.createGain();
      bus.gain.value = 1;
      bus.connect(master);
      active.bus = bus;
      active.started = context.currentTime + 0.025;
      active.loops = buffers.map((buffer, index) => {
        if (!buffer) return undefined;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const level = context.createGain();
        const target = index === 0 ? 0.46 : index === 1 ? 0.7 : this.pressure ? 0.42 : 0;
        level.gain.value = 0;
        level.gain.setTargetAtTime(target, active.started!, 0.14);
        source.connect(level);
        level.connect(bus);
        source.start(active.started!, this.clock % buffer.duration);
        return { source, level };
      });
    });
  }

  duck() {
    const active = this.active;
    if (!active?.bus) return;
    const time = active.context.currentTime;
    active.bus.gain.cancelScheduledValues(time);
    active.bus.gain.setTargetAtTime(0.42, time, 0.027);
    active.bus.gain.setTargetAtTime(1, time + 0.34, 0.17);
  }

  silence() {
    const active = this.active;
    this.active = undefined;
    if (!active) return;
    const time = active.context.currentTime;
    if (active.started !== undefined) this.clock += Math.max(0, time - active.started);
    active.bus?.gain.cancelScheduledValues(time);
    active.bus?.gain.setTargetAtTime(0, time, 0.004);
    for (const loop of active.loops) {
      if (!loop) continue;
      const { source, level } = loop;
      source.onended = () => {
        source.disconnect();
        level.disconnect();
      };
      source.stop(time + 0.025);
    }
    const bus = active.bus;
    if (bus) setTimeout(() => bus.disconnect(), 50);
  }

  reset() {
    this.silence();
    this.clock = 0;
    this.pressure = false;
  }
}
