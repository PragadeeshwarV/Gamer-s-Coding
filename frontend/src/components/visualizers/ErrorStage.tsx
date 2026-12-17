import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Wrench } from 'lucide-react';
import type { ErrorDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  error: ErrorDetail;
  reducedMotion?: boolean;
}

export const ErrorStage: React.FC<Props> = ({ error, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, x: -10 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
      transition={{ ...SPRING_SNAPPY, duration: 0.45 }}
      className="rounded-xl border-2 border-[#EF4444] bg-[#FEF2F2] p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#DC2626]">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-sm font-bold text-[#7F1D1D]">
              Execution Stopped: {error.errorType} (Line {error.line})
            </h4>
            <p className="font-mono text-xs text-[#991B1B]">{error.message}</p>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-[#FECACA] bg-white p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
            Why This Happened
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[#1C1917]">{error.friendlyExplanation}</p>
        </div>

        <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
            <Wrench className="h-3.5 w-3.5" />
            How to Fix It
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[#14532D]">{error.suggestedFix}</p>
        </div>
      </div>
    </motion.div>
  );
};
