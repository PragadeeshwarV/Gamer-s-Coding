import React from 'react';
import { motion } from 'framer-motion';
import { Globe, Layers } from 'lucide-react';
import type { WebPreviewDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  detail: WebPreviewDetail;
  reducedMotion?: boolean;
}

export const WebPreviewStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="space-y-4 rounded-xl border border-[#F9A8D4] bg-[#FDF2F8] p-4 dark:border-[#9D174D] dark:bg-[#500724]/40"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#FCE7F3] text-[#DB2777]">
            <Globe className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#831843] dark:text-[#FCE7F3]">
            {detail.mode === 'html' ? 'DOM Tree & Live Page Preview' : 'CSS Box Model & Live Styled Preview'}
          </h4>
        </div>
        {detail.activeSelector && (
          <span className="rounded-full bg-[#DB2777] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
            {detail.activeSelector}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: DOM Tree or CSS Box Model */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
          {detail.mode === 'html' ? (
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#9D174D] dark:text-[#F9A8D4]">
                <Layers className="h-3.5 w-3.5" />
                DOM Element Tree ({detail.domNodes.length} nodes)
              </div>
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {detail.domNodes.map((node) => (
                  <motion.div
                    key={node.id}
                    layout={!reducedMotion}
                    style={{ marginLeft: `${Math.min(node.depth * 14, 56)}px` }}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                      node.highlighted
                        ? 'border-[#DB2777] bg-[#FDF2F8] font-bold text-[#831843] dark:bg-[#831843]/40 dark:text-white'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-muted)]'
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
              <div className="text-xs font-bold text-[#9D174D] dark:text-[#F9A8D4]">
                CSS Box Model ({detail.activeSelector || 'Element'})
              </div>
              {detail.boxModel && (
                <div className="rounded-xl border-2 border-dashed border-[#F59E0B] bg-[#FFFBEB] p-3 text-center text-[11px] text-[#92400E]">
                  <div>margin: {detail.boxModel.margin}</div>
                  <div className="mt-1.5 rounded-lg border-2 border-[#3B82F6] bg-[#EFF6FF] p-3 text-[#1E3A8A]">
                    <div>border: {detail.boxModel.border}</div>
                    <div className="mt-1.5 rounded-md border border-[#10B981] bg-[#ECFDF5] p-3 text-[#065F46]">
                      <div>padding: {detail.boxModel.padding}</div>
                      <div
                        className="mt-1.5 rounded px-3 py-2 font-mono text-xs font-bold shadow-2xs"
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

        {/* Right: Sandboxed Live Render */}
        <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white">
          <div className="border-b border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-[11px] font-bold text-[#57534E]">
            Live Browser Preview (Sandboxed)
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
