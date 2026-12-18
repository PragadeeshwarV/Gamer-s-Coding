/**
 * Signature Mayura Peacock & Studio Audio Manager for Gamer's Coding.
 * - Plays the trimmed 2.000s real peacock recording (/audio/mayura-peacock-signature.wav)
 *   once when Mayura appears in the opening intro, and once when Mayura exits.
 * - Kept completely decoupled from unrelated UI / navigation / lesson button clicks.
 * - Supports desktop & mobile browsers (Web Audio decoded AudioBuffer + primed HTMLAudioElement
 *   fallback) and recovers from browser autoplay blocks on the user's first interaction.
 * - Prevents duplicate or overlapping playback and fades audio smoothly on exit/skip.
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

function resolveSignatureClipUrl(): string {
  const base =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}audio/mayura-peacock-signature.wav`;
}

interface PendingPeacockCue {
  mode: 'opening' | 'closing';
  volume: number;
  playbackRate: number;
}

class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private decodedBuffer: AudioBuffer | null = null;
  private decodedBufferPromise: Promise<AudioBuffer | null> | null = null;
  private unlockCleanup: (() => void) | null = null;
  private activeElement: HTMLAudioElement | null = null;
  private sharedElement: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeGainNode: GainNode | null = null;
  private fadeTimer: number | null = null;
  private trimTimer: number | null = null;
  private isPlayingPeacock = false;
  private introPeacockPlayed = false;
  private closingPeacockPlayed = false;
  private introSkipped = false;
  private pendingPeacockCue: PendingPeacockCue | null = null;
  private userUnlocked = false;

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
      this.pendingPeacockCue = null;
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

  private preloadSignatureBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (this.decodedBuffer) {
      return Promise.resolve(this.decodedBuffer);
    }
    if (this.decodedBufferPromise) {
      return this.decodedBufferPromise;
    }
    if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }
    const url = resolveSignatureClipUrl();
    this.decodedBufferPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr))
      .then((buf) => {
        this.decodedBuffer = buf;
        return buf;
      })
      .catch(() => {
        this.decodedBufferPromise = null;
        return null;
      });
    return this.decodedBufferPromise;
  }

  private getOrCreateAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    const url = resolveSignatureClipUrl();
    if (!this.sharedElement) {
      const audio = new Audio(url);
      audio.preload = 'auto';
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      this.sharedElement = audio;
      return audio;
    }
    return this.sharedElement;
  }

  private stopActivePeacockImmediately(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.trimTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.trimTimer);
      this.trimTimer = null;
    }
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore already-stopped node
      }
      this.activeBufferSource = null;
    }
    if (this.activeGainNode) {
      try {
        this.activeGainNode.disconnect();
      } catch {
        // ignore
      }
      this.activeGainNode = null;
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
    this.isPlayingPeacock = false;
  }

  public fadeOutAll(durationMs = 550): void {
    if (typeof window === 'undefined') {
      this.stopActivePeacockImmediately();
      return;
    }
    if (this.activeGainNode && this.ctx && this.ctx.state === 'running') {
      const gain = this.activeGainNode.gain;
      const now = this.ctx.currentTime;
      try {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(Math.max(0.0001, gain.value), now);
        gain.linearRampToValueAtTime(0.0001, now + Math.max(0.05, durationMs / 1000));
      } catch {
        // ignore
      }
      if (this.trimTimer !== null) window.clearTimeout(this.trimTimer);
      this.trimTimer = window.setTimeout(() => this.stopActivePeacockImmediately(), durationMs + 40);
      return;
    }
    if (!this.activeElement) {
      this.stopActivePeacockImmediately();
      return;
    }
    const el = this.activeElement;
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const startVol = el.volume;
    if (startVol <= 0.01 || durationMs <= 40) {
      this.stopActivePeacockImmediately();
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
        this.stopActivePeacockImmediately();
      }
    }, 40);
  }

  private playViaBufferSource(
    ctx: AudioContext,
    buffer: AudioBuffer,
    mode: 'opening' | 'closing',
    volume: number,
    playbackRate: number
  ): boolean {
    if (ctx.state !== 'running' || this.isPlayingPeacock || this.isMuted()) {
      return false;
    }
    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const targetVol = Math.min(0.45, Math.max(0.05, volume));
      const clipDuration = Math.min(2.0, buffer.duration || 2.0) / Math.max(0.5, playbackRate);
      const now = ctx.currentTime;

      source.buffer = buffer;
      source.playbackRate.value = playbackRate;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + 0.04);
      if (clipDuration > 0.25) {
        gain.gain.setValueAtTime(targetVol, now + clipDuration - 0.16);
        gain.gain.linearRampToValueAtTime(0.0001, now + clipDuration);
      }

      source.connect(gain);
      gain.connect(ctx.destination);

      this.activeBufferSource = source;
      this.activeGainNode = gain;
      this.isPlayingPeacock = true;
      this.pendingPeacockCue = null;
      if (mode === 'opening') this.introPeacockPlayed = true;
      else this.closingPeacockPlayed = true;

      source.onended = () => {
        if (this.activeBufferSource === source) {
          this.stopActivePeacockImmediately();
        }
      };

      source.start(now, 0, Math.min(2.05, buffer.duration || 2.0));
      return true;
    } catch {
      this.stopActivePeacockImmediately();
      return false;
    }
  }

  private playViaHtmlAudio(
    mode: 'opening' | 'closing',
    volume: number,
    playbackRate: number,
    fromUserGesture = false
  ): void {
    const audio = this.getOrCreateAudioElement();
    if (!audio || this.isPlayingPeacock || this.isMuted()) {
      return;
    }

    if (mode === 'opening') this.introPeacockPlayed = true;
    else this.closingPeacockPlayed = true;
    this.isPlayingPeacock = true;
    this.activeElement = audio;
    this.pendingPeacockCue = null;

    try {
      audio.muted = false;
      audio.volume = Math.min(0.45, Math.max(0, volume));
      audio.playbackRate = playbackRate;
      try {
        audio.currentTime = 0;
      } catch {
        // ignore if media not yet seekable
      }

      const cleanupAudio = () => {
        if (this.activeElement === audio) {
          this.activeElement = null;
          this.isPlayingPeacock = false;
        }
      };
      audio.addEventListener('ended', cleanupAudio, { once: true });
      audio.addEventListener('error', cleanupAudio, { once: true });

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch((err) => {
          cleanupAudio();
          const name = (err as { name?: string } | null)?.name || '';
          const msg = String((err as { message?: string } | null)?.message || '');
          const blocked =
            name === 'NotAllowedError' ||
            /autoplay|gesture|not allowed|interact/i.test(msg);

          if (blocked) {
            // Roll back played guard so first user interaction actually triggers playback
            if (mode === 'opening') {
              this.introPeacockPlayed = false;
              if (!this.introSkipped) {
                this.pendingPeacockCue = { mode, volume, playbackRate };
                this.prepareAutoplayUnlock();
              }
            } else {
              this.closingPeacockPlayed = false;
              this.pendingPeacockCue = { mode, volume, playbackRate };
              this.prepareAutoplayUnlock();
            }
          } else if (fromUserGesture && mode === 'opening') {
            this.introPeacockPlayed = false;
          }
        });
      }
    } catch {
      this.activeElement = null;
      this.isPlayingPeacock = false;
      if (mode === 'opening' && !this.introSkipped) {
        this.introPeacockPlayed = false;
        this.pendingPeacockCue = { mode, volume, playbackRate };
        this.prepareAutoplayUnlock();
      } else if (mode === 'closing') {
        this.closingPeacockPlayed = false;
      }
    }
  }

  /**
   * Plays Mayura's real 2.0s natural peacock recording once per intro or exit sequence.
   * Uses unlocked Web Audio AudioBuffer when available (reliable across mobile/desktop timers)
   * and falls back cleanly to HTMLAudioElement + first-interaction autoplay recovery.
   */
  private playRealPeacockCallOnce(
    mode: 'opening' | 'closing',
    volume: number,
    playbackRate = 1.0,
    fromUserGesture = false
  ): void {
    if (this.isMuted() || typeof window === 'undefined') return;
    if (mode === 'opening' && (this.introPeacockPlayed || this.introSkipped)) return;
    if (mode === 'closing' && this.closingPeacockPlayed) return;
    if (this.isPlayingPeacock) return;

    const ctx = this.getContext();
    if (ctx) {
      void this.preloadSignatureBuffer(ctx);
      if (ctx.state === 'running' && this.decodedBuffer) {
        if (this.playViaBufferSource(ctx, this.decodedBuffer, mode, volume, playbackRate)) {
          return;
        }
      }
      // If AudioContext is already unlocked on mobile/desktop but buffer decode just started,
      // play HTMLAudio immediately if allowed, or wait briefly for buffer decode if already unlocked
      if (ctx.state === 'running' && !this.decodedBuffer && !fromUserGesture && this.userUnlocked) {
        if (mode === 'opening') this.introPeacockPlayed = true;
        else this.closingPeacockPlayed = true;
        void this.preloadSignatureBuffer(ctx).then((buf) => {
          if (this.isMuted() || this.isPlayingPeacock) return;
          if (mode === 'opening' && this.introSkipped) return;
          if (buf && ctx.state === 'running') {
            if (mode === 'opening') this.introPeacockPlayed = false;
            else this.closingPeacockPlayed = false;
            if (!this.playViaBufferSource(ctx, buf, mode, volume, playbackRate)) {
              this.playViaHtmlAudio(mode, volume, playbackRate, false);
            }
          } else {
            if (mode === 'opening') this.introPeacockPlayed = false;
            else this.closingPeacockPlayed = false;
            this.playViaHtmlAudio(mode, volume, playbackRate, false);
          }
        });
        return;
      }
    }

    this.playViaHtmlAudio(mode, volume, playbackRate, fromUserGesture);
  }

  public beginOpeningSequence(): void {
    this.introSkipped = false;
  }

  public beginClosingSequence(): void {
    this.closingPeacockPlayed = false;
    this.pendingPeacockCue = null;
  }

  public cancelPendingIntro(): void {
    this.introSkipped = true;
    if (this.pendingPeacockCue?.mode === 'opening') {
      this.pendingPeacockCue = null;
    }
  }

  public hasPlayedIntroPeacock(): boolean {
    return this.introPeacockPlayed;
  }

  public hasPlayedClosingPeacock(): boolean {
    return this.closingPeacockPlayed;
  }

  /** Exposed strictly for deterministic unit tests to reset per-load state. */
  public resetIntroPeacockGuardForTest(): void {
    this.stopActivePeacockImmediately();
    this.clearUnlockListener();
    this.introPeacockPlayed = false;
    this.closingPeacockPlayed = false;
    this.introSkipped = false;
    this.pendingPeacockCue = null;
    this.userUnlocked = false;
    this.sharedElement = null;
    this.decodedBuffer = null;
    this.decodedBufferPromise = null;
  }

  public unlockOnUserGesture(onUnlocked?: () => void): void {
    if (this.isMuted() || typeof window === 'undefined') return;
    this.userUnlocked = true;

    const ctx = this.getContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          onUnlocked?.();
        }).catch(() => {});
      } else {
        onUnlocked?.();
      }
      void this.preloadSignatureBuffer(ctx);
    } else {
      onUnlocked?.();
    }

    // If a peacock cue was previously blocked by browser autoplay, play it right inside this gesture
    if (this.pendingPeacockCue) {
      const queued = this.pendingPeacockCue;
      this.pendingPeacockCue = null;
      if (queued.mode === 'opening' && this.introSkipped) {
        return;
      }
      this.playRealPeacockCallOnce(queued.mode, queued.volume, queued.playbackRate, true);
      return;
    }

    // Warm the shared HTMLAudioElement silently inside the user gesture for mobile Safari/Chrome timers
    const audio = this.getOrCreateAudioElement();
    if (audio && !this.isPlayingPeacock && audio.paused) {
      try {
        audio.muted = true;
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.isPlayingPeacock) {
              audio.pause();
              try {
                audio.currentTime = 0;
              } catch {
                // ignore
              }
              audio.muted = false;
            }
          }).catch(() => {
            audio.muted = false;
          });
        }
      } catch {
        audio.muted = false;
      }
    }
  }

  public prepareAutoplayUnlock(onUnlocked?: () => void): () => void {
    this.clearUnlockListener();
    if (typeof window === 'undefined' || this.isMuted()) {
      return () => {};
    }
    const ctx = this.getContext();
    if (ctx) {
      void this.preloadSignatureBuffer(ctx);
    }

    if (typeof window.addEventListener !== 'function') {
      return () => {};
    }

    const unlock = (ev?: Event) => {
      const target = (ev?.target as { closest?: (sel: string) => Element | null } | null) || null;
      if (target && typeof target.closest === 'function' && target.closest('[data-skip-intro]')) {
        this.cancelPendingIntro();
        cleanup();
        return;
      }
      this.unlockOnUserGesture(onUnlocked);
      if (!this.pendingPeacockCue) {
        cleanup();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('click', unlock, true);
      if (this.unlockCleanup === cleanup) this.unlockCleanup = null;
    };

    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
    window.addEventListener('keydown', unlock, { passive: true, capture: true });
    window.addEventListener('click', unlock, { passive: true, capture: true });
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

  public triggerStageCue(
    profile: CinematicSoundProfile,
    cue: CinematicStageCue,
    mode: 'opening' | 'closing' = 'opening'
  ): void {
    if (this.isMuted()) return;
    const ctx = this.getContext();

    if (cue === 'mayura_display') {
      if (mode === 'opening' && !this.introPeacockPlayed) {
        const vol = profile === 'grand_plume_fanfare' ? 0.36 : 0.28;
        this.playRealPeacockCallOnce('opening', vol, 1.0);
        if (ctx && ctx.state === 'running' && profile === 'grand_plume_fanfare') {
          [440.0, 554.37, 659.25].forEach((freq, i) => {
            this.playTone(ctx, freq, 0.9, 0.15 + i * 0.09, 'sine', 0.016, 0.05);
          });
        }
      }
      return;
    }

    if (cue === 'farewell_bow') {
      if (mode === 'closing' && !this.closingPeacockPlayed) {
        this.playRealPeacockCallOnce('closing', 0.26, 1.0);
      }
      if (ctx && ctx.state === 'running') {
        this.playTone(ctx, 587.33, 0.75, 0.05, 'sine', 0.02, 0.04);
        this.playTone(ctx, 440.0, 0.9, 0.2, 'sine', 0.02, 0.05);
        this.playTone(ctx, 293.66, 1.25, 0.36, 'triangle', 0.018, 0.06);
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
