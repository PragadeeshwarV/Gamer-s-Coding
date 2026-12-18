/**
 * Signature Mayura Peacock & Studio Audio Manager for Gamer's Coding.
 * - Strictly complies with Chrome/Safari autoplay policies: NEVER creates or resumes
 *   an AudioContext during page load or automatic intro timers.
 * - Initializes and resumes AudioContext + decodes the 2.000s real peacock WAV
 *   only inside genuine user interaction handlers (pointerdown, touchstart, touchend, click, keydown).
 * - Invokes audio.play() synchronously inside the user interaction handler for any queued
 *   intro sound, without delaying behind timers or async chains.
 * - Marks the intro sound as played ONLY after playback actually starts.
 * - Prevents duplicate or overlapping playback and preserves exit audio behavior.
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
  private rawAudioPromise: Promise<ArrayBuffer | null> | null = null;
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
  private playAttemptInFlight = false;
  private primingInFlight = false;
  private primingGeneration = 0;
  private elementBlessed = false;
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

  private getRunningContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.isMuted() || !this.userUnlocked || !this.ctx) {
      return null;
    }
    return this.ctx.state === 'running' ? this.ctx : null;
  }

  /** Must ONLY be invoked inside a genuine user interaction handler. */
  private createOrResumeContextFromGesture(): AudioContext | null {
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

  private preloadRawAudio(): Promise<ArrayBuffer | null> {
    if (this.rawAudioPromise) return this.rawAudioPromise;
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const url = resolveSignatureClipUrl();
    this.rawAudioPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch(() => {
        this.rawAudioPromise = null;
        return null;
      });
    return this.rawAudioPromise;
  }

  private decodeSignatureBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (this.decodedBuffer) {
      return Promise.resolve(this.decodedBuffer);
    }
    if (this.decodedBufferPromise) {
      return this.decodedBufferPromise;
    }
    if (typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }
    this.decodedBufferPromise = this.preloadRawAudio()
      .then((raw) => {
        if (!raw) throw new Error('Audio bytes unavailable');
        return ctx.decodeAudioData(raw.slice(0));
      })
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
    }
    return this.sharedElement;
  }

  private stopActivePeacockImmediately(): void {
    this.primingGeneration += 1;
    this.primingInFlight = false;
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
    } else if (this.sharedElement) {
      // Also halt & unmute an in-flight prime so sharedElement never stays playing muted
      try {
        this.sharedElement.pause();
        if (this.sharedElement.readyState >= 1) {
          this.sharedElement.currentTime = 0;
        }
        this.sharedElement.muted = false;
      } catch {
        // ignore
      }
    }
    this.isPlayingPeacock = false;
    this.playAttemptInFlight = false;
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
    if (ctx.state !== 'running' || this.isPlayingPeacock || this.playAttemptInFlight || this.isMuted()) {
      return false;
    }
    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const targetVol = Math.min(0.45, Math.max(0.08, volume));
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

  /**
   * Synchronously calls audio.play() directly inside the caller's execution frame.
   * Does NOT mark intro/closing as played until play() actually resolves.
   */
  private playViaHtmlAudio(
    mode: 'opening' | 'closing',
    volume: number,
    playbackRate: number
  ): void {
    const audio = this.getOrCreateAudioElement();
    if (!audio || this.isPlayingPeacock || this.playAttemptInFlight || this.isMuted()) {
      return;
    }
    if (mode === 'opening' && (this.introPeacockPlayed || this.introSkipped)) return;
    if (mode === 'closing' && this.closingPeacockPlayed) return;

    // Cancel any background silent priming in flight so real cue never gets paused by it
    this.primingGeneration += 1;
    this.primingInFlight = false;
    this.playAttemptInFlight = true;
    this.activeElement = audio;

    try {
      audio.muted = false;
      audio.volume = Math.min(0.45, Math.max(0.08, volume));
      audio.playbackRate = playbackRate;
      try {
        audio.currentTime = 0;
      } catch {
        // ignore if media not yet seekable
      }

      const handleEndedOrError = () => {
        if (this.activeElement === audio) {
          this.activeElement = null;
          this.isPlayingPeacock = false;
          this.playAttemptInFlight = false;
        }
      };
      audio.addEventListener('ended', handleEndedOrError, { once: true });
      audio.addEventListener('error', handleEndedOrError, { once: true });

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(
          () => {
            this.playAttemptInFlight = false;
            this.isPlayingPeacock = true;
            this.elementBlessed = true;
            this.pendingPeacockCue = null;
            if (mode === 'opening') {
              this.introPeacockPlayed = true;
            } else {
              this.closingPeacockPlayed = true;
            }
            if (this.userUnlocked && !this.pendingPeacockCue) {
              this.clearUnlockListener();
            }
          },
          () => {
            // Playback was rejected (e.g. autoplay policy or non-activating touchstart):
            // Leave introPeacockPlayed/closingPeacockPlayed false and queue for next interaction
            // WITHOUT calling audio.load() again (which would discard buffered bytes).
            handleEndedOrError();
            if (mode === 'opening' && !this.introSkipped && !this.introPeacockPlayed) {
              this.pendingPeacockCue = { mode, volume, playbackRate };
              this.ensureUnlockListenerAttached();
            } else if (mode === 'closing' && !this.closingPeacockPlayed) {
              this.pendingPeacockCue = { mode, volume, playbackRate };
              this.ensureUnlockListenerAttached();
            }
          }
        );
      } else {
        // Synchronous legacy Audio fallback
        this.playAttemptInFlight = false;
        this.isPlayingPeacock = true;
        this.elementBlessed = true;
        this.pendingPeacockCue = null;
        if (mode === 'opening') this.introPeacockPlayed = true;
        else this.closingPeacockPlayed = true;
      }
    } catch {
      this.activeElement = null;
      this.isPlayingPeacock = false;
      this.playAttemptInFlight = false;
      if (mode === 'opening' && !this.introSkipped && !this.introPeacockPlayed) {
        this.pendingPeacockCue = { mode, volume, playbackRate };
        this.ensureUnlockListenerAttached();
      } else if (mode === 'closing' && !this.closingPeacockPlayed) {
        this.pendingPeacockCue = { mode, volume, playbackRate };
        this.ensureUnlockListenerAttached();
      }
    }
  }

  private playRealPeacockCallOnce(
    mode: 'opening' | 'closing',
    volume: number,
    playbackRate = 1.0,
    fromUserGesture = false
  ): void {
    if (this.isMuted() || typeof window === 'undefined') return;
    if (mode === 'opening' && (this.introPeacockPlayed || this.introSkipped)) return;
    if (mode === 'closing' && this.closingPeacockPlayed) return;
    if (this.isPlayingPeacock || this.playAttemptInFlight) return;

    // 1. Play immediately via HTMLAudioElement inside a user gesture OR whenever HTMLAudioElement
    //    was already blessed during an earlier interaction (zero AudioContext hardware spin-up delay).
    if (fromUserGesture || this.elementBlessed) {
      this.playViaHtmlAudio(mode, volume, playbackRate);
      return;
    }

    // 2. Fallback when AudioContext was unlocked/resumed earlier and decoded buffer is ready
    const ctx = this.getRunningContext();
    if (ctx && this.decodedBuffer && this.playViaBufferSource(ctx, this.decodedBuffer, mode, volume, playbackRate)) {
      return;
    }

    if (ctx && !this.decodedBuffer && this.userUnlocked) {
      void this.decodeSignatureBuffer(ctx).then((buf) => {
        if (this.isMuted() || this.isPlayingPeacock || this.playAttemptInFlight) return;
        if (mode === 'opening' && (this.introPeacockPlayed || this.introSkipped)) return;
        if (mode === 'closing' && this.closingPeacockPlayed) return;
        if (buf && ctx.state === 'running' && this.playViaBufferSource(ctx, buf, mode, volume, playbackRate)) {
          return;
        }
        this.playViaHtmlAudio(mode, volume, playbackRate);
      });
      return;
    }

    this.playViaHtmlAudio(mode, volume, playbackRate);
  }

  public beginOpeningSequence(): void {
    this.introSkipped = false;
  }

  public beginClosingSequence(): void {
    this.closingPeacockPlayed = false;
    if (this.pendingPeacockCue?.mode === 'closing') {
      this.pendingPeacockCue = null;
    }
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

  public hasDecodedSignatureBuffer(): boolean {
    return this.decodedBuffer !== null;
  }

  public isAudioContextUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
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
    this.elementBlessed = false;
    this.primingInFlight = false;
    this.sharedElement = null;
    this.rawAudioPromise = null;
    this.decodedBuffer = null;
    this.decodedBufferPromise = null;
    if (this.ctx && typeof this.ctx.close === 'function') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }

  /**
   * Silently prime the shared HTMLAudioElement inside an early user gesture (before 2350ms)
   * so Chrome/iOS Safari/Android WebView grant sticky playback permission for the scheduled intro cue.
   */
  private primeHtmlAudioFromGesture(): void {
    if (
      this.elementBlessed ||
      this.primingInFlight ||
      this.isPlayingPeacock ||
      this.playAttemptInFlight ||
      this.pendingPeacockCue ||
      this.isMuted()
    ) {
      return;
    }
    const audio = this.getOrCreateAudioElement();
    if (!audio) return;

    const myGen = ++this.primingGeneration;
    this.primingInFlight = true;
    try {
      audio.muted = true;
      audio.volume = 0;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(
          () => {
            if (this.primingGeneration === myGen) {
              this.primingInFlight = false;
            }
            // Mark blessed & halt muted prime unless real unmuted playback already owns the element
            this.elementBlessed = true;
            if (!this.isPlayingPeacock && !this.playAttemptInFlight) {
              audio.pause();
              try {
                if (audio.readyState >= 1) {
                  audio.currentTime = 0;
                }
              } catch {
                // ignore
              }
              audio.muted = false;
            }
          },
          () => {
            if (this.primingGeneration === myGen) {
              this.primingInFlight = false;
            }
            if (!this.isPlayingPeacock && !this.playAttemptInFlight) {
              audio.muted = false;
            }
          }
        );
      } else {
        this.primingInFlight = false;
        this.elementBlessed = true;
        audio.pause();
        audio.muted = false;
      }
    } catch {
      this.primingInFlight = false;
      audio.muted = false;
    }
  }

  private ensureUnlockListenerAttached(onUnlocked?: () => void): void {
    if (!this.unlockCleanup) {
      this.prepareAutoplayUnlock(onUnlocked);
    }
  }

  /**
   * Must ONLY be called inside a genuine user interaction handler (pointerdown, pointerup,
   * touchend, click, keydown). Plays queued peacock cues or primes HTMLAudioElement FIRST
   * synchronously in frame 0 (before AudioContext creation/resume which can stall main thread),
   * then initializes & resumes AudioContext for Web Audio shimmer cues.
   */
  public unlockOnUserGesture(onUnlocked?: () => void): void {
    if (this.isMuted() || typeof window === 'undefined') return;
    this.userUnlocked = true;

    let handledPendingCue = false;
    if (this.pendingPeacockCue) {
      const queued = this.pendingPeacockCue;
      if (queued.mode === 'opening' && (this.introSkipped || this.introPeacockPlayed)) {
        this.pendingPeacockCue = null;
        handledPendingCue = true;
      } else if (queued.mode === 'closing' && this.closingPeacockPlayed) {
        this.pendingPeacockCue = null;
        handledPendingCue = true;
      } else {
        // Invoke HTMLAudio.play() synchronously BEFORE new AudioContext() can stall activation
        this.playRealPeacockCallOnce(queued.mode, queued.volume, queued.playbackRate, true);
        handledPendingCue = true;
      }
    }

    if (!handledPendingCue) {
      // Early user interaction before the scheduled 2350ms mayura_display moment:
      // synchronously prime the HTMLAudioElement first in this gesture frame.
      this.primeHtmlAudioFromGesture();
    }

    const ctx = this.createOrResumeContextFromGesture();
    if (ctx) {
      void this.decodeSignatureBuffer(ctx);
      if (ctx.state === 'running') {
        onUnlocked?.();
      } else {
        void ctx.resume().then(() => {
          if (ctx.state === 'running') {
            onUnlocked?.();
          }
        }).catch(() => {});
      }
    } else {
      onUnlocked?.();
    }
  }

  public prepareAutoplayUnlock(onUnlocked?: () => void): () => void {
    this.clearUnlockListener();
    if (typeof window === 'undefined' || this.isMuted()) {
      return () => {};
    }
    // Prefetch WAV bytes & prepare Audio element once without resetting already-buffered media
    void this.preloadRawAudio();
    const hadElement = Boolean(this.sharedElement);
    const el = this.getOrCreateAudioElement();
    if (!hadElement && el && typeof el.load === 'function') {
      try {
        el.load();
      } catch {
        // ignore
      }
    }

    if (typeof window.addEventListener !== 'function') {
      return () => {};
    }

    const unlock = (ev?: Event) => {
      if (ev && 'isTrusted' in ev && ev.isTrusted === false) {
        return;
      }
      const target = (ev?.target as { closest?: (sel: string) => Element | null } | null) || null;
      if (target && typeof target.closest === 'function' && target.closest('[data-skip-intro]')) {
        this.cancelPendingIntro();
        cleanup();
        return;
      }

      // On touch devices, touchstart & touch pointerdown do not grant HTMLMediaElement
      // activation on iOS Safari / Chrome Android / WebViews — resume AudioContext softly
      // and keep listeners attached so touchend / click can fire audio.play() cleanly.
      const isTouchDown =
        ev?.type === 'touchstart' ||
        (ev?.type === 'pointerdown' && (ev as PointerEvent).pointerType === 'touch');
      if (isTouchDown) {
        this.createOrResumeContextFromGesture();
        return;
      }

      this.unlockOnUserGesture(onUnlocked);
      // Keep listeners attached until HTMLAudioElement is genuinely blessed/playing
      // and no pending cue or priming promise remains in flight.
      const isMediaElementReady = this.elementBlessed || this.isPlayingPeacock;
      if (isMediaElementReady && !this.pendingPeacockCue && !this.playAttemptInFlight && !this.primingInFlight) {
        cleanup();
      }
    };

    const cleanup = () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('mousedown', unlock, true);
        window.removeEventListener('pointerup', unlock, true);
        window.removeEventListener('touchstart', unlock, true);
        window.removeEventListener('touchend', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('click', unlock, true);
      }
      if (this.unlockCleanup === cleanup) this.unlockCleanup = null;
    };

    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('mousedown', unlock, { passive: true, capture: true });
    window.addEventListener('pointerup', unlock, { passive: true, capture: true });
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
    window.addEventListener('touchend', unlock, { passive: true, capture: true });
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
    if (ctx.state !== 'running') return;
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
    const ctx = this.getRunningContext();

    if (cue === 'mayura_display') {
      if (mode === 'opening' && !this.introPeacockPlayed) {
        const vol = profile === 'grand_plume_fanfare' ? 0.36 : 0.28;
        this.playRealPeacockCallOnce('opening', vol, 1.0);
        if (ctx && profile === 'grand_plume_fanfare') {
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
      if (ctx) {
        this.playTone(ctx, 587.33, 0.75, 0.05, 'sine', 0.02, 0.04);
        this.playTone(ctx, 440.0, 0.9, 0.2, 'sine', 0.02, 0.05);
        this.playTone(ctx, 293.66, 1.25, 0.36, 'triangle', 0.018, 0.06);
      }
      return;
    }

    if (!ctx) return;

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

// Capture earliest possible user gestures (0ms onward while app & 3D scene hydrate)
// without touching AudioContext/play() until an actual interaction happens.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  cinematicAudio.prepareAutoplayUnlock();
}
