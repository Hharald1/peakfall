// Procedural placeholder audio with the Web Audio API: wind, carve scrape, pop, thump, crash.
// iOS: the context starts suspended and must be resumed from a user gesture.

import { tuning } from '../config/tuning';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private scrapeGain!: GainNode;
  private scrapeFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private paused = false; // the game is paused or hidden
  private off = false; // the player turned the sound off
  private get muted(): boolean {
    return this.paused || this.off;
  }

  /** Call from a touch/click handler. Safe to call many times. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.build();
    }
    if (this.ctx.state !== 'running' && !this.muted) void this.ctx.resume();
  }

  private build(): void {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = tuning.audio.master;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const loop = (filter: BiquadFilterNode, gain: GainNode) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
    };
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loop(this.windFilter, this.windGain);

    this.scrapeFilter = ctx.createBiquadFilter();
    this.scrapeFilter.type = 'highpass';
    this.scrapeFilter.frequency.value = 2200;
    this.scrapeGain = ctx.createGain();
    this.scrapeGain.gain.value = 0;
    loop(this.scrapeFilter, this.scrapeGain);
  }

  /** Silence while the game is paused or hidden. */
  setMuted(muted: boolean): void {
    this.paused = muted;
    this.apply();
  }

  /** The player's sound switch (stays off until they turn it on again). */
  setEnabled(on: boolean): void {
    this.off = !on;
    this.apply();
  }

  private apply(): void {
    if (!this.ctx) return;
    if (this.muted) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Continuous sounds. speed in m/s, carve 0..1, onGround, icy. */
  update(speed: number, carve: number, onGround: boolean, icy: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const s = Math.min(1, speed / 40);
    this.windGain.gain.setTargetAtTime(tuning.audio.wind * s * s, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(300 + 1400 * s, t, 0.2);
    const scrape = onGround ? Math.min(1, carve) * (icy ? 1.4 : 0.8) * Math.min(1, speed / 8) : 0;
    this.scrapeGain.gain.setTargetAtTime(tuning.audio.scrape * scrape, t, 0.05);
    this.scrapeFilter.frequency.setTargetAtTime(icy ? 3500 : 1800, t, 0.1);
    this.master.gain.setTargetAtTime(tuning.audio.master, t, 0.1);
  }

  private tone(freq0: number, freq1: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq0, t);
    o.frequency.exponentialRampToValueAtTime(freq1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noiseHit(dur: number, vol: number, freq: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  pop(strength: number): void {
    this.tone(260 + strength * 80, 520 + strength * 120, 0.12, 0.35, 'triangle');
  }

  thump(impact: number): void {
    const v = Math.min(1, 0.25 + impact / 14);
    this.tone(120, 45, 0.25, 0.6 * v);
    this.noiseHit(0.25, 0.4 * v, 900);
  }

  crash(): void {
    this.noiseHit(0.7, 0.8, 1400);
    this.tone(90, 40, 0.5, 0.5);
  }

  /** Wings snap open. */
  deploy(): void {
    this.noiseHit(0.35, 0.9, 2600);
    this.tone(180, 70, 0.3, 0.5, 'sawtooth');
  }

  /** Proximity whoosh when you get closer to the mountain. */
  whoosh(strength: number): void {
    this.noiseHit(0.4, 0.25 + 0.35 * strength, 1200 + 1800 * strength);
  }

  /** Ground warning beep. */
  beep(): void {
    this.tone(1320, 1320, 0.08, 0.28, 'square');
  }

  flare(): void {
    this.tone(220, 660, 0.35, 0.3, 'triangle');
    this.noiseHit(0.4, 0.4, 3000);
  }

  perfect(): void {
    this.tone(523, 1046, 0.25, 0.3, 'triangle');
    window.setTimeout(() => this.tone(659, 1318, 0.3, 0.3, 'triangle'), 90);
    window.setTimeout(() => this.tone(784, 1568, 0.4, 0.3, 'triangle'), 180);
  }

  /** Rising tick: one step higher for every trick in the combo. */
  tick(count: number): void {
    const f = 520 * Math.pow(2, Math.min(count - 1, 18) / 12);
    this.tone(f, f * 1.01, 0.12, 0.22, 'triangle');
  }

  /** Bank: a bright major chord. */
  bank(): void {
    for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      window.setTimeout(() => this.tone(f, f, 0.5, 0.18, 'triangle'), i * 40);
    }
  }

  /** Rebound at the edge change: a soft snap and a short whoosh of snow. */
  rebound(strength: number): void {
    this.noiseHit(0.22, 0.12 + 0.18 * strength, 2600);
    this.tone(140, 260, 0.16, 0.08 + 0.1 * strength, 'triangle');
  }

  lose(): void {
    this.tone(300, 70, 0.45, 0.35, 'sawtooth');
    this.noiseHit(0.3, 0.5, 700);
  }

  start(): void {
    this.tone(440, 880, 0.18, 0.25, 'triangle');
  }
}
