import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SPRING_SNAPPY } from '@engine/themeTokens';

export type MayuraState =
  | 'welcome'
  | 'teaching'
  | 'thinking'
  | 'explaining'
  | 'correct_celebration'
  | 'incorrect_encouragement'
  | 'surprise'
  | 'confused'
  | 'lesson_complete'
  | 'speaking'
  | 'listening';

interface Props {
  state?: MayuraState;
  message?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  reducedMotion?: boolean;
  className?: string;
  interactive?: boolean;
  onActionClick?: () => void;
  actionLabel?: string;
  customization?: {
    accessory?: string;
    effect?: string;
    background?: string;
  };
}

const MAYURA_TIPS = [
  'Tap any variable box or step in the timeline to inspect how data changes.',
  'Pause on any line and ask me why a value changed or what happens next.',
  'Every strong engineer started from line 1. One concept at a time.',
  'Try predicting the next line before clicking Next to build intuition faster.',
];

const FEATHER_ANGLES = [-60, -40, -20, 0, 20, 40, 60];

export const MayuraMascot: React.FC<Props> = ({
  state = 'welcome',
  message,
  size = 'md',
  reducedMotion = false,
  className = '',
  interactive = true,
  onActionClick,
  actionLabel,
  customization,
}) => {
  const [tipIdx, setTipIdx] = useState<number | null>(null);
  const accessory = customization?.accessory || 'none';
  const effect = customization?.effect || 'none';
  const bgStyle = customization?.background || 'default';

  const dims =
    size === 'xs'
      ? 'h-10 w-10'
      : size === 'sm'
      ? 'h-14 w-14'
      : size === 'lg'
      ? 'h-28 w-28'
      : 'h-20 w-20';

  const isCelebrate = state === 'correct_celebration' || state === 'lesson_complete';
  const isEncouraging = state === 'incorrect_encouragement';
  const isThinking = state === 'thinking';
  const isConfused = state === 'confused';
  const isSurprise = state === 'surprise';
  const isSpeaking = state === 'speaking' || state === 'explaining';
  const isListening = state === 'listening';
  const isWideFan =
    state === 'welcome' ||
    state === 'correct_celebration' ||
    state === 'lesson_complete' ||
    state === 'surprise';
  const isFolded = state === 'thinking' || state === 'confused';

  const fanSpreadFactor = isWideFan ? 1.0 : isFolded ? 0.36 : 0.72;

  const headAnim = reducedMotion
    ? {}
    : isCelebrate
    ? { y: [0, -4, 0, -2, 0], rotate: [0, -3, 3, 0] }
    : isConfused
    ? { rotate: [0, -8, -6, -8] }
    : isListening
    ? { rotate: [0, 3, 0, -2, 0], y: [0, -1, 0] }
    : isThinking
    ? { rotate: [0, 4, 0], y: [0, -1.5, 0] }
    : isEncouraging
    ? { y: [0, 1.5, 0], rotate: [0, -2, 2, 0] }
    : isSurprise
    ? { y: [0, -3, 0], scale: [1, 1.03, 1] }
    : { y: [0, -1.5, 0] };

  const headTransition = isCelebrate
    ? { duration: 1.0, repeat: 1 }
    : { duration: 3.0, repeat: Infinity, ease: 'easeInOut' as const };

  const handleClick = () => {
    if (!interactive) return;
    setTipIdx((prev) => (prev === null ? 0 : (prev + 1) % MAYURA_TIPS.length));
  };

  const bubbleText = tipIdx !== null ? MAYURA_TIPS[tipIdx] : message;

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <motion.button
        type="button"
        onClick={handleClick}
        whileHover={reducedMotion || !interactive ? undefined : { scale: 1.04, y: -1.5 }}
        whileTap={reducedMotion || !interactive ? undefined : { scale: 0.97 }}
        aria-label="Mayura the Peacock teaching companion"
        title={interactive ? 'Click Mayura for a learning tip' : undefined}
        className={`relative shrink-0 select-none focus:outline-none ${dims}`}
      >
        {/* Crisp Vector Celebration Spark Marks */}
        {isCelebrate && !reducedMotion && (
          <motion.svg
            viewBox="0 0 24 24"
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.1, 0.85] }}
            transition={{ duration: 1.3, repeat: Infinity }}
            className="pointer-events-none absolute -top-1.5 -right-1 h-4 w-4 text-[#F59E0B]"
            fill="currentColor"
          >
            <polygon points="12,2 14.5,9.5 22,12 14.5,14.5 12,22 9.5,14.5 2,12 9.5,9.5" />
          </motion.svg>
        )}

        {/* Vector Question Indicator */}
        {isConfused && (
          <motion.span
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-none absolute -top-1 right-0 flex h-5 w-5 items-center justify-center rounded-full border border-[#F8FAFC] bg-[#D97706] shadow-xs"
          >
            <svg viewBox="0 0 16 16" className="h-3 w-3 text-white" fill="none">
              <path
                d="M 5.8 5.8 C 5.8 4.6 6.8 3.8 8 3.8 C 9.2 3.8 10.2 4.6 10.2 5.7 C 10.2 6.8 9 7.3 8.2 8.2 V 9.2"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="8.2" cy="12" r="1" fill="currentColor" />
            </svg>
          </motion.span>
        )}

        {/* Vector Discovery / Surprise Indicator */}
        {isSurprise && (
          <motion.span
            initial={{ scale: 0.6 }}
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ duration: 0.45 }}
            className="pointer-events-none absolute -top-1 right-0 flex h-5 w-5 items-center justify-center rounded-full border border-[#F8FAFC] bg-[#1D4ED8] shadow-xs"
          >
            <svg viewBox="0 0 16 16" className="h-3 w-3 text-white" fill="none">
              <path d="M 8 3.5 V 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="8" cy="12" r="1.1" fill="currentColor" />
            </svg>
          </motion.span>
        )}

        {/* Vector Sound Pulse Indicator */}
        {isSpeaking && !reducedMotion && (
          <motion.span
            animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 1.0, repeat: Infinity }}
            className="pointer-events-none absolute -top-1 right-0 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#F8FAFC] bg-[#0F766E] shadow-xs"
          >
            <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 text-white" fill="none">
              <path d="M 4 10 V 6 M 8 12 V 4 M 12 10 V 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </motion.span>
        )}

        <svg viewBox="0 0 120 120" className="h-full w-full overflow-visible">
          {bgStyle === 'starlight_backdrop' && (
            <circle cx="60" cy="64" r="52" fill="#0F766E" opacity="0.14" stroke="#2DD4BF" strokeDasharray="4 4" strokeWidth="1.2" />
          )}
          {effect === 'emerald_aura' && (
            <motion.circle
              cx="60"
              cy="64"
              r="46"
              fill="none"
              stroke="#14B8A6"
              strokeWidth="1.6"
              animate={reducedMotion ? undefined : { opacity: [0.25, 0.75, 0.25], scale: [0.97, 1.03, 0.97] }}
              style={{ transformOrigin: '60px 64px' }}
              transition={{ duration: 2.4, repeat: Infinity }}
            />
          )}
          {/* Architectural Peacock Tail Fan */}
          <g style={{ transformOrigin: '60px 84px' }}>
            {FEATHER_ANGLES.map((deg, idx) => {
              const targetAngle = deg * fanSpreadFactor;
              const isOuter = Math.abs(deg) >= 40;
              return (
                <motion.g
                  key={deg}
                  initial={false}
                  animate={{
                    rotate: targetAngle,
                    scaleY: isFolded ? 0.82 : isCelebrate ? 1.05 : 0.96,
                  }}
                  transition={SPRING_SNAPPY}
                  style={{ transformOrigin: '60px 84px' }}
                >
                  {/* Clean Geometric Plume Blade */}
                  <path
                    d="M 60 84 C 55.5 54 56 30 60 15 C 64 30 64.5 54 60 84 Z"
                    fill={isOuter ? '#0F766E' : '#0D9488'}
                  />
                  {/* Marigold Ocellus Ring */}
                  <ellipse cx="60" cy="24" rx="7.2" ry="9" fill="#D97706" />
                  <ellipse cx="60" cy="24" rx="5.1" ry="6.6" fill="#2DD4BF" />
                  <ellipse cx="60" cy="24.5" rx="3.0" ry="4.0" fill="#1E3A8A" />
                  <circle cx="58.8" cy="22.8" r="1.0" fill="#F8FAFC" />
                  {idx % 2 === 0 && (
                    <line x1="60" y1="34" x2="60" y2="80" stroke="#99F6E4" strokeWidth="0.9" opacity="0.55" />
                  )}
                </motion.g>
              );
            })}
          </g>

          {/* Peacock Body & Crest */}
          <motion.g animate={headAnim} transition={headTransition} style={{ transformOrigin: '60px 76px' }}>
            {/* Sculpted Architectural Torso */}
            <path
              d="M 43 84 C 43 70 50 61 60 61 C 70 61 77 70 77 84 C 77 96.5 69.5 103 60 103 C 50.5 103 43 96.5 43 84 Z"
              fill="#1E40AF"
              stroke="#0F172A"
              strokeWidth="1.5"
            />
            {/* Tailored Peacock Chest Crest */}
            <path
              d="M 50 85 C 50 75 54.5 70 60 70 C 65.5 70 70 75 70 85 C 70 93.5 65.5 98 60 98 C 54.5 98 50 93.5 50 85 Z"
              fill="#0F766E"
            />

            {/* Tailored Folded Wings */}
            <motion.path
              d="M 44 74 C 36 81 39 91 45.5 96 C 49.5 90 48.5 79 44 74 Z"
              fill="#1D4ED8"
              stroke="#0F172A"
              strokeWidth="1.3"
              animate={
                isCelebrate && !reducedMotion
                  ? { rotate: [0, -12, 0, -8, 0] }
                  : state === 'explaining' && !reducedMotion
                  ? { rotate: [0, -6, 0] }
                  : undefined
              }
              style={{ transformOrigin: '45px 76px' }}
              transition={{ duration: 0.9, repeat: isCelebrate ? 2 : Infinity }}
            />
            <motion.path
              d="M 76 74 C 84 81 81 91 74.5 96 C 70.5 90 71.5 79 76 74 Z"
              fill="#1D4ED8"
              stroke="#0F172A"
              strokeWidth="1.3"
              animate={
                isCelebrate && !reducedMotion
                  ? { rotate: [0, 12, 0, 8, 0] }
                  : undefined
              }
              style={{ transformOrigin: '75px 76px' }}
              transition={{ duration: 0.9, repeat: 2 }}
            />

            {/* Neck Collar */}
            <path d="M 53.5 67 L 55 51 H 65 L 66.5 67 Z" fill="#1E40AF" />

            {/* Royal Crown Pins */}
            <motion.g
              animate={reducedMotion ? undefined : { rotate: [0, 1.5, -1.5, 0] }}
              style={{ transformOrigin: '60px 34px' }}
              transition={{ duration: 3.2, repeat: Infinity }}
            >
              <line x1="60" y1="36" x2="52" y2="23" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="60" y1="36" x2="60" y2="19.5" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="60" y1="36" x2="68" y2="23" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="52" cy="22" r="2.4" fill="#14B8A6" stroke="#D97706" strokeWidth="1.2" />
              <circle cx="60" cy="18.8" r="2.8" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.1" />
              <circle cx="68" cy="22" r="2.4" fill="#14B8A6" stroke="#D97706" strokeWidth="1.2" />
            </motion.g>

            {/* Head */}
            <ellipse cx="60" cy="46" rx="13.5" ry="12" fill="#1E40AF" stroke="#0F172A" strokeWidth="1.5" />

            {/* Ivory Eye Masks */}
            <ellipse cx="52.8" cy="45.5" rx="4.2" ry="3.4" fill="#F8FAFC" />
            <ellipse cx="67.2" cy="45.5" rx="4.2" ry="3.4" fill="#F8FAFC" />

            {/* Clean Geometric Eyes */}
            {isCelebrate ? (
              <>
                <path d="M 49.8 45.8 Q 52.8 42.4 55.8 45.8" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                <path d="M 64.2 45.8 Q 67.2 42.4 70.2 45.8" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
              </>
            ) : (
              <motion.g
                animate={reducedMotion ? undefined : { scaleY: [1, 1, 0.12, 1, 1] }}
                style={{ transformOrigin: '60px 45.5px' }}
                transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.94, 0.98, 1] }}
              >
                <circle cx="53" cy="45.5" r={isSurprise ? 2.5 : 2.1} fill="#0F172A" />
                <circle cx="52.3" cy="44.8" r="0.7" fill="#F8FAFC" />
                <circle cx="67" cy="45.5" r={isSurprise ? 2.5 : 2.1} fill="#0F172A" />
                <circle cx="66.3" cy="44.8" r="0.7" fill="#F8FAFC" />
              </motion.g>
            )}

            {isEncouraging && (
              <>
                <path d="M 49.5 41.5 L 55 40.5" stroke="#BAE6FD" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M 70.5 41.5 L 65 40.5" stroke="#BAE6FD" strokeWidth="1.4" strokeLinecap="round" />
              </>
            )}

            {/* Geometric Beak */}
            <motion.polygon
              points="57.2,49 62.8,49 60,55"
              fill="#F59E0B"
              stroke="#0F172A"
              strokeWidth="1"
              animate={isSpeaking && !reducedMotion ? { scaleY: [1, 1.22, 0.92, 1.18, 1] } : undefined}
              style={{ transformOrigin: '60px 49px' }}
              transition={{ duration: 0.45, repeat: Infinity }}
            />

            {/* Perch Feet */}
            <path d="M 53 102 V 109 M 50 109 H 56" stroke="#D97706" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M 67 102 V 109 M 64 109 H 70" stroke="#D97706" strokeWidth="2.1" strokeLinecap="round" />

            {/* Unlockable Mayura Customizations (Preserving Default When 'none') */}
            {accessory === 'scholar_glasses' && (
              <g>
                <circle cx="52.8" cy="45.5" r="5.1" fill="none" stroke="#FBBF24" strokeWidth="1.4" />
                <circle cx="67.2" cy="45.5" r="5.1" fill="none" stroke="#FBBF24" strokeWidth="1.4" />
                <line x1="57.9" y1="45.5" x2="62.1" y2="45.5" stroke="#FBBF24" strokeWidth="1.4" />
              </g>
            )}
            {accessory === 'interview_bowtie' && (
              <g>
                <polygon points="53,61 60,64.5 53,68" fill="#D97706" stroke="#0F172A" strokeWidth="0.9" />
                <polygon points="67,61 60,64.5 67,68" fill="#D97706" stroke="#0F172A" strokeWidth="0.9" />
                <circle cx="60" cy="64.5" r="2" fill="#FBBF24" stroke="#0F172A" strokeWidth="0.8" />
              </g>
            )}
            {accessory === 'golden_crest' && (
              <circle cx="60" cy="36.5" r="2.6" fill="#FBBF24" stroke="#0F172A" strokeWidth="0.9" />
            )}
            {accessory === 'champion_crown' && (
              <polygon
                points="51,34 54,26 60,30 66,26 69,34"
                fill="#FBBF24"
                stroke="#0F172A"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            )}
          </motion.g>
        </svg>
      </motion.button>

      <AnimatePresence mode="wait">
        {bubbleText && (
          <motion.div
            key={bubbleText}
            initial={reducedMotion ? false : { opacity: 0, x: -6, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING_SNAPPY}
            className="relative max-w-sm rounded-2xl border border-[#0F766E]/25 bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-primary)] shadow-xs"
          >
            <span className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">Mayura: </span>
            {bubbleText}
            {onActionClick && actionLabel && (
              <button
                type="button"
                onClick={onActionClick}
                className="ml-2 inline-block rounded-lg bg-[#0F766E] px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-[#115E59]"
              >
                {actionLabel}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
