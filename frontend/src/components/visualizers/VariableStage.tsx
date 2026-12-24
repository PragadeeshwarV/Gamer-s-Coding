import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Box, Crosshair } from 'lucide-react';
import type { ExecutionEvent } from '@shared/types';
import { CONCEPT_COLORS } from '@engine/themeTokens';

interface Props {
  event: ExecutionEvent;
  prevEvent?: ExecutionEvent;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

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
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-hairline)]"
            style={{ backgroundColor: CONCEPT_COLORS.variable.pill, color: CONCEPT_COLORS.variable.accent }}
          >
            <Box className="h-3.5 w-3.5" />
          </span>
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Memory Register Bindings
          </h4>
        </div>
        <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
          Value state &amp; pointer references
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
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: EASE_CALM }}
                className={`relative overflow-hidden rounded-xl border bg-[var(--bg-surface)] p-3.5 transition-colors ${
                  v.isChanged
                    ? 'border-[#DC415F] ring-1 ring-[#DC415F]/30 dark:border-[#DC415F] dark:ring-[#DC415F]/30'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[#DC415F]/12 px-2 py-0.5 font-mono text-xs font-bold text-[#DC415F] dark:bg-[#DC415F]/15 dark:text-[#DC415F]">
                      {v.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">{v.typeName}</span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">
                    {v.addressLabel || (v.scopeName === '<module>' ? 'global' : v.scopeName)}
                  </span>
                </div>

                <div className="relative flex min-h-[42px] items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                  {isUpdated && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0.9, x: 0 }}
                      animate={{ opacity: 0.5, x: -3 }}
                      className="flex items-center gap-1 text-xs text-[var(--ink-secondary)] line-through"
                    >
                      <span className="font-mono">{v.prevDisplay}</span>
                      <ArrowRight className="h-3 w-3" />
                    </motion.div>
                  )}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={v.displayValue}
                      initial={reducedMotion ? false : { opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.22, ease: EASE_CALM }}
                      className="ml-auto font-mono text-sm font-bold text-[var(--ink-primary)] break-all"
                    >
                      {v.displayValue}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {v.pointsToVar && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#DC415F] dark:text-[#DC415F]">
                    <Crosshair className="h-3 w-3" />
                    points to <strong className="ml-0.5">{v.pointsToVar}</strong>
                  </div>
                )}

                {(isNew || isUpdated) && (
                  <span className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F] dark:text-[#DC415F]">
                    {isNew ? 'ALLOCATED' : 'MUTATED'}
                  </span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
