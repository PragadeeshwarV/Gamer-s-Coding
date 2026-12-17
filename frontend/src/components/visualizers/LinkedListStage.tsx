import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Link2 } from 'lucide-react';
import type { LinkedListVisualState } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  linkedLists: LinkedListVisualState[];
  reducedMotion?: boolean;
}

export const LinkedListStage: React.FC<Props> = ({ linkedLists, reducedMotion }) => {
  if (!linkedLists || linkedLists.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#F3E8FF] text-[#9333EA]">
            <Link2 className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#581C87]">
            Linked List Nodes & Moving Pointers
          </h4>
        </div>
        <span className="text-xs text-[#7E22CE]">
          Each Node stores a value and a `next` arrow to the next Node in memory
        </span>
      </div>

      {linkedLists.map((ll, listIdx) => {
        // Order nodes starting from headVar if possible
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
          <div key={listIdx} className="flex flex-wrap items-center gap-2 overflow-x-auto pb-2 pt-5">
            <AnimatePresence>
              {ordered.map((node) => {
                const pointsNext = node.nextId !== null;
                return (
                  <React.Fragment key={node.id}>
                    <motion.div
                      layout={!reducedMotion}
                      initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={SPRING_SNAPPY}
                      className="relative flex flex-col items-center"
                    >
                      {/* Active Pointer Labels Floating Above the Node */}
                      <div className="mb-1.5 flex min-h-[22px] flex-wrap justify-center gap-1">
                        {node.pointers.map((ptr) => (
                          <motion.span
                            key={ptr}
                            layoutId={`ptr-${ptr}`}
                            transition={SPRING_SNAPPY}
                            className="inline-flex items-center rounded-full bg-[#9333EA] px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow-xs"
                          >
                            {ptr} ↓
                          </motion.span>
                        ))}
                      </div>

                      {/* Node Card: [val | next] */}
                      <div className="flex overflow-hidden rounded-xl border-2 border-[#A855F7] bg-white shadow-xs">
                        <div className="flex flex-col items-center border-r border-[#E9D5FF] px-3.5 py-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#9333EA]">val</span>
                          <span className="font-mono text-base font-bold text-[#1C1917]">{node.value}</span>
                        </div>
                        <div className="flex flex-col items-center bg-[#FAF5FF] px-2.5 py-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#9333EA]">next</span>
                          <span className="font-mono text-xs font-semibold text-[#6B21A8]">
                            {pointsNext ? '•→' : 'None'}
                          </span>
                        </div>
                      </div>
                    </motion.div>

                    {/* Animated Connector Arrow */}
                    {pointsNext ? (
                      <motion.div
                        initial={reducedMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        className="mt-6 flex items-center text-[#9333EA]"
                      >
                        <div className="h-0.5 w-6 bg-[#9333EA]" />
                        <ArrowRight className="-ml-1.5 h-4 w-4" />
                      </motion.div>
                    ) : (
                      <div className="mt-6 flex items-center gap-1 text-xs font-mono text-[#78716C]">
                        <div className="h-0.5 w-4 bg-[#D6D3D1]" />
                        <span className="rounded border border-dashed border-[#D6D3D1] bg-white px-2 py-0.5">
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
