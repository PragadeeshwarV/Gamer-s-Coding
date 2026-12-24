export type SceneVariationId = 'overhead_arc' | 'horizon_glide' | 'lateral_inspect';

const VARIATION_ORDER: SceneVariationId[] = [
  'overhead_arc',
  'horizon_glide',
  'lateral_inspect',
];

const ENTRY_SEQ_KEY = 'gc_scene_var_seq_v1';
const SEEN_SCOPES_KEY = 'gc_seen_scene_scopes_v1';

export interface EntryVariationSelection {
  variation: SceneVariationId;
  variationIndex: number;
  isRepeatVisit: boolean;
}

/**
 * Selects an intentional architectural camera/lighting opening variation per navigation entry
 * (never shifting mid-scroll or moving controls) and detects repeat visits for faster arrival.
 */
export function selectEntryVariation(scope: string): EntryVariationSelection {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return { variation: 'overhead_arc', variationIndex: 0, isRepeatVisit: false };
  }
  try {
    const rawSeq = Number(window.sessionStorage.getItem(ENTRY_SEQ_KEY) || '0');
    const nextIdx = Number.isFinite(rawSeq) ? rawSeq : 0;
    window.sessionStorage.setItem(ENTRY_SEQ_KEY, String((nextIdx + 1) % 10000));

    const seenRaw = window.sessionStorage.getItem(SEEN_SCOPES_KEY);
    const seenList: string[] = seenRaw ? (JSON.parse(seenRaw) as string[]) : [];
    const isRepeatVisit = seenList.includes(scope);
    if (!isRepeatVisit) {
      window.sessionStorage.setItem(SEEN_SCOPES_KEY, JSON.stringify([...seenList, scope]));
    }

    return {
      variation: VARIATION_ORDER[nextIdx % VARIATION_ORDER.length],
      variationIndex: nextIdx % VARIATION_ORDER.length,
      isRepeatVisit,
    };
  } catch {
    return { variation: 'overhead_arc', variationIndex: 0, isRepeatVisit: false };
  }
}
