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

  it('plays the peacock intro cue at most once per load and ignores closing or duplicate cues', () => {
    cinematicAudio.resetIntroPeacockGuardForTest();
    let createdCount = 0;
    const origWindow = globalThis.window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;
    (globalThis as { window?: unknown }).window = {};
    (globalThis as { Audio?: unknown }).Audio = class FakeAudio {
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public currentTime = 0;
      constructor() {
        createdCount += 1;
      }
      addEventListener() {}
      pause() {}
      play() {
        return Promise.resolve();
      }
    };

    try {
      // Closing mode never triggers the peacock recording
      cinematicAudio.triggerStageCue('serene_farewell', 'mayura_display', 'closing');
      expect(createdCount).toBe(0);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(false);

      // Opening intro plays it exactly once
      cinematicAudio.triggerStageCue('warm_horizon', 'mayura_display', 'opening');
      expect(createdCount).toBe(1);
      expect(cinematicAudio.hasPlayedIntroPeacock()).toBe(true);

      // Any subsequent call during the session cannot restart or overlap it
      cinematicAudio.triggerStageCue('grand_plume_fanfare', 'mayura_display', 'opening');
      expect(createdCount).toBe(1);
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
      cinematicAudio.resetIntroPeacockGuardForTest();
    }
  });
});
