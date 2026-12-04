import type { ChannelId } from '../types/broadcast';

class RayTVSoundEngine {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.getContext();
  }

  public playButtonClick(enabled: boolean, volume = 0.7): void {
    if (!enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.032);

    gain.gain.setValueAtTime(0.08 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  public playChannelStatic(enabled: boolean, volume = 0.7): void {
    if (!enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const duration = 0.18;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.65;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 * volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
  }

  public playPowerToggle(on: boolean, enabled: boolean, volume = 0.7): void {
    if (!enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (on) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11 * volume, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.24);
      gain.gain.setValueAtTime(0.13 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  }

  public playBumperJingle(
    channelId: ChannelId,
    enabled: boolean,
    volume = 0.7
  ): void {
    if (!enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.05;
    const masterGain = ctx.createGain();
    masterGain.gain.value = Math.max(0.05, volume * 0.24);
    masterGain.connect(ctx.destination);

    const scheduleNote = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType,
      amp = 0.45,
      slideTo?: number
    ) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(
          slideTo,
          now + startOffset + dur
        );
      }
      g.gain.setValueAtTime(0.001, now + startOffset);
      g.gain.linearRampToValueAtTime(amp, now + startOffset + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + dur);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    switch (channelId) {
      case 'ray-prime': {
        // Warm shimmering D major-9th solar arpeggio
        const notes = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0];
        notes.forEach((n, idx) => {
          scheduleNote(n, idx * 0.14, 0.9, 'triangle', 0.35);
          scheduleNote(n * 2, idx * 0.14 + 0.04, 0.5, 'sine', 0.14);
        });
        scheduleNote(146.83, 0, 2.2, 'sine', 0.32);
        break;
      }
      case 'ray-toons': {
        // Playful cartoon marimba + bouncy pitch boing
        const riff = [523.25, 659.25, 783.99, 659.25, 1046.5];
        riff.forEach((n, idx) => {
          scheduleNote(n, idx * 0.11, 0.22, 'square', 0.22);
        });
        scheduleNote(280, 0.62, 0.35, 'sine', 0.4, 840);
        scheduleNote(783.99, 1.0, 0.65, 'triangle', 0.35);
        break;
      }
      case 'solar-plex': {
        // Theatrical golden solar-eclipse chord swell
        const chord = [130.81, 196.0, 261.63, 329.63, 392.0];
        chord.forEach((n) => {
          scheduleNote(n, 0, 2.4, 'sawtooth', 0.12);
          scheduleNote(n, 0.25, 2.1, 'sine', 0.22);
        });
        scheduleNote(523.25, 0.85, 1.6, 'triangle', 0.24);
        break;
      }
      case 'ray-action': {
        // Deep cyber-pulse + radar pings
        const bass = [110, 110, 146.83, 130.81, 110, 164.81];
        bass.forEach((n, idx) => {
          scheduleNote(n, idx * 0.16, 0.14, 'sawtooth', 0.28);
        });
        scheduleNote(1318.5, 0.32, 0.25, 'sine', 0.22);
        scheduleNote(1760.0, 0.96, 0.45, 'sine', 0.25);
        break;
      }
      case 'ray-holiday': {
        // Sparkling celesta winter melody + sleigh-bell chime shimmer
        const celesta = [
          { f: 659.25, t: 0.0, d: 0.45 },
          { f: 783.99, t: 0.22, d: 0.45 },
          { f: 1046.5, t: 0.44, d: 0.55 },
          { f: 987.77, t: 0.72, d: 0.4 },
          { f: 880.0, t: 0.96, d: 0.45 },
          { f: 783.99, t: 1.2, d: 0.55 },
          { f: 1046.5, t: 1.5, d: 1.1 },
        ];
        celesta.forEach((n) => {
          scheduleNote(n.f, n.t, n.d, 'sine', 0.34);
          scheduleNote(n.f * 2, n.t + 0.02, n.d * 0.65, 'triangle', 0.13);
        });
        // Delicate sleigh-bell sparkle
        for (let i = 0; i < 6; i++) {
          scheduleNote(3136 + i * 260, 0.1 + i * 0.28, 0.14, 'sine', 0.09);
        }
        break;
      }
    }
  }
}

export const soundEffects = new RayTVSoundEngine();
