export const CONCEPT_COLORS = {
  variable: {
    bg: '#EFF6FF',
    border: '#93C5FD',
    accent: '#2563EB',
    text: '#1E3A8A',
    pill: '#DBEAFE',
    label: 'Variable',
  },
  math: {
    bg: '#FFFBEB',
    border: '#FCD34D',
    accent: '#D97706',
    text: '#78350F',
    pill: '#FEF3C7',
    label: 'Math',
  },
  loop: {
    bg: '#EEF2FF',
    border: '#A5B4FC',
    accent: '#4F46E5',
    text: '#312E81',
    pill: '#E0E7FF',
    label: 'Loop',
  },
  condition: {
    bg: '#ECFDF5',
    border: '#6EE7B7',
    accent: '#059669',
    text: '#064E3B',
    pill: '#D1FAE5',
    label: 'Condition',
  },
  function: {
    bg: '#FFF7ED',
    border: '#FDBA74',
    accent: '#EA580C',
    text: '#7C2D12',
    pill: '#FFEDD5',
    label: 'Function',
  },
  array: {
    bg: '#F0F9FF',
    border: '#7DD3FC',
    accent: '#0284C7',
    text: '#0C4A6E',
    pill: '#E0F2FE',
    label: 'Array',
  },
  linked_list: {
    bg: '#FAF5FF',
    border: '#D8B4FE',
    accent: '#9333EA',
    text: '#581C87',
    pill: '#F3E8FF',
    label: 'Linked List',
  },
  memory: {
    bg: '#F5F3FF',
    border: '#C4B5FD',
    accent: '#7C3AED',
    text: '#4C1D95',
    pill: '#EDE9FE',
    label: 'Memory',
  },
  error: {
    bg: '#FEF2F2',
    border: '#FCA5A5',
    accent: '#DC2626',
    text: '#7F1D1D',
    pill: '#FEE2E2',
    label: 'Error',
  },
  io: {
    bg: '#F5F5F4',
    border: '#D6D3D1',
    accent: '#57534E',
    text: '#1C1917',
    pill: '#E7E5E4',
    label: 'Output',
  },
  sql: {
    bg: '#ECFEFF',
    border: '#67E8F9',
    accent: '#0891B2',
    text: '#164E63',
    pill: '#CFFAFE',
    label: 'SQL Query',
  },
  web: {
    bg: '#FDF2F8',
    border: '#F9A8D4',
    accent: '#DB2777',
    text: '#831843',
    pill: '#FCE7F3',
    label: 'DOM & Style',
  },
} as const;

export type ConceptColorKey = keyof typeof CONCEPT_COLORS;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 26,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 210,
  damping: 24,
  mass: 0.9,
};

export const MOTION_DURATION = {
  fast: 0.25,
  normal: 0.45,
  slow: 0.75,
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
