import { beforeEach, describe, expect, it } from 'vitest';
import { cinematicAudio } from '@engine/cinematicAudio';
import {
  CLOSING_SEQUENCES,
  OPENING_SEQUENCES,
  resetCinematicHistory,
  selectClosingCinematic,
  selectOpeningCinematic,
} from './cinematicCatalog';

describe('Dynamic Cinematic Welcome & Exit Rotation System', () => {
  beforeEach(() => {
    resetCinematicHistory();
  });

  it('contains at least 15 distinct opening choreographies, >= 3 rare galas, and >= 3 closing sequences within 5-9s', () => {
    expect(OPENING_SEQUENCES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(OPENING_SEQUENCES.map((s) => s.id)).size).toBe(OPENING_SEQUENCES.length);
    expect(CLOSING_SEQUENCES.length).toBeGreaterThanOrEqual(3);

    const rareSeqs = OPENING_SEQUENCES.filter((s) => s.isRare && s.fullFeatherGala);
    expect(rareSeqs.length).toBeGreaterThanOrEqual(3);
    for (const seq of [...OPENING_SEQUENCES, ...CLOSING_SEQUENCES]) {
      expect(seq.durationSec).toBeGreaterThanOrEqual(5);
      expect(seq.durationSec).toBeLessThanOrEqual(9);
    }
  });

  it('serves the first-time visitor signature welcome on visit 1, then rotates non-repeating varied styles', () => {
    const first = selectOpeningCinematic();
    expect(first.isFirstVisit).toBe(true);
    expect(first.sequence.id).toBe('first-time-atelier-welcome');

    let prev = first.sequence;
    const seenIds = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const next = selectOpeningCinematic(() => 0.5); // steady non-rare draw
      expect(next.isFirstVisit).toBe(false);
      expect(next.sequence.id).not.toBe('first-time-atelier-welcome');
      expect(next.sequence.id).not.toBe(prev.id);
      expect(next.sequence.styleFamily).not.toBe(prev.styleFamily);
      seenIds.add(next.sequence.id);
      prev = next.sequence;
    }
    expect(seenIds.size).toBeGreaterThanOrEqual(10);
  });

  it('rotates rare Mayura full-feather gala entrances and closing sequences without immediate repeats', () => {
    selectOpeningCinematic(); // visit 1
    selectOpeningCinematic(() => 0.5); // visit 2
    // Low rng triggers rare special gala entrance cleanly on visit >= 3
    const rareVisit = selectOpeningCinematic(() => 0.05);
    expect(rareVisit.sequence.isRare).toBe(true);
    expect(rareVisit.sequence.fullFeatherGala).toBe(true);
    expect(rareVisit.sequence.soundProfile).toBe('grand_plume_fanfare');

    // Closing rotation avoids immediate repeats
    const c1 = selectClosingCinematic();
    const c2 = selectClosingCinematic();
    const c3 = selectClosingCinematic();
    expect(new Set([c1.id, c2.id, c3.id]).size).toBe(3);

    // Safe SSR audio no-op & strictly one-time initial intro peacock guard
    cinematicAudio.resetIntroPeacockGuardForTest();
    expect(() => cinematicAudio.triggerStageCue('grand_plume_fanfare', 'mayura_display', 'opening')).not.toThrow();
    expect(() => cinematicAudio.triggerStageCue('serene_farewell', 'mayura_display', 'closing')).not.toThrow();
    expect(() => cinematicAudio.fadeOutAll(200)).not.toThrow();
  });

  it('plays Mayura peacock call once in intro, once on exit, and recovers after autoplay block on first interaction', async () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    let playAttempts = 0;
    let shouldBlockNext = false;
    const listeners = new Map<string, Set<(ev?: Event) => void>>();
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;

    (globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: (ev?: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      clearInterval,
      clearTimeout,
      setInterval,
      setTimeout,
    };
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      public muted = false;
      public paused = true;
      addEventListener() {}
      pause() {
        this.paused = true;
      }
      play() {
        playAttempts += 1;
        if (shouldBlockNext) {
          shouldBlockNext = false;
          const err = new Error('play() failed because the user did not interact with the document first.');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        this.paused = false;
        return Promise.resolve();
      }
    };

    try {
      // 1. Blocked intro playback queues recovery for first interaction without falsely marking played
      shouldBlockNext = true;
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      await Promise.resolve();
      expect(playAttempts).toBe(1);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(false);

      // Simulate user's first tap/pointerdown interaction -> triggers the blocked intro peacock call once
      const firstTapHandlers = Array.from(listeners.get('pointerdown') || []);
      expect(firstTapHandlers.length).toBeGreaterThan(0);
      firstTapHandlers.forEach((fn) => fn());
      await Promise.resolve();
      await Promise.resolve();
      expect(playAttempts).toBe(2);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(true);

      // Subsequent duplicate opening cue in same session does not replay
      cinematicAudio.triggerStageCue('grand_plume_fanfare', 'mayura_display', 'opening');
      expect(playAttempts).toBe(2);

      // 2. Exit (closing + farewell_bow) plays Mayura's exit peacock call once per exit
      cinematicAudio.resetIntroPeacockGuardForTest();
      playAttempts = 0;
      cinematicAudio.beginClosingSequence();
      cinematicAudio.triggerStageCue('serene_farewell', 'farewell_bow', 'closing');
      await Promise.resolve();
      await Promise.resolve();
      expect(playAttempts).toBe(1);
      expect(cinematicAudio.hasPlayedClosingPeacock()).toBe(true);

      // Duplicate farewell cue in the same closing sequence does not replay
      cinematicAudio.triggerStageCue('serene_farewell', 'farewell_bow', 'closing');
      expect(playAttempts).toBe(1);
    } finally {
      cinematicAudio.resetIntroPeacockGuardForTest();
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
    }
  });

  it('respects mute and unmute toggle for Mayura intro audio playback', async () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    let playAttempts = 0;
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;
    const storage = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      clearInterval,
      clearTimeout,
      setInterval,
      setTimeout,
    };
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      public muted = false;
      public paused = true;
      addEventListener() {}
      pause() {
        this.paused = true;
      }
      play() {
        playAttempts += 1;
        this.paused = false;
        return Promise.resolve();
      }
    };

    try {
      cinematicAudio.setMuted(true);
      expect(cinematicAudio.isMuted()).toBe(true);
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      expect(playAttempts).toBe(0);

      cinematicAudio.setMuted(false);
      expect(cinematicAudio.isMuted()).toBe(false);
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      await Promise.resolve();
      expect(playAttempts).toBe(1);
    } finally {
      cinematicAudio.setMuted(false);
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
      cinematicAudio.resetIntroPeacockGuardForTest();
    }
  });

  it('handles mobile touch sequences without calling load() repeatedly and primes early taps cleanly', async () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    let loadCalls = 0;
    let playAttempts = 0;
    let unmutedPlays = 0;
    let shouldBlockNext = false;
    const listeners = new Map<string, Set<(ev?: Event) => void>>();
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;

    (globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: (ev?: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      clearInterval,
      clearTimeout,
      setInterval,
      setTimeout,
    };
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      public muted = false;
      public paused = true;
      addEventListener() {}
      load() {
        loadCalls += 1;
      }
      pause() {
        this.paused = true;
      }
      play() {
        playAttempts += 1;
        if (shouldBlockNext) {
          shouldBlockNext = false;
          const err = new Error('NotAllowedError');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        if (!this.muted && this.volume > 0) {
          unmutedPlays += 1;
        }
        this.paused = false;
        return Promise.resolve();
      }
    };

    try {
      // Scenario A: Mobile tap after autoplay rejection
      cinematicAudio.prepareAutoplayUnlock();
      expect(loadCalls).toBe(1);
      shouldBlockNext = true;
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      await Promise.resolve();
      expect(loadCalls).toBe(1);
      expect(playAttempts).toBe(1);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(false);

      // pointerdown (touch) + touchstart should NOT fire play() or load()
      listeners.get('pointerdown')?.forEach((fn) => fn({ type: 'pointerdown', pointerType: 'touch' } as unknown as Event));
      listeners.get('touchstart')?.forEach((fn) => fn({ type: 'touchstart' } as unknown as Event));
      expect(playAttempts).toBe(1);
      expect(loadCalls).toBe(1);

      // touchend fires the queued intro sound cleanly
      listeners.get('touchend')?.forEach((fn) => fn({ type: 'touchend' } as unknown as Event));
      await Promise.resolve();
      await Promise.resolve();
      expect(unmutedPlays).toBe(1);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(true);

      // Scenario B: Early tap BEFORE mayura_display unlocks/primes cleanly without prematurely playing
      cinematicAudio.resetIntroPeacockGuardForTest();
      playAttempts = 0;
      unmutedPlays = 0;
      loadCalls = 0;

      cinematicAudio.prepareAutoplayUnlock();
      listeners.get('pointerdown')?.forEach((fn) => fn({ type: 'pointerdown', pointerType: 'touch' } as unknown as Event));
      listeners.get('touchstart')?.forEach((fn) => fn({ type: 'touchstart' } as unknown as Event));
      // Early pointerdown/touchstart must NOT remove touchend!
      expect(listeners.get('touchend')?.size).toBe(1);

      listeners.get('touchend')?.forEach((fn) => fn({ type: 'touchend' } as unknown as Event));
      await Promise.resolve();
      await Promise.resolve();
      expect(playAttempts).toBe(1);
      expect(unmutedPlays).toBe(0);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(false);

      // Now scheduled mayura_display plays audibly once
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      await Promise.resolve();
      expect(unmutedPlays).toBe(1);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(true);
    } finally {
      cinematicAudio.resetIntroPeacockGuardForTest();
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
    }
  });

  it('invokes audio.play() before AudioContext initialization so gesture activation never stalls', async () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    const order: string[] = [];
    let shouldBlockNext = true;
    const listeners = new Map<string, Set<(ev?: Event) => void>>();
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;
    const origCtx = (globalThis as { AudioContext?: unknown }).AudioContext;

    (globalThis as { window?: unknown }).window = {
      AudioContext: class FakeAudioCtx {
        public state = 'running';
        constructor() {
          order.push('AudioContext.ctor');
        }
        resume() {
          return Promise.resolve();
        }
        close() {
          return Promise.resolve();
        }
      },
      addEventListener: (type: string, fn: (ev?: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      clearInterval,
      clearTimeout,
      setInterval,
      setTimeout,
    };
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      public muted = false;
      public paused = true;
      addEventListener() {}
      load() {}
      pause() {
        this.paused = true;
      }
      play() {
        order.push('Audio.play');
        if (shouldBlockNext) {
          shouldBlockNext = false;
          const err = new Error('NotAllowedError');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        this.paused = false;
        return Promise.resolve();
      }
    };

    try {
      cinematicAudio.prepareAutoplayUnlock();
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      await Promise.resolve();
      await Promise.resolve();
      order.length = 0;

      listeners.get('click')?.forEach((fn) => fn({ type: 'click' } as unknown as Event));
      await Promise.resolve();
      await Promise.resolve();
      expect(order[0]).toBe('Audio.play');
      expect(order).toContain('AudioContext.ctor');
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(true);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
      if (origCtx !== undefined) (globalThis as { AudioContext?: unknown }).AudioContext = origCtx;
      cinematicAudio.resetIntroPeacockGuardForTest();
    }
  });

  it('always pauses and unmutes sharedElement even if fadeOutAll interrupts an in-flight prime', async () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    let resolvePrime!: () => void;
    const els: Array<{ muted: boolean; paused: boolean; readyState: number }> = [];
    const listeners = new Map<string, Set<(ev?: Event) => void>>();
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;

    (globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: (ev?: Event) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      clearInterval,
      clearTimeout,
      setInterval,
      setTimeout,
    };
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      public readyState = 4;
      public muted = false;
      public paused = true;
      constructor() {
        els.push(this);
      }
      addEventListener() {}
      load() {}
      pause() {
        this.paused = true;
      }
      play() {
        this.paused = false;
        return new Promise<void>((res) => {
          resolvePrime = res;
        });
      }
    };

    try {
      cinematicAudio.prepareAutoplayUnlock();
      listeners.get('click')?.forEach((fn) => fn({ type: 'click' } as unknown as Event));
      const el = els[els.length - 1];
      expect(el?.muted).toBe(true);
      expect(el?.paused).toBe(false);

      // Interrupt before prime promise resolves
      cinematicAudio.fadeOutAll(0);
      expect(el?.paused).toBe(true);
      expect(el?.muted).toBe(false);

      // Even after prime promise settles later, element stays paused & unmuted
      resolvePrime();
      await Promise.resolve();
      await Promise.resolve();
      expect(el?.paused).toBe(true);
      expect(el?.muted).toBe(false);
    } finally {
      cinematicAudio.resetIntroPeacockGuardForTest();
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
    }
  });
});
