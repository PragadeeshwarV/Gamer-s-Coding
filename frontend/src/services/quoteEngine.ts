import { MOTIVATIONAL_QUOTES } from '../data/quotes/motivational';
import { CODING_QUOTES } from '../data/quotes/coding';
import { LEARNING_QUOTES } from '../data/quotes/learning';
import { DISCIPLINE_QUOTES } from '../data/quotes/discipline';
import { DAILY_CHALLENGES } from '../data/quotes/challenges';
import { CLOSING_QUOTES } from '../data/quotes/closing';

export type QuoteCategory =
  | 'motivational'
  | 'coding'
  | 'learning'
  | 'discipline'
  | 'challenges'
  | 'closing';

export type OpeningCategory = 'motivational' | 'coding' | 'learning' | 'discipline';

const STORAGE_KEY = 'gamers_coding_quote_rotation_v1';

const CATEGORY_MAP: Record<QuoteCategory, readonly string[]> = {
  motivational: MOTIVATIONAL_QUOTES,
  coding: CODING_QUOTES,
  learning: LEARNING_QUOTES,
  discipline: DISCIPLINE_QUOTES,
  challenges: DAILY_CHALLENGES,
  closing: CLOSING_QUOTES,
};

const CATEGORY_LABELS: Record<QuoteCategory, string> = {
  motivational: 'Motivation',
  coding: 'Coding Craft',
  learning: 'Learning & Curiosity',
  discipline: 'Discipline & Consistency',
  challenges: 'Daily Challenge',
  closing: 'Session Farewell',
};

interface CategoryDeckState {
  unseen: number[];
  lastIndex: number | null;
}

interface PersistedRotationState {
  decks: Record<QuoteCategory, CategoryDeckState>;
  openingCategoryBag: OpeningCategory[];
  lastOpeningCategory: OpeningCategory | null;
  recentTexts: string[];
}

export interface RotatedQuote {
  category: QuoteCategory;
  label: string;
  text: string;
  remainingBeforeRefill: number;
  categoryTotal: number;
}

let memoryFallbackState: PersistedRotationState | null = null;

function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildShuffledIndices(length: number, avoidFirst: number | null, rng: () => number = Math.random): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  const shuffled = shuffleArray(indices, rng);
  // Pop occurs from the tail (`pop()`), so avoid matching `avoidFirst` at the tail when possible
  if (length > 1 && avoidFirst !== null && shuffled[shuffled.length - 1] === avoidFirst) {
    const swapIdx = 0;
    [shuffled[swapIdx], shuffled[shuffled.length - 1]] = [shuffled[shuffled.length - 1], shuffled[swapIdx]];
  }
  return shuffled;
}

function createInitialState(rng: () => number = Math.random): PersistedRotationState {
  return {
    decks: {
      motivational: { unseen: buildShuffledIndices(MOTIVATIONAL_QUOTES.length, null, rng), lastIndex: null },
      coding: { unseen: buildShuffledIndices(CODING_QUOTES.length, null, rng), lastIndex: null },
      learning: { unseen: buildShuffledIndices(LEARNING_QUOTES.length, null, rng), lastIndex: null },
      discipline: { unseen: buildShuffledIndices(DISCIPLINE_QUOTES.length, null, rng), lastIndex: null },
      challenges: { unseen: buildShuffledIndices(DAILY_CHALLENGES.length, null, rng), lastIndex: null },
      closing: { unseen: buildShuffledIndices(CLOSING_QUOTES.length, null, rng), lastIndex: null },
    },
    openingCategoryBag: shuffleArray(['motivational', 'coding', 'learning', 'discipline'], rng),
    lastOpeningCategory: null,
    recentTexts: [],
  };
}

function readState(rng: () => number = Math.random): PersistedRotationState {
  if (typeof window === 'undefined' || !window.localStorage) {
    if (!memoryFallbackState) memoryFallbackState = createInitialState(rng);
    return memoryFallbackState;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialState(rng);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as PersistedRotationState;
    if (!parsed?.decks?.motivational || !Array.isArray(parsed.openingCategoryBag)) {
      const fresh = createInitialState(rng);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return parsed;
  } catch {
    if (!memoryFallbackState) memoryFallbackState = createInitialState(rng);
    return memoryFallbackState;
  }
}

function writeState(state: PersistedRotationState): void {
  memoryFallbackState = state;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors gracefully
    }
  }
}

export function resetQuoteRotationState(): void {
  memoryFallbackState = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function drawFromCategory(category: QuoteCategory, rng: () => number = Math.random): RotatedQuote {
  const list = CATEGORY_MAP[category];
  const state = readState(rng);
  const deck = state.decks[category] || { unseen: [], lastIndex: null };

  // Clean out-of-range indices if collection size evolved
  deck.unseen = deck.unseen.filter((i) => Number.isInteger(i) && i >= 0 && i < list.length);
  if (deck.unseen.length === 0) {
    deck.unseen = buildShuffledIndices(list.length, deck.lastIndex, rng);
  }

  let pickedIdx = deck.unseen.pop()!;
  // Extra safety against immediate repeat or recent window collision
  if (list.length > 1 && state.recentTexts.includes(list[pickedIdx]) && deck.unseen.length > 0) {
    const altPos = deck.unseen.findIndex((idx) => !state.recentTexts.includes(list[idx]));
    if (altPos >= 0) {
      const altIdx = deck.unseen[altPos];
      deck.unseen[altPos] = pickedIdx;
      pickedIdx = altIdx;
    }
  }

  const text = list[pickedIdx];
  deck.lastIndex = pickedIdx;
  state.decks[category] = deck;
  state.recentTexts = [...state.recentTexts.slice(-24), text];
  writeState(state);

  return {
    category,
    label: CATEGORY_LABELS[category],
    text,
    remainingBeforeRefill: deck.unseen.length,
    categoryTotal: list.length,
  };
}

export function getOpeningQuote(rng: () => number = Math.random): RotatedQuote {
  const state = readState(rng);
  const allOpening: OpeningCategory[] = ['motivational', 'coding', 'learning', 'discipline'];

  if (!state.openingCategoryBag || state.openingCategoryBag.length === 0) {
    const bag = shuffleArray(allOpening, rng);
    if (bag.length > 1 && state.lastOpeningCategory && bag[bag.length - 1] === state.lastOpeningCategory) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    state.openingCategoryBag = bag;
  }

  let nextCategory = state.openingCategoryBag.pop()!;
  if (nextCategory === state.lastOpeningCategory && state.openingCategoryBag.length > 0) {
    const swapIdx = 0;
    const alt = state.openingCategoryBag[swapIdx];
    state.openingCategoryBag[swapIdx] = nextCategory;
    nextCategory = alt;
  }

  state.lastOpeningCategory = nextCategory;
  writeState(state);
  return drawFromCategory(nextCategory, rng);
}

export function getDailyChallenge(rng: () => number = Math.random): RotatedQuote {
  return drawFromCategory('challenges', rng);
}

export function getClosingQuote(rng: () => number = Math.random): RotatedQuote {
  return drawFromCategory('closing', rng);
}

export function getQuoteLibraryStats() {
  return {
    motivational: MOTIVATIONAL_QUOTES.length,
    coding: CODING_QUOTES.length,
    learning: LEARNING_QUOTES.length,
    discipline: DISCIPLINE_QUOTES.length,
    challenges: DAILY_CHALLENGES.length,
    closing: CLOSING_QUOTES.length,
    total:
      MOTIVATIONAL_QUOTES.length +
      CODING_QUOTES.length +
      LEARNING_QUOTES.length +
      DISCIPLINE_QUOTES.length +
      DAILY_CHALLENGES.length +
      CLOSING_QUOTES.length,
  };
}
