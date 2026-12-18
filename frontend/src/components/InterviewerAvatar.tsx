import React from 'react';
import { motion } from 'framer-motion';
import { MayuraMascot } from './MayuraMascot';

export type InterviewerAnimalId = 'mayura' | 'lion' | 'owl' | 'fox' | 'elephant';

interface Props {
  animal: InterviewerAnimalId;
  speaking?: boolean;
  listening?: boolean;
  thinking?: boolean;
  reducedMotion?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const InterviewerAvatar: React.FC<Props> = ({
  animal,
  speaking = false,
  listening = false,
  thinking = false,
  reducedMotion = false,
  size = 'md',
}) => {
  if (animal === 'mayura') {
    return (
      <MayuraMascot
        state={speaking ? 'speaking' : listening ? 'listening' : thinking ? 'thinking' : 'teaching'}
        size={size}
        reducedMotion={reducedMotion}
        interactive={false}
      />
    );
  }

  const dims = size === 'sm' ? 'h-12 w-12' : size === 'lg' ? 'h-24 w-24' : 'h-16 w-16';
  const pulseAnim =
    reducedMotion || (!speaking && !listening)
      ? undefined
      : speaking
      ? { scale: [1, 1.05, 1], y: [0, -2, 0] }
      : { rotate: [0, 2, -2, 0] };

  return (
    <motion.div
      animate={pulseAnim}
      transition={{ duration: speaking ? 0.85 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
      className={`relative shrink-0 select-none ${dims}`}
      aria-label={`${animal} AI interviewer avatar`}
    >
      {speaking && !reducedMotion && (
        <motion.span
          animate={{ scale: [0.95, 1.15, 0.95], opacity: [0.4, 0.85, 0.4] }}
          transition={{ duration: 1.1, repeat: Infinity }}
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#14B8A6]"
        />
      )}

      {animal === 'lion' && (
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <circle cx="50" cy="52" r="38" fill="#92400E" stroke="#0F172A" strokeWidth="2" />
          <circle cx="50" cy="52" r="31" fill="#B45309" />
          <circle cx="32" cy="28" r="7" fill="#D97706" stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="68" cy="28" r="7" fill="#D97706" stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="50" cy="54" r="24" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.6" />
          <circle cx="41" cy="49" r="3.5" fill="#0F172A" />
          <circle cx="59" cy="49" r="3.5" fill="#0F172A" />
          <circle cx="40" cy="48" r="1.1" fill="#FFFFFF" />
          <circle cx="58" cy="48" r="1.1" fill="#FFFFFF" />
          <path d="M 36 43 L 45 45 M 64 43 L 55 45" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
          <polygon points="46,56 54,56 50,62" fill="#78350F" />
          <path d="M 43 66 Q 50 70 57 66" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}

      {animal === 'owl' && (
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <ellipse cx="50" cy="56" rx="30" ry="33" fill="#334155" stroke="#0F172A" strokeWidth="2" />
          <polygon points="27,32 37,20 42,35" fill="#475569" stroke="#0F172A" strokeWidth="1.4" />
          <polygon points="73,32 63,20 58,35" fill="#475569" stroke="#0F172A" strokeWidth="1.4" />
          <circle cx="39" cy="47" r="10.5" fill="#F8FAFC" stroke="#D97706" strokeWidth="2" />
          <circle cx="61" cy="47" r="10.5" fill="#F8FAFC" stroke="#D97706" strokeWidth="2" />
          <circle cx="39" cy="47" r="4.2" fill="#0F172A" />
          <circle cx="61" cy="47" r="4.2" fill="#0F172A" />
          <circle cx="37.5" cy="45.5" r="1.4" fill="#FFFFFF" />
          <circle cx="59.5" cy="45.5" r="1.4" fill="#FFFFFF" />
          <polygon points="46,53 54,53 50,62" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.2" />
          <ellipse cx="50" cy="74" rx="16" ry="11" fill="#64748B" />
        </svg>
      )}

      {animal === 'fox' && (
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <polygon points="22,42 30,16 44,34" fill="#EA580C" stroke="#0F172A" strokeWidth="1.8" />
          <polygon points="78,42 70,16 56,34" fill="#EA580C" stroke="#0F172A" strokeWidth="1.8" />
          <polygon points="50,82 20,50 32,32 68,32 80,50" fill="#EA580C" stroke="#0F172A" strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="50,82 24,53 42,60 50,70 58,60 76,53" fill="#FFF7ED" />
          <circle cx="40" cy="49" r="3.4" fill="#0F172A" />
          <circle cx="60" cy="49" r="3.4" fill="#0F172A" />
          <circle cx="39" cy="48" r="1.1" fill="#FFFFFF" />
          <circle cx="59" cy="48" r="1.1" fill="#FFFFFF" />
          <circle cx="50" cy="74" r="3.5" fill="#0F172A" />
        </svg>
      )}

      {animal === 'elephant' && (
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <ellipse cx="22" cy="50" rx="15" ry="22" fill="#64748B" stroke="#0F172A" strokeWidth="1.8" />
          <ellipse cx="78" cy="50" rx="15" ry="22" fill="#64748B" stroke="#0F172A" strokeWidth="1.8" />
          <circle cx="50" cy="49" r="26" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.8" />
          <circle cx="40" cy="45" r="3.2" fill="#0F172A" />
          <circle cx="60" cy="45" r="3.2" fill="#0F172A" />
          <circle cx="39" cy="44" r="1" fill="#FFFFFF" />
          <circle cx="59" cy="44" r="1" fill="#FFFFFF" />
          <path d="M 45 55 Q 45 78 55 84 Q 60 85 59 79 Q 53 74 54 55" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.8" />
          <path d="M 36 58 Q 31 67 38 69" fill="none" stroke="#F8FAFC" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M 64 58 Q 69 67 62 69" fill="none" stroke="#F8FAFC" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )}
    </motion.div>
  );
};
