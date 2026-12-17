import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calculator } from 'lucide-react';
import type { MathOperationDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  detail: MathOperationDetail;
  reducedMotion?: boolean;
}

export const MathOperationStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-4"
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#FEF3C7] text-[#D97706]">
          <Calculator className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-semibold text-[#78350F]">
          Live Calculation Theatre
        </span>
        <span className="ml-auto rounded-full bg-white px-2.5 py-0.5 font-mono text-xs text-[#92400E] border border-[#FDE68A]">
          {detail.targetVar} = {detail.expression}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 py-2">
        {/* Left operand flying in */}
        <motion.div
          initial={reducedMotion ? false : { x: -24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ ...SPRING_SNAPPY, delay: 0.05 }}
          className="flex flex-col items-center rounded-xl border border-[#93C5FD] bg-white px-4 py-2.5 shadow-xs"
        >
          <span className="text-[11px] font-medium text-[#2563EB]">
            {detail.leftOperand.sourceVar || detail.leftOperand.label}
          </span>
          <span className="font-mono text-lg font-bold text-[#1C1917]">
            {detail.leftOperand.value}
          </span>
        </motion.div>

        {/* Operator badge */}
        <motion.div
          initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING_SNAPPY, delay: 0.16 }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D97706] font-mono text-lg font-bold text-white shadow-sm"
        >
          {detail.operator}
        </motion.div>

        {/* Right operand */}
        {detail.rightOperand && (
          <motion.div
            initial={reducedMotion ? false : { x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ ...SPRING_SNAPPY, delay: 0.24 }}
            className="flex flex-col items-center rounded-xl border border-[#93C5FD] bg-white px-4 py-2.5 shadow-xs"
          >
            <span className="text-[11px] font-medium text-[#2563EB]">
              {detail.rightOperand.sourceVar || detail.rightOperand.label}
            </span>
            <span className="font-mono text-lg font-bold text-[#1C1917]">
              {detail.rightOperand.value}
            </span>
          </motion.div>
        )}

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.34 }}
          className="flex items-center gap-2 text-[#B45309]"
        >
          <ArrowRight className="h-5 w-5" />
        </motion.div>

        {/* Target variable container receiving result */}
        <motion.div
          initial={reducedMotion ? false : { scale: 0.82, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING_SNAPPY, delay: 0.42 }}
          className="flex flex-col items-center rounded-xl border-2 border-[#D97706] bg-white px-5 py-2.5 shadow-sm"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
            Stored in {detail.targetVar}
          </span>
          <span className="font-mono text-xl font-extrabold text-[#1C1917]">
            {detail.resultValue}
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
};
