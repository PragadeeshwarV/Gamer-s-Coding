/**
 * Subtle tactile Web Audio synthesizer for programming animation cues.
 * Respects mute state and safely no-ops in headless/SSR environments.
 */

export type SoundCueType =
  | 'create'
  | 'update'
  | 'math'
  | 'branch_true'
  | 'branch_false'
  | 'call'
  | 'return'
  | 'error'
  | 'complete';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true; // Respectful default; users toggle sound on with one click

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public play(cue?: SoundCueType): void {
    if (!cue || this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (freq: number, dur: number, offset = 0, type: OscillatorType = 'sine', gainVal = 0.05) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    switch (cue) {
      case 'create':
        playTone(440, 0.12, 0, 'sine', 0.05);
        playTone(587.33, 0.14, 0.05, 'sine', 0.04);
        break;
      case 'update':
        playTone(523.25, 0.11, 0, 'triangle', 0.045);
        break;
      case 'math':
        playTone(493.88, 0.09, 0, 'sine', 0.04);
        playTone(659.25, 0.14, 0.07, 'sine', 0.05);
        break;
      case 'branch_true':
        playTone(587.33, 0.1, 0, 'sine', 0.045);
        playTone(783.99, 0.14, 0.06, 'sine', 0.045);
        break;
      case 'branch_false':
        playTone(392.0, 0.12, 0, 'triangle', 0.04);
        playTone(329.63, 0.14, 0.06, 'triangle', 0.035);
        break;
      case 'call':
        playTone(440, 0.09, 0, 'sine', 0.04);
        playTone(554.37, 0.09, 0.05, 'sine', 0.04);
        playTone(659.25, 0.12, 0.1, 'sine', 0.045);
        break;
      case 'return':
        playTone(659.25, 0.09, 0, 'sine', 0.04);
        playTone(523.25, 0.14, 0.06, 'sine', 0.04);
        break;
      case 'error':
        playTone(220, 0.18, 0, 'sawtooth', 0.04);
        playTone(185, 0.24, 0.1, 'sawtooth', 0.04);
        break;
      case 'complete':
        playTone(523.25, 0.12, 0, 'sine', 0.05);
        playTone(659.25, 0.12, 0.08, 'sine', 0.05);
        playTone(783.99, 0.22, 0.16, 'sine', 0.055);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
