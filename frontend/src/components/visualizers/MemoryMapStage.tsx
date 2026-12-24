import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Cpu } from 'lucide-react';
import type { HeapObjectSnapshot, StackFrameSnapshot } from '@shared/types';

interface Props {
  stack: StackFrameSnapshot[];
  heap: HeapObjectSnapshot[];
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const MemoryMapStage: React.FC<Props> = ({ stack, heap, reducedMotion }) => {
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Stack &amp; Heap Address Map
          </h4>
        </div>
        <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
          Scalar frames vs allocated objects
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Stack Column */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F] dark:text-[#DC415F]">
            01 / Stack Frames
          </div>
          <div className="space-y-2">
            {stack.flatMap((frame) =>
              frame.locals.map((v) => (
                <div
                  key={`${frame.frameId}-${v.name}`}
                  className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[var(--ink-primary)]">{v.name}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                      ({v.addressLabel || frame.functionName})
                    </span>
                  </div>
                  {v.pointsToVar ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#DC415F]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#DC415F] dark:text-[#DC415F]">
                      ptr <ArrowRight className="h-3 w-3" /> {v.pointsToVar}
                    </span>
                  ) : v.heapRefId ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#DC415F]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#DC415F] dark:text-[#DC415F]">
                      ref <ArrowRight className="h-3 w-3" /> #{v.heapRefId}
                    </span>
                  ) : (
                    <span className="font-mono font-semibold text-[var(--ink-primary)]">{v.displayValue}</span>
                  )}
                </div>
              ))
            )}
            {stack.every((f) => f.locals.length === 0) && (
              <p className="text-xs text-[var(--ink-secondary)]">Stack is currently empty.</p>
            )}
          </div>
        </div>

        {/* Heap Column */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F] dark:text-[#DC415F]">
            02 / Heap Allocations
          </div>
          <div className="space-y-2">
            {heap.map((obj) => (
              <motion.div
                key={obj.id}
                layout={!reducedMotion}
                transition={{ duration: 0.24, ease: EASE_CALM }}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#DC415F] dark:text-[#DC415F]">#{obj.id}</span>
                  <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
                    {obj.typeName}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[var(--ink-primary)] break-all">
                  {Array.isArray(obj.value) ? `[${obj.value.join(', ')}]` : String(obj.value)}
                </div>
              </motion.div>
            ))}
            {heap.length === 0 && (
              <p className="text-xs text-[var(--ink-secondary)]">No dynamic heap objects allocated yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
