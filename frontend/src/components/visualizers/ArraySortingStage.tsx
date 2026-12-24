import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ListOrdered } from 'lucide-react';
import type { ExecutionEvent } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  event: ExecutionEvent;
  reducedMotion?: boolean;
}

export const ArraySortingStage: React.FC<Props> = ({ event, reducedMotion }) => {
  const lists = event.heap.filter((h) => h.kind === 'list');
  const activeDetail = event.arrayDetail;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !activeDetail || !containerRef.current) return;
    const ctx = gsap.context(() => {
      const targets = activeDetail.indices
        .map((idx) => containerRef.current?.querySelector(`[data-cell="${activeDetail.varName}-${idx}"]`))
        .filter(Boolean);
      if (targets.length > 0) {
        gsap.fromTo(
          targets,
          { y: -10, scale: 1.08 },
          { y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.7)', stagger: 0.06 }
        );
      }
    }, containerRef);
    return () => ctx.revert();
  }, [activeDetail, event.stepIndex, reducedMotion]);

  if (lists.length === 0) return null;

  return (
    <div ref={containerRef} className="space-y-3 rounded-xl border border-[#7DD3FC] bg-[#F0F9FF] p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#E0F2FE] text-[#0284C7]">
            <ListOrdered className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#0C4A6E]">Arrays & Indexed Lists</h4>
        </div>
        {activeDetail && (
          <span className="rounded-full bg-[#0284C7] px-2.5 py-0.5 text-xs font-semibold text-white">
            {activeDetail.varName}: {activeDetail.operation.toUpperCase()}
          </span>
        )}
      </div>

      <div className="space-y-3">
        {lists.map((listObj) => {
          const elems = listObj.elements || [];
          return (
            <div key={listObj.id} className="rounded-lg border border-[#BAE6FD] bg-white p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#0369A1]">
                  {listObj.label} <span className="font-normal text-[#78716C]">(len = {elems.length})</span>
                </span>
                <span className="font-mono text-[11px] text-[#A8A29E]">#{listObj.id}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {elems.map((el) => {
                  const isHighlighted =
                    activeDetail &&
                    activeDetail.varName === listObj.label &&
                    activeDetail.indices.includes(el.index);
                  return (
                    <motion.div
                      key={`${listObj.id}-${el.index}`}
                      data-cell={`${listObj.label}-${el.index}`}
                      layout={!reducedMotion}
                      transition={SPRING_SNAPPY}
                      className={`flex min-w-[52px] flex-col items-center rounded-lg border px-2.5 py-1.5 transition-colors ${
                        isHighlighted
                          ? 'border-[#0284C7] bg-[#E0F2FE] ring-2 ring-[#7DD3FC]'
                          : 'border-[#E5DFD5] bg-[#FAF8F5]'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold text-[#1C1917]">{el.display}</span>
                      <span className="mt-0.5 text-[10px] font-medium text-[#64748B]">idx {el.index}</span>
                    </motion.div>
                  );
                })}
                {elems.length === 0 && (
                  <span className="text-xs italic text-[#78716C]">[ empty list ]</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
