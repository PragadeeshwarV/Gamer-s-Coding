import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Repeat } from 'lucide-react';
import type { LoopDetail } from '@shared/types';

interface Props {
  detail: LoopDetail;
  isExit?: boolean;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const LoopTrackStage: React.FC<Props> = ({ detail, isExit, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_CALM }}
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Repeat className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            {detail.loopType} Control Cycle
          </h4>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-bold text-[var(--ink-primary)]">
            Iter #{detail.iteration}
          </span>
          <span
            className={`rounded px-2.5 py-0.5 font-bold ${
              isExit ? 'bg-[#78716C] text-white' : 'bg-[#DC415F] text-white'
            }`}
          >
            {isExit ? 'EXIT LOOP' : 'ACTIVE'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]">
          01 Guard
          {detail.condition && (
            <span className="ml-1.5 rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px]">
              {detail.condition}
            </span>
          )}
        </div>
        <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
        <div className="rounded-lg border border-[#DC415F] bg-[#DC415F]/10 px-3 py-2 font-mono font-bold text-[var(--ink-primary)] dark:border-[#DC415F]">
          02 {detail.counterVar ? `${detail.counterVar} = ${detail.counterValue}` : 'Execute Loop Body'}
        </div>
        <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[11px] text-[var(--ink-secondary)]">
          03 {isExit ? 'Continue Below' : 'Next Iteration'}
        </div>
      </div>
    </motion.div>
  );
};
