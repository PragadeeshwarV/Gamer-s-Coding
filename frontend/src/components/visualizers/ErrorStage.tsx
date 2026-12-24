import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Wrench } from 'lucide-react';
import type { ErrorDetail } from '@shared/types';

interface Props {
  error: ErrorDetail;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const ErrorStage: React.FC<Props> = ({ error, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_CALM }}
      className="rounded-xl border border-[#EF4444]/60 bg-[#FEF2F2]/75 p-4 dark:bg-[#450A0A]/45"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EF4444]/25 pb-2.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#DC2626] dark:bg-[#7F1D1D] dark:text-[#FCA5A5]">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[#991B1B] dark:text-[#FCA5A5]">
              Execution Halt · {error.errorType} (Line {error.line})
            </h4>
            <p className="font-mono text-xs text-[#7F1D1D] dark:text-[#FECACA]">{error.message}</p>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#FCA5A5]">
            01 / Diagnostic Cause
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)] sm:text-sm">
            {error.friendlyExplanation}
          </p>
        </div>

        <div className="rounded-lg border border-[#DC415F]/30 bg-[var(--bg-surface)] p-3">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F] dark:text-[#DC415F]">
            <Wrench className="h-3.5 w-3.5" />
            02 / Resolution Path
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)] sm:text-sm">
            {error.suggestedFix}
          </p>
        </div>
      </div>
    </motion.div>
  );
};
