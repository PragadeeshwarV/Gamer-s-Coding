import { describe, expect, it } from 'vitest';
import { clampStepIndex, getStepDelayMs } from '@engine/timelineController';
import type { ExecutionEvent } from '@shared/types';

describe('Timeline Controller & Animation Engine', () => {
  it('clamps step indices cleanly', () => {
    expect(clampStepIndex(-2, 5)).toBe(0);
    expect(clampStepIndex(10, 5)).toBe(4);
    expect(clampStepIndex(2, 5)).toBe(2);
    expect(clampStepIndex(1, 0)).toBe(0);
  });

  it('scales animation delay by playback speed', () => {
    const fakeEvent = {
      animationMetadata: { durationMs: 800, emphasis: 'normal' },
    } as ExecutionEvent;
    expect(getStepDelayMs(fakeEvent, 1)).toBe(800);
    expect(getStepDelayMs(fakeEvent, 2)).toBe(400);
    expect(getStepDelayMs(fakeEvent, 0.5)).toBe(1600);
  });
});
