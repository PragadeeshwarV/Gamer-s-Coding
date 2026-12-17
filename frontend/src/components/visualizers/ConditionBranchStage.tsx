import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, GitBranch, XCircle } from 'lucide-react';
import type { ConditionDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  detail: ConditionDetail;
  reducedMotion?: boolean;
}

export const ConditionBranchStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  const isTrue = detail.result;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#D1FAE5] text-[#059669]">
            <GitBranch className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#064E3B]">Decision Gate (If / Else Fork)</h4>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isTrue ? 'bg-[#059669] text-white' : 'bg-[#78716C] text-white'
          }`}
        >
          Evaluated: {isTrue ? 'TRUE' : 'FALSE'}
        </span>
      </div>

      {/* Expression Pill */}
      <div className="mx-auto mb-4 max-w-md rounded-xl border border-[#A7F3D0] bg-white px-4 py-2.5 text-center shadow-xs">
        <div className="text-[11px] font-medium uppercase tracking-wider text-[#059669]">Condition Question</div>
        <div className="font-mono text-sm font-semibold text-[#1C1917]">{detail.expression}</div>
      </div>

      {/* Animated SVG Split Paths */}
      <div className="relative mx-auto max-w-xl">
        <svg viewBox="0 0 400 54" className="h-12 w-full overflow-visible">
          {/* Left Path (True -> IF) */}
          <path
            d="M 200 0 C 200 26, 100 20, 100 50"
            fill="none"
            stroke={isTrue ? '#059669' : '#D6D3D1'}
            strokeWidth={isTrue ? 3.5 : 2}
            className={isTrue && !reducedMotion ? 'animate-dash-flow' : ''}
          />
          {/* Right Path (False -> ELSE) */}
          <path
            d="M 200 0 C 200 26, 300 20, 300 50"
            fill="none"
            stroke={!isTrue ? '#D97706' : '#D6D3D1'}
            strokeWidth={!isTrue ? 3.5 : 2}
            className={!isTrue && !reducedMotion ? 'animate-dash-flow' : ''}
          />
        </svg>

        <div className="grid grid-cols-2 gap-3">
          <div
            className={`rounded-xl border p-3 transition-all ${
              isTrue
                ? 'border-[#059669] bg-white shadow-sm ring-2 ring-[#A7F3D0]'
                : 'border-[#E5DFD5] bg-white/55 opacity-60'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
              {isTrue ? <CheckCircle2 className="h-4 w-4 text-[#059669]" /> : <XCircle className="h-4 w-4 text-[#A8A29E]" />}
              IF Path (True)
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              {isTrue ? 'Selected! Execution enters the if-block.' : 'Skipped because condition was False.'}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3 transition-all ${
              !isTrue
                ? 'border-[#D97706] bg-white shadow-sm ring-2 ring-[#FDE68A]'
                : 'border-[#E5DFD5] bg-white/55 opacity-60'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#78350F]">
              {!isTrue ? <CheckCircle2 className="h-4 w-4 text-[#D97706]" /> : <XCircle className="h-4 w-4 text-[#A8A29E]" />}
              ELSE / Next Path (False)
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              {!isTrue ? 'Selected! Execution bypasses the if-block.' : detail.skippedReason}
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
