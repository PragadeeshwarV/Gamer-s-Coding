import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calculator } from 'lucide-react';
import type { MathOperationDetail } from '@shared/types';

interface Props {
  detail: MathOperationDetail;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const MathOperationStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_CALM }}
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#D97706]" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            ALU Expression Evaluation
          </span>
        </div>
        <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
          {detail.targetVar} = {detail.expression}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 py-2">
        <motion.div
          initial={reducedMotion ? false : { x: -12, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.22, ease: EASE_CALM }}
          className="flex flex-col items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2"
        >
          <span className="font-mono text-[10px] font-bold text-[#DC415F] dark:text-[#DC415F]">
            {detail.leftOperand.sourceVar || detail.leftOperand.label}
          </span>
          <span className="font-mono text-lg font-bold text-[var(--ink-primary)]">
            {detail.leftOperand.value}
          </span>
        </motion.div>

        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] font-mono text-base font-bold text-[#D97706]">
          {detail.operator}
        </div>

        {detail.rightOperand && (
          <motion.div
            initial={reducedMotion ? false : { x: 12, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.22, delay: 0.08, ease: EASE_CALM }}
            className="flex flex-col items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2"
          >
            <span className="font-mono text-[10px] font-bold text-[#DC415F] dark:text-[#DC415F]">
              {detail.rightOperand.sourceVar || detail.rightOperand.label}
            </span>
            <span className="font-mono text-lg font-bold text-[var(--ink-primary)]">
              {detail.rightOperand.value}
            </span>
          </motion.div>
        )}

        <ArrowRight className="h-4 w-4 text-[var(--ink-secondary)]" />

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.14, ease: EASE_CALM }}
          className="flex flex-col items-center rounded-xl border border-[#DC415F] bg-[#DC415F]/10 px-5 py-2 dark:border-[#DC415F]"
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F] dark:text-[#DC415F]">
            -&gt; {detail.targetVar}
          </span>
          <span className="font-mono text-xl font-extrabold text-[var(--ink-primary)]">
            {detail.resultValue}
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
};
