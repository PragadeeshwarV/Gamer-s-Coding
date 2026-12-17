import type { CinematicSoundProfile } from '@engine/cinematicAudio';

export type CinematicStyleFamily =
  | 'first_visit'
  | 'monolith_architectural'
  | 'mayura_kinetic'
  | 'camera_trajectory'
  | 'lighting_sweep'
  | 'rare_peacock_gala'
  | 'closing_farewell';

export type GCRevealStyle =
  | 'z_interlock'
  | 'x_converge'
  | 'pedestal_emergence'
  | 'macro_bevel_sweep'
  | 'poised_presence';

export type MayuraMotionStyle =
  | 'walk_diagonal_greet'
  | 'wing_cadence_settle'
  | 'turn_from_emblem'
  | 'observer_strides'
  | 'center_gala_fan'
  | 'profile_silhouette_step'
  | 'graceful_bow_farewell'
  | 'crest_turn_farewell';

export type CameraTrajectoryStyle =
  | 'dolly_center_reveal'
  | 'lateral_steadicam'
  | 'overhead_crane_descent'
  | 'low_hero_ascent'
  | 'orbital_studio_arc'
  | 'macro_pullback'
  | 'twilight_retreat';

export interface CinematicSequenceSpec {
  id: string;
  mode: 'opening' | 'closing';
  title: string;
  subtitle: string;
  styleFamily: CinematicStyleFamily;
  durationSec: number;
  isRare?: boolean;
  firstTimeOnly?: boolean;
  gcReveal: GCRevealStyle;
  mayuraMotion: MayuraMotionStyle;
  cameraPath: CameraTrajectoryStyle;
  soundProfile: CinematicSoundProfile;
  bgColorHex: number;
  keyColorHex: number;
  rimColorHex: number;
  accentColorHex: number;
  keySweepFromX: number;
  keySweepToX: number;
  fullFeatherGala?: boolean;
}

export const OPENING_SEQUENCES: readonly CinematicSequenceSpec[] = [
  {
    id: 'first-time-atelier-welcome',
    mode: 'opening',
    title: 'First-Time Atelier Welcome',
    subtitle: 'Welcome to Your Visual Studio',
    styleFamily: 'first_visit',
    durationSec: 7.2,
    firstTimeOnly: true,
    gcReveal: 'z_interlock',
    mayuraMotion: 'walk_diagonal_greet',
    cameraPath: 'overhead_crane_descent',
    soundProfile: 'warm_horizon',
    bgColorHex: 0x0b1220,
    keyColorHex: 0xfff8ed,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -2.4,
    keySweepToX: 3.8,
  },
  {
    id: 'titanium-lock-precision',
    mode: 'opening',
    title: 'Titanium Lock Precision',
    subtitle: 'Architectural Precision',
    styleFamily: 'monolith_architectural',
    durationSec: 5.6,
    gcReveal: 'macro_bevel_sweep',
    mayuraMotion: 'profile_silhouette_step',
    cameraPath: 'macro_pullback',
    soundProfile: 'titanium_lock',
    bgColorHex: 0x08101c,
    keyColorHex: 0xf8fafc,
    rimColorHex: 0x14b8a6,
    accentColorHex: 0xd97706,
    keySweepFromX: -3.5,
    keySweepToX: 4.0,
  },
  {
    id: 'emerald-corridor-glide',
    mode: 'opening',
    title: 'Emerald Corridor Glide',
    subtitle: 'Visual Execution Flow',
    styleFamily: 'camera_trajectory',
    durationSec: 6.0,
    gcReveal: 'z_interlock',
    mayuraMotion: 'turn_from_emblem',
    cameraPath: 'lateral_steadicam',
    soundProfile: 'emerald_glide',
    bgColorHex: 0x07151c,
    keyColorHex: 0xecfeff,
    rimColorHex: 0x10b981,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -1.6,
    keySweepToX: 3.4,
  },
  {
    id: 'peacock-step-forward',
    mode: 'opening',
    title: 'Mayura Studio Entrance',
    subtitle: 'Guided Step-by-Step Learning',
    styleFamily: 'mayura_kinetic',
    durationSec: 6.4,
    gcReveal: 'poised_presence',
    mayuraMotion: 'walk_diagonal_greet',
    cameraPath: 'dolly_center_reveal',
    soundProfile: 'peacock_fanfare',
    bgColorHex: 0x0b1220,
    keyColorHex: 0xfff8ed,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xfbbf24,
    keySweepFromX: 2.2,
    keySweepToX: 3.8,
  },
  {
    id: 'overhead-compass-descent',
    mode: 'opening',
    title: 'Overhead Compass Descent',
    subtitle: 'See Every Layer Clearly',
    styleFamily: 'camera_trajectory',
    durationSec: 5.9,
    gcReveal: 'pedestal_emergence',
    mayuraMotion: 'wing_cadence_settle',
    cameraPath: 'overhead_crane_descent',
    soundProfile: 'crystalline_rise',
    bgColorHex: 0x0a1324,
    keyColorHex: 0xe2e8f0,
    rimColorHex: 0x38bdf8,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -2.0,
    keySweepToX: 3.2,
  },
  {
    id: 'twilight-bronze-eclipse',
    mode: 'opening',
    title: 'Bronze Eclipse Sweep',
    subtitle: 'Craftsmanship in Code',
    styleFamily: 'lighting_sweep',
    durationSec: 5.8,
    gcReveal: 'macro_bevel_sweep',
    mayuraMotion: 'turn_from_emblem',
    cameraPath: 'dolly_center_reveal',
    soundProfile: 'twilight_eclipse',
    bgColorHex: 0x0c101b,
    keyColorHex: 0xffedd5,
    rimColorHex: 0xf59e0b,
    accentColorHex: 0x14b8a6,
    keySweepFromX: -4.4,
    keySweepToX: 4.4,
  },
  {
    id: 'split-monolith-converge',
    mode: 'opening',
    title: 'Dual-Axis Convergence',
    subtitle: 'Interlocking Logic & Design',
    styleFamily: 'monolith_architectural',
    durationSec: 5.7,
    gcReveal: 'x_converge',
    mayuraMotion: 'profile_silhouette_step',
    cameraPath: 'orbital_studio_arc',
    soundProfile: 'atelier_brass',
    bgColorHex: 0x09111e,
    keyColorHex: 0xf8fafc,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xd97706,
    keySweepFromX: 3.0,
    keySweepToX: -1.8,
  },
  {
    id: 'gentle-emblem-inspection',
    mode: 'opening',
    title: 'Curious Turn Greeting',
    subtitle: 'Ask Why at Every Step',
    styleFamily: 'mayura_kinetic',
    durationSec: 6.2,
    gcReveal: 'z_interlock',
    mayuraMotion: 'turn_from_emblem',
    cameraPath: 'lateral_steadicam',
    soundProfile: 'warm_horizon',
    bgColorHex: 0x0b1523,
    keyColorHex: 0xfef3c7,
    rimColorHex: 0x14b8a6,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -2.2,
    keySweepToX: 3.6,
  },
  {
    id: 'diagonal-low-hero',
    mode: 'opening',
    title: 'Monument Low Ascent',
    subtitle: 'Built for Real Understanding',
    styleFamily: 'camera_trajectory',
    durationSec: 5.8,
    gcReveal: 'pedestal_emergence',
    mayuraMotion: 'walk_diagonal_greet',
    cameraPath: 'low_hero_ascent',
    soundProfile: 'atelier_brass',
    bgColorHex: 0x080f1d,
    keyColorHex: 0xfff7ed,
    rimColorHex: 0x0d9488,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -3.0,
    keySweepToX: 3.6,
  },
  {
    id: 'peacock-wing-cadence',
    mode: 'opening',
    title: 'Wing Cadence & Poise',
    subtitle: 'Calm Visual Mastery',
    styleFamily: 'mayura_kinetic',
    durationSec: 6.4,
    gcReveal: 'poised_presence',
    mayuraMotion: 'wing_cadence_settle',
    cameraPath: 'orbital_studio_arc',
    soundProfile: 'peacock_fanfare',
    bgColorHex: 0x091420,
    keyColorHex: 0xf0fdfa,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xfbbf24,
    keySweepFromX: 1.5,
    keySweepToX: 4.0,
  },
  {
    id: 'nordic-silver-studio',
    mode: 'opening',
    title: 'Silver Key Parallax',
    subtitle: 'Crisp Clarity First',
    styleFamily: 'lighting_sweep',
    durationSec: 5.5,
    gcReveal: 'z_interlock',
    mayuraMotion: 'observer_strides',
    cameraPath: 'macro_pullback',
    soundProfile: 'nordic_pulse',
    bgColorHex: 0x0d1526,
    keyColorHex: 0xffffff,
    rimColorHex: 0x94a3b8,
    accentColorHex: 0x14b8a6,
    keySweepFromX: 4.0,
    keySweepToX: -2.8,
  },
  {
    id: 'orbiting-studio-arc',
    mode: 'opening',
    title: 'Studio Orbital Arc',
    subtitle: 'Explore Code From Every Angle',
    styleFamily: 'camera_trajectory',
    durationSec: 6.3,
    gcReveal: 'x_converge',
    mayuraMotion: 'turn_from_emblem',
    cameraPath: 'orbital_studio_arc',
    soundProfile: 'emerald_glide',
    bgColorHex: 0x081321,
    keyColorHex: 0xe0f2fe,
    rimColorHex: 0x14b8a6,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -2.8,
    keySweepToX: 3.5,
  },
  {
    id: 'pedestal-emergence',
    mode: 'opening',
    title: 'Plinth Emergence',
    subtitle: 'Foundations That Last',
    styleFamily: 'monolith_architectural',
    durationSec: 5.9,
    gcReveal: 'pedestal_emergence',
    mayuraMotion: 'observer_strides',
    cameraPath: 'low_hero_ascent',
    soundProfile: 'titanium_lock',
    bgColorHex: 0x0a111f,
    keyColorHex: 0xf8fafc,
    rimColorHex: 0x0d9488,
    accentColorHex: 0xd97706,
    keySweepFromX: -1.5,
    keySweepToX: 3.9,
  },
  {
    id: 'spotlight-duet-reveal',
    mode: 'opening',
    title: 'Studio Spotlight Duet',
    subtitle: 'Code Studio & AI Tutor',
    styleFamily: 'lighting_sweep',
    durationSec: 6.1,
    gcReveal: 'x_converge',
    mayuraMotion: 'profile_silhouette_step',
    cameraPath: 'lateral_steadicam',
    soundProfile: 'crystalline_rise',
    bgColorHex: 0x09101c,
    keyColorHex: 0xfff8ed,
    rimColorHex: 0x38bdf8,
    accentColorHex: 0xf59e0b,
    keySweepFromX: -4.2,
    keySweepToX: 4.2,
  },
  {
    id: 'curious-observer-approach',
    mode: 'opening',
    title: 'Measured Studio Approach',
    subtitle: 'Step-by-Step Curiosity',
    styleFamily: 'mayura_kinetic',
    durationSec: 6.4,
    gcReveal: 'z_interlock',
    mayuraMotion: 'observer_strides',
    cameraPath: 'dolly_center_reveal',
    soundProfile: 'nordic_pulse',
    bgColorHex: 0x0b1322,
    keyColorHex: 0xf1f5f9,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xd97706,
    keySweepFromX: 2.5,
    keySweepToX: -1.5,
  },
  // 3 RARE SPECIAL ENTRANCES (Mayura Full Feather Gala + Distinctive Fanfare)
  {
    id: 'rare-royal-plume-crescendo',
    mode: 'opening',
    title: 'Rare: Royal Plume Gala',
    subtitle: 'Special Studio Entrance',
    styleFamily: 'rare_peacock_gala',
    durationSec: 7.4,
    isRare: true,
    fullFeatherGala: true,
    gcReveal: 'z_interlock',
    mayuraMotion: 'center_gala_fan',
    cameraPath: 'dolly_center_reveal',
    soundProfile: 'grand_plume_fanfare',
    bgColorHex: 0x071222,
    keyColorHex: 0xfffbeb,
    rimColorHex: 0x2dd4bf,
    accentColorHex: 0xfbbf24,
    keySweepFromX: -3.2,
    keySweepToX: 3.6,
  },
  {
    id: 'rare-emerald-eclipse-fan',
    mode: 'opening',
    title: 'Rare: Emerald Halo Fan',
    subtitle: 'Special Mayura Display',
    styleFamily: 'rare_peacock_gala',
    durationSec: 7.2,
    isRare: true,
    fullFeatherGala: true,
    gcReveal: 'macro_bevel_sweep',
    mayuraMotion: 'center_gala_fan',
    cameraPath: 'low_hero_ascent',
    soundProfile: 'grand_plume_fanfare',
    bgColorHex: 0x06151c,
    keyColorHex: 0xecfeff,
    rimColorHex: 0x10b981,
    accentColorHex: 0xf59e0b,
    keySweepFromX: 3.6,
    keySweepToX: -2.4,
  },
  {
    id: 'rare-golden-keystone-procession',
    mode: 'opening',
    title: 'Rare: Golden Keystone Gala',
    subtitle: 'Collector Showcase',
    styleFamily: 'rare_peacock_gala',
    durationSec: 7.3,
    isRare: true,
    fullFeatherGala: true,
    gcReveal: 'x_converge',
    mayuraMotion: 'center_gala_fan',
    cameraPath: 'orbital_studio_arc',
    soundProfile: 'grand_plume_fanfare',
    bgColorHex: 0x0b101b,
    keyColorHex: 0xffedd5,
    rimColorHex: 0xf59e0b,
    accentColorHex: 0x2dd4bf,
    keySweepFromX: -3.8,
    keySweepToX: 3.8,
  },
];

export const CLOSING_SEQUENCES: readonly CinematicSequenceSpec[] = [
  {
    id: 'closing-serene-twilight-bow',
    mode: 'closing',
    title: 'Twilight Farewell Bow',
    subtitle: 'Until Tomorrow',
    styleFamily: 'closing_farewell',
    durationSec: 5.4,
    gcReveal: 'poised_presence',
    mayuraMotion: 'graceful_bow_farewell',
    cameraPath: 'twilight_retreat',
    soundProfile: 'serene_farewell',
    bgColorHex: 0x09101c,
    keyColorHex: 0xffedd5,
    rimColorHex: 0xf59e0b,
    accentColorHex: 0x2dd4bf,
    keySweepFromX: 3.2,
    keySweepToX: 1.8,
  },
  {
    id: 'closing-amber-silhouette',
    mode: 'closing',
    title: 'Amber Horizon Farewell',
    subtitle: 'Rest & Keep Growing',
    styleFamily: 'closing_farewell',
    durationSec: 5.5,
    gcReveal: 'poised_presence',
    mayuraMotion: 'crest_turn_farewell',
    cameraPath: 'orbital_studio_arc',
    soundProfile: 'twilight_eclipse',
    bgColorHex: 0x0b0f19,
    keyColorHex: 0xfef3c7,
    rimColorHex: 0xd97706,
    accentColorHex: 0x14b8a6,
    keySweepFromX: -2.6,
    keySweepToX: 3.2,
  },
  {
    id: 'closing-peacock-retreat',
    mode: 'closing',
    title: 'Quiet Studio Closing',
    subtitle: 'Progress Saved Safely',
    styleFamily: 'closing_farewell',
    durationSec: 5.2,
    gcReveal: 'poised_presence',
    mayuraMotion: 'graceful_bow_farewell',
    cameraPath: 'macro_pullback',
    soundProfile: 'serene_farewell',
    bgColorHex: 0x08111e,
    keyColorHex: 0xf8fafc,
    rimColorHex: 0x14b8a6,
    accentColorHex: 0xf59e0b,
    keySweepFromX: 2.0,
    keySweepToX: -1.5,
  },
];

const STORAGE_KEY = 'gamers_coding_cinematic_history_v1';

interface CinematicHistoryState {
  hasVisitedBefore: boolean;
  visitCount: number;
  unseenRegularIds: string[];
  unseenRareIds: string[];
  unseenClosingIds: string[];
  lastOpeningId: string | null;
  lastStyleFamily: CinematicStyleFamily | null;
  lastClosingId: string | null;
}

let memoryHistory: CinematicHistoryState | null = null;

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const REGULAR_IDS = OPENING_SEQUENCES.filter((s) => !s.firstTimeOnly && !s.isRare).map((s) => s.id);
const RARE_IDS = OPENING_SEQUENCES.filter((s) => s.isRare).map((s) => s.id);
const CLOSING_IDS = CLOSING_SEQUENCES.map((s) => s.id);

function defaultHistory(rng: () => number = Math.random): CinematicHistoryState {
  return {
    hasVisitedBefore: false,
    visitCount: 0,
    unseenRegularIds: shuffle(REGULAR_IDS, rng),
    unseenRareIds: shuffle(RARE_IDS, rng),
    unseenClosingIds: shuffle(CLOSING_IDS, rng),
    lastOpeningId: null,
    lastStyleFamily: null,
    lastClosingId: null,
  };
}

function readHistory(rng: () => number = Math.random): CinematicHistoryState {
  if (typeof window === 'undefined' || !window.localStorage) {
    if (!memoryHistory) memoryHistory = defaultHistory(rng);
    return memoryHistory;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = defaultHistory(rng);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as CinematicHistoryState;
    if (!Array.isArray(parsed.unseenRegularIds) || !Array.isArray(parsed.unseenClosingIds)) {
      const fresh = defaultHistory(rng);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return parsed;
  } catch {
    if (!memoryHistory) memoryHistory = defaultHistory(rng);
    return memoryHistory;
  }
}

function writeHistory(state: CinematicHistoryState): void {
  memoryHistory = state;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota limits
    }
  }
}

export function resetCinematicHistory(): void {
  memoryHistory = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

function findSequenceById(list: readonly CinematicSequenceSpec[], id: string): CinematicSequenceSpec {
  return list.find((s) => s.id === id) || list[0];
}

/**
 * Selects a fresh, non-repeating opening sequence for this visit.
 * - First-time visitors always experience the signature First-Time Atelier Welcome.
 * - Returning visitors never get identical IDs or visually matching consecutive style families.
 * - Rare full-feather Mayura Gala entrances trigger ~16% of returning visits (after visit 2).
 */
export function selectOpeningCinematic(rng: () => number = Math.random): {
  sequence: CinematicSequenceSpec;
  isFirstVisit: boolean;
} {
  const state = readHistory(rng);

  if (!state.hasVisitedBefore) {
    const firstSeq = findSequenceById(OPENING_SEQUENCES, 'first-time-atelier-welcome');
    state.hasVisitedBefore = true;
    state.visitCount = 1;
    state.lastOpeningId = firstSeq.id;
    state.lastStyleFamily = firstSeq.styleFamily;
    writeHistory(state);
    return { sequence: firstSeq, isFirstVisit: true };
  }

  state.visitCount += 1;

  const allowRare =
    state.visitCount >= 3 &&
    state.lastStyleFamily !== 'rare_peacock_gala' &&
    rng() < 0.16;

  if (allowRare) {
    let rarePool = state.unseenRareIds.filter((id) => RARE_IDS.includes(id));
    if (rarePool.length === 0) {
      rarePool = shuffle(RARE_IDS, rng);
    }
    const pickedId = rarePool.pop()!;
    state.unseenRareIds = rarePool;
    const seq = findSequenceById(OPENING_SEQUENCES, pickedId);
    state.lastOpeningId = seq.id;
    state.lastStyleFamily = seq.styleFamily;
    writeHistory(state);
    return { sequence: seq, isFirstVisit: false };
  }

  let pool = state.unseenRegularIds.filter((id) => REGULAR_IDS.includes(id));
  if (pool.length === 0) {
    pool = shuffle(REGULAR_IDS, rng);
  }

  // Prefer a sequence whose styleFamily differs from the previous visit so consecutive entrances feel truly distinct
  let pickedIndex = pool.length - 1;
  for (let i = pool.length - 1; i >= 0; i--) {
    const candidate = findSequenceById(OPENING_SEQUENCES, pool[i]);
    if (candidate.id !== state.lastOpeningId && candidate.styleFamily !== state.lastStyleFamily) {
      pickedIndex = i;
      break;
    }
  }

  const [pickedId] = pool.splice(pickedIndex, 1);
  state.unseenRegularIds = pool;
  const seq = findSequenceById(OPENING_SEQUENCES, pickedId);
  state.lastOpeningId = seq.id;
  state.lastStyleFamily = seq.styleFamily;
  writeHistory(state);
  return { sequence: seq, isFirstVisit: false };
}

/**
 * Selects a distinct Exit/Farewell choreography without repeating immediately.
 */
export function selectClosingCinematic(rng: () => number = Math.random): CinematicSequenceSpec {
  const state = readHistory(rng);
  let pool = state.unseenClosingIds.filter((id) => CLOSING_IDS.includes(id));
  if (pool.length === 0) {
    pool = shuffle(CLOSING_IDS, rng);
    if (pool.length > 1 && pool[pool.length - 1] === state.lastClosingId) {
      [pool[0], pool[pool.length - 1]] = [pool[pool.length - 1], pool[0]];
    }
  }
  const pickedId = pool.pop()!;
  state.unseenClosingIds = pool;
  state.lastClosingId = pickedId;
  writeHistory(state);
  return findSequenceById(CLOSING_SEQUENCES, pickedId);
}
