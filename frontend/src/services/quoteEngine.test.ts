import { beforeEach, describe, expect, it } from 'vitest';
import { MOTIVATIONAL_QUOTES } from '../data/quotes/motivational';
import { CODING_QUOTES } from '../data/quotes/coding';
import { LEARNING_QUOTES } from '../data/quotes/learning';
import { DISCIPLINE_QUOTES } from '../data/quotes/discipline';
import { DAILY_CHALLENGES } from '../data/quotes/challenges';
import { CLOSING_QUOTES } from '../data/quotes/closing';
import {
  drawFromCategory,
  getClosingQuote,
  getDailyChallenge,
  getOpeningQuote,
  getQuoteLibraryStats,
  resetQuoteRotationState,
} from './quoteEngine';

describe('Quote Library & Intelligent Non-Repeating Rotation Engine', () => {
  beforeEach(() => {
    resetQuoteRotationState();
  });

  it('meets minimum unique counts per category and >= 1,000 total unique quotes', () => {
    const stats = getQuoteLibraryStats();
    expect(stats.motivational).toBeGreaterThanOrEqual(300);
    expect(stats.coding).toBeGreaterThanOrEqual(200);
    expect(stats.learning).toBeGreaterThanOrEqual(150);
    expect(stats.discipline).toBeGreaterThanOrEqual(150);
    expect(stats.challenges).toBeGreaterThanOrEqual(100);
    expect(stats.closing).toBeGreaterThanOrEqual(100);
    expect(stats.total).toBeGreaterThanOrEqual(1000);

    const all = [
      ...MOTIVATIONAL_QUOTES,
      ...CODING_QUOTES,
      ...LEARNING_QUOTES,
      ...DISCIPLINE_QUOTES,
      ...DAILY_CHALLENGES,
      ...CLOSING_QUOTES,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it('never repeats a quote within a category until the entire collection is exhausted', () => {
    const seen = new Set<string>();
    for (let i = 0; i < CLOSING_QUOTES.length; i++) {
      const q = getClosingQuote();
      expect(seen.has(q.text)).toBe(false);
      seen.add(q.text);
    }
    expect(seen.size).toBe(CLOSING_QUOTES.length);

    // Next draw after exhaustion refills without immediately repeating the last displayed quote
    const lastBeforeRefill = Array.from(seen).pop()!;
    const afterRefill = getClosingQuote();
    expect(afterRefill.text).not.toBe(lastBeforeRefill);
  });

  it('rotates opening categories so consecutive visits vary categories and never repeat challenges', () => {
    const openings = Array.from({ length: 8 }, () => getOpeningQuote());
    for (let i = 1; i < openings.length; i++) {
      expect(openings[i].category).not.toBe(openings[i - 1].category);
      expect(openings[i].text).not.toBe(openings[i - 1].text);
    }

    const challengeSet = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const ch = getDailyChallenge();
      expect(challengeSet.has(ch.text)).toBe(false);
      challengeSet.add(ch.text);
    }

    // Verify drawFromCategory decrements cleanly
    const c1 = drawFromCategory('coding');
    const c2 = drawFromCategory('coding');
    expect(c2.remainingBeforeRefill).toBe(c1.remainingBeforeRefill - 1);
    expect(c2.text).not.toBe(c1.text);
  });
});
