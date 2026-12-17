import React from 'react';
import { motion } from 'framer-motion';
import { Cpu, ArrowRight } from 'lucide-react';
import type { HeapObjectSnapshot, StackFrameSnapshot } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  stack: StackFrameSnapshot[];
  heap: HeapObjectSnapshot[];
  reducedMotion?: boolean;
}

export const MemoryMapStage: React.FC<Props> = ({ stack, heap, reducedMotion }) => {
  return (
    <div className="rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#EDE9FE] text-[#7C3AED]">
            <Cpu className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#4C1D95]">
            Memory Inspector (Stack References ↔ Heap Objects)
          </h4>
        </div>
        <span className="text-xs text-[#6D28D9]">
          Names &amp; simple numbers live on the Stack; lists &amp; Nodes live on the Heap
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Stack Column */}
        <div className="rounded-lg border border-[#DDD6FE] bg-white p-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
            Stack (Active Labels)
          </div>
          <div className="space-y-2">
            {stack.flatMap((frame) =>
              frame.locals.map((v) => (
                <div
                  key={`${frame.frameId}-${v.name}`}
                  className="flex items-center justify-between rounded-md border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#1C1917]">{v.name}</span>
                    <span className="ml-1.5 text-[10px] text-[#78716C]">
                      ({v.addressLabel || frame.functionName})
                    </span>
                  </div>
                  {v.pointsToVar ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#F5F3FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6D28D9]">
                      ptr <ArrowRight className="h-3 w-3" /> {v.pointsToVar}
                    </span>
                  ) : v.heapRefId ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#EDE9FE] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6D28D9]">
                      ref <ArrowRight className="h-3 w-3" /> #{v.heapRefId}
                    </span>
                  ) : (
                    <span className="font-mono font-semibold text-[#2563EB]">{v.displayValue}</span>
                  )}
                </div>
              ))
            )}
            {stack.every((f) => f.locals.length === 0) && (
              <p className="text-xs text-[#78716C]">Stack is currently empty.</p>
            )}
          </div>
        </div>

        {/* Heap Column */}
        <div className="rounded-lg border border-[#DDD6FE] bg-white p-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
            Heap (Stored Objects)
          </div>
          <div className="space-y-2">
            {heap.map((obj) => (
              <motion.div
                key={obj.id}
                layout={!reducedMotion}
                transition={SPRING_SNAPPY}
                className="rounded-md border border-[#DDD6FE] bg-[#FAF5FF] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#6D28D9]">#{obj.id}</span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#581C87] border border-[#E9D5FF]">
                    {obj.typeName}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#1C1917] break-all">
                  {Array.isArray(obj.value) ? `[${obj.value.join(', ')}]` : String(obj.value)}
                </div>
              </motion.div>
            ))}
            {heap.length === 0 && (
              <p className="text-xs text-[#78716C]">No heap objects allocated yet (only simple primitives).</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
