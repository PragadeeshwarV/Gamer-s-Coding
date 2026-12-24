import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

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

const MENTOR_TIPS = [
  'Inspect variable bindings and memory frames at any step in the timeline.',
  'Pause on an execution line and ask why a value changed or what happens next.',
  'Build reliable intuition by predicting output before stepping forward.',
  'Compare alternative approaches cleanly before committing to an architecture.',
];

export const MayuraMascot: React.FC<Props> = ({
  state = 'welcome',
  message,
  size = 'md',
  reducedMotion = false,
  className = '',
  interactive = true,
  onActionClick,
  actionLabel,
}) => {
  const [tipIdx, setTipIdx] = useState<number | null>(null);
  const systemReducedMotion = useReducedMotion();
  const reduceMotion = reducedMotion || Boolean(systemReducedMotion);

  const dims =
    size === 'xs'
      ? 'h-9 w-9'
      : size === 'sm'
      ? 'h-12 w-12'
      : size === 'lg'
      ? 'h-20 w-20'
      : 'h-14 w-14';

  const isCelebrate = state === 'correct_celebration' || state === 'lesson_complete';
  const isSpeaking = state === 'speaking' || state === 'explaining';
  const isThinking = state === 'thinking';
  const isListening = state === 'listening';
  const isWarning = state === 'confused' || state === 'incorrect_encouragement';

  const ringColor = isCelebrate
    ? '#10B981'
    : isWarning
    ? '#D97706'
    : isThinking
    ? '#3B82F6'
    : '#0F7E5C';

  const bubbleText = tipIdx !== null ? MENTOR_TIPS[tipIdx] : message;

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <motion.button
        type="button"
        onClick={() => {
          if (interactive) {
            setTipIdx((prev) => (prev === null ? 0 : (prev + 1) % MENTOR_TIPS.length));
          }
        }}
        whileHover={reduceMotion || !interactive ? undefined : { scale: 1.03 }}
        whileTap={reduceMotion || !interactive ? undefined : { scale: 0.98 }}
        aria-label="AI Engineering Mentor signal indicator"
        title={interactive ? 'Cycle engineering study tip' : undefined}
        className={`relative shrink-0 select-none rounded-xl focus:outline-none ${dims}`}
      >
        <svg viewBox="0 0 80 80" className="h-full w-full overflow-visible">
          <rect
            x="4"
            y="4"
            width="72"
            height="72"
            rx="16"
            fill="#0F172A"
            stroke={ringColor}
            strokeWidth="2"
          />
          <motion.circle
            cx="40"
            cy="40"
            r="24"
            fill="none"
            stroke={ringColor}
            strokeWidth="1.5"
            strokeDasharray="4 4"
            animate={
              reduceMotion
                ? undefined
                : isThinking
                ? { rotate: 360 }
                : isSpeaking || isListening
                ? { opacity: [0.35, 0.95, 0.35], scale: [0.96, 1.04, 0.96] }
                : undefined
            }
            transition={{
              duration: isThinking ? 6 : 1.8,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ transformOrigin: '40px 40px' }}
          />
          {[
            { x: 24, y1: 33, y2: 47, color: '#32D583', delay: 0, speed: 0.65 },
            { x: 34, y1: 25, y2: 55, color: '#F8FAFC', delay: 0.08, speed: 0.55 },
            { x: 44, y1: 29, y2: 51, color: '#32D583', delay: 0.14, speed: 0.7 },
            { x: 54, y1: 34, y2: 46, color: '#94A3B8', delay: 0.2, speed: 0.6 },
          ].map((bar) => (
            <motion.line
              key={bar.x}
              x1={bar.x}
              x2={bar.x}
              y1={bar.y1}
              y2={bar.y2}
              animate={
                reduceMotion
                  ? { scaleY: 1 }
                  : isSpeaking
                  ? { scaleY: [0.65, 1.3, 0.75] }
                  : isThinking || isListening
                  ? { scaleY: [0.85, 1.15, 0.85] }
                  : { scaleY: 1 }
              }
              transition={{
                duration: bar.speed,
                delay: bar.delay,
                repeat: isSpeaking || isThinking || isListening ? Infinity : 0,
              }}
              style={{ transformOrigin: `${bar.x}px 40px` }}
              stroke={bar.color}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          ))}
        </svg>
      </motion.button>

      {(bubbleText || onActionClick) && (
        <div className="min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)] shadow-xs">
          {bubbleText && <p className="leading-relaxed">{bubbleText}</p>}
          {onActionClick && actionLabel && (
            <button
              type="button"
              onClick={onActionClick}
              className="mt-1.5 text-[11px] font-bold text-[#0F7E5C] hover:underline dark:text-[#32D583]"
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
