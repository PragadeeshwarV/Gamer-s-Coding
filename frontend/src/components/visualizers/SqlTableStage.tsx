import React from 'react';
import { motion } from 'framer-motion';
import { Database, Table2 } from 'lucide-react';
import type { SqlQueryDetail } from '@shared/types';

interface Props {
  detail: SqlQueryDetail;
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const SqlTableStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_CALM }}
      className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Relational Tables &amp; Query Output
          </h4>
        </div>
        <span className="rounded bg-[#DC415F] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
          {detail.operation} · {detail.rowCount} row(s)
        </span>
      </div>

      {detail.resultColumns && detail.resultRows && (
        <div className="overflow-hidden rounded-xl border border-[#DC415F]/50 bg-[var(--bg-canvas)]">
          <div className="border-b border-[var(--border-hairline)] bg-[#DC415F]/10 px-3 py-1.5 font-mono text-[11px] font-bold text-[#DC415F] dark:text-[#DC415F]">
            QUERY RESULT SET ({detail.resultRows.length} rows)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-muted)]">
                <tr>
                  {detail.resultColumns.map((col) => (
                    <th key={col} className="px-3 py-2 font-bold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {detail.resultRows.map((row, idx) => (
                  <tr key={idx} className="border-b border-[var(--border-hairline)] last:border-none">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2">
                        {cell === null ? <span className="italic opacity-50">NULL</span> : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
                {detail.resultRows.length === 0 && (
                  <tr>
                    <td colSpan={detail.resultColumns.length} className="px-3 py-3 italic opacity-60">
                      (0 matching rows)
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {detail.tables.map((tbl) => (
          <div
            key={tbl.name}
            className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Table2 className="h-3.5 w-3.5 text-[#DC415F] dark:text-[#DC415F]" />
                {tbl.name}
              </span>
              <span className="font-mono text-[10px] font-normal opacity-75">{tbl.rows.length} rows</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[var(--border-hairline)] text-[11px] opacity-75">
                  <tr>
                    {tbl.columns.map((c) => (
                      <th key={c} className="px-2.5 py-1.5">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((row, rIdx) => {
                    const isHl = tbl.highlightedRowIndices?.includes(rIdx);
                    return (
                      <tr
                        key={rIdx}
                        className={
                          isHl
                            ? 'bg-[#DC415F]/15 font-semibold text-[#DC415F] dark:text-[#DC415F]'
                            : 'border-b border-[var(--border-hairline)] last:border-none'
                        }
                      >
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5">
                            {cell === null ? 'NULL' : String(cell)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
};
