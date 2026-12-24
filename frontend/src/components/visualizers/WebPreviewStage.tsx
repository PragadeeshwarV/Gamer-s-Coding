import React from 'react';
import { motion } from 'framer-motion';
import { Globe, Layers } from 'lucide-react';
import type { WebPreviewDetail } from '@shared/types';

interface Props {
  detail: WebPreviewDetail;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const WebPreviewStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_CALM }}
      className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            {detail.mode === 'html' ? 'DOM Hierarchy & Live Frame' : 'CSS Box Model & Live Frame'}
          </h4>
        </div>
        {detail.activeSelector && (
          <span className="rounded bg-[#DC415F] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
            {detail.activeSelector}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
          {detail.mode === 'html' ? (
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#DC415F] dark:text-[#DC415F]">
                <Layers className="h-3.5 w-3.5" />
                DOM Nodes ({detail.domNodes.length})
              </div>
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {detail.domNodes.map((node) => (
                  <motion.div
                    key={node.id}
                    layout={!reducedMotion}
                    style={{ marginLeft: `${Math.min(node.depth * 14, 56)}px` }}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                      node.highlighted
                        ? 'border-[#DC415F] bg-[#DC415F]/12 font-bold text-[var(--ink-primary)] dark:border-[#DC415F]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    &lt;{node.tag}&gt;{' '}
                    {node.text && <span className="font-sans font-normal opacity-80">"{node.text}"</span>}
                  </motion.div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="font-mono text-xs font-bold text-[#DC415F] dark:text-[#DC415F]">
                CSS Box Model ({detail.activeSelector || 'Element'})
              </div>
              {detail.boxModel && (
                <div className="rounded-xl border border-dashed border-[#D97706] bg-[#D97706]/8 p-3 text-center font-mono text-[11px] text-[var(--ink-primary)]">
                  <div>margin: {detail.boxModel.margin}</div>
                  <div className="mt-1.5 rounded-lg border border-[#3B82F6] bg-[#3B82F6]/8 p-3">
                    <div>border: {detail.boxModel.border}</div>
                    <div className="mt-1.5 rounded-md border border-[#DC415F] bg-[#DC415F]/8 p-3">
                      <div>padding: {detail.boxModel.padding}</div>
                      <div
                        className="mt-1.5 rounded px-3 py-2 font-mono text-xs font-bold"
                        style={{
                          background: detail.boxModel.background,
                          color: detail.boxModel.color,
                        }}
                      >
                        Content Box
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white">
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#475569]">
            Sandboxed Document Render
          </div>
          <iframe
            title="Live HTML CSS Preview"
            sandbox=""
            srcDoc={detail.htmlDocument}
            className="h-56 w-full border-0 bg-white"
          />
        </div>
      </div>
    </motion.div>
  );
};
