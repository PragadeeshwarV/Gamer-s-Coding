/**
 * Signature Mayura Peacock & Studio Audio Manager for Gamer's Coding.
 * - Plays the trimmed 2.000s real peacock recording (/audio/mayura-peacock-signature.wav)
 *   for Mayura's signature intro call, and at gentle calibrated volume for Code Studio / Project open.
 * - Never replaces natural bird sound with synthetic bird noises.
 * - Strictly prevents overlapping audio, respects mute preferences and autoplay policies,
 *   and fades audio smoothly on exit/skip.
 */

export type CinematicSoundProfile =
  | 'warm_horizon'
  | 'titanium_lock'
  | 'emerald_glide'
  | 'peacock_fanfare'
  | 'twilight_eclipse'
  | 'crystalline_rise'
  | 'atelier_brass'
  | 'nordic_pulse'
  | 'grand_plume_fanfare'
  | 'serene_farewell';

export type CinematicStageCue = 'scene_start' | 'logo_lock' | 'mayura_display' | 'farewell_bow';

const MUTE_STORAGE_KEY = 'gamers_coding_audio_muted';
const SIGNATURE_CLIP_URL = '/audio/mayura-peacock-signature.wav';

class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private unlockCleanup: (() => void) | null = null;
  private activeElement: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private trimTimer: number | null = null;
  private lastUiCueMs = 0;

  public isMuted(): boolean {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  public setMuted(muted: boolean): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
      } catch {
        // ignore storage quota errors
      }
    }
    if (muted) {
      this.fadeOutAll(180);
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.isMuted()) return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private stopActiveElementImmediately(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.trimTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.trimTimer);
      this.trimTimer = null;
    }
    if (this.activeElement) {
      try {
        this.activeElement.pause();
        this.activeElement.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeElement = null;
    }
  }

  public fadeOutAll(durationMs = 550): void {
    if (typeof window === 'undefined' || !this.activeElement) {
      this.stopActiveElementImmediately();
      return;
    }
    const el = this.activeElement;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const startVol = el.volume;
    if (startVol <= 0.01 || durationMs <= 40) {
      this.stopActiveElementImmediately();
      return;
    }
    const steps = Math.max(4, Math.round(durationMs / 40));
    let cur = 0;
    this.fadeTimer = window.setInterval(() => {
      cur += 1;
      const frac = Math.max(0, 1 - cur / steps);
      try {
        el.volume = Math.max(0, Math.min(1, startVol * frac));
      } catch {
        // ignore
      }
      if (cur >= steps) {
        this.stopActiveElementImmediately();
      }
    }, 40);
  }

  /**
   * Plays Mayura's real 2.0s natural peacock recording safely without overlap.
   * Respects mute, browser autoplay policies, and fades gently at `softTailMs` if specified.
   */
  private playRealPeacockCall(volume: number, playbackRate = 1.0, softTailMs?: number): void {
    if (this.isMuted() || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return;
    }
    this.stopActiveElementImmediately();
    try {
      const audio = new Audio(SIGNATURE_CLIP_URL);
      audio.volume = Math.min(0.45, Math.max(0, volume));
      audio.playbackRate = playbackRate;
      audio.preload = 'auto';
      this.activeElement = audio;

      audio.addEventListener(
        'ended',
        () => {
          if (this.activeElement === audio) this.activeElement = null;
        },
        { once: true }
      );
      audio.addEventListener(
        'error',
        () => {
          // Graceful missing-asset fallback: stay silent rather than synthesizing fake bird audio
          if (this.activeElement === audio) this.activeElement = null;
        },
        { once: true }
      );

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (this.activeElement === audio) this.activeElement = null;
        });
      }

      if (softTailMs && softTailMs > 300) {
        this.trimTimer = window.setTimeout(() => {
          if (this.activeElement === audio) {
            this.fadeOutAll(350);
          }
        }, softTailMs);
      }
    } catch {
      // safe no-op
    }
  }

  public prepareAutoplayUnlock(onUnlocked?: () => void): () => void {
    this.clearUnlockListener();
    const ctx = this.getContext();
    if (!ctx || ctx.state === 'running' || typeof window === 'undefined') {
      return () => {};
    }

    const unlock = () => {
      try {
        void ctx.resume().then(() => {
          if (ctx.state === 'running') {
            onUnlocked?.();
          }
        }).catch(() => {});
      } catch {
        // safe no-op
      }
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (this.unlockCleanup === cleanup) this.unlockCleanup = null;
    };

    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    this.unlockCleanup = cleanup;
    return cleanup;
  }

  public clearUnlockListener(): void {
    this.unlockCleanup?.();
    this.unlockCleanup = null;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    offsetSec: number,
    type: OscillatorType,
    peakGain: number,
    attackSec = 0.03
  ): void {
    try {
      const now = ctx.currentTime + offsetSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + attackSec);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    } catch {
      // safe no-op
    }
  }

  /**
   * Gentle Mayura signature peacock cue when entering Code Studio or opening a Project.
   * Cooldown prevents unnecessary repetition.
   */
  public playContextChime(kind: 'code_studio' | 'project_open'): void {
    if (this.isMuted() || typeof window === 'undefined') return;
    const now = Date.now();
    if (now - this.lastUiCueMs < 3500) return;
    this.lastUiCueMs = now;

    if (kind === 'code_studio') {
      // Gentle lower volume with natural 1.3s fade-out when entering Code Studio
      this.playRealPeacockCall(0.16, 1.0, 1250);
    } else {
      // Subtle lower-rate variation at gentle volume when opening a project
      this.playRealPeacockCall(0.18, 0.96, 1350);
    }
  }

  public triggerStageCue(profile: CinematicSoundProfile, cue: CinematicStageCue): void {
    if (this.isMuted()) return;
    const ctx = this.getContext();

    if (cue === 'mayura_display') {
      // Play the authentic 2.0s real peacock call alongside subtle ambient studio shimmer
      const vol = profile === 'grand_plume_fanfare' ? 0.36 : 0.28;
      this.playRealPeacockCall(vol, 1.0);
      if (ctx && ctx.state === 'running' && profile === 'grand_plume_fanfare') {
        [440.0, 554.37, 659.25].forEach((freq, i) => {
          this.playTone(ctx, freq, 0.9, 0.15 + i * 0.09, 'sine', 0.016, 0.05);
        });
      }
      return;
    }

    if (cue === 'farewell_bow') {
      if (ctx && ctx.state === 'running') {
        this.playTone(ctx, 587.33, 0.75, 0.05, 'sine', 0.022, 0.04);
        this.playTone(ctx, 440.0, 0.9, 0.2, 'sine', 0.022, 0.05);
        this.playTone(ctx, 293.66, 1.25, 0.36, 'triangle', 0.02, 0.06);
      }
      return;
    }

    if (!ctx || ctx.state !== 'running') return;

    if (cue === 'scene_start') {
      const rootMap: Record<CinematicSoundProfile, number> = {
        warm_horizon: 110.0,
        titanium_lock: 98.0,
        emerald_glide: 130.81,
        peacock_fanfare: 146.83,
        twilight_eclipse: 92.5,
        crystalline_rise: 164.81,
        atelier_brass: 123.47,
        nordic_pulse: 138.59,
        grand_plume_fanfare: 110.0,
        serene_farewell: 146.83,
      };
      const base = rootMap[profile] || 110;
      this.playTone(ctx, base, 1.25, 0, 'sine', 0.024, 0.25);
      this.playTone(ctx, base * 1.5, 1.05, 0.12, 'triangle', 0.014, 0.22);
      return;
    }

    if (cue === 'logo_lock') {
      if (profile === 'titanium_lock' || profile === 'atelier_brass') {
        this.playTone(ctx, 220.0, 0.28, 0, 'triangle', 0.026, 0.01);
        this.playTone(ctx, 440.0, 0.4, 0.06, 'sine', 0.022, 0.015);
      } else {
        this.playTone(ctx, 293.66, 0.34, 0, 'sine', 0.02, 0.02);
        this.playTone(ctx, 440.0, 0.45, 0.08, 'triangle', 0.018, 0.02);
      }
    }
  }
}

export const cinematicAudio = new CinematicAudioEngine();
