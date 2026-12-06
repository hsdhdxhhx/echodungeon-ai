/**
 * EchoDungeon AI — Procedural Web Audio Retro-Neon Synth SFX
 * Muted by default for polite browser UX; toggleable in HUD.
 */

export class SynthAudio {
  constructor() {
    this.muted = true;
    this.ctx = null;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.muted) {
      this._ensureContext();
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _beep({ freq = 440, endFreq = null, type = 'triangle', duration = 0.08, gain = 0.09, delay = 0 }) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playStep() {
    this._beep({ freq: 145, endFreq: 95, type: 'sine', duration: 0.045, gain: 0.05 });
  }

  playHit(isCrit = false) {
    this._beep({
      freq: isCrit ? 620 : 320,
      endFreq: isCrit ? 190 : 120,
      type: 'sawtooth',
      duration: isCrit ? 0.14 : 0.09,
      gain: isCrit ? 0.11 : 0.08,
    });
  }

  playHeroHurt() {
    this._beep({ freq: 160, endFreq: 65, type: 'square', duration: 0.14, gain: 0.09 });
  }

  playSlash() {
    this._beep({ freq: 520, endFreq: 180, type: 'sawtooth', duration: 0.12, gain: 0.1 });
    this._beep({ freq: 760, endFreq: 260, type: 'triangle', duration: 0.1, gain: 0.07, delay: 0.03 });
  }

  playDash() {
    this._beep({ freq: 260, endFreq: 840, type: 'sine', duration: 0.14, gain: 0.09 });
  }

  playPulse() {
    this._beep({ freq: 180, endFreq: 520, type: 'triangle', duration: 0.18, gain: 0.11 });
    this._beep({ freq: 420, endFreq: 90, type: 'sine', duration: 0.24, gain: 0.09, delay: 0.06 });
  }

  playPickup() {
    this._beep({ freq: 520, endFreq: 780, type: 'sine', duration: 0.08, gain: 0.08 });
    this._beep({ freq: 780, endFreq: 1040, type: 'triangle', duration: 0.1, gain: 0.08, delay: 0.07 });
  }

  playFloorChange() {
    this._beep({ freq: 330, endFreq: 440, type: 'triangle', duration: 0.1, gain: 0.08 });
    this._beep({ freq: 440, endFreq: 660, type: 'triangle', duration: 0.14, gain: 0.08, delay: 0.09 });
  }

  playGameOver() {
    this._beep({ freq: 240, endFreq: 140, type: 'sawtooth', duration: 0.22, gain: 0.09 });
    this._beep({ freq: 140, endFreq: 55, type: 'sawtooth', duration: 0.35, gain: 0.09, delay: 0.2 });
  }

  playVictory() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this._beep({ freq: f, type: 'triangle', duration: 0.16, gain: 0.09, delay: idx * 0.1 });
    });
  }
}
