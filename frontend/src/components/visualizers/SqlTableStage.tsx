import React from 'react';
import { motion } from 'framer-motion';
import { Database, Table2 } from 'lucide-react';
import type { SqlQueryDetail } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  detail: SqlQueryDetail;
  reducedMotion?: boolean;
}

export const SqlTableStage: React.FC<Props> = ({ detail, reducedMotion }) => {
  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="space-y-4 rounded-xl border border-[#67E8F9] bg-[#ECFEFF] p-4 dark:border-[#0E7490] dark:bg-[#083344]/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#CFFAFE] text-[#0891B2]">
            <Database className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#164E63] dark:text-[#CFFAFE]">
            Live SQL Tables &amp; Query Results
          </h4>
        </div>
        <span className="rounded-full bg-[#0891B2] px-2.5 py-0.5 text-xs font-bold text-white">
          {detail.operation} • {detail.rowCount} row(s)
        </span>
      </div>

      {/* Query Result Table (for SELECT) */}
      {detail.resultColumns && detail.resultRows && (
        <div className="overflow-hidden rounded-xl border-2 border-[#0891B2] bg-[var(--bg-surface)] shadow-xs">
          <div className="border-b border-[var(--border-hairline)] bg-[#0891B2]/10 px-3 py-1.5 text-xs font-bold text-[#0E7490] dark:text-[#67E8F9]">
            Query Output Result ({detail.resultRows.length} rows)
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
                  <motion.tr
                    key={idx}
                    initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="border-b border-[var(--border-hairline)] last:border-none"
                  >
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2">
                        {cell === null ? <span className="italic opacity-50">NULL</span> : String(cell)}
                      </td>
                    ))}
                  </motion.tr>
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

      {/* Database Tables */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {detail.tables.map((tbl) => (
          <div
            key={tbl.name}
            className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <Table2 className="h-3.5 w-3.5 text-[#0891B2]" />
                {tbl.name}
              </span>
              <span className="text-[10px] font-normal opacity-70">{tbl.rows.length} rows</span>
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
                            ? 'bg-[#CFFAFE] font-semibold text-[#164E63] dark:bg-[#155E75]/60 dark:text-white'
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
