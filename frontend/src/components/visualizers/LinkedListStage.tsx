import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Link2 } from 'lucide-react';
import type { LinkedListVisualState } from '@shared/types';

interface Props {
  linkedLists: LinkedListVisualState[];
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const LinkedListStage: React.FC<Props> = ({ linkedLists, reducedMotion }) => {
  if (!linkedLists || linkedLists.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Linked List Nodes &amp; Pointers
          </h4>
        </div>
        <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
          [val | next] address chaining
        </span>
      </div>

      {linkedLists.map((ll, listIdx) => {
        const nodeMap = new Map(ll.nodes.map((n) => [n.id, n]));
        const ordered: typeof ll.nodes = [];
        const visited = new Set<string>();
        const headNode = ll.nodes.find((n) => ll.headVar && n.pointers.includes(ll.headVar)) || ll.nodes[0];

        let curr: (typeof ll.nodes)[number] | undefined = headNode;
        while (curr && !visited.has(curr.id)) {
          visited.add(curr.id);
          ordered.push(curr);
          curr = curr.nextId ? nodeMap.get(curr.nextId) : undefined;
        }
        for (const n of ll.nodes) {
          if (!visited.has(n.id)) ordered.push(n);
        }

        return (
          <div key={listIdx} className="flex flex-wrap items-center gap-2 overflow-x-auto pb-2 pt-4">
            <AnimatePresence>
              {ordered.map((node) => {
                const pointsNext = node.nextId !== null;
                return (
                  <React.Fragment key={node.id}>
                    <motion.div
                      layout={!reducedMotion}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: EASE_CALM }}
                      className="relative flex flex-col items-center"
                    >
                      <div className="mb-1.5 flex min-h-[22px] flex-wrap justify-center gap-1">
                        {node.pointers.map((ptr) => (
                          <motion.span
                            key={ptr}
                            layoutId={`ptr-${ptr}`}
                            transition={{ duration: 0.24, ease: EASE_CALM }}
                            className="inline-flex items-center rounded bg-[#DC415F] px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                          >
                            {ptr} ↓
                          </motion.span>
                        ))}
                      </div>

                      <div className="flex overflow-hidden rounded-xl border border-[#DC415F] bg-[var(--bg-canvas)] dark:border-[#DC415F]">
                        <div className="flex flex-col items-center border-r border-[var(--border-hairline)] px-3.5 py-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">
                            val
                          </span>
                          <span className="font-mono text-base font-bold text-[var(--ink-primary)]">{node.value}</span>
                        </div>
                        <div className="flex flex-col items-center bg-[var(--bg-muted)] px-2.5 py-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">
                            next
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#DC415F] dark:text-[#DC415F]">
                            {pointsNext ? '•->' : 'None'}
                          </span>
                        </div>
                      </div>
                    </motion.div>

                    {pointsNext ? (
                      <div className="mt-6 flex items-center text-[#DC415F] dark:text-[#DC415F]">
                        <div className="h-0.5 w-6 bg-current" />
                        <ArrowRight className="-ml-1.5 h-4 w-4" />
                      </div>
                    ) : (
                      <div className="mt-6 flex items-center gap-1 font-mono text-xs text-[var(--ink-secondary)]">
                        <div className="h-0.5 w-4 bg-[var(--border-hairline)]" />
                        <span className="rounded border border-dashed border-[var(--border-hairline)] px-2 py-0.5">
                          None
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};
