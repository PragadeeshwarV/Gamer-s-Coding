import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Box, ArrowRight, Sparkles } from 'lucide-react';
import type { ExecutionEvent } from '@shared/types';
import { CONCEPT_COLORS, SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  event: ExecutionEvent;
  prevEvent?: ExecutionEvent;
  reducedMotion?: boolean;
}

export const VariableStage: React.FC<Props> = ({ event, prevEvent, reducedMotion }) => {
  const prevValues = new Map<string, string>();
  if (prevEvent) {
    for (const frame of prevEvent.stack) {
      for (const v of frame.locals) {
        prevValues.set(`${frame.functionName}.${v.name}`, v.displayValue);
      }
    }
  }

  const allVars = event.stack.flatMap((frame) =>
    frame.locals.map((v) => ({
      ...v,
      scopeName: frame.functionName,
      isChanged: event.changedVariables.includes(v.name),
      prevDisplay: prevValues.get(`${frame.functionName}.${v.name}`),
    }))
  );

  if (allVars.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5DFD5] bg-[#FAF8F5] p-6 text-center text-sm text-[#57534E]">
        No variables created yet. Step forward to watch variable containers appear!
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-md"
            style={{ backgroundColor: CONCEPT_COLORS.variable.pill, color: CONCEPT_COLORS.variable.accent }}
          >
            <Box className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#1C1917]">Variable Containers in Memory</h4>
        </div>
        <span className="text-xs text-[#57534E]">
          Each box has a name label and holds one value at a time
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {allVars.map((v) => {
            const isNew = v.isChanged && !v.prevDisplay;
            const isUpdated = v.isChanged && v.prevDisplay && v.prevDisplay !== v.displayValue;

            return (
              <motion.div
                key={`${v.scopeName}-${v.name}`}
                layout={!reducedMotion}
                initial={reducedMotion ? false : { opacity: 0, scale: 0.88, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={SPRING_SNAPPY}
                className={`relative overflow-hidden rounded-xl border bg-white p-3.5 shadow-xs transition-colors ${
                  v.isChanged
                    ? 'border-[#2563EB] ring-2 ring-[#DBEAFE]'
                    : 'border-[#E5DFD5]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#1E3A8A]">
                      {v.name}
                    </span>
                    <span className="text-[11px] text-[#78716C]">{v.typeName}</span>
                  </div>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[#A8A29E]">
                    {v.scopeName === '<module>' ? 'global' : v.scopeName}
                  </span>
                </div>

                <div className="relative flex min-h-[44px] items-center justify-between rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-2">
                  {isUpdated && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0.9, x: 0 }}
                      animate={{ opacity: 0.45, x: -4 }}
                      className="flex items-center gap-1 text-xs text-[#78716C] line-through"
                    >
                      <span className="font-mono">{v.prevDisplay}</span>
                      <ArrowRight className="h-3 w-3" />
                    </motion.div>
                  )}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={v.displayValue}
                      initial={
                        reducedMotion
                          ? false
                          : { opacity: 0, y: -16, scale: 0.8 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: 16, scale: 0.8 }}
                      transition={SPRING_SNAPPY}
                      className="ml-auto flex items-center gap-1.5 font-mono text-base font-bold text-[#1C1917]"
                    >
                      {v.displayValue}
                      {isNew && (
                        <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {v.heapRefId && (
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#7C3AED]">
                    <span>Points to Heap</span>
                    <span className="rounded bg-[#F5F3FF] px-1.5 py-0.5 font-mono">
                      #{v.heapRefId}
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
