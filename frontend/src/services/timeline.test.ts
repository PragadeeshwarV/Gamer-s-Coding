import { describe, expect, it } from 'vitest';
import {
  clampStepIndex,
  formatDurationSeconds,
  getElapsedDurationMs,
  getStepDelayMs,
  getTotalDurationMs,
} from '@engine/timelineController';
import { prepareSpeechText } from '@engine/voiceEngine';
import { detectLanguageFromFilename, SUPPORTED_LANGUAGES } from '@shared/languages';
import { DSA_CURRICULUM } from '@shared/dsaCurriculum';
import type { ExecutionEvent } from '@shared/types';

describe('Timeline Controller, Voice, Language Architecture & DSA Curriculum', () => {
  it('clamps step indices cleanly', () => {
    expect(clampStepIndex(-2, 5)).toBe(0);
    expect(clampStepIndex(10, 5)).toBe(4);
    expect(clampStepIndex(2, 5)).toBe(2);
    expect(clampStepIndex(1, 0)).toBe(0);
  });

  it('scales animation delay including slow motion and computes total/elapsed seconds', () => {
    const fakeEvent = {
      animationMetadata: { durationMs: 1200, emphasis: 'normal' },
    } as ExecutionEvent;
    expect(getStepDelayMs(fakeEvent, 1)).toBe(1200);
    expect(getStepDelayMs(fakeEvent, 2)).toBe(600);
    expect(getStepDelayMs(fakeEvent, 0.5)).toBe(2400);
    expect(getStepDelayMs(fakeEvent, 0.15)).toBe(8000);

    const events = [fakeEvent, fakeEvent];
    expect(getTotalDurationMs(events, 1)).toBe(2400);
    expect(getElapsedDurationMs(events, 1, 1)).toBe(1200);
    expect(formatDurationSeconds(2400)).toBe('2.4s');
  });

  it('normalizes code symbols for clear voice narration', () => {
    const spoken = prepareSpeechText('Updated `curr.next` and checked `a <= b` with `x = 10`.');
    expect(spoken).toContain('curr dot next');
    expect(spoken).toContain('is less than or equal to');
    expect(spoken).toContain('x equals 10');
  });

  it('supports all 17 languages and file detection', () => {
    expect(SUPPORTED_LANGUAGES.length).toBe(17);
    expect(detectLanguageFromFilename('main.cpp')).toBe('cpp');
    expect(detectLanguageFromFilename('app.ts')).toBe('typescript');
    expect(detectLanguageFromFilename('query.sql')).toBe('sql');
    expect(detectLanguageFromFilename('style.css')).toBe('css');
    expect(detectLanguageFromFilename('Main.java')).toBe('java');
    expect(detectLanguageFromFilename('lib.rs')).toBe('rust');
    expect(detectLanguageFromFilename('app.rb')).toBe('ruby');
    expect(detectLanguageFromFilename('Main.kt')).toBe('kotlin');
    expect(detectLanguageFromFilename('main.swift')).toBe('swift');
  });

  it('includes complete 33-topic DSA curriculum with Binary Trees, Graphs, DP & Backtracking', () => {
    expect(DSA_CURRICULUM.length).toBe(33);
    const ids = new Set(DSA_CURRICULUM.map((t) => t.id));
    for (const req of [
      'variables',
      'binary-trees',
      'bst',
      'avl-trees',
      'heaps',
      'graphs',
      'tries',
      'tree-traversal',
      'bfs',
      'dfs',
      'dynamic-programming',
      'backtracking',
    ]) {
      expect(ids.has(req)).toBe(true);
    }
  });
});
