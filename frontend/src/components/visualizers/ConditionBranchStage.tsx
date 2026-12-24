import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, GitBranch, XCircle } from 'lucide-react';
import type { ConditionDetail } from '@shared/types';

interface Props {
  detail: ConditionDetail;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const ConditionBranchStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  const isTrue = detail.result;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_CALM }}
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="mb-3 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Branch Evaluation (If / Else)
          </h4>
        </div>
        <span
          className={`rounded-md px-2.5 py-0.5 font-mono text-[11px] font-bold ${
            isTrue ? 'bg-[#DC415F] text-white' : 'bg-[#78716C] text-white'
          }`}
        >
          {isTrue ? 'TRUE' : 'FALSE'}
        </span>
      </div>

      <div className="mx-auto mb-3 max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-center">
        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          Predicate
        </div>
        <div className="font-mono text-sm font-semibold text-[var(--ink-primary)]">{detail.expression}</div>
      </div>

      <div className="relative mx-auto max-w-xl">
        <svg viewBox="0 0 400 44" className="h-10 w-full overflow-visible">
          <path
            d="M 200 0 C 200 22, 100 18, 100 42"
            fill="none"
            stroke={isTrue ? '#DC415F' : '#64748B'}
            strokeOpacity={isTrue ? 1 : 0.28}
            strokeWidth={isTrue ? 3 : 1.5}
            className={isTrue && !reducedMotion ? 'animate-dash-flow' : ''}
          />
          <path
            d="M 200 0 C 200 22, 300 18, 300 42"
            fill="none"
            stroke={!isTrue ? '#D97706' : '#64748B'}
            strokeOpacity={!isTrue ? 1 : 0.28}
            strokeWidth={!isTrue ? 3 : 1.5}
            className={!isTrue && !reducedMotion ? 'animate-dash-flow' : ''}
          />
        </svg>

        <div className="grid grid-cols-2 gap-3">
          <div
            className={`rounded-xl border p-3 transition-opacity ${
              isTrue
                ? 'border-[#DC415F] bg-[#DC415F]/8 dark:border-[#DC415F]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] opacity-55'
            }`}
          >
            <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#DC415F] dark:text-[#DC415F]">
              {isTrue ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4 opacity-50" />}
              IF BRANCH
            </div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {isTrue ? 'Condition held—entering indented block.' : 'Bypassed.'}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3 transition-opacity ${
              !isTrue
                ? 'border-[#D97706] bg-[#D97706]/8'
                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] opacity-55'
            }`}
          >
            <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#D97706]">
              {!isTrue ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4 opacity-50" />}
              ELSE BRANCH
            </div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {!isTrue ? 'Fallback path taken.' : 'Bypassed.'}
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
