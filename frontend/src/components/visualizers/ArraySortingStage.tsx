import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ListOrdered } from 'lucide-react';
import type { ExecutionEvent } from '@shared/types';

interface Props {
  event: ExecutionEvent;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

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
          { y: -5, opacity: 0.78 },
          { y: 0, opacity: 1, duration: 0.28, ease: 'power2.out', stagger: 0.04 }
        );
      }
    }, containerRef);
    return () => ctx.revert();
  }, [activeDetail, event.stepIndex, reducedMotion]);

  if (lists.length === 0) return null;

  return (
    <div ref={containerRef} className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Indexed Arrays &amp; Lists
          </h4>
        </div>
        {activeDetail && (
          <span className="rounded bg-[#DC415F] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
            {activeDetail.varName}: {activeDetail.operation.toUpperCase()}
          </span>
        )}
      </div>

      <div className="space-y-3">
        {lists.map((listObj) => {
          const elems = listObj.elements || [];
          return (
            <div key={listObj.id} className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#DC415F] dark:text-[#DC415F]">
                  {listObj.label}{' '}
                  <span className="font-normal text-[var(--ink-secondary)]">(len={elems.length})</span>
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">#{listObj.id}</span>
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
                      transition={{ duration: 0.22, ease: EASE_CALM }}
                      className={`flex min-w-[52px] flex-col items-center rounded-lg border px-2.5 py-1.5 transition-colors ${
                        isHighlighted
                          ? 'border-[#DC415F] bg-[#DC415F]/12 ring-1 ring-[#DC415F]/30 dark:border-[#DC415F]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold text-[var(--ink-primary)]">{el.display}</span>
                      <span className="mt-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">[{el.index}]</span>
                    </motion.div>
                  );
                })}
                {elems.length === 0 && (
                  <span className="font-mono text-xs italic text-[var(--ink-secondary)]">[ empty list ]</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
