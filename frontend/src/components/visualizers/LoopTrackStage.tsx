import React from 'react';
import { motion } from 'framer-motion';
import { Repeat, ArrowRight } from 'lucide-react';
import type { LoopDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  detail: LoopDetail;
  isExit?: boolean;
  reducedMotion?: boolean;
}

export const LoopTrackStage: React.FC<Props> = ({ detail, isExit, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="rounded-xl border border-[#A5B4FC] bg-[#EEF2FF] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <motion.span
            animate={reducedMotion || isExit ? {} : { rotate: 360 }}
            transition={{ duration: 1.2, ease: 'easeInOut' }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#E0E7FF] text-[#4F46E5]"
          >
            <Repeat className="h-3.5 w-3.5" />
          </motion.span>
          <h4 className="text-sm font-semibold text-[#312E81]">
            {detail.loopType.toUpperCase()} Loop Cycle
          </h4>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white px-3 py-0.5 text-xs font-semibold text-[#4338CA] border border-[#C7D2FE]">
            Iteration #{detail.iteration}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              isExit ? 'bg-[#78716C] text-white' : 'bg-[#4F46E5] text-white'
            }`}
          >
            {isExit ? 'Loop Completed' : 'Repeating'}
          </span>
        </div>
      </div>

      {/* Loop flow pill track */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="rounded-lg border border-[#C7D2FE] bg-white px-3 py-2 font-medium text-[#312E81]">
          1. Check Condition / Next Item
          {detail.condition && (
            <span className="ml-1.5 rounded bg-[#EEF2FF] px-1.5 py-0.5 font-mono text-[11px]">
              {detail.condition}
            </span>
          )}
        </div>
        <ArrowRight className="h-4 w-4 text-[#6366F1]" />
        <div className="rounded-lg border border-[#4F46E5] bg-white px-3 py-2 font-semibold text-[#1C1917] shadow-xs">
          2. {detail.counterVar ? `${detail.counterVar} = ${detail.counterValue}` : 'Run Loop Body'}
        </div>
        <ArrowRight className="h-4 w-4 text-[#6366F1]" />
        <div className="rounded-lg border border-[#C7D2FE] bg-white px-3 py-2 text-[#4338CA]">
          3. {isExit ? 'Exit Loop -> Continue Below' : 'Jump Back to Top'}
        </div>
      </div>
    </motion.div>
  );
};
