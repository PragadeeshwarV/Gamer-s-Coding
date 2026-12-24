import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export type InterviewerAnimalId = 'mayura' | 'lion' | 'owl' | 'fox' | 'elephant';

interface Props {
  animal: InterviewerAnimalId;
  speaking?: boolean;
  listening?: boolean;
  thinking?: boolean;
  reducedMotion?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const PANEL_META: Record<
  InterviewerAnimalId,
  { initials: string; roleCode: string; accent: string; bg: string }
> = {
  mayura: { initials: 'AC', roleCode: 'COORDINATOR', accent: '#DC415F', bg: '#0E2216' },
  lion: { initials: 'MV', roleCode: 'SYSTEMS LEAD', accent: '#60A5FA', bg: '#0F172A' },
  owl: { initials: 'EC', roleCode: 'ANALYTICAL', accent: '#A78BFA', bg: '#1E1B4B' },
  fox: { initials: 'DR', roleCode: 'CODING LEAD', accent: '#34D399', bg: '#064E3B' },
  elephant: { initials: 'NK', roleCode: 'MANAGERIAL', accent: '#FBBF24', bg: '#1F2937' },
};

export const InterviewerAvatar: React.FC<Props> = ({
  animal,
  speaking = false,
  listening = false,
  thinking = false,
  reducedMotion = false,
  size = 'md',
}) => {
  const systemReducedMotion = useReducedMotion();
  const reduceMotion = reducedMotion || Boolean(systemReducedMotion);
  const meta = PANEL_META[animal] || PANEL_META.mayura;

  const dims =
    size === 'sm'
      ? 'h-12 w-12 text-xs'
      : size === 'lg'
      ? 'h-20 w-20 text-lg'
      : 'h-14 w-14 text-sm';

  return (
    <motion.div
      animate={
        reduceMotion || (!speaking && !listening && !thinking)
          ? undefined
          : speaking
          ? { scale: [1, 1.03, 1] }
          : { opacity: [0.92, 1, 0.92] }
      }
      transition={{ duration: speaking ? 1.0 : 2.2, repeat: Infinity, ease: 'easeInOut' }}
      className={`relative flex shrink-0 select-none flex-col items-center justify-center rounded-2xl border font-mono font-bold text-white shadow-sm ${dims}`}
      style={{
        backgroundColor: meta.bg,
        borderColor: speaking ? meta.accent : 'rgba(148,163,184,0.35)',
      }}
      aria-label={`AI Interview Simulation panelist ${meta.initials}`}
    >
      {speaking && !reduceMotion && (
        <motion.span
          animate={{ scale: [0.96, 1.12, 0.96], opacity: [0.35, 0.8, 0.35] }}
          transition={{ duration: 1.2, repeat: Infinity }}
          className="pointer-events-none absolute -inset-1 rounded-2xl border-2"
          style={{ borderColor: meta.accent }}
        />
      )}
      <span className="tracking-wider">{meta.initials}</span>
      <span
        className="mt-0.5 text-[8px] font-bold tracking-[0.14em]"
        style={{ color: meta.accent }}
      >
        AI
      </span>
    </motion.div>
  );
};
